import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { AuthRepository } from "./auth.repository.js";
import { JwtService } from "../../services/jwt.service.js";
import { AuthService } from "./auth.service.js";
import { AuthController } from "./auth.controller.js";
import { changePasswordSchema, loginSchema } from "./auth.schema.js";
import { authenticateAny } from "../../middleware/authenticate.js";
import { SettingsRepository } from "../settings/settings.repository.js";

const authRoutes: FastifyPluginAsync = async (app) => {
    const authService = new AuthService(
        new AuthRepository(app),
        new JwtService(app),
        new SettingsRepository(app),
    );
    const authController = new AuthController(authService);
    const typedApp = app.withTypeProvider<ZodTypeProvider>();

    typedApp.post("/api/v1/auth/login", { schema: { body: loginSchema } }, authController.login);

    typedApp.get("/api/v1/auth/me", { preHandler: authenticateAny }, authController.me);

    typedApp.post(
        "/api/v1/auth/change-password",
        { schema: { body: changePasswordSchema }, preHandler: authenticateAny },
        authController.changePassword,
    );

    typedApp.post("/api/v1/auth/logout", { preHandler: authenticateAny }, authController.logOut);
};

export default authRoutes;
