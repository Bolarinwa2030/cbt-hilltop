import { buildApp } from "../app.js";

export async function createTestApp() {
    const app = await buildApp();

    return app;
}