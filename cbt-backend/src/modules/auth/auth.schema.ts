import { z } from "zod";

export const loginSchema = z.object({
    identifier: z.string().trim().min(1, "Identifier is required"),
    password: z.string().min(1, "Password is required"),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z
    .object({
        currentPassword: z.string().min(1, "Current password is required"),
        newPassword: z.string().min(8, "Must have at least 8 characters"),
    })
    .refine((data) => data.currentPassword !== data.newPassword, {
        message: "New password must be different from the current password",
        path: ["newPassword"],
    });
export type ChangePassword = z.infer<typeof changePasswordSchema>;
