import type { FastifyRequest } from "fastify";
import type { UserRole } from "../modules/auth/auth.types.js";
import { AppError } from "../errors/app-error.js";

export function authorizeRole(allowedRoles: UserRole[]) {
    return async (request: FastifyRequest) => {
        const user = request.user;

        if (!user || user.tokenType !== "ACCESS") {
            throw new AppError(401, "Please sign in", "UNAUTHENTICATED");
        }
        if (!allowedRoles.includes(user.role)) {
            throw new AppError(403, "You are not allowed to do that", "FORBIDDEN");
        }
    };
}

/** For handlers: the signed-in user id (User.id) from an access token. */
export function currentUser(request: FastifyRequest): { id: string; role: UserRole } {
    const user = request.user;
    if (user.tokenType !== "ACCESS") throw new AppError(401, "Please sign in", "UNAUTHENTICATED");
    return { id: user.sub, role: user.role };
}
