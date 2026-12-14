import type { FastifyInstance } from "fastify";
import type { Prisma } from "../../generated/prisma/client.js";

const teacherSelect = {
    id: true,
    userId: true,
    fullName: true,
    user: { select: { email: true, isActive: true } },
    classSubjects: { select: { classId: true, subjectId: true }, orderBy: { createdAt: "asc" } },
} satisfies Prisma.TeacherSelect;

export type TeacherRow = Prisma.TeacherGetPayload<{ select: typeof teacherSelect }>;

export class TeacherRepository {
    constructor(private readonly app: FastifyInstance) {}

    async findAll(q: { search?: string; status?: "active" | "inactive"; page: number; pageSize: number }) {
        const where: Prisma.TeacherWhereInput = {
            user: q.status ? { isActive: q.status === "active" } : undefined,
            OR: q.search
                ? [
                      { fullName: { contains: q.search, mode: "insensitive" } },
                      { user: { email: { contains: q.search, mode: "insensitive" } } },
                  ]
                : undefined,
        };
        const [items, total] = await this.app.prisma.$transaction([
            this.app.prisma.teacher.findMany({
                where,
                select: teacherSelect,
                orderBy: [{ fullName: "asc" }, { id: "asc" }],
                skip: (q.page - 1) * q.pageSize,
                take: q.pageSize,
            }),
            this.app.prisma.teacher.count({ where }),
        ]);
        return { items, total };
    }

    async findById(id: string) {
        return this.app.prisma.teacher.findUnique({ where: { id }, select: teacherSelect });
    }

    /** Teacher.id for a signed-in User.id (tokens carry the user id). */
    async findTeacherByUserId(userId: string) {
        return this.app.prisma.teacher.findUnique({ where: { userId }, select: { id: true } });
    }

    async create(data: { fullName: string; email: string; passwordHash: string }) {
        return this.app.prisma.teacher.create({
            data: {
                fullName: data.fullName,
                user: {
                    create: {
                        email: data.email,
                        passwordHash: data.passwordHash,
                        role: "TEACHER",
                        mustChangePassword: true,
                    },
                },
            },
            select: teacherSelect,
        });
    }

    async update(id: string, data: { fullName?: string; email?: string; isActive?: boolean }) {
        const userData: Prisma.UserUpdateWithoutTeacherInput = {};
        if (data.email !== undefined) userData.email = data.email;
        if (data.isActive !== undefined) userData.isActive = data.isActive;

        return this.app.prisma.teacher.update({
            where: { id },
            data: {
                fullName: data.fullName,
                user: Object.keys(userData).length ? { update: userData } : undefined,
            },
            select: teacherSelect,
        });
    }

    async setTemporaryPassword(userId: string, passwordHash: string) {
        return this.app.prisma.user.update({
            where: { id: userId },
            data: { passwordHash, mustChangePassword: true, passwordIsSurname: false },
            select: { email: true },
        });
    }

    async replaceAssignments(teacherId: string, pairs: { classId: string; subjectId: string }[]) {
        await this.app.prisma.$transaction([
            this.app.prisma.classSubject.deleteMany({ where: { teacherId } }),
            this.app.prisma.classSubject.createMany({
                data: pairs.map((p) => ({ ...p, teacherId })),
            }),
        ]);
    }

    async assignmentsFor(userId: string) {
        return this.app.prisma.classSubject.findMany({
            where: { teacher: { userId } },
            select: { classId: true, subjectId: true },
            orderBy: { createdAt: "asc" },
        });
    }

    async counts(teacherId: string) {
        const [exams, questions] = await Promise.all([
            this.app.prisma.exam.count({ where: { createdById: teacherId } }),
            this.app.prisma.question.count({ where: { createdById: teacherId } }),
        ]);
        return { exams, questions };
    }

    async remove(teacherId: string, userId: string) {
        await this.app.prisma.$transaction([
            this.app.prisma.classSubject.deleteMany({ where: { teacherId } }),
            this.app.prisma.teacher.delete({ where: { id: teacherId } }),
            this.app.prisma.revokedToken.deleteMany({ where: { userId } }),
            this.app.prisma.user.delete({ where: { id: userId } }),
        ]);
    }
}
