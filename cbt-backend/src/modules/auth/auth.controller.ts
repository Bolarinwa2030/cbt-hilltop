import type { FastifyRequest, FastifyReply } from "fastify";
import type { LoginInput, ChangePassword } from "./auth.schema.js";
import { AuthService } from "./auth.service.js";
import { AppError } from "../../errors/app-error.js";

export class AuthController {
    constructor(private readonly authService: AuthService) {}

    login = async (request: FastifyRequest<{ Body: LoginInput }>, reply: FastifyReply) => {
        const { identifier, password } = request.body;
        const result = await this.authService.login(identifier, password);
        return reply.status(200).send(result);
    };

    me = async (request: FastifyRequest, reply: FastifyReply) => {
        const user = await this.authService.getCurrentUser(request.user.sub);
        if (!user) throw new AppError(401, "Please sign in", "UNAUTHENTICATED");
        return reply.status(200).send({ user });
    };

    changePassword = async (request: FastifyRequest<{ Body: ChangePassword }>, reply: FastifyReply) => {
        const result = await this.authService.changePassword(request.user.sub, request.body);
        return reply.status(200).send(result);
    };

    logOut = async (request: FastifyRequest, reply: FastifyReply) => {
        const user = request.user;
        // A password-change token has no jti and expires in 5 minutes; nothing to revoke.
        if (user.tokenType === "ACCESS") {
            await this.authService.logOut(user.sub, user.jti, new Date(user.exp * 1000));
        }
        return reply.status(204).send();
    };
}
