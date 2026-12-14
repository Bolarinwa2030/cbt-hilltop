import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { StudentController } from "./students.controller.js";
import { StudentRepository } from "./students.repository.js";
import { StudentService } from "./students.service.js";
import { AuthRepository } from "../auth/auth.repository.js";
import {
    bulkStudentsSchema,
    createStudentSchema,
    studentListFilterSchema,
    updateStudentSchema,
} from "./students.schema.js";
import authenticate from "../../middleware/authenticate.js";
import { authorizeRole } from "../../middleware/authorize-role.js";
import { idParam } from "../../utils/pagination.js";

const studentRoutes: FastifyPluginAsync = async (app) => {
    const controller = new StudentController(
        new StudentService(new StudentRepository(app), new AuthRepository(app)),
    );
    const typedApp = app.withTypeProvider<ZodTypeProvider>();
    const admin = [authenticate, authorizeRole(["ADMIN"])];

    typedApp.get(
        "/api/v1/students",
        { schema: { querystring: studentListFilterSchema }, preHandler: [authenticate, authorizeRole(["ADMIN", "TEACHER"])] },
        controller.list,
    );

    typedApp.get("/api/v1/students/:id", { schema: { params: idParam }, preHandler: admin }, controller.getById);

    typedApp.post("/api/v1/students", { schema: { body: createStudentSchema }, preHandler: admin }, controller.create);

    // registered before /:id routes so "bulk" is never read as an id
    typedApp.post("/api/v1/students/bulk", { schema: { body: bulkStudentsSchema }, preHandler: admin }, controller.bulk);

    typedApp.post(
        "/api/v1/students/:id/reset-password",
        { schema: { params: idParam }, preHandler: admin },
        controller.resetPassword,
    );

    typedApp.patch(
        "/api/v1/students/:id",
        { schema: { params: idParam, body: updateStudentSchema }, preHandler: admin },
        controller.update,
    );

    typedApp.delete("/api/v1/students/:id", { schema: { params: idParam }, preHandler: admin }, controller.remove);
};

export default studentRoutes;
