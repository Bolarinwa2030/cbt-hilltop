import argon2 from "argon2";
import type { TeacherRepository, TeacherRow } from "./teacher.repository.js";
import type { AuthRepository } from "../auth/auth.repository.js";
import { AppError, validationError } from "../../errors/app-error.js";
import { isPrismaError } from "../../utils/prisma-errors.js";
import { generateTemporaryPassword } from "../../utils/passwords.js";
import { pageOf } from "../../utils/pagination.js";
import type {
    CreateTeacherInput,
    ReplaceTeacherAssignmentsInput,
    TeacherListQuery,
    UpdateTeacherInput,
} from "./teacher.schema.js";

// Never includes a password or hash.
export function toTeacherDto(t: TeacherRow) {
    return {
        id: t.id,
        name: t.fullName,
        email: t.user.email,
        status: t.user.isActive ? "active" : "inactive",
        assignments: t.classSubjects,
    };
}

export class TeacherService {
    constructor(
        private readonly teacherRepository: TeacherRepository,
        private readonly authRepository: AuthRepository,
    ) {}

    async list(query: TeacherListQuery) {
        const { items, total } = await this.teacherRepository.findAll(query);
        return pageOf(items.map(toTeacherDto), total, query.page, query.pageSize);
    }

    async getById(id: string) {
        const teacher = await this.teacherRepository.findById(id);
        if (!teacher) throw new AppError(404, "Teacher not found", "NOT_FOUND");
        return toTeacherDto(teacher);
    }

    async create(input: CreateTeacherInput) {
        // Shown once in this response; never stored in plain text or logged.
        const temporaryPassword = generateTemporaryPassword();
        const passwordHash = await argon2.hash(temporaryPassword);
        try {
            const teacher = await this.teacherRepository.create({
                fullName: input.name,
                email: input.email,
                passwordHash,
            });
            return { ...toTeacherDto(teacher), temporaryPassword };
        } catch (error) {
            if (isPrismaError(error, "P2002")) throw validationError("email", "Email is already in use");
            throw error;
        }
    }

    async update(id: string, input: UpdateTeacherInput) {
        try {
            const teacher = await this.teacherRepository.update(id, {
                fullName: input.name,
                email: input.email,
                isActive: input.status === undefined ? undefined : input.status === "active",
            });
            return toTeacherDto(teacher);
        } catch (error) {
            if (isPrismaError(error, "P2002")) throw validationError("email", "Email is already in use");
            if (isPrismaError(error, "P2025")) throw new AppError(404, "Teacher not found", "NOT_FOUND");
            throw error;
        }
    }

    async resetPassword(id: string) {
        const teacher = await this.teacherRepository.findById(id);
        if (!teacher) throw new AppError(404, "Teacher not found", "NOT_FOUND");

        const temporaryPassword = generateTemporaryPassword();
        const user = await this.teacherRepository.setTemporaryPassword(
            teacher.userId,
            await argon2.hash(temporaryPassword),
        );
        await this.authRepository.clearLoginAttempts([user.email]);
        return { temporaryPassword };
    }

    async replaceAssignments(id: string, input: ReplaceTeacherAssignmentsInput) {
        const teacher = await this.teacherRepository.findById(id);
        if (!teacher) throw new AppError(404, "Teacher not found", "NOT_FOUND");

        const unique = [...new Map(input.assignments.map((a) => [`${a.classId}:${a.subjectId}`, a])).values()];

        try {
            await this.teacherRepository.replaceAssignments(id, unique);
        } catch (error) {
            if (isPrismaError(error, "P2002")) {
                throw new AppError(
                    409,
                    "One of those class and subject pairs is already assigned to another teacher",
                    "ASSIGNMENT_TAKEN",
                );
            }
            if (isPrismaError(error, "P2003") || isPrismaError(error, "P2025")) {
                throw validationError("assignments", "Class or subject not found");
            }
            throw error;
        }
        return { id, assignments: unique };
    }

    async myAssignments(userId: string) {
        return this.teacherRepository.assignmentsFor(userId);
    }

    async remove(id: string) {
        const teacher = await this.teacherRepository.findById(id);
        if (!teacher) throw new AppError(404, "Teacher not found", "NOT_FOUND");

        const { exams, questions } = await this.teacherRepository.counts(id);
        if (exams > 0) {
            throw new AppError(409, "This teacher owns exams. Mark them inactive instead", "TEACHER_HAS_EXAMS");
        }
        if (questions > 0) {
            throw new AppError(409, "This teacher owns questions. Mark them inactive instead", "TEACHER_HAS_QUESTIONS");
        }
        await this.teacherRepository.remove(id, teacher.userId);
    }
}
