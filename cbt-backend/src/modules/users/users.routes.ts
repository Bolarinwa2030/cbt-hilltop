import type { FastifyPluginAsync } from "fastify";
import { UserRepository } from "./users.repository.js";
import { UserService } from "./users.service.js";
import { UserController } from "./users.controller.js";
import authenticate from "../../middleware/authenticate.js";
import { authorizeRole } from "../../middleware/authorize-role.js";
import { ZodTypeProvider } from "fastify-type-provider-zod";


const userRoutes: FastifyPluginAsync = async (app) => {
      const userRepository = new UserRepository (app);
      const userService = new UserService (userRepository);
      const userController = new UserController(userService);
      const typedApp = app.withTypeProvider<ZodTypeProvider>();

  

  typedApp.get ("/api/v1/users", {
    preHandler: [authenticate, authorizeRole(["ADMIN"])]
  },
  userController.users.bind(userController)
);


  typedApp.get<{Params: {id: string}}> ("/api/v1/users/:id", {
    preHandler: [authenticate, authorizeRole(["ADMIN"])]
  },
  userController.usersId.bind(userController))

}

export default userRoutes;
