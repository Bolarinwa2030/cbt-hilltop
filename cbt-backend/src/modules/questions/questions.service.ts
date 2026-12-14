import type { Prisma } from "../../generated/prisma/client.js";
import type { QuestionsRepository, QuestionRow } from "./questions.repository.js";
import type { TeacherRepository } from "../teacher/teacher.repository.js";
import type {
    BulkQuestionsInput,
    CreateQuestionInput,
    ListQuestionsQuery,
    UpdateQuestionInput,
} from "./questions.schema.js";
import { AppError } from "../../errors/app-error.js";
import { isPrismaError } from "../../utils/prisma-errors.js";
import { pageOf } from "../../utils/pagination.js";
import { parseQuestions } from "./question-import.js";

type Option = { id: string; text: string };

// a, b, c, ...
const optionId = (index: number) => String.fromCharCode(97 + index);
const buildOptions = (texts: string[]): Option[] => texts.map((text, i) => ({ id: optionId(i), text }));

export function toQuestionDto(q: QuestionRow, locked: boolean) {
    const options = q.options as Option[];
    return {
        id: q.id,
        subjectId: q.subjectId,
        classId: q.classId,
        subjectName: q.subject.name,
        className: q.class.name,
        text: q.text,
        options: options.map((o) => o.text),
        correctIndex: Math.max(0, options.findIndex((o) => o.id === q.correctOptionId)),
        locked,
        createdAt: q.createdAt,
    };
}

export class QuestionsService {
    constructor(
        private readonly repo: QuestionsRepository,
        private readonly teacherRepository: TeacherRepository,
    ) {}

    private async teacherOf(userId: string) {
        const teacher = await this.teacherRepository.findTeacherByUserId(userId);
        if (!teacher) throw new AppError(403, "Teacher profile not found", "FORBIDDEN");
        return teacher;
    }

    private async assertAssigned(classId: string, subjectId: string, teacherId: string) {
        const a = await this.repo.assignment(classId, subjectId);
        if (!a || a.teacherId !== teacherId) {
            throw new AppError(403, "You are not assigned to this class and subject", "NOT_ASSIGNED");
        }
    }

    async list(user: { id: string; role: "ADMIN" | "TEACHER" | "STUDENT" }, query: ListQuestionsQuery) {
        const createdById = user.role === "TEACHER" ? (await this.teacherOf(user.id)).id : undefined;
        const { items, total } = await this.repo.findAll({ ...query, createdById });
        const locked = await this.repo.lockedIds(items.map((i) => i.id));
        return pageOf(items.map((q) => toQuestionDto(q, locked.has(q.id))), total, query.page, query.pageSize);
    }

    async create(userId: string, input: CreateQuestionInput) {
        const teacher = await this.teacherOf(userId);
        await this.assertAssigned(input.classId, input.subjectId, teacher.id);

        const options = buildOptions(input.options);
        const created = await this.repo.create({
            subjectId: input.subjectId,
            classId: input.classId,
            createdById: teacher.id,
            text: input.text,
            options,
            correctOptionId: options[input.correctIndex].id,
        });
        return toQuestionDto(created, false);
    }

    private async ownedOr404(id: string, teacherId: string) {
        const q = await this.repo.findById(id);
        if (!q || q.createdById !== teacherId) throw new AppError(404, "Question not found", "NOT_FOUND");
        return q;
    }

    async update(userId: string, id: string, input: UpdateQuestionInput) {
        const teacher = await this.teacherOf(userId);
        const existing = await this.ownedOr404(id, teacher.id);

        if ((await this.repo.lockedIds([id])).has(id)) {
            throw new AppError(409, "A student has already started an exam using this question", "QUESTION_LOCKED");
        }

        const classId = input.classId ?? existing.classId;
        const subjectId = input.subjectId ?? existing.subjectId;
        if (classId !== existing.classId || subjectId !== existing.subjectId) {
            await this.assertAssigned(classId, subjectId, teacher.id);
            // moving a question that sits in an exam would break that exam's rules
            if (await this.repo.inUse(id)) {
                throw new AppError(409, "This question is in an exam, so its class and subject cannot change", "QUESTION_IN_USE");
            }
        }

        const data: Prisma.QuestionUncheckedUpdateInput = { text: input.text, subjectId, classId };
        if (input.options) {
            const options = buildOptions(input.options);
            data.options = options;
            data.correctOptionId = options[input.correctIndex!].id;
        } else if (input.correctIndex !== undefined) {
            const options = existing.options as Option[];
            if (input.correctIndex >= options.length) {
                throw new AppError(422, "Correct answer must be one of the options", "VALIDATION_FAILED", {
                    correctIndex: "Correct answer must be one of the options",
                });
            }
            data.correctOptionId = options[input.correctIndex].id;
        }

        const updated = await this.repo.update(id, data);
        return toQuestionDto(updated, false);
    }

    async remove(userId: string, id: string) {
        const teacher = await this.teacherOf(userId);
        await this.ownedOr404(id, teacher.id);
        if (await this.repo.inUse(id)) {
            throw new AppError(409, "This question is used in an exam", "QUESTION_IN_USE");
        }
        try {
            await this.repo.remove(id);
        } catch (error) {
            if (isPrismaError(error, "P2025")) throw new AppError(404, "Question not found", "NOT_FOUND");
            if (isPrismaError(error, "P2003")) throw new AppError(409, "This question is used in an exam", "QUESTION_IN_USE");
            throw error;
        }
    }

    /** Parses the file and saves nothing. */
    async importPreview(userId: string, classId: string, subjectId: string, rawText: string) {
        const teacher = await this.teacherOf(userId);
        await this.assertAssigned(classId, subjectId, teacher.id);

        const items = parseQuestions(rawText);
        if (items.length === 0) {
            throw new AppError(422, "No questions were found in that file", "VALIDATION_FAILED", {
                file: "No questions were found in that file",
            });
        }
        return { items };
    }

    async bulkCreate(userId: string, input: BulkQuestionsInput) {
        const teacher = await this.teacherOf(userId);
        await this.assertAssigned(input.classId, input.subjectId, teacher.id);

        const rows = input.questions.map((q) => {
            const options = buildOptions(q.options);
            return {
                subjectId: input.subjectId,
                classId: input.classId,
                createdById: teacher.id,
                text: q.text,
                options,
                correctOptionId: options[q.correctIndex].id,
            };
        });
        return { created: await this.repo.createMany(rows) };
    }
}
