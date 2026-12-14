import type { FastifyInstance } from "fastify";
import type { Prisma } from "../../generated/prisma/client.js";
import type { CreateStudentData, StudentQuery, UpdateStudentData } from "./students.types.js";

const studentSelect = {
    id: true,
    userId: true,
    admissionNumber: true,
    surname: true,
    firstName: true,
    gender: true,
    parentName: true,
    parentPhone: true,
    classId: true,
    class: { select: { id: true, name: true } },
    user: { select: { email: true, isActive: true, passwordIsSurname: true } },
    createdAt: true,
} satisfies Prisma.StudentSelect;

export type StudentRow = Prisma.StudentGetPayload<{ select: typeof studentSelect }>;

export class StudentRepository {
    constructor(private readonly app: FastifyInstance) {}

    async findAll(q: StudentQuery) {
        let classFilter: Prisma.StudentWhereInput["classId"];
        if (q.classIds) {
            classFilter = { in: q.classId ? q.classIds.filter((c) => c === q.classId) : q.classIds };
        } else {
            classFilter = q.classId;
        }

        const where: Prisma.StudentWhereInput = {
            classId: classFilter,
            user: q.status ? { isActive: q.status === "active" } : undefined,
            OR: q.search
                ? [
                      { surname: { contains: q.search, mode: "insensitive" } },
                      { firstName: { contains: q.search, mode: "insensitive" } },
                      { admissionNumber: { contains: q.search, mode: "insensitive" } },
                  ]
                : undefined,
        };

        const [items, total] = await this.app.prisma.$transaction([
            this.app.prisma.student.findMany({
                where,
                select: studentSelect,
                orderBy: [{ surname: "asc" }, { firstName: "asc" }, { id: "asc" }],
                skip: (q.page - 1) * q.pageSize,
                take: q.pageSize,
            }),
            this.app.prisma.student.count({ where }),
        ]);
        return { items, total };
    }

    async findById(id: string) {
        return this.app.prisma.student.findUnique({ where: { id }, select: studentSelect });
    }

    async classExists(classId: string) {
        return (await this.app.prisma.class.count({ where: { id: classId } })) > 0;
    }

    async teacherClassIds(userId: string): Promise<string[]> {
        const rows = await this.app.prisma.classSubject.findMany({
            where: { teacher: { userId } },
            select: { classId: true },
            distinct: ["classId"],
        });
        return rows.map((r) => r.classId);
    }

    /** Next free admission number for the year, e.g. 20260001. */
    async nextAdmissionNumber(year: number, skip = 0): Promise<string> {
        const prefix = String(year);
        const last = await this.app.prisma.student.findFirst({
            where: { admissionNumber: { startsWith: prefix } },
            orderBy: { admissionNumber: "desc" },
            select: { admissionNumber: true },
        });
        const lastSeq = last ? Number(last.admissionNumber.slice(prefix.length)) || 0 : 0;
        return `${prefix}${String(lastSeq + 1 + skip).padStart(4, "0")}`;
    }

    async create(data: CreateStudentData, admissionNumber: string) {
        return this.app.prisma.student.create({
            data: {
                admissionNumber,
                surname: data.surname,
                firstName: data.firstName,
                gender: data.gender,
                parentName: data.parentName,
                parentPhone: data.parentPhone,
                class: { connect: { id: data.classId } },
                user: {
                    create: {
                        email: data.email,
                        passwordHash: data.passwordHash,
                        role: "STUDENT",
                        passwordIsSurname: true,
                        mustChangePassword: false,
                    },
                },
            },
            select: studentSelect,
        });
    }

    async update(id: string, data: UpdateStudentData) {
        const { isActive, email, passwordHash, ...profile } = data;
        const userData: Prisma.UserUpdateWithoutStudentInput = {};
        if (isActive !== undefined) userData.isActive = isActive;
        if (email !== undefined) userData.email = email;
        if (passwordHash !== undefined) userData.passwordHash = passwordHash;

        return this.app.prisma.student.update({
            where: { id },
            data: {
                surname: profile.surname,
                firstName: profile.firstName,
                gender: profile.gender,
                class: profile.classId ? { connect: { id: profile.classId } } : undefined, 
                parentName: profile.parentName,
                parentPhone: profile.parentPhone,
                user: Object.keys(userData).length ? { update: userData } : undefined,
            },
            select: studentSelect,
        });
    }

    async setSurnamePassword(id: string, passwordHash: string) {
        return this.app.prisma.student.update({
            where: { id },
            data: { user: { update: { passwordHash, passwordIsSurname: true, mustChangePassword: false } } },
            select: { admissionNumber: true, user: { select: { email: true } } },
        });
    }

    async attemptCount(studentId: string) {
        return this.app.prisma.attempt.count({ where: { studentId } });
    }

    async remove(id: string, userId: string) {
        await this.app.prisma.$transaction([
            this.app.prisma.student.delete({ where: { id } }),
            this.app.prisma.revokedToken.deleteMany({ where: { userId } }),
            this.app.prisma.user.delete({ where: { id: userId } }),
        ]);
    }
}
