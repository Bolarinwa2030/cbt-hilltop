import { z } from "zod";
import { Gender } from "../../generated/prisma/enums.js";
import { paginationQuery } from "../../utils/pagination.js";

// Forms send "" for an empty optional field; treat that as "not given".
const blankToUndefined = <T extends z.ZodType>(schema: T) =>
    z
        .preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), schema.optional())
        .optional();

// "male", "Male" and "MALE" are all accepted.
const gender = z.preprocess(
    (v) => (typeof v === "string" ? v.trim().toUpperCase() : v),
    z.enum(Gender),
);

const optionalEmail = blankToUndefined(z.string().trim().toLowerCase().email("Enter a valid email"));
const optionalName = blankToUndefined(z.string().trim().min(1).max(200));
const optionalPhone = blankToUndefined(z.string().trim().min(1).max(30));

export const createStudentSchema = z.object({
    surname: z.string().trim().min(1, "Surname is required").max(100),
    firstName: z.string().trim().min(1, "First name is required").max(100),
    classId: z.string().uuid(),
    gender,
    email: optionalEmail,
    parentName: optionalName,
    parentPhone: optionalPhone,
});
export type CreateStudentInput = z.infer<typeof createStudentSchema>;

export const updateStudentSchema = z.object({
    surname: z.string().trim().min(1).max(100).optional(),
    firstName: z.string().trim().min(1).max(100).optional(),
    classId: z.string().uuid().optional(),
    gender: gender.optional(),
    email: optionalEmail,
    parentName: optionalName,
    parentPhone: optionalPhone,
    status: z.enum(["active", "inactive"]).optional(),
});
export type UpdateStudentInput = z.infer<typeof updateStudentSchema>;

export const studentListFilterSchema = z.object({
    classId: z.string().uuid().optional(),
    status: z.enum(["active", "inactive"]).optional(),
    search: z.string().trim().min(1).optional(),
    ...paginationQuery,
});
export type StudentListFilter = z.infer<typeof studentListFilterSchema>;

export const bulkStudentsSchema = z.object({
    students: z.array(z.record(z.string(), z.unknown())).min(1).max(1000),
});
export type BulkStudentsInput = z.infer<typeof bulkStudentsSchema>;