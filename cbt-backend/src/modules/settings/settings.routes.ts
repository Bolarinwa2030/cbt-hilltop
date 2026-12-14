import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import authenticate from "../../middleware/authenticate.js";
import { authorizeRole } from "../../middleware/authorize-role.js";
import { SettingsRepository } from "./settings.repository.js";
import { updateSettingsSchema } from "./settings.schema.js";

const settingsRoutes: FastifyPluginAsync = async (app) => {
    const repo = new SettingsRepository(app);
    const typedApp = app.withTypeProvider<ZodTypeProvider>();

    typedApp.get("/api/v1/settings", { preHandler: [authenticate] }, async (_req, reply) => {
        return reply.status(200).send(await repo.get());
    });

    typedApp.put(
        "/api/v1/settings",
        { schema: { body: updateSettingsSchema }, preHandler: [authenticate, authorizeRole(["ADMIN"])] },
        async (req, reply) => {
            return reply.status(200).send(await repo.update(req.body));
        },
    );
};

export default settingsRoutes;
