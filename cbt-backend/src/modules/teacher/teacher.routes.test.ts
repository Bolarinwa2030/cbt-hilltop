import argon2 from "argon2";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { createTestApp } from "../../test/app.js";
import { JwtService } from "../../services/jwt.service.js";

const EMAILS = [
  "tchadmin.test@example.com",
  "tchteacher.test@example.com",
  "tchbusy.test@example.com",
  "tchnew.test@example.com",
];
const SUBJECT_NAME = "TEST-TCH-SUBJECT";
const SUBJECT_CODE = "TEST-TCH-SUB-001";
const UNKNOWN_ID = "00000000-0000-0000-0000-000000000000";

let app: FastifyInstance;
let jwtService: JwtService;

let adminUserId: string;
let teacherUserId: string;
let teacherId: string; // Teacher.id (used in URLs)
let busyTeacherId: string; // teacher who owns an exam
let classId: string;
let subjectId: string;

async function cleanup(app: FastifyInstance) {
  const users = await app.prisma.user.findMany({
    where: { email: { in: EMAILS } },
    select: { id: true },
  });
  const userIds = users.map((u) => u.id);

  const teachers = await app.prisma.teacher.findMany({
    where: { userId: { in: userIds } },
    select: { id: true },
  });
  const teacherIds = teachers.map((t) => t.id);

  const subjects = await app.prisma.subject.findMany({
    where: {
      OR: [{ name: SUBJECT_NAME }, { code: SUBJECT_CODE }],
    },
    select: { id: true },
  });
  const subjectIds = subjects.map((s) => s.id);

  // Children first, parents last
  if (teacherIds.length > 0 || subjectIds.length > 0) {
    await app.prisma.exam.deleteMany({
      where: {
        OR: [
          { createdById: { in: teacherIds } },
          { subjectId: { in: subjectIds } },
        ],
      },
    });
    await app.prisma.classSubject.deleteMany({
      where: {
        OR: [
          { teacherId: { in: teacherIds } },
          { subjectId: { in: subjectIds } },
        ],
      },
    });
  }

  if (userIds.length > 0) {
    await app.prisma.revokedToken.deleteMany({
      where: { userId: { in: userIds } },
    });
  }

  if (subjectIds.length > 0) {
    await app.prisma.subject.deleteMany({
      where: { id: { in: subjectIds } },
    });
  }

  if (teacherIds.length > 0) {
    await app.prisma.teacher.deleteMany({
      where: { id: { in: teacherIds } },
    });
  }

  if (userIds.length > 0) {
    await app.prisma.user.deleteMany({
      where: { id: { in: userIds } },
    });
  }
}

function adminToken() {
  return jwtService.signAccessToken({ id: adminUserId, role: "ADMIN" });
}

function teacherToken() {
  return jwtService.signAccessToken({ id: teacherUserId, role: "TEACHER" });
}

beforeAll(async () => {
  app = await createTestApp();
  jwtService = new JwtService(app);
  await cleanup(app);

  const passwordHash = await argon2.hash("teacherPassword123");

  const admin = await app.prisma.user.create({
    data: {
      email: "tchadmin.test@example.com",
      passwordHash,
      role: "ADMIN",
      mustChangePassword: false,
    },
  });
  adminUserId = admin.id;

  const teacherUser = await app.prisma.user.create({
    data: {
      email: "tchteacher.test@example.com",
      passwordHash,
      role: "TEACHER",
      mustChangePassword: false,
      teacher: { create: { fullName: "Test Teacher" } },
    },
    include: { teacher: true },
  });
  teacherUserId = teacherUser.id;
  teacherId = teacherUser.teacher!.id;

  const busyUser = await app.prisma.user.create({
    data: {
      email: "tchbusy.test@example.com",
      passwordHash,
      role: "TEACHER",
      mustChangePassword: false,
      teacher: { create: { fullName: "Busy Teacher" } },
    },
    include: { teacher: true },
  });
  busyTeacherId = busyUser.teacher!.id;

  const testClass = await app.prisma.class.upsert({
    where: { name: "JSS1" },
    update: {},
    create: { name: "JSS1" },
  });
  classId = testClass.id;

  const subject = await app.prisma.subject.create({
    data: {
      name: SUBJECT_NAME,
      code: SUBJECT_CODE,
    },
  });
  subjectId = subject.id;

  // The busy teacher owns one exam
  await app.prisma.exam.create({
    data: {
      title: "Busy teacher exam",
      subjectId,
      classId,
      createdById: busyTeacherId,
      durationMinutes: 30,
      startsAt: new Date(Date.now() + 60 * 60 * 1000),
      endsAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
      marksPerQuestion: 1,
      passMark: 1,
    },
  });
});

afterAll(async () => {
  try {
    await cleanup(app);
  } finally {
    await app.close();
  }
});

describe("POST /api/v1/teachers", () => {
  it("returns 401 without an Authorization header", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/teachers",
      payload: { fullName: "New Teacher", email: "tchnew.test@example.com" },
    });

    expect(response.statusCode).toBe(401);
  });

  it("returns 403 for a teacher token", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/teachers",
      headers: { authorization: `Bearer ${teacherToken()}` },
      payload: { fullName: "New Teacher", email: "tchnew.test@example.com" },
    });

    expect(response.statusCode).toBe(403);
  });

  it("returns 400 when fullName is missing", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/teachers",
      headers: { authorization: `Bearer ${adminToken()}` },
      payload: { email: "tchnew.test@example.com" },
    });

    expect(response.statusCode).toBe(400);
  });

  it("returns 201 and a temporary password for an admin", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/teachers",
      headers: { authorization: `Bearer ${adminToken()}` },
      payload: { fullName: "New Teacher", email: "tchnew.test@example.com" },
    });

    expect(response.statusCode).toBe(200);

    const body = response.json();
    expect(body.temporaryPassword).toEqual(expect.any(String));
    expect(JSON.stringify(body)).not.toContain("passwordHash");

    const user = await app.prisma.user.findUnique({
      where: { email: "tchnew.test@example.com" },
      select: { mustChangePassword: true, role: true },
    });
    expect(user?.mustChangePassword).toBe(true);
    expect(user?.role).toBe("TEACHER");
  });

  it("returns 409 when the email already exists", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/teachers",
      headers: { authorization: `Bearer ${adminToken()}` },
      payload: { fullName: "Duplicate", email: "tchteacher.test@example.com" },
    });

    expect(response.statusCode).toBe(409);
  });
});

describe("POST /api/v1/teachers/:id/reset-password", () => {
  it("returns 401 without an Authorization header", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/v1/teachers/${teacherId}/reset-password`,
    });

    expect(response.statusCode).toBe(401);
  });

  it("returns 403 for a teacher token", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/v1/teachers/${teacherId}/reset-password`,
      headers: { authorization: `Bearer ${teacherToken()}` },
    });

    expect(response.statusCode).toBe(403);
  });

  it("returns 400 for a malformed id", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/teachers/not-a-uuid/reset-password",
      headers: { authorization: `Bearer ${adminToken()}` },
    });

    expect(response.statusCode).toBe(400);
  });

  it("returns 404 for an unknown teacher", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/v1/teachers/${UNKNOWN_ID}/reset-password`,
      headers: { authorization: `Bearer ${adminToken()}` },
    });

    expect(response.statusCode).toBe(404);
  });

  it("returns 200 with a new temporary password the teacher can use", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/v1/teachers/${teacherId}/reset-password`,
      headers: { authorization: `Bearer ${adminToken()}` },
    });

    expect(response.statusCode).toBe(200);
    const { temporaryPassword } = response.json();
    expect(temporaryPassword).toEqual(expect.any(String));

    const oldLogin = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: {
        identifier: "tchteacher.test@example.com",
        password: "teacherPassword123",
      },
    });
    expect(oldLogin.statusCode).toBe(401);

    const newLogin = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: {
        identifier: "tchteacher.test@example.com",
        password: temporaryPassword,
      },
    });
    expect(newLogin.statusCode).toBe(200);
    expect(newLogin.json().requiresPasswordChange).toBe(true);
  });
});

describe("PUT /api/v1/teachers/:id/assignments", () => {
  it("returns 403 for a teacher token", async () => {
    const response = await app.inject({
      method: "PUT",
      url: `/api/v1/teachers/${teacherId}/assignments`,
      headers: { authorization: `Bearer ${teacherToken()}` },
      payload: { assignments: [] },
    });

    expect(response.statusCode).toBe(403);
  });

  it("returns 400 for an invalid assignment item", async () => {
    const response = await app.inject({
      method: "PUT",
      url: `/api/v1/teachers/${teacherId}/assignments`,
      headers: { authorization: `Bearer ${adminToken()}` },
      payload: { assignments: [{ classId: "not-a-uuid", subjectId }] },
    });

    expect(response.statusCode).toBe(400);
  });

  it("returns 404 for an unknown teacher", async () => {
    const response = await app.inject({
      method: "PUT",
      url: `/api/v1/teachers/${UNKNOWN_ID}/assignments`,
      headers: { authorization: `Bearer ${adminToken()}` },
      payload: { assignments: [{ classId, subjectId }] },
    });

    expect(response.statusCode).toBe(404);
  });

  it("returns 404 for an unknown class", async () => {
    const response = await app.inject({
      method: "PUT",
      url: `/api/v1/teachers/${teacherId}/assignments`,
      headers: { authorization: `Bearer ${adminToken()}` },
      payload: { assignments: [{ classId: UNKNOWN_ID, subjectId }] },
    });

    expect(response.statusCode).toBe(404);
  });

  it("replaces the assignments for an admin", async () => {
    const response = await app.inject({
      method: "PUT",
      url: `/api/v1/teachers/${teacherId}/assignments`,
      headers: { authorization: `Bearer ${adminToken()}` },
      payload: { assignments: [{ classId, subjectId }] },
    });

    expect(response.statusCode).toBe(200);

    const rows = await app.prisma.classSubject.findMany({
      where: { teacherId },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.classId).toBe(classId);
    expect(rows[0]?.subjectId).toBe(subjectId);
  });

  it("returns 409 when the pair is already assigned to another teacher", async () => {
    const response = await app.inject({
      method: "PUT",
      url: `/api/v1/teachers/${busyTeacherId}/assignments`,
      headers: { authorization: `Bearer ${adminToken()}` },
      payload: { assignments: [{ classId, subjectId }] },
    });

    expect(response.statusCode).toBe(409);

    const rows = await app.prisma.classSubject.findMany({
      where: { teacherId },
    });
    expect(rows).toHaveLength(1);
  });

  it("clears the assignments when an empty list is sent", async () => {
    const response = await app.inject({
      method: "PUT",
      url: `/api/v1/teachers/${teacherId}/assignments`,
      headers: { authorization: `Bearer ${adminToken()}` },
      payload: { assignments: [] },
    });

    expect(response.statusCode).toBe(200);

    const rows = await app.prisma.classSubject.findMany({
      where: { teacherId },
    });
    expect(rows).toHaveLength(0);
  });
});

// Keep these LAST: they deactivate the shared test teachers.
describe("PATCH /api/v1/teachers/:id/deactivate", () => {
  it("returns 401 without an Authorization header", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/v1/teachers/${teacherId}/deactivate`,
    });

    expect(response.statusCode).toBe(401);
  });

  it("returns 403 for a teacher token", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/v1/teachers/${teacherId}/deactivate`,
      headers: { authorization: `Bearer ${teacherToken()}` },
    });

    expect(response.statusCode).toBe(403);
  });

  it("returns 400 for a malformed id", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: "/api/v1/teachers/not-a-uuid/deactivate",
      headers: { authorization: `Bearer ${adminToken()}` },
    });

    expect(response.statusCode).toBe(400);
  });

  it("returns 404 for an unknown teacher", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/v1/teachers/${UNKNOWN_ID}/deactivate`,
      headers: { authorization: `Bearer ${adminToken()}` },
    });

    expect(response.statusCode).toBe(404);
  });

  it("returns 409 when the teacher owns exams", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/v1/teachers/${busyTeacherId}/deactivate`,
      headers: { authorization: `Bearer ${adminToken()}` },
    });

    expect(response.statusCode).toBe(409);

    const user = await app.prisma.user.findUnique({
      where: { email: "tchbusy.test@example.com" },
      select: { isActive: true },
    });
    expect(user?.isActive).toBe(true);
  });

  it("returns 200 and deactivates a teacher with no exams", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/v1/teachers/${teacherId}/deactivate`,
      headers: { authorization: `Bearer ${adminToken()}` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ id: teacherId, isActive: false });

    const user = await app.prisma.user.findUnique({
      where: { id: teacherUserId },
      select: { isActive: true },
    });
    expect(user?.isActive).toBe(false);
  });
});