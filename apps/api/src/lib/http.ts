import { z } from 'zod';

// Shared query parsing for list endpoints: ?page=1&pageSize=20&search=abc
export const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
});

export type ListQuery = z.infer<typeof listQuery>;

export const pageArgs = (q: ListQuery) => ({ skip: (q.page - 1) * q.pageSize, take: q.pageSize });

export const paged = <T>(items: T[], total: number, q: ListQuery) => ({
  items,
  total,
  page: q.page,
  pageSize: q.pageSize,
  pages: Math.max(1, Math.ceil(total / q.pageSize)),
});

// Optional text field from a form: "" becomes null so it clears the value.
export const optText = (max = 2000) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

// Accepts "2025-07-01" or a full ISO string.
export const dateField = z.coerce.date();
export const optDate = z
  .union([z.literal(''), z.null(), z.coerce.date()])
  .optional()
  .transform((v) => (v instanceof Date ? v : v === undefined ? undefined : null));
export const optNumber = z
  .union([z.literal(''), z.null(), z.coerce.number()])
  .optional()
  .transform((v) => (typeof v === 'number' ? v : v === undefined ? undefined : null));

/**
 * Parses a PATCH body: only the fields actually sent are returned. (Zod 4 applies
 * `.default()` values even to optional fields, which would silently reset data.)
 */
export function parsePatch<T extends z.ZodObject>(schema: T, body: unknown): Partial<z.output<T>> {
  const input = (body ?? {}) as Record<string, unknown>;
  const parsed = schema.partial().parse(input) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(parsed).filter(([k]) => k in input)) as Partial<z.output<T>>;
}
