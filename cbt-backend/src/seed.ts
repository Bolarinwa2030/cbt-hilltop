import argon2 from "argon2";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.js";
import { env } from "./config/env.js";

// Creates the first admin account and the school settings row. Safe to run again:
// it never overwrites an existing admin's password.
//
//   SEED_ADMIN_EMAIL=admin@hilltop.school SEED_ADMIN_PASSWORD='ChangeMe12345' npx tsx src/seed.ts
const email = (process.env.SEED_ADMIN_EMAIL ?? "admin@hilltop.school").trim().toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD ?? "Baseball@20";

async function main() {
    if (password.length < 8) throw new Error("SEED_ADMIN_PASSWORD must be at least 8 characters");

    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });

    try {
        const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });

        if (existing) {
            console.log(`Admin ${email} already exists, left unchanged.`);
        } else {
            await prisma.user.create({
                data: {
                    email,
                    displayName: "Administrator",
                    passwordHash: await argon2.hash(password),
                    role: "ADMIN",
                    isActive: true,
                    // Set to true if you want the admin forced to pick a new password at first login.
                    mustChangePassword: false,
                },
            });
            console.log(`Created admin ${email}.`);
        }

        await prisma.setting.upsert({ where: { id: "school" }, update: {}, create: { id: "school" } });
        console.log("School settings ready.");
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
});