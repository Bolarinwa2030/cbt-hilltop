import { z } from "zod";
import { ExamStatus } from "../../generated/prisma/enums.js";
import { paginationQuery } from "../../utils/pagination.js";

export const createExamSchema = z
    .object({
        title: z.string().trim().min(1, "Title is required").max(200),
        subjectId: z.string().uuid(),
        classId: z.string().uuid(),
        durationMinutes: z.number().int().min(1).max(300),
        startsAt: z.coerce.date(),
        endsAt: z.coerce.date(),
        questionIds: z.array(z.string().uuid()).max(200).default([]),
        marksPerQuestion: z.number().int().min(1),
        passMark: z.number().int().min(0),
        shuffleQuestions: z.boolean().default(false),
        shuffleOptions: z.boolean().default(false),
        instructions: z.string().trim().max(5000).optional(),
    })
    .refine((e) => e.endsAt > e.startsAt, {
        message: "End time must be after start time",
        path: ["endsAt"],
    })
    .refine((e) => new Set(e.questionIds).size === e.questionIds.length, {
        message: "Duplicate questions are not allowed",
        path: ["questionIds"],
    })
    // an empty draft can have any pass mark; it is re-checked when submitting
    .refine((e) => e.questionIds.length === 0 || e.passMark <= e.marksPerQuestion * e.questionIds.length, {
        message: "Pass mark cannot exceed the total marks",
        path: ["passMark"],
    });
export type CreateExamInput = z.infer<typeof createExamSchema>;

// the API speaks lower_case (pending_approval); the database enum is UPPER_CASE
const statusParam = z
    .string()
    .transform((s) => s.toUpperCase())
    .pipe(z.enum(ExamStatus));

export const listExamsQuerySchema = z.object({
    status: statusParam.optional(),
    subjectId: z.string().uuid().optional(),
    classId: z.string().uuid().optional(),
    search: z.string().trim().min(1).optional(),
    ...paginationQuery,
});
export type ListExamsFilter = z.infer<typeof listExamsQuerySchema>;

export const updateExamSchema = z
    .object({
        title: z.string().trim().min(1).max(200).optional(),
        instructions: z.string().trim().max(5000).optional().nullable(),
        subjectId: z.string().uuid().optional(),
        classId: z.string().uuid().optional(),
        durationMinutes: z.number().int().min(1).max(300).optional(),
        startsAt: z.coerce.date().optional(),
        endsAt: z.coerce.date().optional(),
        marksPerQuestion: z.number().int().min(1).optional(),
        passMark: z.number().int().min(0).optional(),
        shuffleQuestions: z.boolean().optional(),
        shuffleOptions: z.boolean().optional(),
        questionIds: z.array(z.string().uuid()).max(200).optional(),
    })
    .refine((e) => !e.questionIds || new Set(e.questionIds).size === e.questionIds.length, {
        message: "Duplicate questions are not allowed",
        path: ["questionIds"],
    })
    .refine((e) => !e.startsAt || !e.endsAt || e.endsAt > e.startsAt, {
        message: "End time must be after start time",
        path: ["endsAt"],
    });
export type UpdateExamInput = z.infer<typeof updateExamSchema>;

export const rejectExamSchema = z.object({
    comment: z.string().trim().min(1, "A comment is required"),
});
export type RejectExamInput = z.infer<typeof rejectExamSchema>;
