import type { FastifyInstance } from "fastify";
import type { Prisma } from "../../generated/prisma/client.js";

export const questionSelect = {
    id: true,
    subjectId: true,
    classId: true,
    createdById: true,
    text: true,
    options: true,
    correctOptionId: true,
    createdAt: true,
    subject: { select: { name: true } },
    class: { select: { name: true } },
} satisfies Prisma.QuestionSelect;

export type QuestionRow = Prisma.QuestionGetPayload<{ select: typeof questionSelect }>;

export class QuestionsRepository {
    constructor(private readonly app: FastifyInstance) {}

    async findAll(q: {
        createdById?: string;
        subjectId?: string;
        classId?: string;
        search?: string;
        page: number;
        pageSize: number;
    }) {
        const where: Prisma.QuestionWhereInput = {
            createdById: q.createdById,
            subjectId: q.subjectId,
            classId: q.classId,
            text: q.search ? { contains: q.search, mode: "insensitive" } : undefined,
        };
        const [items, total] = await this.app.prisma.$transaction([
            this.app.prisma.question.findMany({
                where,
                select: questionSelect,
                orderBy: [{ createdAt: "desc" }, { id: "asc" }],
                skip: (q.page - 1) * q.pageSize,
                take: q.pageSize,
            }),
            this.app.prisma.question.count({ where }),
        ]);
        return { items, total };
    }

    async findById(id: string) {
        return this.app.prisma.question.findUnique({ where: { id }, select: questionSelect });
    }

    async lockedIds(questionIds: string[]): Promise<Set<string>> {
        if (questionIds.length === 0) return new Set();
        const rows = await this.app.prisma.examQuestion.findMany({
            where: { questionId: { in: questionIds }, exam: { attempts: { some: {} } } },
            select: { questionId: true },
            distinct: ["questionId"],
        });
        return new Set(rows.map((r) => r.questionId));
    }

    async inUse(id: string) {
        return (await this.app.prisma.examQuestion.count({ where: { questionId: id } })) > 0;
    }

    async assignment(classId: string, subjectId: string) {
        return this.app.prisma.classSubject.findUnique({
            where: { classId_subjectId: { classId, subjectId } },
            select: { teacherId: true },
        });
    }

    async create(data: {
        subjectId: string;
        classId: string;
        createdById: string;
        text: string;
        options: { id: string; text: string }[];
        correctOptionId: string;
    }) {
        return this.app.prisma.question.create({ data, select: questionSelect });
    }

    async createMany(
        rows: {
            subjectId: string;
            classId: string;
            createdById: string;
            text: string;
            options: { id: string; text: string }[];
            correctOptionId: string;
        }[],
    ) {
        const result = await this.app.prisma.question.createMany({ data: rows });
        return result.count;
    }

    async update(id: string, data: Prisma.QuestionUncheckedUpdateInput) {
        return this.app.prisma.question.update({ where: { id }, data, select: questionSelect });
    }

    async remove(id: string) {
        await this.app.prisma.question.delete({ where: { id } });
    }
}
