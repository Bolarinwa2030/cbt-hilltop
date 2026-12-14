import type { FastifyRequest } from "fastify";
import { authenticateAny } from "./authenticate.js";

// Kept for backwards compatibility: change-password now accepts both token types.
export default async function authenticatePasswordChange(request: FastifyRequest) {
    return authenticateAny(request);
}
