import argon2 from "argon2";
import type { StudentRepository, StudentRow } from "./students.repository.js";
import type { AuthRepository } from "../auth/auth.repository.js";
import { AppError, validationError } from "../../errors/app-error.js";
import { isPrismaError } from "../../utils/prisma-errors.js";
import { normalizeSurname } from "../../utils/passwords.js";
import { pageOf } from "../../utils/pagination.js";
import {
    createStudentSchema,
    type CreateStudentInput,
    type StudentListFilter,
    type UpdateStudentInput,
} from "./students.schema.js";

export function toStudentDto(s: StudentRow) {
    return {
        id: s.id,
        name: `${s.firstName} ${s.surname}`,
        surname: s.surname,
        firstName: s.firstName,
        admissionNo: s.admissionNumber,
        gender: s.gender,
        email: s.user.email,
        classId: s.classId,
        className: s.class.name,
        parentName: s.parentName,
        parentPhone: s.parentPhone,
        status: s.user.isActive ? "active" : "inactive",
    };
}

export class StudentService {
    constructor(
        private readonly studentRepository: StudentRepository,
        private readonly authRepository: AuthRepository,
    ) {}

    async list(user: { id: string; role: "ADMIN" | "TEACHER" | "STUDENT" }, filter: StudentListFilter) {
        // A teacher only sees students in classes they teach.
        const classIds = user.role === "TEACHER" ? await this.studentRepository.teacherClassIds(user.id) : undefined;

        const { items, total } = await this.studentRepository.findAll({ ...filter, classIds });
        return pageOf(items.map(toStudentDto), total, filter.page, filter.pageSize);
    }

    async getById(id: string) {
        const student = await this.studentRepository.findById(id);
        if (!student) throw new AppError(404, "Student not found", "NOT_FOUND");
        return toStudentDto(student);
    }

    async create(input: CreateStudentInput) {
        if (!(await this.studentRepository.classExists(input.classId))) {
            throw validationError("classId", "Class not found");
        }

        // The password starts as the (normalised) surname.
        const passwordHash = await argon2.hash(normalizeSurname(input.surname));
        const year = new Date().getFullYear();

        // Admission numbers are generated; retry if two requests race for the same one.
        for (let attempt = 0; attempt < 5; attempt++) {
            const admissionNumber = await this.studentRepository.nextAdmissionNumber(year, attempt);
            try {
                const created = await this.studentRepository.create({ ...input, passwordHash }, admissionNumber);
                return toStudentDto(created);
            } catch (error) {
                if (isPrismaError(error, "P2002")) {
                    const target = String(error.meta?.target ?? "");
                    if (target.includes("email")) throw validationError("email", "Email is already in use");
                    continue; // admission number collision: try the next one
                }
                if (isPrismaError(error, "P2003") || isPrismaError(error, "P2025")) {
                    throw validationError("classId", "Class not found");
                }
                throw error;
            }
        }
        throw new AppError(500, "Could not generate an admission number, please retry", "INTERNAL_ERROR");
    }

    async bulkCreate(rows: Record<string, unknown>[]) {
        let created = 0;
        const errors: { row: number; message: string }[] = [];

        for (const [index, raw] of rows.entries()) {
            const row = index + 1;
            const parsed = createStudentSchema.safeParse(raw);
            if (!parsed.success) {
                const issue = parsed.error.issues[0];
                errors.push({ row, message: `${issue.path.join(".") || "row"}: ${issue.message}` });
                continue;
            }
            try {
                await this.create(parsed.data);
                created++;
            } catch (error) {
                errors.push({ row, message: error instanceof AppError ? error.message : "Could not save this row" });
            }
        }
        return { created, errors };
    }

    async update(id: string, input: UpdateStudentInput) {
        const existing = await this.studentRepository.findById(id);
        if (!existing) throw new AppError(404, "Student not found", "NOT_FOUND");

        if (input.classId && !(await this.studentRepository.classExists(input.classId))) {
            throw validationError("classId", "Class not found");
        }

        const { status, ...rest } = input;

        // Still on the surname password? Keep it matching the new surname.
        const passwordHash =
            input.surname && existing.user.passwordIsSurname
                ? await argon2.hash(normalizeSurname(input.surname))
                : undefined;

        try {
            const updated = await this.studentRepository.update(id, {
                ...rest,
                isActive: status === undefined ? undefined : status === "active",
                passwordHash,
            });
            return toStudentDto(updated);
        } catch (error) {
            if (isPrismaError(error, "P2002")) throw validationError("email", "Email is already in use");
            if (isPrismaError(error, "P2025")) throw new AppError(404, "Student not found", "NOT_FOUND");
            throw error;
        }
    }

    async resetPassword(id: string) {
        const student = await this.studentRepository.findById(id);
        if (!student) throw new AppError(404, "Student not found", "NOT_FOUND");

        const hash = await argon2.hash(normalizeSurname(student.surname));
        const updated = await this.studentRepository.setSurnamePassword(id, hash);
        await this.authRepository.clearLoginAttempts([updated.admissionNumber, updated.user.email]);
    }

    async remove(id: string) {
        const student = await this.studentRepository.findById(id);
        if (!student) throw new AppError(404, "Student not found", "NOT_FOUND");

        if ((await this.studentRepository.attemptCount(id)) > 0) {
            throw new AppError(
                409,
                "This student has exam records. Mark them inactive instead",
                "STUDENT_HAS_RECORDS",
            );
        }
        await this.studentRepository.remove(id, student.userId);
    }
}
