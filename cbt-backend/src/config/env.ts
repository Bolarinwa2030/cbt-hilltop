import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
    NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),


    PORT: z.coerce.number().int().positive().default(3000),


    HOST: z.string().default("0.0.0.0"),

    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),


    CORS_ORIGIN: z.string().default("http://localhost:5173"),

    JWT_SECRET: z.string().min(32, "JWT_SECRET mut be at least 32 characters"),
});

// Validate using safeParse
const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
    console.error("Invalid environment configuration:"),

    console.error(z.treeifyError(parsedEnv.error));

    process.exit(1);
}

export const env = parsedEnv.data;

export type Env = z.infer<typeof envSchema>;