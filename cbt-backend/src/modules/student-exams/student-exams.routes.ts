import { z } from "zod";
import { randomInt } from "node:crypto";
import type { FastifyInstance, FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import authenticate from "../../middleware/authenticate.js";
import { authorizeRole, currentUser } from "../../middleware/authorize-role.js";
import { AppError, validationError } from "../../errors/app-error.js";
import { isPrismaError } from "../../utils/prisma-errors.js";
import { idParam } from "../../utils/pagination.js";
import { AttemptsService, type Layout } from "../attempts/attempts.service.js";

type Option = { id: string; text: string };
type StudentExamStatus = "upcoming" | "available" | "in_progress" | "submitted" | "missed";

function shuffled<T>(items: T[]): T[] {
    const a = [...items];
    for (let i = a.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

const attemptParams = z.object({ id: z.string().uuid() });
const answerParams = z.object({ id: z.string().uuid(), questionId: z.string().uuid() });
const answerBody = z.object({ optionId: z.string().min(1).max(10).nullable() });
const eventBody = z.object({ type: z.enum(["left_window", "returned"]) });

const studentExamRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
    const typedApp = app.withTypeProvider<ZodTypeProvider>();
    const prisma = app.prisma;
    const attempts = new AttemptsService(app);
    const studentOnly = [authenticate, authorizeRole(["STUDENT"])];

    async function studentOf(userId: string) {
        const s = await prisma.student.findUnique({ where: { userId }, select: { id: true, classId: true } });
        if (!s) throw new AppError(403, "Student profile not found", "FORBIDDEN");
        return s;
    }

    const examSelect = {
        id: true,
        title: true,
        instructions: true,
        durationMinutes: true,
        startsAt: true,
        endsAt: true,
        subject: { select: { id: true, name: true } },
        _count: { select: { questions: true } },
    } as const;

    // Never contains scores or answer keys.
    function toDto(
        exam: {
            id: string; title: string; instructions: string | null; durationMinutes: number;
            startsAt: Date; endsAt: Date; subject: { id: string; name: string }; _count: { questions: number };
        },
        attempt: { submittedAt: Date | null; endsAt: Date } | null,
    ) {
        const now = new Date();
        let status: StudentExamStatus;
        if (attempt?.submittedAt) status = "submitted";
        else if (attempt) status = "in_progress";
        else if (now < exam.startsAt) status = "upcoming";
        else if (now <= exam.endsAt) status = "available";
        else status = "missed";

        return {
            id: exam.id,
            title: exam.title,
            instructions: exam.instructions,
            subjectId: exam.subject.id,
            subjectName: exam.subject.name,
            durationMinutes: exam.durationMinutes,
            startsAt: exam.startsAt,
            endsAt: exam.endsAt,
            questionCount: exam._count.questions,
            status,
        };
    }

    typedApp.get("/api/v1/me/exams", { preHandler: studentOnly }, async (req, reply) => {
        const student = await studentOf(currentUser(req).id);
        await attempts.autoSubmitOverdue({ studentId: student.id });

        const exams = await prisma.exam.findMany({
            where: { status: "APPROVED", classId: student.classId },
            select: { ...examSelect, attempts: { where: { studentId: student.id }, select: { submittedAt: true, endsAt: true } } },
            orderBy: [{ startsAt: "asc" }, { id: "asc" }],
        });
        return reply.status(200).send(exams.map((e) => toDto(e, e.attempts[0] ?? null)));
    });

    typedApp.get("/api/v1/me/exams/:id", { schema: { params: idParam }, preHandler: studentOnly }, async (req, reply) => {
        const student = await studentOf(currentUser(req).id);
        await attempts.autoSubmitOverdue({ studentId: student.id });

        const exam = await prisma.exam.findFirst({
            where: { id: req.params.id, status: "APPROVED", classId: student.classId },
            select: { ...examSelect, attempts: { where: { studentId: student.id }, select: { submittedAt: true, endsAt: true } } },
        });
        if (!exam) throw new AppError(404, "Exam not found", "NOT_FOUND");
        return reply.status(200).send(toDto(exam, exam.attempts[0] ?? null));
    });

    // The payload for starting AND resuming. No answer keys.
    async function attemptPayload(attemptId: string) {
        const attempt = await prisma.attempt.findUniqueOrThrow({
            where: { id: attemptId },
            select: {
                id: true,
                endsAt: true,
                layout: true,
                answers: { select: { questionId: true, optionId: true } },
                exam: { select: { questions: { select: { question: { select: { id: true, text: true, options: true } } } } } },
            },
        });
        const byId = new Map(attempt.exam.questions.map((q) => [q.question.id, q.question]));
        const layout = attempt.layout as Layout;

        const questions = layout.map((entry) => {
            const q = byId.get(entry.questionId)!;
            const options = q.options as Option[];
            const optionById = new Map(options.map((o) => [o.id, o]));
            return {
                id: q.id,
                text: q.text,
                options: entry.optionIds.map((id) => ({ id, text: optionById.get(id)!.text })),
            };
        });

        return {
            attemptId: attempt.id,
            serverNow: new Date(),
            endsAt: attempt.endsAt,
            questions,
            answers: Object.fromEntries(attempt.answers.map((a) => [a.questionId, a.optionId])),
        };
    }

    typedApp.post("/api/v1/me/exams/:id/start", { schema: { params: idParam }, preHandler: studentOnly }, async (req, reply) => {
        const student = await studentOf(currentUser(req).id);
        await attempts.autoSubmitOverdue({ studentId: student.id });

        const exam = await prisma.exam.findFirst({
            where: { id: req.params.id, status: "APPROVED", classId: student.classId },
            select: {
                id: true, durationMinutes: true, startsAt: true, endsAt: true,
                shuffleQuestions: true, shuffleOptions: true,
                questions: { orderBy: { position: "asc" }, select: { question: { select: { id: true, options: true } } } },
            },
        });
        if (!exam) throw new AppError(404, "Exam not found", "NOT_FOUND");

        const existing = await prisma.attempt.findUnique({
            where: { examId_studentId: { examId: exam.id, studentId: student.id } },
            select: { id: true, submittedAt: true },
        });
        if (existing) {
            if (existing.submittedAt) throw new AppError(409, "You have already submitted this exam", "ALREADY_SUBMITTED");
            return reply.status(200).send(await attemptPayload(existing.id)); // idempotent resume
        }

        const now = new Date();
        if (now < exam.startsAt || now > exam.endsAt) {
            throw new AppError(409, "This exam is not open right now", "EXAM_NOT_OPEN");
        }

        const endsAt = new Date(Math.min(now.getTime() + exam.durationMinutes * 60_000, exam.endsAt.getTime()));

        // fixed once per attempt, so a refresh or resume shows the same order
        const ordered = exam.shuffleQuestions ? shuffled(exam.questions) : exam.questions;
        const layout: Layout = ordered.map((eq) => {
            const ids = (eq.question.options as Option[]).map((o) => o.id);
            return { questionId: eq.question.id, optionIds: exam.shuffleOptions ? shuffled(ids) : ids };
        });

        try {
            const created = await prisma.attempt.create({
                data: { examId: exam.id, studentId: student.id, startedAt: now, endsAt, layout },
                select: { id: true },
            });
            return reply.status(200).send(await attemptPayload(created.id));
        } catch (error) {
            if (isPrismaError(error, "P2002")) {
                // two taps at once: the other request created it; resume that one
                const again = await prisma.attempt.findUniqueOrThrow({
                    where: { examId_studentId: { examId: exam.id, studentId: student.id } },
                    select: { id: true },
                });
                return reply.status(200).send(await attemptPayload(again.id));
            }
            throw error;
        }
    });

    async function ownAttempt(userId: string, attemptId: string) {
        const student = await studentOf(userId);
        const attempt = await prisma.attempt.findFirst({
            where: { id: attemptId, studentId: student.id },
            select: { id: true, submittedAt: true, endsAt: true, layout: true },
        });
        if (!attempt) throw new AppError(404, "Attempt not found", "NOT_FOUND");
        return attempt;
    }

    typedApp.put(
        "/api/v1/me/attempts/:id/answers/:questionId",
        { schema: { params: answerParams, body: answerBody }, preHandler: studentOnly },
        async (req, reply) => {
            const attempt = await ownAttempt(currentUser(req).id, req.params.id);

            if (!attempt.submittedAt && attempt.endsAt < new Date()) await attempts.submit(attempt.id, attempt.endsAt);
            if (attempt.submittedAt || attempt.endsAt < new Date()) {
                throw new AppError(409, "This exam is closed", "ATTEMPT_CLOSED");
            }

            const entry = (attempt.layout as Layout).find((l) => l.questionId === req.params.questionId);
            if (!entry) throw new AppError(404, "Question not found in this exam", "NOT_FOUND");

            const { optionId } = req.body;
            if (optionId !== null && !entry.optionIds.includes(optionId)) {
                throw validationError("optionId", "That option does not belong to this question");
            }

            await prisma.attemptAnswer.upsert({
                where: { attemptId_questionId: { attemptId: attempt.id, questionId: req.params.questionId } },
                update: { optionId },
                create: { attemptId: attempt.id, questionId: req.params.questionId, optionId },
            });
            return reply.status(204).send();
        },
    );

    typedApp.post(
        "/api/v1/me/attempts/:id/events",
        { schema: { params: attemptParams, body: eventBody }, preHandler: studentOnly },
        async (req, reply) => {
            const attempt = await ownAttempt(currentUser(req).id, req.params.id);
            // counted only while the attempt is open; never blocks or penalises
            if (req.body.type === "left_window" && !attempt.submittedAt && attempt.endsAt >= new Date()) {
                await prisma.attempt.update({ where: { id: attempt.id }, data: { leftWindowCount: { increment: 1 } } });
            }
            return reply.status(204).send();
        },
    );

    typedApp.post(
        "/api/v1/me/attempts/:id/submit",
        { schema: { params: attemptParams }, preHandler: studentOnly },
        async (req, reply) => {
            const attempt = await ownAttempt(currentUser(req).id, req.params.id);
            const at = new Date(Math.min(Date.now(), attempt.endsAt.getTime()));
            const submittedAt = (await attempts.submit(attempt.id, at)) ?? at;
            // only this: no score, no key
            return reply.status(200).send({ status: "submitted", submittedAt });
        },
    );
};

export default studentExamRoutes;
