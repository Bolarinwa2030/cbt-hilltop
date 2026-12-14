import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { ExamsService } from "./exams.service.js";
import { ExamController } from "./exams.controller.js";
import { ExamsRepository } from "./exams.repository.js";
import { TeacherRepository } from "../teacher/teacher.repository.js";
import authenticate from "../../middleware/authenticate.js";
import { authorizeRole } from "../../middleware/authorize-role.js";
import { createExamSchema, updateExamSchema, listExamsQuerySchema, rejectExamSchema } from "./exams.schema.js";
import { idParam } from "../../utils/pagination.js";

const examRoutes: FastifyPluginAsync = async (app) => {
    const controller = new ExamController(
        new ExamsService(new ExamsRepository(app), new TeacherRepository(app)),
    );
    const typedApp = app.withTypeProvider<ZodTypeProvider>();

    const staff = [authenticate, authorizeRole(["ADMIN", "TEACHER"])];
    const teacher = [authenticate, authorizeRole(["TEACHER"])];
    const admin = [authenticate, authorizeRole(["ADMIN"])];

    typedApp.get("/api/v1/exams", { schema: { querystring: listExamsQuerySchema }, preHandler: staff }, controller.list);
    typedApp.get("/api/v1/exams/:id", { schema: { params: idParam }, preHandler: staff }, controller.get);
    typedApp.get("/api/v1/exams/:id/preview", { schema: { params: idParam }, preHandler: staff }, controller.preview);

    typedApp.post("/api/v1/exams", { schema: { body: createExamSchema }, preHandler: teacher }, controller.create);
    typedApp.patch(
        "/api/v1/exams/:id",
        { schema: { params: idParam, body: updateExamSchema }, preHandler: teacher },
        controller.update,
    );
    typedApp.delete("/api/v1/exams/:id", { schema: { params: idParam }, preHandler: teacher }, controller.remove);
    typedApp.post(
        "/api/v1/exams/:id/submit-for-approval",
        { schema: { params: idParam }, preHandler: teacher },
        controller.submitForApproval,
    );

    typedApp.post("/api/v1/exams/:id/approve", { schema: { params: idParam }, preHandler: admin }, controller.approve);
    typedApp.post(
        "/api/v1/exams/:id/reject",
        { schema: { params: idParam, body: rejectExamSchema }, preHandler: admin },
        controller.reject,
    );
};

export default examRoutes;
