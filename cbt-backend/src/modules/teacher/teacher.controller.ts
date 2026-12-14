import type { FastifyRequest, FastifyReply } from "fastify";
import type { TeacherService } from "./teacher.service.js";
import type {
    CreateTeacherInput,
    ReplaceTeacherAssignmentsInput,
    TeacherListQuery,
    UpdateTeacherInput,
} from "./teacher.schema.js";
import { currentUser } from "../../middleware/authorize-role.js";

type IdParams = { Params: { id: string } };

export class TeacherController {
    constructor(private readonly teacherService: TeacherService) {}

    list = async (request: FastifyRequest<{ Querystring: TeacherListQuery }>, reply: FastifyReply) =>
        reply.status(200).send(await this.teacherService.list(request.query));

    getById = async (request: FastifyRequest<IdParams>, reply: FastifyReply) =>
        reply.status(200).send(await this.teacherService.getById(request.params.id));

    create = async (request: FastifyRequest<{ Body: CreateTeacherInput }>, reply: FastifyReply) =>
        reply.status(201).send(await this.teacherService.create(request.body));

    update = async (request: FastifyRequest<IdParams & { Body: UpdateTeacherInput }>, reply: FastifyReply) =>
        reply.status(200).send(await this.teacherService.update(request.params.id, request.body));

    resetPassword = async (request: FastifyRequest<IdParams>, reply: FastifyReply) =>
        reply.status(200).send(await this.teacherService.resetPassword(request.params.id));

    replaceAssignments = async (
        request: FastifyRequest<IdParams & { Body: ReplaceTeacherAssignmentsInput }>,
        reply: FastifyReply,
    ) => reply.status(200).send(await this.teacherService.replaceAssignments(request.params.id, request.body));

    remove = async (request: FastifyRequest<IdParams>, reply: FastifyReply) => {
        await this.teacherService.remove(request.params.id);
        return reply.status(204).send();
    };

    myAssignments = async (request: FastifyRequest, reply: FastifyReply) =>
        reply.status(200).send(await this.teacherService.myAssignments(currentUser(request).id));
}
