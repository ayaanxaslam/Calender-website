import { z } from "zod";
import { CATEGORY_COLORS, EVENT_STATUSES, PRIORITIES, TASK_STATUSES } from "./types";

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), { message: "Invalid date" });

export const eventInputSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(200, "Title is too long"),
    description: z.string().trim().max(5000).nullable().optional(),
    location: z.string().trim().max(300).nullable().optional(),
    start_at: isoDate,
    end_at: isoDate,
    all_day: z.boolean().default(false),
    category_id: z.string().uuid().nullable().optional(),
    priority: z.enum(PRIORITIES).default("medium"),
    status: z.enum(EVENT_STATUSES).default("scheduled"),
    reminder_minutes: z.number().int().min(0).max(10080).nullable().optional(),
  })
  .refine((v) => new Date(v.end_at) > new Date(v.start_at), {
    message: "End time must be after the start time",
    path: ["end_at"],
  });
export type EventInput = z.infer<typeof eventInputSchema>;

export const eventPatchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  location: z.string().trim().max(300).nullable().optional(),
  start_at: isoDate.optional(),
  end_at: isoDate.optional(),
  all_day: z.boolean().optional(),
  category_id: z.string().uuid().nullable().optional(),
  priority: z.enum(PRIORITIES).optional(),
  status: z.enum(EVENT_STATUSES).optional(),
  reminder_minutes: z.number().int().min(0).max(10080).nullable().optional(),
});
export type EventPatch = z.infer<typeof eventPatchSchema>;

export const taskInputSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200, "Title is too long"),
  notes: z.string().trim().max(5000).nullable().optional(),
  due_at: isoDate.nullable().optional(),
  priority: z.enum(PRIORITIES).default("medium"),
  status: z.enum(TASK_STATUSES).default("todo"),
  estimated_minutes: z.number().int().min(5).max(1440).nullable().optional(),
  category_id: z.string().uuid().nullable().optional(),
});
export type TaskInput = z.infer<typeof taskInputSchema>;

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(40, "Keep it under 40 characters"),
  color: z.enum(CATEGORY_COLORS),
});

export const timezoneSchema = z
  .string()
  .max(64)
  .refine(
    (tz) => {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    },
    { message: "Unknown time zone" },
  );

export function firstIssue(error: z.ZodError) {
  return error.issues[0]?.message ?? "Invalid input";
}
