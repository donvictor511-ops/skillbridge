import { z } from "zod";

export const workSampleReportSchema = z.object({
  reason: z.enum(["stolen_work", "misleading_claim", "confidential_content", "other"]),
  details: z.string().trim().max(800).optional().transform((value) => value || null),
});
