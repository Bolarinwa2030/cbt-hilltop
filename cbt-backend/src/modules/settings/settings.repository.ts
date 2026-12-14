import type { FastifyInstance } from "fastify";
import type { UpdateSettingsInput } from "./settings.schema.js";

const settingSelect = {
    schoolName: true,
    motto: true,
    session: true,
    term: true,
    requireStudentPasswordChange: true,
} as const;

export class SettingsRepository {
    constructor(private readonly app: FastifyInstance) {}

    /** The settings row is a singleton; create it with defaults on first read. */
    async get() {
        return this.app.prisma.setting.upsert({
            where: { id: "school" },
            update: {},
            create: { id: "school" },
            select: settingSelect,
        });
    }

    async update(input: UpdateSettingsInput) {
        return this.app.prisma.setting.upsert({
            where: { id: "school" },
            update: input,
            create: { id: "school", ...input },
            select: settingSelect,
        });
    }
}
