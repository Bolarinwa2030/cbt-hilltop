import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import mammoth from "mammoth";
import authenticate from "../../middleware/authenticate.js";
import { authorizeRole, currentUser } from "../../middleware/authorize-role.js";
import { TeacherRepository } from "../teacher/teacher.repository.js";
import { QuestionsRepository } from "./questions.repository.js";
import { QuestionsService } from "./questions.service.js";
import {
    bulkQuestionsSchema,
    createQuestionSchema,
    listQuestionsQuerySchema,
    updateQuestionSchema,
} from "./questions.schema.js";
import { AppError, validationError } from "../../errors/app-error.js";
import { idParam } from "../../utils/pagination.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const questionRoutes: FastifyPluginAsync = async (app) => {
    const service = new QuestionsService(new QuestionsRepository(app), new TeacherRepository(app));
    const typedApp = app.withTypeProvider<ZodTypeProvider>();
    const staff = [authenticate, authorizeRole(["ADMIN", "TEACHER"])];
    const teacher = [authenticate, authorizeRole(["TEACHER"])];

    typedApp.get(
        "/api/v1/questions",
        { schema: { querystring: listQuestionsQuerySchema }, preHandler: staff },
        async (req, reply) => reply.status(200).send(await service.list(currentUser(req), req.query)),
    );

    typedApp.post(
        "/api/v1/questions",
        { schema: { body: createQuestionSchema }, preHandler: teacher },
        async (req, reply) => reply.status(201).send(await service.create(currentUser(req).id, req.body)),
    );

    typedApp.post(
        "/api/v1/questions/bulk",
        { schema: { body: bulkQuestionsSchema }, preHandler: teacher },
        async (req, reply) => reply.status(201).send(await service.bulkCreate(currentUser(req).id, req.body)),
    );

    // multipart: file + subjectId + classId. Not validated by Zod (the body is a stream).
    typedApp.post("/api/v1/questions/import/preview", { preHandler: teacher }, async (req, reply) => {
        if (!req.isMultipart()) {
            throw validationError("file", "Send the file as multipart/form-data");
        }

        const fields: Record<string, string> = {};
        let buffer: Buffer | null = null;
        let filename = "";

        for await (const part of req.parts()) {
            if (part.type === "file") {
                filename = part.filename;
                buffer = await part.toBuffer(); // throws a 413 when over the size limit
            } else if (typeof part.value === "string") {
                fields[part.fieldname] = part.value;
            }
        }

        const fieldErrors: Record<string, string> = {};
        if (!buffer) fieldErrors.file = "Choose a .docx file";
        else if (!filename.toLowerCase().endsWith(".docx")) fieldErrors.file = "Only .docx files are supported";
        if (!uuid.test(fields.subjectId ?? "")) fieldErrors.subjectId = "Choose a subject";
        if (!uuid.test(fields.classId ?? "")) fieldErrors.classId = "Choose a class";
        if (Object.keys(fieldErrors).length > 0) {
            throw new AppError(422, "Check the highlighted fields", "VALIDATION_FAILED", fieldErrors);
        }

        let text: string;
        try {
            text = (await mammoth.extractRawText({ buffer: buffer! })).value;
        } catch {
            throw validationError("file", "That file could not be read as a Word document");
        }

        return reply.status(200).send(await service.importPreview(currentUser(req).id, fields.classId, fields.subjectId, text));
    });

    typedApp.patch(
        "/api/v1/questions/:id",
        { schema: { params: idParam, body: updateQuestionSchema }, preHandler: teacher },
        async (req, reply) => reply.status(200).send(await service.update(currentUser(req).id, req.params.id, req.body)),
    );

    typedApp.delete("/api/v1/questions/:id", { schema: { params: idParam }, preHandler: teacher }, async (req, reply) => {
        await service.remove(currentUser(req).id, req.params.id);
        return reply.status(204).send();
    });
};

export default questionRoutes;
