import type { FastifyInstance } from "fastify";
import { Prisma } from "../../generated/prisma/client.js";
import { User } from "./users.types.js";
import { UserSelect } from "../../generated/prisma/models.js";

const userSelect = {
    id: true,
    email: true,
    role: true,
    isActive: true,
    mustChangePassword: true,
    createdAt: true,
    student: {
        select: {
            admissionNumber: true,
            surname: true,
            firstName: true,
        }
    },
    teacher: {
        select: {
            fullName: true,
        }
    }
} satisfies Prisma.UserSelect

export class UserRepository {
    constructor(private readonly app: FastifyInstance ){}

        async findAllUsers(){
          return await this.app.prisma.user.findMany({
                select: userSelect,
            })

        }

        async findUserById(userId: string) {
            return await this.app.prisma.user.findUnique({
                where: {
                    id: userId,
                },
                select: userSelect,
            })
        }
    }