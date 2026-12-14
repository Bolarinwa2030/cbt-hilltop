import Fastify, { type FastifyInstance } from "fastify";
import multipart from "@fastify/multipart";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";
import prismaPlugin from "./plugins/prisma.js";
import jwtPlugin from "./plugins/jwt.js";
import corsPlugin from "./plugins/cors.js";
import errorHandlerPlugin from "./plugins/error-handler.js";
import responseCasePlugin from "./plugins/response-case.js";
import { healthRoutes } from "./modules/health/health.routes.js";
import authRoutes from "./modules/auth/auth.routes.js";
import adminRoutes from "./modules/admin/admin.routes.js";
import userRoutes from "./modules/users/users.routes.js";
import studentRoutes from "./modules/student/students.routes.js";
import teacherRoutes from "./modules/teacher/teacher.routes.js";
import examRoutes from "./modules/exams/exams.routes.js";
import classesRoutes from "./modules/classes/classes.routes.js";
import subjectsRoutes from "./modules/subjects/subjects.routes.js";
import questionRoutes from "./modules/questions/questions.routes.js";
import studentExamRoutes from "./modules/student-exams/student-exams.routes.js";
import resultsRoutes from "./modules/results/results.routes.js";
import settingsRoutes from "./modules/settings/settings.routes.js";
import dashboardRoutes from "./modules/dashboard/dashboard.routes.js";

export async function buildApp(): Promise<FastifyInstance> {
    const app = Fastify({
        logger: {
            level: "info",
            // never log credentials or temporary passwords
            redact: ["req.headers.authorization", "req.body.password", "req.body.currentPassword", "req.body.newPassword"],
        },
    });

    app.setValidatorCompiler(validatorCompiler);
    app.setSerializerCompiler(serializerCompiler);

    // Plugins
    await app.register(errorHandlerPlugin);
    await app.register(responseCasePlugin);
    await app.register(corsPlugin);
    await app.register(multipart, { limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
    await app.register(prismaPlugin);
    await app.register(jwtPlugin);

    // Routes
    await app.register(healthRoutes);
    await app.register(authRoutes);
    await app.register(adminRoutes);
    await app.register(userRoutes);
    await app.register(classesRoutes);
    await app.register(subjectsRoutes);
    await app.register(studentRoutes);
    await app.register(teacherRoutes);
    await app.register(questionRoutes);
    await app.register(examRoutes);
    await app.register(studentExamRoutes);
    await app.register(resultsRoutes);
    await app.register(settingsRoutes);
    await app.register(dashboardRoutes);

    return app;
}
