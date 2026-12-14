import argon2 from "argon2";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { createTestApp } from "../../test/app.js";
import { JwtService } from "../../services/jwt.service.js";

const EMAILS = ["studentadmin.test@example.com", "stuStudent.test@example.com"];
const TEST_ADMISSION_NO = "TEST-STU-HTA-001";

let testUserId: string;
let studentUserId: string;
let testClassId: string;
let studentId: string;
let app: FastifyInstance;

async function cleanup(app?: FastifyInstance) {
  if (!app) return;

  const usersByEmail = await app.prisma.user.findMany({
    where: { email: { in: EMAILS } },
    select: { id: true },
  });

  const matchingStudents = await app.prisma.student.findMany({
    where: { admissionNumber: TEST_ADMISSION_NO },
    select: { id: true, userId: true },
  });

  const studentIds = matchingStudents.map((s) => s.id);
  const userIds = Array.from(
    new Set([
      ...usersByEmail.map((u) => u.id),
      ...matchingStudents
        .map((s) => s.userId)
        .filter((id): id is string => Boolean(id)),
    ])
  );

  if (userIds.length > 0) {
    await app.prisma.revokedToken.deleteMany({
      where: { userId: { in: userIds } },
    });
  }

  if (studentIds.length > 0 || userIds.length > 0) {
    await app.prisma.student.deleteMany({
      where: {
        OR: [
          ...(studentIds.length > 0 ? [{ id: { in: studentIds } }] : []),
          ...(userIds.length > 0 ? [{ userId: { in: userIds } }] : []),
        ],
      },
    });
  }

  if (userIds.length > 0) {
    await app.prisma.user.deleteMany({
      where: { id: { in: userIds } },
    });
  }
}

beforeAll(async () => {
  app = await createTestApp();
  await cleanup(app);

  const passwordHash = await argon2.hash("studentPassword");

  const user = await app.prisma.user.create({
    data: {
      email: "studentadmin.test@example.com",
      passwordHash,
      role: "ADMIN",
      mustChangePassword: false,
    },
  });
  testUserId = user.id;

  const testClass = await app.prisma.class.upsert({
    where: {
      name: "JSS1",
    },
    update: {},
    create: {
      name: "JSS1"
    },
  });
  testClassId = testClass.id;

  const student = await app.prisma.user.create({
    data: {
      email: "stuStudent.test@example.com",
      passwordHash,
      role: "STUDENT",
      mustChangePassword: false,
      student: {
        create: {
          admissionNumber: TEST_ADMISSION_NO,
          surname: "Ojo",
          firstName: "Kayode",
          gender: "MALE",
          class: {
            connect: {
              id: testClass.id,
            },
          },
        },
      },
    },
    include: { student: true },
  });
  studentUserId = student.id;
  studentId = student.student!.id;
});

afterAll(async () => {
  try {
    await cleanup(app);
  } finally {
    await app?.close();
  }
});

describe("POST /api/v1/students", () => {
  it("return Unauthorized 403", async () => {
    const jwtService = new JwtService(app);
    const studentToken = jwtService.signAccessToken({
      id: studentUserId,
      role: "STUDENT",
    });
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/students",
      headers: {
        authorization: `Bearer ${studentToken}`,
      },
      payload: {
        admissionNumber: "TEST-STU-HTA-002",
        surname: "Test",
        firstName: "Student",
        gender: "MALE",
        classId: testClassId,
      },
    });
    expect(response.statusCode).toBe(403);
  });

  it("return missing or invalid 401", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/students",
      headers: {
        authorization: "Bearer this-is-an-unauthenticated user",
      },
    });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      message: "Invalid or Expired token",
    });
  });

  it("return admissionNUmber already exist", async () => {
    const jwtService = new JwtService(app);
    const adminToken = jwtService.signAccessToken({
      id: testUserId,
      role: "ADMIN",
    });
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/students",
      headers: {
        authorization: `Bearer ${adminToken}`,
      },
      payload: {
        admissionNumber: TEST_ADMISSION_NO,
        surname: "Test",
        firstName: "Duplicate",
        gender: "MALE",
        classId: testClassId,
      },
    });
    expect(response.statusCode).toBe(409);
  });

  it("return validation error", async () => {
    const jwtService = new JwtService(app);
    const admToken = jwtService.signAccessToken({
      id: testUserId,
      role: "ADMIN",
    });
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/students/malformed-student-uuid",
      headers: {
        authorization: `Bearer ${admToken}`,
      },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      code: "FST_ERR_VALIDATION",
      error: "Bad Request",
      message: "params/id Invalid UUID",
      statusCode: 400,
    });
  });

  it("return test for pagination", async () => {
    const jwtService = new JwtService(app);
    const padmToken = jwtService.signAccessToken({
      id: testUserId,
      role: "ADMIN",
    });

    const response = await app.inject({
      method: "GET",
      url: "/api/v1/students?page=2&pageSize=10",
      headers: {
        authorization: `Bearer ${padmToken}`,
      },
    });
    expect(response.statusCode).toBe(200);
  });

  it("return search filtering", async () => {
    const jwtService = new JwtService(app);
    const sfilToken = jwtService.signAccessToken({
      id: testUserId,
      role: "ADMIN",
    });
    const result = await app.inject({
      method: "GET",
      url: "/api/v1/students?search=john",
      headers: {
        authorization: `Bearer ${sfilToken}`,
      },
    });
    expect(result.statusCode).toBe(200);
  });

  it("return retrieve students list", async () => {
    const jwtService = new JwtService(app);
    const reToken = jwtService.signAccessToken({
      id: testUserId,
      role: "ADMIN",
    });
    const result = await app.inject({
      method: "GET",
      url: "/api/v1/students",
      headers: {
        authorization: `Bearer ${reToken}`,
      },
    });
    expect(result.statusCode).toBe(200);
  });

  it("return deactivate student successfully", async () => {
    const jwtService = new JwtService(app);
    const adToken = jwtService.signAccessToken({
      id: testUserId,
      role: "ADMIN",
    });
    const response = await app.inject({
      method: "DELETE",
      url: `/api/v1/students/${studentId}`,
      headers: {
        authorization: `Bearer ${adToken}`,
      },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      id: studentId,
      isActive: false,
    });
  });
});