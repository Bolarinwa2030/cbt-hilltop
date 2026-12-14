import { z } from "zod";
import { paginationQuery } from "../../utils/pagination.js";

export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 5;

export const optionsSchema = z
    .array(z.string().trim().min(1, "Options cannot be blank"))
    .min(MIN_OPTIONS, "Give at least 2 options")
    .max(MAX_OPTIONS, "Give at most 5 options")
    .refine((opts) => new Set(opts.map((o) => o.toLowerCase())).size === opts.length, {
        message: "Options must be different from each other",
    });

const questionBody = z.object({
    text: z.string().trim().min(1, "Question text is required").max(5000),
    options: optionsSchema,
    correctIndex: z.number().int().min(0),
});

const withValidIndex = <T extends { options: string[]; correctIndex: number }>(q: T) =>
    q.correctIndex < q.options.length;
const indexError = { message: "Correct answer must be one of the options", path: ["correctIndex"] };

export const createQuestionSchema = questionBody
    .extend({ subjectId: z.string().uuid(), classId: z.string().uuid() })
    .refine(withValidIndex, indexError);
export type CreateQuestionInput = z.infer<typeof createQuestionSchema>;

export const updateQuestionSchema = z
    .object({
        subjectId: z.string().uuid().optional(),
        classId: z.string().uuid().optional(),
        text: z.string().trim().min(1).max(5000).optional(),
        options: optionsSchema.optional(),
        correctIndex: z.number().int().min(0).optional(),
    })
    .refine((q) => !q.options || q.correctIndex !== undefined, {
        message: "Send correctIndex together with options",
        path: ["correctIndex"],
    })
    .refine((q) => !q.options || q.correctIndex === undefined || q.correctIndex < q.options.length, indexError);
export type UpdateQuestionInput = z.infer<typeof updateQuestionSchema>;

export const listQuestionsQuerySchema = z.object({
    subjectId: z.string().uuid().optional(),
    classId: z.string().uuid().optional(),
    search: z.string().trim().min(1).optional(),
    ...paginationQuery,
});
export type ListQuestionsQuery = z.infer<typeof listQuestionsQuerySchema>;

export const bulkQuestionsSchema = z.object({
    subjectId: z.string().uuid(),
    classId: z.string().uuid(),
    questions: z.array(questionBody.refine(withValidIndex, indexError)).min(1).max(500),
});
export type BulkQuestionsInput = z.infer<typeof bulkQuestionsSchema>;
