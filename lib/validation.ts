import { z } from "zod";

export const emailSchema = z.string().trim().email().max(320).transform((value) => value.toLowerCase());

const campaignFields = z.object({
  name: z.string().trim().min(3).max(160),
  region: z.string().trim().min(2).max(100),
  segment: z.string().trim().min(2).max(160),
  service: z.string().trim().min(2).max(120),
  offer: z.string().trim().min(2).max(240),
  desiredOutcome: z.string().trim().max(300).optional().nullable(),
  dailyLimit: z.coerce.number().int().min(1).max(500).default(50),
  timezone: z.string().trim().min(1).default("Asia/Kolkata"),
  businessDays: z.array(z.number().int().min(1).max(7)).min(1).default([1, 2, 3, 4, 5]),
  businessStartMinute: z.number().int().min(0).max(1439).default(540),
  businessEndMinute: z.number().int().min(1).max(1440).default(1020),
  minimumSpacingSeconds: z.number().int().min(30).max(3600).default(90),
  maximumSpacingSeconds: z.number().int().min(30).max(7200).default(300),
  allowRisky: z.boolean().default(false),
  allowCatchAll: z.boolean().default(false),
  senderId: z.string().cuid().optional().nullable(),
  audienceFilters: z.record(z.string(), z.unknown()).default({}),
});

export const campaignInputSchema = campaignFields.superRefine((value, ctx) => {
  if (value.businessStartMinute >= value.businessEndMinute) ctx.addIssue({ code: "custom", message: "Sending start must be before sending end", path: ["businessEndMinute"] });
  if (value.minimumSpacingSeconds > value.maximumSpacingSeconds) ctx.addIssue({ code: "custom", message: "Minimum spacing cannot exceed maximum spacing", path: ["maximumSpacingSeconds"] });
});

export const campaignUpdateSchema = campaignFields.partial().superRefine((value, ctx) => {
  if (value.businessStartMinute !== undefined && value.businessEndMinute !== undefined && value.businessStartMinute >= value.businessEndMinute) ctx.addIssue({ code: "custom", message: "Sending start must be before sending end", path: ["businessEndMinute"] });
  if (value.minimumSpacingSeconds !== undefined && value.maximumSpacingSeconds !== undefined && value.minimumSpacingSeconds > value.maximumSpacingSeconds) ctx.addIssue({ code: "custom", message: "Minimum spacing cannot exceed maximum spacing", path: ["maximumSpacingSeconds"] });
});

export const sequenceStepSchema = z.object({
  position: z.number().int().min(1).max(20),
  delayDays: z.number().int().min(0).max(365),
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(10000),
});

export const leadInputSchema = z.object({
  firstName: z.string().trim().max(100).optional().nullable(),
  lastName: z.string().trim().max(100).optional().nullable(),
  company: z.string().trim().min(1).max(200),
  title: z.string().trim().max(160).optional().nullable(),
  email: emailSchema,
  country: z.string().trim().max(100).optional().nullable(),
  region: z.string().trim().max(100).optional().nullable(),
  location: z.string().trim().max(200).optional().nullable(),
  website: z.union([z.string().trim().url(), z.literal("")]).optional().nullable().transform((value) => value || null),
  tags: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(1024),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(200).default(""),
});

export async function parseJson<T>(request: Request, schema: z.ZodType<T>) {
  const value: unknown = await request.json();
  return schema.parse(value);
}
