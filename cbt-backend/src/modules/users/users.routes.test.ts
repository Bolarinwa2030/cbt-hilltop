import argon2 from "argon2";
import { describe, it, expect, beforeAll, afterAll  } from "vitest";
import type { FastifyInstance } from "fastify";
import { createTestApp } from "../../test/app.js";
import { JwtService } from "../../services/jwt.service.js";
import authenticate from "../../middleware/authenticate.js";

let testUserId: string;
let studentUserId: string;

let app: FastifyInstance;

const EMAILS = ["useradmin.test@example.com", "userStudent.test@example.com"];

async function cleanup(app: FastifyInstance) {
  const old = await app.prisma.user.findMany({
    where: { email: { in: EMAILS } },
    select: { id: true },
  });
  const ids = old.map((u) => u.id);

  await app.prisma.revokedToken.deleteMany({ where: { userId: { in: ids } } });
  await app.prisma.student.deleteMany({ where: { userId: { in: ids } } });
  await app.prisma.user.deleteMany({ where: { id: { in: ids } } });
}

beforeAll(async () =>  {
    app = await createTestApp();
    await cleanup(app);


    const passwordHash = await argon2.hash("userPassword");

    const user = await app.prisma.user.create({
        data: {
            email: "useradmin.test@example.com",
            passwordHash,
            role: "ADMIN",
            mustChangePassword: false,
        },
    });
    testUserId = user.id;

    const testClass = await app.prisma.class.upsert({
    where: {
        name: "JSS1"
    },
    update: {},
    create: {
        name: "JSS1"
    }
});

    const student = await app.prisma.user.create({
        data: {
            email: "userStudent.test@example.com",
            passwordHash,
            role: "STUDENT",
            mustChangePassword: false,

            student: {
               create: {
                admissionNumber: "TEST-STU-ADM-001",
                surname: "Bolarinwa",
                firstName: "Gbolahan",
                gender: "MALE",
                class: {
                    connect: {
                        id: testClass.id
                    }
                }

               }
            }
        }
    });
    studentUserId = student.id;
});

afterAll(async () => {
    await cleanup(app);
  try {
    await app.prisma.revokedToken.deleteMany({
      where: { userId: { in: [testUserId, studentUserId] } },
    });

    await app.prisma.student.deleteMany({
      where: { admissionNumber: "TEST-STU-ADM-001" },
    });

    await app.prisma.user.deleteMany({
      where: {
        email: { in: ["useradmin.test@example.com", "userStudent.test@example.com"] },
      },
    });
  } finally {
    await app.close();
  }
});


describe("GET /api/v1/users", () => {
    it("return no Authorization Header", async() => {
        const response = await app.inject({
            method: "GET",
            url: "/api/v1/users",
        });
    
    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
        message: "Missing or invalid Authorization"
    })
    })

    it("return 403 Forbidden", async() => {
        const jwtService = new JwtService(app);
        const accessToken = jwtService.signAccessToken({
            id: studentUserId,
            role: "STUDENT",
        })
        const response = await app.inject({
            method: "GET",
            url: "/api/v1/users",
            headers: {
                authorization: `Bearer ${accessToken}`
            }
        });
        expect(response.statusCode).toBe(403);
        expect(response.json()).toEqual({
            message: "Forbidden"
        })
    })

    it("return  user", async() => {
        const jwtService = new JwtService(app);
        const adminToken = jwtService.signAccessToken({
            id: testUserId,
            role: "ADMIN",
        })

        const response = await app.inject({
            method: "GET",
            url: "/api/v1/users",
            headers: {
                authorization: `Bearer ${adminToken}`
            }
        })
        expect(response.statusCode).toBe(200);
        expect(JSON.stringify(response.json())).not.toContain("passwordHash");
    })
it ("return non existent user ", async() => {
    const jwtService = new JwtService(app);
    const admToken = jwtService.signAccessToken({
        id: testUserId,
        role: "ADMIN",
    })

    const response = await app.inject({
        method: "GET",
        url: "/api/v1/users/non-existent-user-id",
        headers: {
            authorization: `Bearer ${admToken}`
        },
    });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
        message: "User not found",
        error: "Not Found",
        statusCode: 404,
    })

})
    
})