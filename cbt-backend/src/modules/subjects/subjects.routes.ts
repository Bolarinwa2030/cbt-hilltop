import { z } from "zod";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import authenticate from "../../middleware/authenticate.js";
import { authorizeRole } from "../../middleware/authorize-role.js";
import { AppError, validationError } from "../../errors/app-error.js";
import { isPrismaError } from "../../utils/prisma-errors.js";
import { idParam } from "../../utils/pagination.js";

const createSchema = z.object({
    name: z.string().trim().min(1, "Name is required").max(100),
    code: z.string().trim().toUpperCase().min(1, "Code is required").max(20),
});
const updateSchema = createSchema.partial();

const select = { id: true, name: true, code: true } as const;

function duplicate(error: unknown) {
    if (!isPrismaError(error, "P2002")) return null;
    const target = String((error as { meta?: { target?: unknown } }).meta?.target ?? "");
    return target.includes("code")
        ? validationError("code", "A subject with this code already exists")
        : validationError("name", "A subject with this name already exists");
}

const subjectsRoutes: FastifyPluginAsync = async (app) => {
    const typedApp = app.withTypeProvider<ZodTypeProvider>();
    const prisma = app.prisma;
    const read = [authenticate, authorizeRole(["ADMIN", "TEACHER"])];
    const admin = [authenticate, authorizeRole(["ADMIN"])];

    typedApp.get("/api/v1/subjects", { preHandler: read }, async (_req, reply) => {
        return reply.status(200).send(await prisma.subject.findMany({ select, orderBy: { name: "asc" } }));
    });

    typedApp.post("/api/v1/subjects", { schema: { body: createSchema }, preHandler: admin }, async (req, reply) => {
        try {
            return reply.status(201).send(await prisma.subject.create({ data: req.body, select }));
        } catch (error) {
            throw duplicate(error) ?? error;
        }
    });

    typedApp.patch(
        "/api/v1/subjects/:id",
        { schema: { params: idParam, body: updateSchema }, preHandler: admin },
        async (req, reply) => {
            try {
                return reply.status(200).send(await prisma.subject.update({ where: { id: req.params.id }, data: req.body, select }));
            } catch (error) {
                if (isPrismaError(error, "P2025")) throw new AppError(404, "Subject not found", "NOT_FOUND");
                throw duplicate(error) ?? error;
            }
        },
    );

    typedApp.delete("/api/v1/subjects/:id", { schema: { params: idParam }, preHandler: admin }, async (req, reply) => {
        const id = req.params.id;
        const row = await prisma.subject.findUnique({
            where: { id },
            select: { id: true, _count: { select: { questions: true, exams: true, classes: true } } },
        });
        if (!row) throw new AppError(404, "Subject not found", "NOT_FOUND");

        if (row._count.questions + row._count.exams + row._count.classes > 0) {
            throw new AppError(409, "This subject is used by questions, exams or assignments", "SUBJECT_IN_USE");
        }
        await prisma.subject.delete({ where: { id } });
        return reply.status(204).send();
    });
};

export default subjectsRoutes;
