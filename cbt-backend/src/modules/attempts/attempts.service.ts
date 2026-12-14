import type { FastifyInstance } from "fastify";

export type Layout = { questionId: string; optionIds: string[] }[];

/**
 * Scoring and auto-submission. Shared by the student exam flow and the results
 * module. The server clock decides everything; the browser's clock is never used.
 */
export class AttemptsService {
    constructor(private readonly app: FastifyInstance) {}

    /** Scores and closes one attempt. Idempotent: a submitted attempt keeps its submittedAt. */
    async submit(attemptId: string, at: Date): Promise<Date | null> {
        const prisma = this.app.prisma;
        const attempt = await prisma.attempt.findUnique({
            where: { id: attemptId },
            select: {
                submittedAt: true,
                layout: true,
                exam: { select: { marksPerQuestion: true } },
                answers: { select: { questionId: true, optionId: true } },
            },
        });
        if (!attempt) return null;
        if (attempt.submittedAt) return attempt.submittedAt;

        const layout = attempt.layout as Layout;
        const questions = await prisma.question.findMany({
            where: { id: { in: layout.map((l) => l.questionId) } },
            select: { id: true, correctOptionId: true },
        });
        const key = new Map(questions.map((q) => [q.id, q.correctOptionId]));
        const correct = attempt.answers.filter((a) => a.optionId !== null && key.get(a.questionId) === a.optionId).length;
        const autoScore = correct * attempt.exam.marksPerQuestion;

        // only the first closer wins (guards against a submit racing the auto-submit)
        await prisma.attempt.updateMany({
            where: { id: attemptId, submittedAt: null },
            data: { submittedAt: at, autoScore, score: autoScore },
        });

        const after = await prisma.attempt.findUnique({ where: { id: attemptId }, select: { submittedAt: true } });
        return after?.submittedAt ?? at;
    }

    /** Auto-submits every attempt whose time is up (optionally limited to one exam or student). */
    async autoSubmitOverdue(filter: { examId?: string; studentId?: string } = {}) {
        const overdue = await this.app.prisma.attempt.findMany({
            where: { submittedAt: null, endsAt: { lt: new Date() }, ...filter },
            select: { id: true, endsAt: true },
        });
        for (const a of overdue) await this.submit(a.id, a.endsAt);
        return overdue.length;
    }

    /**
     * Recomputes the machine score of a submitted attempt (after a key was corrected).
     * A manually adjusted attempt keeps its adjusted score; only autoScore moves.
     */
    async rescore(attemptId: string) {
        const prisma = this.app.prisma;
        const attempt = await prisma.attempt.findUnique({
            where: { id: attemptId },
            select: {
                submittedAt: true,
                layout: true,
                exam: { select: { marksPerQuestion: true } },
                answers: { select: { questionId: true, optionId: true } },
                _count: { select: { adjustments: true } },
            },
        });
        if (!attempt || !attempt.submittedAt) return;

        const layout = attempt.layout as Layout;
        const questions = await prisma.question.findMany({
            where: { id: { in: layout.map((l) => l.questionId) } },
            select: { id: true, correctOptionId: true },
        });
        const key = new Map(questions.map((q) => [q.id, q.correctOptionId]));
        const correct = attempt.answers.filter((a) => a.optionId !== null && key.get(a.questionId) === a.optionId).length;
        const autoScore = correct * attempt.exam.marksPerQuestion;

        await prisma.attempt.update({
            where: { id: attemptId },
            data: attempt._count.adjustments > 0 ? { autoScore } : { autoScore, score: autoScore },
        });
    }
}
