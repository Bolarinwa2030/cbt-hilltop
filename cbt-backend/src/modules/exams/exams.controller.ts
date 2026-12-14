import type { FastifyRequest, FastifyReply } from "fastify";
import type { ExamsService } from "./exams.service.js";
import type { CreateExamInput, UpdateExamInput, ListExamsFilter, RejectExamInput } from "./exams.schema.js";
import { currentUser } from "../../middleware/authorize-role.js";

type IdParams = { Params: { id: string } };

export class ExamController {
    constructor(private readonly examsService: ExamsService) {}

    list = async (request: FastifyRequest<{ Querystring: ListExamsFilter }>, reply: FastifyReply) =>
        reply.status(200).send(await this.examsService.listExams(currentUser(request), request.query));

    get = async (request: FastifyRequest<IdParams>, reply: FastifyReply) =>
        reply.status(200).send(await this.examsService.getExam(currentUser(request), request.params.id));

    preview = async (request: FastifyRequest<IdParams>, reply: FastifyReply) =>
        reply.status(200).send(await this.examsService.preview(currentUser(request), request.params.id));

    create = async (request: FastifyRequest<{ Body: CreateExamInput }>, reply: FastifyReply) =>
        reply.status(201).send(await this.examsService.create(currentUser(request), request.body));

    update = async (request: FastifyRequest<IdParams & { Body: UpdateExamInput }>, reply: FastifyReply) =>
        reply.status(200).send(await this.examsService.update(currentUser(request), request.params.id, request.body));

    remove = async (request: FastifyRequest<IdParams>, reply: FastifyReply) => {
        await this.examsService.remove(currentUser(request), request.params.id);
        return reply.status(204).send();
    };

    submitForApproval = async (request: FastifyRequest<IdParams>, reply: FastifyReply) =>
        reply.status(200).send(await this.examsService.submitForApproval(currentUser(request), request.params.id));

    approve = async (request: FastifyRequest<IdParams>, reply: FastifyReply) =>
        reply.status(200).send(await this.examsService.approve(request.params.id, currentUser(request).id));

    reject = async (request: FastifyRequest<IdParams & { Body: RejectExamInput }>, reply: FastifyReply) =>
        reply.status(200).send(await this.examsService.reject(request.params.id, request.body.comment));
}
