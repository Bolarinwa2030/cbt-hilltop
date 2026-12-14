import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import authenticate from "../../middleware/authenticate.js";
import { authorizeRole, currentUser } from "../../middleware/authorize-role.js";
import { AppError } from "../../errors/app-error.js";
import { AttemptsService } from "../attempts/attempts.service.js";

const dashboardRoutes: FastifyPluginAsync = async (app) => {
    const typedApp = app.withTypeProvider<ZodTypeProvider>();
    const prisma = app.prisma;

    typedApp.get(
        "/api/v1/dashboard/admin",
        { preHandler: [authenticate, authorizeRole(["ADMIN"])] },
        async (_req, reply) => {
            const now = new Date();
            const [students, teachers, pendingApprovals, openExams, upcomingExams] = await Promise.all([
                prisma.student.count({ where: { user: { isActive: true } } }),
                prisma.teacher.count({ where: { user: { isActive: true } } }),
                prisma.exam.count({ where: { status: "PENDING_APPROVAL" } }),
                prisma.exam.count({ where: { status: "APPROVED", startsAt: { lte: now }, endsAt: { gte: now } } }),
                prisma.exam.count({ where: { status: "APPROVED", startsAt: { gt: now } } }),
            ]);
            return reply.status(200).send({ students, teachers, pendingApprovals, openExams, upcomingExams });
        },
    );

    typedApp.get(
        "/api/v1/dashboard/teacher",
        { preHandler: [authenticate, authorizeRole(["TEACHER"])] },
        async (req, reply) => {
            const teacher = await prisma.teacher.findUnique({
                where: { userId: currentUser(req).id },
                select: { id: true },
            });
            if (!teacher) throw new AppError(403, "Teacher profile not found", "FORBIDDEN");

            await new AttemptsService(app).autoSubmitOverdue(); // time-is-up attempts count as submitted
            const now = new Date();
            const mine = { createdById: teacher.id };
            const [questions, exams, pendingApproval, openExams, closed] = await Promise.all([
                prisma.question.count({ where: mine }),
                prisma.exam.count({ where: mine }),
                prisma.exam.count({ where: { ...mine, status: "PENDING_APPROVAL" } }),
                prisma.exam.count({ where: { ...mine, status: "APPROVED", startsAt: { lte: now }, endsAt: { gte: now } } }),
                prisma.exam.findMany({
                    where: { ...mine, status: "APPROVED", endsAt: { lt: now } },
                    orderBy: { endsAt: "desc" },
                    take: 5,
                    select: {
                        id: true,
                        title: true,
                        _count: { select: { attempts: { where: { submittedAt: { not: null } } } } },
                    },
                }),
            ]);

            const recentlyClosed = await Promise.all(
                closed.map(async (e) => ({
                    examId: e.id,
                    title: e.title,
                    submitted: e._count.attempts,
                })),
            );

            return reply.status(200).send({ questions, exams, pendingApproval, openExams, recentlyClosed });
        },
    );
};

export default dashboardRoutes;
