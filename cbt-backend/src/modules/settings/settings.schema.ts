import { z } from "zod";

export const TERMS = ["First term", "Second term", "Third term"] as const;

export const updateSettingsSchema = z
    .object({
        schoolName: z.string().trim().min(1).max(200),
        motto: z.string().trim().max(300).default(""),
        session: z.string().trim().regex(/^\d{4}\/\d{4}$/, "Use the form 2026/2027"),
        term: z.enum(TERMS),
        requireStudentPasswordChange: z.boolean().default(false),
    })
    .refine(
        (s) => {
            const [a, b] = s.session.split("/").map(Number);
            return b === a + 1;
        },
        { message: "Session years must be consecutive, e.g. 2026/2027", path: ["session"] },
    );

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
