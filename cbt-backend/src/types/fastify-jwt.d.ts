import "@fastify/jwt";
import type {
    AccessTokenPayload,
    PasswordChangeToken,
    JwtPayload,
} from "../modules/auth/auth.types.js";

declare module "@fastify/jwt" {
    interface FastifyJWT {
        payload: AccessTokenPayload | PasswordChangeToken;
        user: JwtPayload;
    }
}