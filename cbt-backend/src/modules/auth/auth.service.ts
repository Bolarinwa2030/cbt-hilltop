import argon2 from "argon2";
import type { AuthRepository } from "./auth.repository.js";
import type { JwtService } from "../../services/jwt.service.js";
import type { SettingsRepository } from "../settings/settings.repository.js";
import type { ChangePassword } from "./auth.schema.js";
import type { AuthUser } from "./auth.types.js";
import { AppError, validationError } from "../../errors/app-error.js";
import { normalizeSurname } from "../../utils/passwords.js";

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MS = 5 * 60 * 1000;

// Verified against when the identifier is unknown, so "no such account" costs
// the same time as "wrong password" (no account enumeration by timing).
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= argon2.hash("not-a-real-password"));

export interface UserDto {
    id: string;
    name: string;
    email: string | null;
    role: AuthUser["role"];
    admissionNo?: string;
    mustChangePassword: boolean;
}

export type LoginResult = {
    requiresPasswordChange: boolean;
    token: string;
    user: UserDto;
};

export class AuthService {
    constructor(
        private readonly authRepository: AuthRepository,
        private readonly jwtService: JwtService,
        private readonly settingsRepository: SettingsRepository,
    ) {}

    private async verifyPassword(user: AuthUser, plain: string): Promise<boolean> {
        // A student still on their surname: the stored hash is of the normalised surname.
        const candidate = user.student && user.passwordIsSurname ? normalizeSurname(plain) : plain;
        return argon2.verify(user.passwordHash, candidate);
    }

    private async toDto(user: AuthUser): Promise<UserDto> {
        const settings = await this.settingsRepository.get();
        const mustChangePassword =
            user.mustChangePassword ||
            (user.role === "STUDENT" && user.passwordIsSurname && settings.requireStudentPasswordChange);

        const name = user.student
            ? `${user.student.firstName} ${user.student.surname}`
            : user.teacher?.fullName ?? user.displayName ?? user.email ?? "Administrator";

        return {
            id: user.id,
            name,
            email: user.email,
            role: user.role,
            ...(user.student ? { admissionNo: user.student.admissionNumber } : {}),
            mustChangePassword,
        };
    }

    async login(identifier: string, password: string): Promise<LoginResult> {
        const key = identifier.trim().toLowerCase();
        const now = new Date();

        const attempt = await this.authRepository.getLoginAttempt(key);
        if (attempt?.lockedUntil && attempt.lockedUntil > now) {
            throw new AppError(
                429,
                "Too many wrong attempts. Please try again in a few minutes",
                "ACCOUNT_LOCKED",
            );
        }

        const user = await this.authRepository.findUserByIdentifier(key);

        let ok = false;
        if (user) {
            ok = await this.verifyPassword(user, password);
        } else {
            await argon2.verify(await getDummyHash(), password);
        }

        if (!ok || !user) {
            // A lock that has expired starts counting from zero again.
            const previous = attempt?.lockedUntil && attempt.lockedUntil <= now ? 0 : (attempt?.failedCount ?? 0);
            const failedCount = previous + 1;
            await this.authRepository.saveLoginFailure(
                key,
                failedCount,
                failedCount >= MAX_FAILED_ATTEMPTS ? new Date(now.getTime() + LOCK_MS) : null,
            );
            throw new AppError(401, "Incorrect login details", "INVALID_CREDENTIALS");
        }

        await this.authRepository.clearLoginAttempts([key, user.email, user.student?.admissionNumber]);

        if (!user.isActive) {
            throw new AppError(403, "This account is inactive. Please contact the school", "ACCOUNT_INACTIVE");
        }

        const dto = await this.toDto(user);

        if (dto.mustChangePassword) {
            return {
                requiresPasswordChange: true,
                token: this.jwtService.signPasswordChangeToken({ id: user.id }),
                user: dto,
            };
        }

        return {
            requiresPasswordChange: false,
            token: this.jwtService.signAccessToken({ id: user.id, role: user.role }),
            user: dto,
        };
    }

    async getCurrentUser(userId: string): Promise<UserDto | null> {
        const user = await this.authRepository.findUserById(userId);
        if (!user || !user.isActive) return null;
        return this.toDto(user);
    }

    async changePassword(userId: string, data: ChangePassword) {
        const { currentPassword, newPassword } = data;
        const user = await this.authRepository.findUserById(userId);

        if (!user) throw new AppError(401, "Please sign in", "UNAUTHENTICATED");
        if (!user.isActive) {
            throw new AppError(403, "This account is inactive. Please contact the school", "ACCOUNT_INACTIVE");
        }

        // 422, not 401: the app signs people out on any 401.
        if (!(await this.verifyPassword(user, currentPassword))) {
            throw validationError("currentPassword", "Current password is incorrect");
        }

        if (user.student && normalizeSurname(newPassword) === normalizeSurname(user.student.surname)) {
            throw validationError("newPassword", "Your password cannot be your surname");
        }

        await this.authRepository.updateUserPassword(userId, await argon2.hash(newPassword));

        const updated = await this.authRepository.findUserById(userId);
        const dto = await this.toDto(updated!);

        return {
            user: { ...dto, mustChangePassword: false },
            token: this.jwtService.signAccessToken({ id: user.id, role: user.role }),
        };
    }

    async logOut(userId: string, jti: string, expiresAt: Date) {
        const revoked = await this.authRepository.findRevokedTokenByJti(jti);
        if (revoked) return;
        await this.authRepository.createRevokedToken(jti, userId, expiresAt);
    }
}
