import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import argon2 from "argon2";
import { createTestApp } from "../../test/app.js";
import { JwtService } from "../../services/jwt.service.js";
import authenticate from "../../middleware/authenticate.js";

const TEST_EMAILS = ["login.test@example.com", "student.test@example.com"];
const TEST_ADMISSION_NO = "TEST-ADM-001";

let testUserId: string;
let studentUserId: string;
let app: FastifyInstance;

async function cleanup(app?: FastifyInstance) {
  if (!app) return;

  const usersByEmail = await app.prisma.user.findMany({
    where: { email: { in: TEST_EMAILS } },
    select: { id: true },
  });

  const staleStudents = await app.prisma.student.findMany({
    where: { admissionNumber: TEST_ADMISSION_NO },
    select: { id: true, userId: true },
  });

  const userIds = Array.from(
    new Set([
      ...usersByEmail.map((u) => u.id),
      ...staleStudents.map((s) => s.userId).filter(Boolean),
    ])
  );

  if (userIds.length > 0) {
    await app.prisma.revokedToken.deleteMany({
      where: { userId: { in: userIds } },
    });
    await app.prisma.student.deleteMany({
      where: { userId: { in: userIds } },
    });
    await app.prisma.teacher.deleteMany({
      where: { userId: { in: userIds } },
    });
    await app.prisma.user.deleteMany({
      where: { id: { in: userIds } },
    });
  }

  await app.prisma.student.deleteMany({
    where: { admissionNumber: TEST_ADMISSION_NO },
  });
}

beforeAll(async () => {
  app = await createTestApp();
  await cleanup(app);

  app.get(
    "/api/v1/test/protected",
    { preHandler: authenticate },
    async (request) => {
      return { user: request.user };
    }
  );

  const passwordHash = await argon2.hash("correctPassword123");

  const user = await app.prisma.user.create({
    data: {
      email: "login.test@example.com",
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

  const student = await app.prisma.user.create({
    data: {
      email: "student.test@example.com",
      role: "STUDENT",
      passwordHash,
      mustChangePassword: false,
      student: {
        create: {
          admissionNumber: TEST_ADMISSION_NO,
          surname: "Adebayo",
          firstName: "Test",
          gender: "MALE",
          class: {
            connect: {
              id: testClass.id,
            },
          },
        },
      },
    },
  });
  studentUserId = student.id;
});

afterAll(async () => {
  try {
    await cleanup(app);
  } finally {
    await app?.close();
  }
});

describe("POST /api/v1/auth/login", () => {
  it("return 400 when identifier is missing", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: {
        password: "temporaryPassword",
      },
    });

    expect(response.statusCode).toBe(400);
  });

  it("return 400 when password is missing", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: {
        identifier: "CBT/2026/001",
      },
    });

    expect(response.statusCode).toBe(400);
  });

  it("return 401 when identifier does not exists", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: {
        identifier: "CBT/2026/001",
        password: "wrongPassword",
      },
    });
    expect(response.statusCode).toBe(401);
  });

  it("return 401 when password is Incorrect", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: {
        identifier: "login.test@example.com",
        password: "wrongPassword123",
      },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      statusCode: 401,
      error: "Unauthorized",
      message: "Invalid credentials",
    });
  });

  it("return 200 when it login successful", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: {
        identifier: "login.test@example.com",
        password: "correctPassword123",
      },
    });
    expect(response.statusCode).toBe(200);

    const body = response.json();
    expect(body.requiresPasswordChange).toBe(false);
    expect(body.token).toEqual(expect.any(String));
  });

  it("return if a valid access token", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: {
        identifier: "login.test@example.com",
        password: "correctPassword123",
      },
    });

    const body = response.json();
    const jwtService = new JwtService(app);
    const payload = jwtService.verifyAccessToken(body.token);

    expect(payload.sub).toBe(String(testUserId));
    expect(payload.tokenType).toBe("ACCESS");
    expect(payload.role).toBe("ADMIN");
  });
});

describe("Authentication middleware", () => {
  it("should return 401 when authoriztion header is missing", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/test/protected",
    });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      message: "Missing or invalid Authorization",
    });
  });

  it("should return 401 when the Bearer token is invalid", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/test/protected",
      headers: {
        authorization: "Bearer this.is.not-a-real-token",
      },
    });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      message: "Invalid or Expired token",
    });
  });

  it("Should return 200 Valid Token", async () => {
    const jwtService = new JwtService(app);
    const token = jwtService.signAccessToken({
      id: testUserId,
      role: "ADMIN",
    });
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/test/protected",
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().user).toMatchObject({
      sub: String(testUserId),
      role: "ADMIN",
      tokenType: "ACCESS",
    });
  });

  it("should return 401, this is not the valid token", async () => {
    const jwtService = new JwtService(app);
    const ptoken = jwtService.signPasswordChangeToken({
      id: testUserId,
    });

    const response = await app.inject({
      method: "GET",
      url: "/api/v1/test/protected",
      headers: {
        authorization: `Bearer ${ptoken}`,
      },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      message: "Invalid or Expired token",
    });
  });

  it("return if user is Admin", async () => {
    const jwtService = new JwtService(app);
    const adminToken = jwtService.signAccessToken({
      id: testUserId,
      role: "ADMIN",
    });
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/admin/users",
      headers: {
        authorization: `Bearer ${adminToken}`,
      },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      message: "Admin access granted",
    });
  });

  it("return if User is not Admin", async () => {
    const jwtService = new JwtService(app);
    const studentToken = jwtService.signAccessToken({
      id: studentUserId,
      role: "STUDENT",
    });
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/admin/users",
      headers: {
        authorization: `Bearer ${studentToken}`,
      },
    });
    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      message: "Forbidden",
    });
  });

  it("return no access token", async () => {
    const jwtService = new JwtService(app);
    const nToken = jwtService.signPasswordChangeToken({
      id: testUserId,
    });
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: {
        authorization: `Bearer ${nToken}`,
      },
    });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      message: "Invalid or Expired token",
    });
  });

  it("return the authenticated User's information", async () => {
    const jwtService = new JwtService(app);
    const aToken = jwtService.signAccessToken({
      id: testUserId,
      role: "ADMIN",
    });
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: {
        authorization: `Bearer ${aToken}`,
      },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      user: {
        id: testUserId,
        email: "login.test@example.com",
        role: "ADMIN",
        isActive: true,
        mustChangePassword: false,
        student: null,
        teacher: null,
      },
    });
    expect(response.json()).not.toHaveProperty("passwordHash");
  });

  it("return the user does not exist in the database", async () => {
    const jwtService = new JwtService(app);
    const mToken = jwtService.signAccessToken({
      id: "00000000-0000-0000-0000-000000000000",
      role: "ADMIN",
    });
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: {
        authorization: `Bearer ${mToken}`,
      },
    });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      message: "User not found",
    });
  });
});

describe("POST /api/v1/auth/change-password", () => {
  it("return NO authorization header", async () => {
    const body = {
      currentPassword: "oldPassword123",
      newPassword: "newPassword123",
    };
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/change-password",
      payload: body,
    });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      message: "Invalid token",
    });
  });

  it("should reject an Access Token", async () => {
    const jwtService = new JwtService(app);
    const accessToken = jwtService.signAccessToken({
      id: studentUserId,
      role: "STUDENT",
    });

    const body = {
      currentPassword: "oldPassword123",
      newPassword: "newPassword123",
    };

    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/change-password",
      payload: body,
      headers: {
        authorization: `Bearer ${accessToken}`,
      },
    });
    expect(response.statusCode).toBe(401);
  });

  it("return invalid password_change token", async () => {
    const body = {
      currentPassword: "oldPassword123",
      newPassword: "newPassword123",
    };
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/change-password",
      payload: body,
      headers: {
        authorization: "Bearer invalid",
      },
    });
    expect(response.statusCode).toBe(401);
  });

  it("return password changed succesfully", async () => {
    const jwtService = new JwtService(app);
    const changePasswordToken = jwtService.signPasswordChangeToken({
      id: studentUserId,
    });
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/change-password",
      headers: {
        authorization: `Bearer ${changePasswordToken}`,
      },
      payload: {
        currentPassword: "correctPassword123",
        newPassword: "newPassword123",
      },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toHaveProperty("token");
    expect(typeof response.json().token).toBe("string");
  });

  it("return Revocation test result", async () => {
    const jwtService = new JwtService(app);
    const accessToken = jwtService.signAccessToken({
      id: studentUserId,
      role: "STUDENT",
    });
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/logout",
      headers: {
        authorization: `Bearer ${accessToken}`,
      },
    });
    const result = await app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: {
        authorization: `Bearer ${accessToken}`,
      },
    });
    expect(response.statusCode).toBe(200);
    expect(result.statusCode).toBe(401);
  });
});