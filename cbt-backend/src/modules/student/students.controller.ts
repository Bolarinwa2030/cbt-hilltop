import type { FastifyRequest, FastifyReply } from "fastify";
import type { StudentService } from "./students.service.js";
import type {
    CreateStudentInput,
    UpdateStudentInput,
    StudentListFilter,
    BulkStudentsInput,
} from "./students.schema.js";
import { currentUser } from "../../middleware/authorize-role.js";

type IdParams = { Params: { id: string } };

export class StudentController {
    constructor(private readonly studentService: StudentService) {}

    list = async (request: FastifyRequest<{ Querystring: StudentListFilter }>, reply: FastifyReply) => {
        const result = await this.studentService.list(currentUser(request), request.query);
        return reply.status(200).send(result);
    };

    getById = async (request: FastifyRequest<IdParams>, reply: FastifyReply) => {
        return reply.status(200).send(await this.studentService.getById(request.params.id));
    };

    create = async (request: FastifyRequest<{ Body: CreateStudentInput }>, reply: FastifyReply) => {
        return reply.status(201).send(await this.studentService.create(request.body));
    };

    bulk = async (request: FastifyRequest<{ Body: BulkStudentsInput }>, reply: FastifyReply) => {
        return reply.status(200).send(await this.studentService.bulkCreate(request.body.students));
    };

    update = async (request: FastifyRequest<IdParams & { Body: UpdateStudentInput }>, reply: FastifyReply) => {
        return reply.status(200).send(await this.studentService.update(request.params.id, request.body));
    };

    resetPassword = async (request: FastifyRequest<IdParams>, reply: FastifyReply) => {
        await this.studentService.resetPassword(request.params.id);
        return reply.status(204).send();
    };

    remove = async (request: FastifyRequest<IdParams>, reply: FastifyReply) => {
        await this.studentService.remove(request.params.id);
        return reply.status(204).send();
    };
}
