import type { FastifyInstance } from "fastify";

export async function healthRoutes(app: FastifyInstance) {
    app.get ("/health/live", async () => {
        return {
            status: "alive",
            timestamp: new Date().toISOString(),
        };
    });

    app.get ("/health/ready", async (request, reply) => {
        try {
            await app.prisma.$queryRaw `SELECT 1`;
            return {
                status: "ready",
                database: "connected",
            }; 
        } catch (error) {
            request.log.error(error);
            return reply.status(503).send({ 
                status: "Unavailable",
                database: "disconnected",
            });
        }
    });
}