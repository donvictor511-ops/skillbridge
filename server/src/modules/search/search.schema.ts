import { z } from "zod";

export const globalSearchSchema = z.object({
  q: z.string().trim().min(2).max(100),
  page: z.coerce.number().int().min(1).max(100).default(1),
});
export type GlobalSearchQuery = z.infer<typeof globalSearchSchema>;
