import { z } from "zod";
import { paginationQuery } from "../../utils/pagination.js";

export const teacherCreateSchema = z.object({
    name: z.string().trim().min(1, "Name is required").max(150),
    email: z.string().trim().toLowerCase().email("Enter a valid email"),
});
export type CreateTeacherInput = z.infer<typeof teacherCreateSchema>;

export const teacherUpdateSchema = z.object({
    name: z.string().trim().min(1).max(150).optional(),
    email: z.string().trim().toLowerCase().email().optional(),
    status: z.enum(["active", "inactive"]).optional(),
});
export type UpdateTeacherInput = z.infer<typeof teacherUpdateSchema>;

export const teacherListQuerySchema = z.object({
    search: z.string().trim().min(1).optional(),
    status: z.enum(["active", "inactive"]).optional(),
    ...paginationQuery,
});
export type TeacherListQuery = z.infer<typeof teacherListQuerySchema>;

export const assignmentItemSchema = z.object({
    classId: z.string().uuid(),
    subjectId: z.string().uuid(),
});

export const replaceTeacherAssignmentsSchema = z.object({
    assignments: z.array(assignmentItemSchema).max(200),
});
export type ReplaceTeacherAssignmentsInput = z.infer<typeof replaceTeacherAssignmentsSchema>;
