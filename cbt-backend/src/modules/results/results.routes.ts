import { z } from "zod";
import type { FastifyInstance, FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import authenticate from "../../middleware/authenticate.js";
import { authorizeRole, currentUser } from "../../middleware/authorize-role.js";
import { AppError, validationError } from "../../errors/app-error.js";
import { idParam } from "../../utils/pagination.js";
import { examPhase } from "../../utils/exam-phase.js";
import { AttemptsService } from "../attempts/attempts.service.js";

type Actor = { id: string; role: "ADMIN" | "TEACHER" | "STUDENT" };
type Option = { id: string; text: string };

const examQuestionParams = z.object({ id: z.string().uuid(), questionId: z.string().uuid() });
const adjustBody = z.object({
    score: z.number().int().min(0),
    reason: z.string().trim().min(1, "A reason is required").max(1000),
});
const correctKeyBody = z.object({ correctOptionId: z.string().trim().min(1).max(10) });

const notFound = (what = "Exam") => new AppError(404, `${what} not found`, "NOT_FOUND");

const resultsRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
    const typedApp = app.withTypeProvider<ZodTypeProvider>();
    const prisma = app.prisma;
    const attempts = new AttemptsService(app);

    const staff = [authenticate, authorizeRole(["ADMIN", "TEACHER"])];
    const teacherOnly = [authenticate, authorizeRole(["TEACHER"])];
    const adminOnly = [authenticate, authorizeRole(["ADMIN"])];

    // ---- access: admin, or the teacher who owns the exam (anyone else gets a 404) ----

    async function loadExam(user: Actor, examId: string, ownerOnly = false) {
        const exam = await prisma.exam.findUnique({
            where: { id: examId },
            select: {
                id: true, title: true, status: true, startsAt: true, endsAt: true,
                marksPerQuestion: true, passMark: true, finalizedAt: true, createdById: true, classId: true,
                class: { select: { id: true, name: true } },
                subject: { select: { id: true, name: true } },
                questions: { orderBy: { position: "asc" }, select: { questionId: true } },
            },
        });
        if (!exam) throw notFound();

        if (user.role === "TEACHER") {
            const teacher = await prisma.teacher.findUnique({ where: { userId: user.id }, select: { id: true } });
            if (!teacher || teacher.id !== exam.createdById) throw notFound();
        } else if (ownerOnly) {
            throw new AppError(403, "Only the exam's teacher can do that", "FORBIDDEN");
        }
        return exam;
    }

    const totalMarks = (e: { marksPerQuestion: number; questions: unknown[] }) => e.marksPerQuestion * e.questions.length;

    // ---- results ----

    typedApp.get("/api/v1/exams/:id/results", { schema: { params: idParam }, preHandler: staff }, async (req, reply) => {
        const exam = await loadExam(currentUser(req), req.params.id);
        await attempts.autoSubmitOverdue({ examId: exam.id });

        const [students, attemptRows] = await Promise.all([
            prisma.student.findMany({
                where: { classId: exam.classId },
                select: { id: true, surname: true, firstName: true, admissionNumber: true, user: { select: { isActive: true } } },
                orderBy: [{ surname: "asc" }, { firstName: "asc" }],
            }),
            prisma.attempt.findMany({
                where: { examId: exam.id },
                select: { id: true, studentId: true, submittedAt: true, score: true, autoScore: true, leftWindowCount: true },
            }),
        ]);
        const byStudent = new Map(attemptRows.map((a) => [a.studentId, a]));

        // eligible = active students of the class (+ anyone who somehow has an attempt)
        const eligible = students.filter((s) => s.user.isActive || byStudent.has(s.id));
        const total = totalMarks(exam);

        const rows = eligible.map((s) => {
            const a = byStudent.get(s.id);
            const status = !a ? "not_started" : a.submittedAt ? "submitted" : "in_progress";
            const submitted = status === "submitted";
            return {
                studentId: s.id,
                attemptId: a?.id ?? null,
                name: `${s.firstName} ${s.surname}`,
                admissionNo: s.admissionNumber,
                status,
                score: submitted ? a!.score : null,
                autoScore: submitted ? a!.autoScore : null,
                adjusted: submitted && a!.score !== a!.autoScore,
                passed: submitted ? (a!.score ?? 0) >= exam.passMark : null,
                submittedAt: a?.submittedAt ?? null,
                leftWindowCount: a?.leftWindowCount ?? 0,
            };
        });

        const scores = rows.filter((r) => r.status === "submitted").map((r) => r.score ?? 0);
        const buckets = Array.from({ length: 10 }, (_, i) => ({
            label: `${i * 10}-${i === 9 ? 100 : i * 10 + 9}%`,
            count: 0,
        }));
        for (const sc of scores) {
            const pct = total > 0 ? (sc / total) * 100 : 0;
            buckets[Math.min(9, Math.floor(pct / 10))].count++;
        }

        const summary = {
            eligible: rows.length,
            submitted: scores.length,
            inProgress: rows.filter((r) => r.status === "in_progress").length,
            notStarted: rows.filter((r) => r.status === "not_started").length,
            average: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100 : null,
            highest: scores.length ? Math.max(...scores) : null,
            lowest: scores.length ? Math.min(...scores) : null,
            passRate: scores.length ? Math.round((scores.filter((s) => s >= exam.passMark).length / scores.length) * 1000) / 10 : null,
            distribution: buckets,
        };

        return reply.status(200).send({
            exam: {
                id: exam.id,
                title: exam.title,
                status: exam.status,
                phase: examPhase(exam.startsAt, exam.endsAt),
                startsAt: exam.startsAt,
                endsAt: exam.endsAt,
                class: exam.class,
                subject: exam.subject,
                questionCount: exam.questions.length,
                marksPerQuestion: exam.marksPerQuestion,
                totalMarks: total,
                passMark: exam.passMark,
                finalized: exam.finalizedAt !== null,
                finalizedAt: exam.finalizedAt,
            },
            summary,
            rows,
        });
    });

    typedApp.get("/api/v1/exams/:id/question-stats", { schema: { params: idParam }, preHandler: staff }, async (req, reply) => {
        const exam = await loadExam(currentUser(req), req.params.id);
        await attempts.autoSubmitOverdue({ examId: exam.id });

        const [questions, answers] = await Promise.all([
            prisma.examQuestion.findMany({
                where: { examId: exam.id },
                orderBy: { position: "asc" },
                select: { position: true, question: { select: { id: true, text: true, correctOptionId: true } } },
            }),
            prisma.attemptAnswer.findMany({
                where: { attempt: { examId: exam.id, submittedAt: { not: null } }, optionId: { not: null } },
                select: { questionId: true, optionId: true },
            }),
        ]);

        const stats = questions.map(({ position, question }) => {
            const mine = answers.filter((a) => a.questionId === question.id);
            const correct = mine.filter((a) => a.optionId === question.correctOptionId).length;
            return {
                questionId: question.id,
                position,
                text: question.text,
                answered: mine.length,
                correct,
                percentCorrect: mine.length ? Math.round((correct / mine.length) * 1000) / 10 : 0,
            };
        });
        return reply.status(200).send(stats);
    });

    typedApp.get("/api/v1/exams/:id/progress", { schema: { params: idParam }, preHandler: staff }, async (req, reply) => {
        const exam = await loadExam(currentUser(req), req.params.id);
        await attempts.autoSubmitOverdue({ examId: exam.id });

        const [eligible, grouped] = await Promise.all([
            prisma.student.count({ where: { classId: exam.classId, user: { isActive: true } } }),
            prisma.attempt.findMany({ where: { examId: exam.id }, select: { submittedAt: true } }),
        ]);
        const submitted = grouped.filter((a) => a.submittedAt).length;
        const inProgress = grouped.length - submitted;

        return reply.status(200).send({
            serverNow: new Date(),
            phase: examPhase(exam.startsAt, exam.endsAt),
            eligible,
            submitted,
            inProgress,
            notStarted: Math.max(0, eligible - submitted - inProgress),
        });
    });

    // ---- one attempt, beside the correct answers ----

    typedApp.get("/api/v1/attempts/:id", { schema: { params: idParam }, preHandler: staff }, async (req, reply) => {
        const attempt = await prisma.attempt.findUnique({
            where: { id: req.params.id },
            select: {
                id: true, examId: true, startedAt: true, submittedAt: true, score: true, autoScore: true, leftWindowCount: true,
                student: { select: { surname: true, firstName: true, admissionNumber: true } },
                answers: { select: { questionId: true, optionId: true } },
                adjustments: {
                    orderBy: { createdAt: "asc" },
                    select: { fromScore: true, toScore: true, reason: true, createdAt: true, adjustedBy: { select: { id: true, displayName: true, email: true, teacher: { select: { fullName: true } } } } },
                },
            },
        });
        if (!attempt) throw notFound("Attempt");

        const exam = await loadExam(currentUser(req), attempt.examId); // 404 for other teachers
        const eqs = await prisma.examQuestion.findMany({
            where: { examId: exam.id },
            orderBy: { position: "asc" },
            select: { position: true, question: { select: { id: true, text: true, options: true, correctOptionId: true } } },
        });
        const chosen = new Map(attempt.answers.map((a) => [a.questionId, a.optionId]));

        return reply.status(200).send({
            id: attempt.id,
            examId: exam.id,
            student: {
                name: `${attempt.student.firstName} ${attempt.student.surname}`,
                admissionNo: attempt.student.admissionNumber,
            },
            startedAt: attempt.startedAt,
            submittedAt: attempt.submittedAt,
            score: attempt.score,
            autoScore: attempt.autoScore,
            adjusted: attempt.submittedAt !== null && attempt.score !== attempt.autoScore,
            totalMarks: totalMarks(exam),
            leftWindowCount: attempt.leftWindowCount,
            answers: eqs.map(({ position, question }) => ({
                questionId: question.id,
                position,
                text: question.text,
                options: question.options as Option[],
                selectedOptionId: chosen.get(question.id) ?? null,
                correctOptionId: question.correctOptionId,
                correct: chosen.get(question.id) === question.correctOptionId,
            })),
            adjustments: attempt.adjustments.map((a) => ({
                fromScore: a.fromScore,
                toScore: a.toScore,
                reason: a.reason,
                at: a.createdAt,
                by: a.adjustedBy.teacher?.fullName ?? a.adjustedBy.displayName ?? a.adjustedBy.email ?? "Unknown",
            })),
        });
    });

    typedApp.post(
        "/api/v1/attempts/:id/adjust-score",
        { schema: { params: idParam, body: adjustBody }, preHandler: teacherOnly },
        async (req, reply) => {
            const user = currentUser(req);
            const attempt = await prisma.attempt.findUnique({
                where: { id: req.params.id },
                select: { id: true, examId: true, submittedAt: true, score: true, autoScore: true },
            });
            if (!attempt) throw notFound("Attempt");
            const exam = await loadExam(user, attempt.examId, true);

            await attempts.autoSubmitOverdue({ examId: exam.id });
            if (examPhase(exam.startsAt, exam.endsAt) !== "closed") {
                throw new AppError(409, "Scores can only be adjusted after the exam has closed", "EXAM_NOT_CLOSED");
            }
            if (exam.finalizedAt) {
                throw new AppError(409, "Results are finalized", "RESULTS_FINALIZED");
            }

            const current = await prisma.attempt.findUniqueOrThrow({
                where: { id: attempt.id },
                select: { score: true, submittedAt: true },
            });
            if (!current.submittedAt) throw new AppError(409, "This attempt has not been submitted", "ATTEMPT_NOT_SUBMITTED");

            const max = totalMarks(exam);
            if (req.body.score > max) throw validationError("score", `Score cannot be more than ${max}`);

            // the original autoScore is never touched; who/when/why is kept
            const [, updated] = await prisma.$transaction([
                prisma.scoreAdjustment.create({
                    data: {
                        attemptId: attempt.id,
                        fromScore: current.score ?? 0,
                        toScore: req.body.score,
                        reason: req.body.reason,
                        adjustedById: user.id,
                    },
                }),
                prisma.attempt.update({
                    where: { id: attempt.id },
                    data: { score: req.body.score },
                    select: { id: true, score: true, autoScore: true },
                }),
            ]);
            return reply.status(200).send({ ...updated, adjusted: updated.score !== updated.autoScore });
        },
    );

    typedApp.post(
        "/api/v1/exams/:id/questions/:questionId/correct-key",
        { schema: { params: examQuestionParams, body: correctKeyBody }, preHandler: teacherOnly },
        async (req, reply) => {
            const exam = await loadExam(currentUser(req), req.params.id, true);
            if (exam.finalizedAt) throw new AppError(409, "Results are finalized", "RESULTS_FINALIZED");

            if (!exam.questions.some((q) => q.questionId === req.params.questionId)) throw notFound("Question");

            const question = await prisma.question.findUnique({
                where: { id: req.params.questionId },
                select: { options: true },
            });
            if (!question) throw notFound("Question");
            if (!(question.options as Option[]).some((o) => o.id === req.body.correctOptionId)) {
                throw validationError("correctOptionId", "That option does not belong to this question");
            }

            await attempts.autoSubmitOverdue({ examId: exam.id });
            await prisma.question.update({
                where: { id: req.params.questionId },
                data: { correctOptionId: req.body.correctOptionId },
            });

            // every attempt of an exam that uses this question; adjusted ones keep their adjusted score
            const affected = await prisma.attempt.findMany({
                where: { submittedAt: { not: null }, exam: { questions: { some: { questionId: req.params.questionId } } } },
                select: { id: true },
            });
            for (const a of affected) await attempts.rescore(a.id);

            return reply.status(200).send({ rescored: affected.length });
        },
    );

    // ---- finalize (admin) ----

    typedApp.post("/api/v1/exams/:id/finalize", { schema: { params: idParam }, preHandler: adminOnly }, async (req, reply) => {
        const exam = await loadExam(currentUser(req), req.params.id);
        if (examPhase(exam.startsAt, exam.endsAt) !== "closed") {
            throw new AppError(409, "Results can only be finalized after the exam has closed", "EXAM_NOT_CLOSED");
        }
        await attempts.autoSubmitOverdue({ examId: exam.id });

        const updated = await prisma.exam.update({
            where: { id: exam.id },
            data: { finalizedAt: exam.finalizedAt ?? new Date(), finalizedById: currentUser(req).id },
            select: { finalizedAt: true },
        });
        return reply.status(200).send({ finalized: true, finalizedAt: updated.finalizedAt });
    });

    typedApp.post("/api/v1/exams/:id/unfinalize", { schema: { params: idParam }, preHandler: adminOnly }, async (req, reply) => {
        const exam = await loadExam(currentUser(req), req.params.id);
        await prisma.exam.update({ where: { id: exam.id }, data: { finalizedAt: null, finalizedById: null } });
        return reply.status(200).send({ finalized: false, finalizedAt: null });
    });
};

export default resultsRoutes;
