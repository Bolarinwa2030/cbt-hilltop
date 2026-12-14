import type { FastifyRequest } from "fastify";
import { JwtService } from "../services/jwt.service.js";
import { AuthRepository } from "../modules/auth/auth.repository.js";
import { AppError } from "../errors/app-error.js";

function bearer(request: FastifyRequest): string {
    const header = request.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
        throw new AppError(401, "Please sign in", "UNAUTHENTICATED");
    }
    const token = header.slice(7).trim();
    if (!token) throw new AppError(401, "Please sign in", "UNAUTHENTICATED");
    return token;
}

/** Normal sessions: access tokens only (users who must change password cannot pass). */
export default async function authenticate(request: FastifyRequest) {
    const token = bearer(request);
    const jwtService = new JwtService(request.server);

    let payload;
    try {
        payload = jwtService.verifyAccessToken(token);
    } catch {
        throw new AppError(401, "Your session has expired. Please sign in again", "UNAUTHENTICATED");
    }

    const revoked = await new AuthRepository(request.server).findRevokedTokenByJti(payload.jti);
    if (revoked) throw new AppError(401, "Your session has ended. Please sign in again", "UNAUTHENTICATED");

    request.user = payload;
}

/** /auth/me and /auth/change-password: access token OR password-change token. */
export async function authenticateAny(request: FastifyRequest) {
    const token = bearer(request);
    const jwtService = new JwtService(request.server);

    try {
        request.user = jwtService.verifyAccessToken(token);
    } catch {
        try {
            request.user = jwtService.verifyPasswordChangeToken(token);
            return;
        } catch {
            throw new AppError(401, "Your session has expired. Please sign in again", "UNAUTHENTICATED");
        }
    }

    const payload = request.user;
    if (payload.tokenType === "ACCESS") {
        const revoked = await new AuthRepository(request.server).findRevokedTokenByJti(payload.jti);
        if (revoked) throw new AppError(401, "Your session has ended. Please sign in again", "UNAUTHENTICATED");
    }
}
