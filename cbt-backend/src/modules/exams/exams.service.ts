import type { UserRole } from "../../generated/prisma/client.js";
import type { ExamsRepository } from "./exams.repository.js";
import type { TeacherRepository } from "../teacher/teacher.repository.js";
import type { CreateExamInput, UpdateExamInput } from "./exams.schema.js";
import type { ExamFilters } from "./exams.types.js";
import { AppError, validationError } from "../../errors/app-error.js";
import { isPrismaError } from "../../utils/prisma-errors.js";
import { examPhase } from "../../utils/exam-phase.js";
import { pageOf } from "../../utils/pagination.js";

type Actor = { id: string; role: UserRole };

const notFound = () => new AppError(404, "Exam not found", "NOT_FOUND");
const locked = () => new AppError(409, "This exam can no longer be edited", "EXAM_LOCKED");

export class ExamsService {
    constructor(
        private readonly examsRepository: ExamsRepository,
        private readonly teacherRepository: TeacherRepository,
    ) {}

    // ---- helpers ----

    private async teacherOf(userId: string) {
        const teacher = await this.teacherRepository.findTeacherByUserId(userId);
        if (!teacher) throw new AppError(403, "Teacher profile not found", "FORBIDDEN");
        return teacher;
    }

    private withDerived<T extends { startsAt: Date; endsAt: Date; questions?: { questionId?: string }[] }>(exam: T) {
        return {
            ...exam,
            phase: examPhase(exam.startsAt, exam.endsAt),
            ...(exam.questions ? { questionIds: exam.questions.map((q) => q.questionId).filter(Boolean) } : {}),
        };
    }

    async assertAssigned(classId: string, subjectId: string, teacherId: string) {
        const assignment = await this.examsRepository.findTeacherAssignment(classId, subjectId, teacherId);
        if (!assignment || assignment.teacherId !== teacherId) {
            throw new AppError(403, "You are not assigned to this class and subject", "NOT_ASSIGNED");
        }
    }

    async assertValidQuestions(teacherId: string, questionIds: string[], subjectId: string, classId: string) {
        if (questionIds.length === 0) return;
        const valid = await this.examsRepository.findValidQuestions(questionIds, teacherId, subjectId, classId);
        if (valid.length !== questionIds.length) {
            throw new AppError(
                422,
                "Every question must be yours and match the exam's class and subject",
                "INVALID_QUESTIONS",
                { questionIds: "Every question must be yours and match the exam's class and subject" },
            );
        }
    }

    // ---- reads ----

    /** Teachers only see their own exams; anything else is a 404. */
    async getExam(user: Actor, examId: string) {
        const exam = await this.examsRepository.findExamById(examId);
        if (!exam) throw notFound();
        if (user.role === "TEACHER") {
            const teacher = await this.teacherOf(user.id);
            if (exam.createdById !== teacher.id) throw notFound();
        }
        return this.withDerived(exam);
    }

    async listExams(user: Actor, query: Omit<ExamFilters, "createdById">) {
        let createdById: string | undefined;
        if (user.role === "TEACHER") createdById = (await this.teacherOf(user.id)).id;

        const { items, total } = await this.examsRepository.findAllExam({ ...query, createdById });
        return pageOf(items.map((e) => this.withDerived(e)), total, query.page, query.pageSize);
    }

    async preview(user: Actor, examId: string) {
        const exam = await this.examsRepository.findExamPreview(examId);
        if (!exam) throw notFound();

        if (user.role === "TEACHER") {
            const teacher = await this.teacherOf(user.id);
            if (exam.createdById !== teacher.id) throw notFound();
        }
        return {
            ...exam,
            phase: examPhase(exam.startsAt, exam.endsAt),
            questions: exam.questions.map((q) => ({ position: q.position, ...q.question })),
        };
    }

    // ---- writes (teacher/owner) ----

    async create(user: { id: string }, input: CreateExamInput) {
        const teacher = await this.teacherOf(user.id);
        await this.assertAssigned(input.classId, input.subjectId, teacher.id);
        await this.assertValidQuestions(teacher.id, input.questionIds, input.subjectId, input.classId);

        try {
            const exam = await this.examsRepository.createExam({ ...input, createdById: teacher.id });
            return this.withDerived(exam);
        } catch (error) {
            if (isPrismaError(error, "P2003") || isPrismaError(error, "P2025")) {
                throw validationError("classId", "Class or subject not found");
            }
            throw error;
        }
    }

    private async getOwnedForUpdate(examId: string, teacherId: string) {
        const exam = await this.examsRepository.findExamForUpdate(examId);
        if (!exam || exam.createdById !== teacherId) throw notFound();

        const hasOpened = exam.startsAt.getTime() <= Date.now();
        if (exam.status === "PENDING_APPROVAL" || (exam.status === "APPROVED" && hasOpened)) throw locked();
        return exam;
    }

    async update(user: { id: string }, examId: string, input: UpdateExamInput) {
        const teacher = await this.teacherOf(user.id);
        const existing = await this.getOwnedForUpdate(examId, teacher.id);

        const classId = input.classId ?? existing.classId;
        const subjectId = input.subjectId ?? existing.subjectId;
        const pairChanged = classId !== existing.classId || subjectId !== existing.subjectId;
        const questionIds = input.questionIds ?? existing.questions.map((q) => q.questionId);

        if (pairChanged) await this.assertAssigned(classId, subjectId, teacher.id);
        // questions must still match when the pair or the list changed
        if (pairChanged || input.questionIds) {
            await this.assertValidQuestions(teacher.id, questionIds, subjectId, classId);
        }

        const startsAt = input.startsAt ?? existing.startsAt;
        const endsAt = input.endsAt ?? existing.endsAt;
        if (endsAt <= startsAt) throw validationError("endsAt", "End time must be after start time");

        const marks = input.marksPerQuestion ?? existing.marksPerQuestion;
        const passMark = input.passMark ?? existing.passMark;
        if (questionIds.length > 0 && passMark > marks * questionIds.length) {
            throw validationError("passMark", "Pass mark cannot exceed the total marks");
        }

        // Editing an approved (not yet opened) exam sends it back for approval.
        const wasApproved = existing.status === "APPROVED";

        try {
            const exam = await this.examsRepository.updateExam(examId, {
                title: input.title,
                instructions: input.instructions,
                subjectId: input.subjectId,
                classId: input.classId,
                durationMinutes: input.durationMinutes,
                startsAt: input.startsAt,
                endsAt: input.endsAt,
                marksPerQuestion: input.marksPerQuestion,
                passMark: input.passMark,
                shuffleQuestions: input.shuffleQuestions,
                shuffleOptions: input.shuffleOptions,
                questionIds: input.questionIds,
                status: wasApproved ? "PENDING_APPROVAL" : undefined,
                approvedById: wasApproved ? null : undefined,
                approvedAt: wasApproved ? null : undefined,
            });
            return this.withDerived(exam);
        } catch (error) {
            if (isPrismaError(error, "P2025")) throw notFound();
            if (isPrismaError(error, "P2003")) throw validationError("classId", "Class or subject not found");
            throw error;
        }
    }

    async remove(user: { id: string }, examId: string) {
        const teacher = await this.teacherOf(user.id);
        const exam = await this.examsRepository.findExamForOwnerCheck(examId);
        if (!exam || exam.createdById !== teacher.id) throw notFound();
        if (exam.status !== "DRAFT") {
            throw new AppError(409, "Only draft exams can be deleted", "EXAM_LOCKED");
        }
        try {
            await this.examsRepository.examDelete(examId);
        } catch (error) {
            if (isPrismaError(error, "P2025")) throw notFound();
            throw error;
        }
    }

    async submitForApproval(user: { id: string }, examId: string) {
        const teacher = await this.teacherOf(user.id);
        const exam = await this.examsRepository.findExamById(examId);
        if (!exam || exam.createdById !== teacher.id) throw notFound();

        if (exam.status !== "DRAFT" && exam.status !== "REJECTED") {
            throw new AppError(409, "Only draft or rejected exams can be submitted", "INVALID_STATE");
        }
        if (exam.questions.length === 0) {
            throw new AppError(409, "Add at least one question first", "EXAM_HAS_NO_QUESTIONS");
        }
        if (exam.passMark > exam.questions.length * exam.marksPerQuestion) {
            throw validationError("passMark", "Pass mark cannot exceed the total marks");
        }
        return this.withDerived(await this.examsRepository.submitExamForApproval(examId));
    }

    // ---- writes (admin) ----

    async approve(examId: string, adminUserId: string) {
        const exam = await this.examsRepository.findExamForOwnerCheck(examId);
        if (!exam) throw notFound();
        if (exam.status !== "PENDING_APPROVAL") {
            throw new AppError(409, "Only exams pending approval can be approved", "INVALID_STATE");
        }
        return this.withDerived(await this.examsRepository.approveExam(examId, adminUserId));
    }

    async reject(examId: string, comment: string) {
        const exam = await this.examsRepository.findExamForOwnerCheck(examId);
        if (!exam) throw notFound();
        if (exam.status !== "PENDING_APPROVAL") {
            throw new AppError(409, "Only exams pending approval can be rejected", "INVALID_STATE");
        }
        return this.withDerived(await this.examsRepository.rejectExam(examId, comment));
    }
}
