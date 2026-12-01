import { z } from "zod";
import { isSafeHttpsUrl } from "../../../lib/url";
import type { WorkSampleType, ProfileVisibility } from "../../../types/profile";

// These checks give FAST feedback. The server repeats every one of them and is
// the real authority. The numbers must match the server.
export const MAX_PROJECTS = 20;
export const MAX_PROJECT_SKILLS = 10;
export const MAX_FEATURED_WORK_SAMPLES = 3;

export const workSampleTypeOptions: { value: WorkSampleType; label: string }[] = [
  { value: "project", label: "Project" },
  { value: "design", label: "Design or creative work" },
  { value: "writing", label: "Writing or publication" },
  { value: "marketing_campaign", label: "Marketing campaign" },
  { value: "product", label: "Product" },
  { value: "service", label: "Service" },
  { value: "video_media", label: "Video or media" },
  { value: "case_study", label: "Case study" },
  { value: "achievement", label: "Achievement" },
  { value: "other", label: "Other work" },
];

export const workSampleLinkLabels: Record<WorkSampleType, {
  workLabel: string;
  workHint: string;
  sourceLabel: string;
  sourceHint: string;
}> = {
  project: {
    workLabel: "Live website or demo link (optional)",
    workHint: "Add the deployed site visitors can open. Use https://",
    sourceLabel: "Code repository link (optional)",
    sourceHint: "Add GitHub, GitLab, or another source code link. Use https://",
  },
  design: {
    workLabel: "Portfolio or design preview link (optional)",
    workHint: "Link to the design or portfolio page. Use https://",
    sourceLabel: "Source or supporting link (optional)",
    sourceHint: "Only share source material you have permission to publish.",
  },
  writing: {
    workLabel: "Article or publication link (optional)",
    workHint: "Link to the published writing. Use https://",
    sourceLabel: "Source or supporting link (optional)",
    sourceHint: "Add an approved reference or supporting source. Use https://",
  },
  marketing_campaign: {
    workLabel: "Campaign or case study link (optional)",
    workHint: "Link to a public campaign or case study. Use https://",
    sourceLabel: "Source or supporting link (optional)",
    sourceHint: "Only share campaign materials you have permission to publish.",
  },
  product: {
    workLabel: "Product page or demo link (optional)",
    workHint: "Link to the product page visitors can open. Use https://",
    sourceLabel: "Source or supporting link (optional)",
    sourceHint: "Add a public product reference or supporting source. Use https://",
  },
  service: {
    workLabel: "Service page or example link (optional)",
    workHint: "Link to the service page or a public example. Use https://",
    sourceLabel: "Source or supporting link (optional)",
    sourceHint: "Only share source material you have permission to publish.",
  },
  video_media: {
    workLabel: "Video or media sample link (optional)",
    workHint: "Link to a public video or media sample. Use https://",
    sourceLabel: "Source or supporting link (optional)",
    sourceHint: "Add an approved credit or supporting source. Use https://",
  },
  case_study: {
    workLabel: "Case study link (optional)",
    workHint: "Link to the full case study. Use https://",
    sourceLabel: "Source or supporting link (optional)",
    sourceHint: "Only share source material you have permission to publish.",
  },
  achievement: {
    workLabel: "Public reference link (optional)",
    workHint: "Link to a public reference for this achievement. A link alone does not verify it.",
    sourceLabel: "Supporting source link (optional)",
    sourceHint: "Add an approved source or reference. Use https://",
  },
  other: {
    workLabel: "Related work link (optional)",
    workHint: "Link to a public page about this work. Use https://",
    sourceLabel: "Source or supporting link (optional)",
    sourceHint: "Only share source material you have permission to publish.",
  },
};

function optionalHttpsUrl(label: string) {
  return z
    .string()
    .trim()
    .max(2048, `${label} is too long.`)
    .refine(
      (value) => value === "" || isSafeHttpsUrl(value),
      `${label} must be a full link starting with https://`,
    );
}

export const projectFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Enter the project title.")
    .max(100, "Use at most 100 characters."),
  description: z
    .string()
    .trim()
    .min(1, "Describe the project in a few sentences.")
    .max(2000, "Use at most 2000 characters."),
  workType: z.enum(["project", "design", "writing", "marketing_campaign", "product", "service", "video_media", "case_study", "achievement", "other"]),
  professionalField: z.string().trim().max(100, "Use at most 100 characters."),
  role: z.string().trim().max(120, "Use at most 120 characters."),
  completedAt: z.string().trim().refine((value) => value === "" || /^\d{4}-\d{2}-\d{2}$/.test(value), "Enter a valid completion date."),
  outcome: z.string().trim().max(1000, "Use at most 1000 characters."),
  projectUrl: optionalHttpsUrl("Project link"),
  repositoryUrl: optionalHttpsUrl("Repository link"),
  imageUrl: optionalHttpsUrl("Image link"),
  visibility: z.enum(["public", "members", "private"]),
  isFeatured: z.boolean(),
  skillIds: z
    .array(z.string())
    .max(MAX_PROJECT_SKILLS, `Choose at most ${MAX_PROJECT_SKILLS} skills.`),
});

export type ProjectFormValues = z.infer<typeof projectFormSchema> & { workType: WorkSampleType; visibility: ProfileVisibility };

// Company sizes. The values match the API.
export const companySizeOptions = [
  { value: "1-10", label: "1-10 people" },
  { value: "11-50", label: "11-50 people" },
  { value: "51-200", label: "51-200 people" },
  { value: "201-500", label: "201-500 people" },
  { value: "501+", label: "501 or more people" },
] as const;

export const businessFormSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(1, "Enter the company name.")
    .max(120, "Use at most 120 characters."),
  websiteUrl: optionalHttpsUrl("Website"),
  industry: z.string().trim().max(100, "Use at most 100 characters."),
  // "" means "not set".
  sizeRange: z.enum(["", "1-10", "11-50", "51-200", "201-500", "501+"]),
  about: z.string().trim().max(2000, "Use at most 2000 characters."),
});

export type BusinessFormValues = z.infer<typeof businessFormSchema>;
