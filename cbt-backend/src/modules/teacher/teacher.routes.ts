import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { TeacherRepository } from "./teacher.repository.js";
import { TeacherController } from "./teacher.controller.js";
import { TeacherService } from "./teacher.service.js";
import { AuthRepository } from "../auth/auth.repository.js";
import {
    teacherCreateSchema,
    teacherUpdateSchema,
    teacherListQuerySchema,
    replaceTeacherAssignmentsSchema,
} from "./teacher.schema.js";
import authenticate from "../../middleware/authenticate.js";
import { authorizeRole } from "../../middleware/authorize-role.js";
import { idParam } from "../../utils/pagination.js";

const teacherRoutes: FastifyPluginAsync = async (app) => {
    const controller = new TeacherController(
        new TeacherService(new TeacherRepository(app), new AuthRepository(app)),
    );
    const typedApp = app.withTypeProvider<ZodTypeProvider>();
    const admin = [authenticate, authorizeRole(["ADMIN"])];

    typedApp.get("/api/v1/teachers", { schema: { querystring: teacherListQuerySchema }, preHandler: admin }, controller.list);
    typedApp.get("/api/v1/teachers/:id", { schema: { params: idParam }, preHandler: admin }, controller.getById);
    typedApp.post("/api/v1/teachers", { schema: { body: teacherCreateSchema }, preHandler: admin }, controller.create);
    typedApp.patch(
        "/api/v1/teachers/:id",
        { schema: { params: idParam, body: teacherUpdateSchema }, preHandler: admin },
        controller.update,
    );
    typedApp.post("/api/v1/teachers/:id/reset-password", { schema: { params: idParam }, preHandler: admin }, controller.resetPassword);
    typedApp.put(
        "/api/v1/teachers/:id/assignments",
        { schema: { params: idParam, body: replaceTeacherAssignmentsSchema }, preHandler: admin },
        controller.replaceAssignments,
    );
    typedApp.delete("/api/v1/teachers/:id", { schema: { params: idParam }, preHandler: admin }, controller.remove);

    typedApp.get(
        "/api/v1/me/assignments",
        { preHandler: [authenticate, authorizeRole(["TEACHER"])] },
        controller.myAssignments,
    );
};

export default teacherRoutes;
