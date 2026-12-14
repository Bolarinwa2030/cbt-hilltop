import { buildApp } from "./app.js";
import { env } from "./config/env.js";
import { AttemptsService } from "./modules/attempts/attempts.service.js";

async function start() {
    
    try {
        const app = await buildApp();
        await app.listen({
            port: env.PORT,
            host: env.HOST,
        });

        // Close every attempt whose time is up (reads also do this lazily, so it is a backstop).
        const attempts = new AttemptsService(app);
        const sweeper = setInterval(() => {
            attempts.autoSubmitOverdue().catch((error) => app.log.error(error, "auto-submit sweep failed"));
        }, 30_000);
        

        const shutdown = async (signal: string) => {
            clearInterval(sweeper);
            app.log.info(`Received ${signal}. Shutting down.....`);

            try {
                await app.close();
                app.log.info("Application closed successfully.");
                process.exit(0);
            } catch (error) {
                app.log.error(error, "Error during Shutdown");
                process.exit(1);
            }
        };

        process.once("SIGINT", () => shutdown("SIGINT"));
        process.once("SIGTERM", () => shutdown("SIGTERM"));
        
    }   catch (error) {
            console.log("Application Startup Failed:",error);
            process.exit(1);
    }
}
start();