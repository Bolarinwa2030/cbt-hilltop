import { z } from "zod";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import authenticate from "../../middleware/authenticate.js";
import { authorizeRole } from "../../middleware/authorize-role.js";
import { AppError, validationError } from "../../errors/app-error.js";
import { isPrismaError } from "../../utils/prisma-errors.js";
import { idParam } from "../../utils/pagination.js";

const nameSchema = z.string().trim().min(1, "Name is required").max(50);
const createSchema = z.object({ name: nameSchema });
const updateSchema = z.object({ name: nameSchema });

const classesRoutes: FastifyPluginAsync = async (app) => {
    const typedApp = app.withTypeProvider<ZodTypeProvider>();
    const prisma = app.prisma;
    const read = [authenticate, authorizeRole(["ADMIN", "TEACHER"])];
    const admin = [authenticate, authorizeRole(["ADMIN"])];

    const toDto = (c: { id: string; name: string; _count: { students: number } }) => ({
        id: c.id,
        name: c.name,
        studentCount: c._count.students,
    });
    const select = { id: true, name: true, _count: { select: { students: true } } } as const;

    typedApp.get("/api/v1/classes", { preHandler: read }, async (_req, reply) => {
        const rows = await prisma.class.findMany({ select, orderBy: { name: "asc" } });
        return reply.status(200).send(rows.map(toDto));
    });

    typedApp.post("/api/v1/classes", { schema: { body: createSchema }, preHandler: admin }, async (req, reply) => {
        try {
            const row = await prisma.class.create({ data: { name: req.body.name }, select });
            return reply.status(201).send(toDto(row));
        } catch (error) {
            if (isPrismaError(error, "P2002")) throw validationError("name", "A class with this name already exists");
            throw error;
        }
    });

    typedApp.patch(
        "/api/v1/classes/:id",
        { schema: { params: idParam, body: updateSchema }, preHandler: admin },
        async (req, reply) => {
            try {
                const row = await prisma.class.update({ where: { id: req.params.id }, data: { name: req.body.name }, select });
                return reply.status(200).send(toDto(row));
            } catch (error) {
                if (isPrismaError(error, "P2002")) throw validationError("name", "A class with this name already exists");
                if (isPrismaError(error, "P2025")) throw new AppError(404, "Class not found", "NOT_FOUND");
                throw error;
            }
        },
    );

    typedApp.delete("/api/v1/classes/:id", { schema: { params: idParam }, preHandler: admin }, async (req, reply) => {
        const id = req.params.id;
        const row = await prisma.class.findUnique({
            where: { id },
            select: { id: true, _count: { select: { students: true, exams: true, questions: true, classSubjects: true } } },
        });
        if (!row) throw new AppError(404, "Class not found", "NOT_FOUND");

        if (row._count.students > 0) {
            throw new AppError(409, "This class still has students", "CLASS_NOT_EMPTY");
        }
        if (row._count.exams + row._count.questions + row._count.classSubjects > 0) {
            throw new AppError(409, "This class is used by exams, questions or teacher assignments", "CLASS_IN_USE");
        }
        await prisma.class.delete({ where: { id } });
        return reply.status(204).send();
    });
};

export default classesRoutes;
