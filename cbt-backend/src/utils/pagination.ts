import { z } from "zod";

export const paginationQuery = {
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

export const idParam = z.object({ id: z.string().uuid() });

export function pageOf<T>(items: T[], total: number, page: number, pageSize: number) {
    return { items, page, pageSize, total };
}
