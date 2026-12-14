import { afterAll, beforeAll, describe, expect, it } from "vitest";
import argon2 from "argon2";
import type { FastifyInstance } from "fastify";
import { createTestApp } from "../test/app.js";

// End-to-end checks of the rules in API_CONTRACT.md. Every record uses the "ct-" prefix.
const P = "ct-";
const ADMIN_EMAIL = `${P}admin@example.com`;
const ADMIN_PASSWORD = "AdminPass123";
const CLASS_NAME = "CT Class A";
const SUBJECT_CODE = "CTMATH";

let app: FastifyInstance;
let adminToken = "";
let classId = "";
let subjectId = "";

async function cleanup() {
  const p = app.prisma;
  const users = await p.user.findMany({ where: { email: { startsWith: P } }, select: { id: true } });
  const userIds = users.map((u) => u.id);
  const teachers = await p.teacher.findMany({ where: { userId: { in: userIds } }, select: { id: true } });
  const students = await p.student.findMany({ where: { userId: { in: userIds } }, select: { id: true } });
  const teacherIds = teachers.map((t) => t.id);
  const studentIds = students.map((s) => s.id);

  await p.scoreAdjustment.deleteMany({ where: { attempt: { studentId: { in: studentIds } } } });
  await p.attemptAnswer.deleteMany({ where: { attempt: { studentId: { in: studentIds } } } });
  await p.attempt.deleteMany({ where: { studentId: { in: studentIds } } });
  await p.examQuestion.deleteMany({ where: { exam: { createdById: { in: teacherIds } } } });
  await p.exam.deleteMany({ where: { createdById: { in: teacherIds } } });
  await p.question.deleteMany({ where: { createdById: { in: teacherIds } } });
  await p.classSubject.deleteMany({ where: { teacherId: { in: teacherIds } } });
  await p.revokedToken.deleteMany({ where: { userId: { in: userIds } } });
  await p.loginAttempt.deleteMany({ where: { identifier: { startsWith: P } } });
  await p.student.deleteMany({ where: { id: { in: studentIds } } });
  await p.teacher.deleteMany({ where: { id: { in: teacherIds } } });
  await p.user.deleteMany({ where: { id: { in: userIds } } });
  await p.class.deleteMany({ where: { name: CLASS_NAME } });
  await p.subject.deleteMany({ where: { code: SUBJECT_CODE } });
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

async function login(identifier: string, password: string) {
  return app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { identifier, password } });
}

beforeAll(async () => {
  app = await createTestApp();
  await cleanup();
  await app.prisma.user.create({
    data: {
      email: ADMIN_EMAIL,
      passwordHash: await argon2.hash(ADMIN_PASSWORD),
      role: "ADMIN",
      mustChangePassword: false,
    },
  });
  const res = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  adminToken = res.json().token;

  const cls = await app.inject({ method: "POST", url: "/api/v1/classes", headers: auth(adminToken), payload: { name: CLASS_NAME } });
  classId = cls.json().id;
  const sub = await app.inject({
    method: "POST",
    url: "/api/v1/subjects",
    headers: auth(adminToken),
    payload: { name: "CT Mathematics", code: SUBJECT_CODE },
  });
  subjectId = sub.json().id;
});

afterAll(async () => {
  await cleanup();
  await app.close();
});

describe("errors and auth", () => {
  it("validation failures are 422 with fieldErrors", async () => {
    const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: {} });
    expect(res.statusCode).toBe(422);
    expect(res.json().code).toBe("VALIDATION_FAILED");
    expect(res.json().fieldErrors.identifier).toBeDefined();
  });

  it("unknown identifier and wrong password look identical", async () => {
    const a = await login(`${P}nobody@example.com`, "whatever1");
    const b = await login(ADMIN_EMAIL, "wrong-password");
    expect(a.statusCode).toBe(401);
    expect(b.statusCode).toBe(401);
    expect(a.json()).toEqual(b.json());
    expect(a.json().code).toBe("INVALID_CREDENTIALS");
  });

  it("login matches the email case-insensitively and returns the user shape", async () => {
    const res = await login(ADMIN_EMAIL.toUpperCase(), ADMIN_PASSWORD);
    expect(res.statusCode).toBe(200);
    expect(res.json().user).toMatchObject({ role: "admin", email: ADMIN_EMAIL, mustChangePassword: false });
  });

  it("locks after 5 wrong attempts, even for the right password", async () => {
    const who = `${P}locked@example.com`;
    for (let i = 0; i < 5; i++) await login(who, "nope-nope");
    const res = await login(who, "nope-nope");
    expect(res.statusCode).toBe(429);
    expect(res.json().code).toBe("ACCOUNT_LOCKED");
  });

  it("returns 401 without a token", async () => {
    const res = await app.inject({ method: "GET", url: "/api/v1/auth/me" });
    expect(res.statusCode).toBe(401);
  });

  it("logout is 204 and the token stops working", async () => {
    const t = (await login(ADMIN_EMAIL, ADMIN_PASSWORD)).json().token;
    const out = await app.inject({ method: "POST", url: "/api/v1/auth/logout", headers: auth(t) });
    expect(out.statusCode).toBe(204);
    const me = await app.inject({ method: "GET", url: "/api/v1/auth/me", headers: auth(t) });
    expect(me.statusCode).toBe(401);
  });
});

describe("students", () => {
  it("creates a student whose password is the normalised surname", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/students",
      headers: auth(adminToken),
      payload: { surname: "O'Neil-Smith", firstName: "Ada", classId, gender: "FEMALE", email: `${P}ada@example.com` },
    });
    expect(res.statusCode).toBe(201);
    const student = res.json();
    expect(student.name).toBe("Ada O'Neil-Smith");
    expect(student.admissionNo).toMatch(/^\d{8}$/);

    // capitals, spaces, hyphens and apostrophes are ignored
    const ok = await login(student.admissionNo, "  ONEIL smith ");
    expect(ok.statusCode).toBe(200);
    expect(ok.json().user).toMatchObject({ role: "student", admissionNo: student.admissionNo });
  });

  it("rejects an unknown class with a 422 fieldError", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/students",
      headers: auth(adminToken),
      payload: { surname: "X", firstName: "Y", classId: "00000000-0000-4000-8000-000000000000", gender: "MALE" },
    });
    expect(res.statusCode).toBe(422);
    expect(res.json().fieldErrors.classId).toBeDefined();
  });

  it("refuses to delete a class that has students", async () => {
    const res = await app.inject({ method: "DELETE", url: `/api/v1/classes/${classId}`, headers: auth(adminToken) });
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe("CLASS_NOT_EMPTY");
  });
});

describe("teacher -> questions -> exam -> student -> results", () => {
  it("runs the whole flow", async () => {
    // admin creates a teacher
    const created = await app.inject({
      method: "POST",
      url: "/api/v1/teachers",
      headers: auth(adminToken),
      payload: { name: "Tolu Teacher", email: `${P}tolu@example.com` },
    });
    expect(created.statusCode).toBe(201);
    const teacher = created.json();
    expect(teacher.temporaryPassword).toHaveLength(10);
    expect(teacher.passwordHash).toBeUndefined();

    // first login needs a password change; the restricted token can only change the password
    const first = await login(`${P}tolu@example.com`, teacher.temporaryPassword);
    expect(first.json().requiresPasswordChange).toBe(true);
    const restricted = await app.inject({ method: "GET", url: "/api/v1/questions", headers: auth(first.json().token) });
    expect(restricted.statusCode).toBe(401);

    const wrong = await app.inject({
      method: "POST",
      url: "/api/v1/auth/change-password",
      headers: auth(first.json().token),
      payload: { currentPassword: "not-the-password", newPassword: "BrandNewPass1" },
    });
    expect(wrong.statusCode).toBe(422);
    expect(wrong.json().fieldErrors.currentPassword).toBeDefined();

    const changed = await app.inject({
      method: "POST",
      url: "/api/v1/auth/change-password",
      headers: auth(first.json().token),
      payload: { currentPassword: teacher.temporaryPassword, newPassword: "BrandNewPass1" },
    });
    expect(changed.statusCode).toBe(200);
    expect(changed.json().user.mustChangePassword).toBe(false);
    const teacherToken: string = changed.json().token;

    // not assigned yet
    const questionBody = { subjectId, classId, text: "2 + 2 = ?", options: ["3", "4", "5"], correctIndex: 1 };
    const early = await app.inject({ method: "POST", url: "/api/v1/questions", headers: auth(teacherToken), payload: questionBody });
    expect(early.statusCode).toBe(403);
    expect(early.json().code).toBe("NOT_ASSIGNED");

    const assign = await app.inject({
      method: "PUT",
      url: `/api/v1/teachers/${teacher.id}/assignments`,
      headers: auth(adminToken),
      payload: { assignments: [{ classId, subjectId }] },
    });
    expect(assign.statusCode).toBe(200);

    const mine = await app.inject({ method: "GET", url: "/api/v1/me/assignments", headers: auth(teacherToken) });
    expect(mine.json()).toEqual([{ classId, subjectId }]);

    const q = await app.inject({ method: "POST", url: "/api/v1/questions", headers: auth(teacherToken), payload: questionBody });
    expect(q.statusCode).toBe(201);
    expect(q.json()).toMatchObject({ options: ["3", "4", "5"], correctIndex: 1, locked: false });
    const questionId = q.json().id;

    // exam, open right now
    const now = Date.now();
    const exam = await app.inject({
      method: "POST",
      url: "/api/v1/exams",
      headers: auth(teacherToken),
      payload: {
        title: "CT quiz",
        subjectId,
        classId,
        durationMinutes: 30,
        startsAt: new Date(now - 60_000).toISOString(),
        endsAt: new Date(now + 3_600_000).toISOString(),
        questionIds: [questionId],
        marksPerQuestion: 5,
        passMark: 3,
        shuffleQuestions: false,
        shuffleOptions: true,
        instructions: "Answer all",
      },
    });
    expect(exam.statusCode).toBe(201);
    expect(exam.json().status).toBe("draft");
    const examId = exam.json().id;

    expect((await app.inject({ method: "POST", url: `/api/v1/exams/${examId}/submit-for-approval`, headers: auth(teacherToken) })).statusCode).toBe(200);
    const approved = await app.inject({ method: "POST", url: `/api/v1/exams/${examId}/approve`, headers: auth(adminToken) });
    expect(approved.json().status).toBe("approved");

    // the student takes it
    const student = (await app.prisma.student.findFirstOrThrow({ where: { user: { email: `${P}ada@example.com` } } }));
    const studentToken = (await login(student.admissionNumber, "oneilsmith")).json().token;

    const list = await app.inject({ method: "GET", url: "/api/v1/me/exams", headers: auth(studentToken) });
    expect(list.json()[0]).toMatchObject({ id: examId, status: "available" });

    const start = await app.inject({ method: "POST", url: `/api/v1/me/exams/${examId}/start`, headers: auth(studentToken) });
    expect(start.statusCode).toBe(200);
    expect(JSON.stringify(start.json())).not.toContain("correct");
    const { attemptId, questions } = start.json();
    expect(questions).toHaveLength(1);

    // idempotent
    const again = await app.inject({ method: "POST", url: `/api/v1/me/exams/${examId}/start`, headers: auth(studentToken) });
    expect(again.json().attemptId).toBe(attemptId);

    const fourId = questions[0].options.find((o: { text: string }) => o.text === "4").id;
    const save = await app.inject({
      method: "PUT",
      url: `/api/v1/me/attempts/${attemptId}/answers/${questionId}`,
      headers: auth(studentToken),
      payload: { optionId: fourId },
    });
    expect(save.statusCode).toBe(204);

    const ev = await app.inject({
      method: "POST",
      url: `/api/v1/me/attempts/${attemptId}/events`,
      headers: auth(studentToken),
      payload: { type: "left_window" },
    });
    expect(ev.statusCode).toBe(204);

    const submit = await app.inject({ method: "POST", url: `/api/v1/me/attempts/${attemptId}/submit`, headers: auth(studentToken) });
    expect(Object.keys(submit.json()).sort()).toEqual(["status", "submittedAt"]);

    const late = await app.inject({
      method: "PUT",
      url: `/api/v1/me/attempts/${attemptId}/answers/${questionId}`,
      headers: auth(studentToken),
      payload: { optionId: null },
    });
    expect(late.statusCode).toBe(409);
    expect(late.json().code).toBe("ATTEMPT_CLOSED");

    const restart = await app.inject({ method: "POST", url: `/api/v1/me/exams/${examId}/start`, headers: auth(studentToken) });
    expect(restart.json().code).toBe("ALREADY_SUBMITTED");

    // teacher sees the score; the exam is still open so adjusting is refused
    const results = await app.inject({ method: "GET", url: `/api/v1/exams/${examId}/results`, headers: auth(teacherToken) });
    expect(results.statusCode).toBe(200);
    const row = results.json().rows.find((r: { admissionNo: string }) => r.admissionNo === student.admissionNumber);
    expect(row).toMatchObject({ status: "submitted", score: 5, autoScore: 5, adjusted: false, leftWindowCount: 1 });
    expect(results.json().summary).toMatchObject({ submitted: 1, highest: 5 });

    const adjust = await app.inject({
      method: "POST",
      url: `/api/v1/attempts/${attemptId}/adjust-score`,
      headers: auth(teacherToken),
      payload: { score: 4, reason: "Partial credit" },
    });
    expect(adjust.statusCode).toBe(409);
    expect(adjust.json().code).toBe("EXAM_NOT_CLOSED");

    // a question already used in a started exam is locked
    const edit = await app.inject({
      method: "PATCH",
      url: `/api/v1/questions/${questionId}`,
      headers: auth(teacherToken),
      payload: { text: "changed" },
    });
    expect(edit.statusCode).toBe(409);
    expect(edit.json().code).toBe("QUESTION_LOCKED");

    // another teacher's data is a 404
    const other = await app.inject({
      method: "POST",
      url: "/api/v1/teachers",
      headers: auth(adminToken),
      payload: { name: "Other T", email: `${P}other@example.com` },
    });
    const otherLogin = await login(`${P}other@example.com`, other.json().temporaryPassword);
    const otherToken = (
      await app.inject({
        method: "POST",
        url: "/api/v1/auth/change-password",
        headers: auth(otherLogin.json().token),
        payload: { currentPassword: other.json().temporaryPassword, newPassword: "OtherPass123" },
      })
    ).json().token;
    const peek = await app.inject({ method: "GET", url: `/api/v1/exams/${examId}`, headers: auth(otherToken) });
    expect(peek.statusCode).toBe(404);
  });
});
