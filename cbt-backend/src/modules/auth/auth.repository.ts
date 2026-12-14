import type { FastifyInstance } from "fastify";
import type { Prisma } from "../../generated/prisma/client.js";
import type { AuthUser } from "./auth.types.js";

export const authUserSelect = {
    id: true,
    email: true,
    displayName: true,
    passwordHash: true,
    passwordIsSurname: true,
    role: true,
    isActive: true,
    mustChangePassword: true,
    student: { select: { admissionNumber: true, surname: true, firstName: true } },
    teacher: { select: { fullName: true } },
} satisfies Prisma.UserSelect;

export class AuthRepository {
    constructor(private readonly app: FastifyInstance) {}

    /** `identifier` must already be trimmed + lower-cased. Matching is case-insensitive. */
    async findUserByIdentifier(identifier: string): Promise<AuthUser | null> {
        if (identifier.includes("@")) {
            // emails are stored lower-case
            return this.app.prisma.user.findUnique({
                where: { email: identifier },
                select: authUserSelect,
            });
        }

        const student = await this.app.prisma.student.findFirst({
            where: { admissionNumber: { equals: identifier, mode: "insensitive" } },
            select: { user: { select: authUserSelect } },
        });
        return student?.user ?? null;
    }

    async findUserById(userId: string): Promise<AuthUser | null> {
        return this.app.prisma.user.findUnique({
            where: { id: userId },
            select: authUserSelect,
        });
    }

    async updateUserPassword(userId: string, passwordHash: string) {
        return this.app.prisma.user.update({
            where: { id: userId },
            data: { passwordHash, mustChangePassword: false, passwordIsSurname: false },
            select: { id: true },
        });
    }

    // ---- login lockout ----

    async getLoginAttempt(identifier: string) {
        return this.app.prisma.loginAttempt.findUnique({ where: { identifier } });
    }

    async saveLoginFailure(identifier: string, failedCount: number, lockedUntil: Date | null) {
        return this.app.prisma.loginAttempt.upsert({
            where: { identifier },
            update: { failedCount, lockedUntil },
            create: { identifier, failedCount, lockedUntil },
        });
    }

    async clearLoginAttempts(identifiers: (string | null | undefined)[]) {
        const ids = identifiers.filter((i): i is string => !!i).map((i) => i.toLowerCase());
        if (ids.length === 0) return;
        await this.app.prisma.loginAttempt.deleteMany({ where: { identifier: { in: ids } } });
    }

    // ---- revoked tokens ----

    async createRevokedToken(jti: string, userId: string, expiresAt: Date) {
        return this.app.prisma.revokedToken.create({
            data: { userId, jti, expiresAt },
            select: { id: true },
        });
    }

    async findRevokedTokenByJti(jti: string) {
        return this.app.prisma.revokedToken.findUnique({
            where: { jti },
            select: { jti: true, revokedAt: true },
        });
    }
}
