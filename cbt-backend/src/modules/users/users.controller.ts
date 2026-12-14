import type { FastifyRequest, FastifyReply } from "fastify";
import type { UserService } from "./users.service.js";
import { AppError } from "../../errors/app-error.js";


export class UserController {
    constructor(private readonly userService: UserService) {}

users = async (request: FastifyRequest, reply:FastifyReply) => {

        const user = await this.userService.userAll();
        return reply.status(200).send(user)
        
    }

// Fastify provides request.params for route request 
// Declare the Params: { id: string } telling Fastify that the params is string
usersId = async (
    request: FastifyRequest<{Params: {id: string}}>, 
    reply:FastifyReply
) => {

    const user = await this.userService.findUser(request.params.id);
    return reply.status(200).send(user)
}
}