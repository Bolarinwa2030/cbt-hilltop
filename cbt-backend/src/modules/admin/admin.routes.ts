import type { FastifyInstance } from "fastify";
import authenticate from "../../middleware/authenticate.js";
import { authorizeRole } from "../../middleware/authorize-role.js"

export default async function adminRoutes (app: FastifyInstance) {
    app.get(
  "/api/v1/admin/users",
  {
    preHandler: [
      authenticate,
      authorizeRole(["ADMIN"]),
    ],
  },
  async () => {
    return { message: "Admin access granted"};
  }
);
}