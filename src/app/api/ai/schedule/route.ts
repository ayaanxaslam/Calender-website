import { addDays } from "date-fns";
import { NextResponse } from "next/server";
import { z } from "zod";
import { fetchEventsBetween, loadUserContext, resolveCategoryId, toBusy } from "@/lib/ai/context";
import { describeAIError, rateLimit } from "@/lib/ai/openai";
import { structuredCompletion } from "@/lib/ai/structured";
import { localWeekday, parseLocalDateTime, planTasks, toLocalDateTime } from "@/lib/scheduling";
import { getAuthedClient } from "@/lib/supabase/server";
import { PRIORITIES, type Task } from "@/lib/types";

export const maxDuration = 60;

const bodySchema = z.object({
  description: z.string().trim().max(3000).optional(),
  taskIds: z.array(z.string().uuid()).max(20).optional(),
  horizonDays: z.number().int().min(1).max(14).default(7),
  includeWeekends: z.boolean().default(false),
  timezone: z.string().max(64).optional(),
});

const extracted = z.object({
  tasks: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        duration_minutes: z.number().int().min(10).max(480),
        priority: z.enum(PRIORITIES),
        deadline: z.string().nullable(),
        preferred_time: z.enum(["morning", "afternoon", "evening", "any"]),
        category: z.string().nullable(),
      }),
    )
    .max(12),
});

const extractSchema = {
  type: "object",
  additionalProperties: false,
  required: ["tasks"],
  properties: {
    tasks: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "duration_minutes", "priority", "deadline", "preferred_time", "category"],
        properties: {
          title: { type: "string" },
          duration_minutes: { type: "integer", description: "Realistic focused time needed, 10-480" },
          priority: { type: "string", enum: [...PRIORITIES] },
          deadline: { type: ["string", "null"], description: "Local YYYY-MM-DDTHH:mm, or null" },
          preferred_time: { type: "string", enum: ["morning", "afternoon", "evening", "any"] },
          category: { type: ["string", "null"], description: "One of the provided category names, or null" },
        },
      },
    },
  },
};

/**
 * Smart scheduling: the model turns a free-form description into structured
 * tasks; slot placement is computed deterministically against real availability.
 */
export async function POST(request: Request) {
  const { supabase, user } = await getAuthedClient();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (!rateLimit(`${user.id}:schedule`, 10)) {
    return NextResponse.json({ error: "Please wait a moment and try again." }, { status: 429 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { description, taskIds, horizonDays, includeWeekends } = parsed.data;
  if (!description && !taskIds?.length) {
    return NextResponse.json({ error: "Describe what you need to do, or pick tasks to schedule." }, { status: 400 });
  }

  try {
    const ctx = await loadUserContext(supabase, user.id, parsed.data.timezone);
    const now = new Date();
    const rangeEnd = addDays(now, horizonDays);
    const tz = ctx.timezone;

    type Item = {
      key: string;
      taskId: string | null;
      title: string;
      durationMinutes: number;
      priority: (typeof PRIORITIES)[number];
      deadline: Date | null;
      preferredTime: "morning" | "afternoon" | "evening" | "any";
      categoryId: string | null;
    };
    const items: Item[] = [];

    if (taskIds?.length) {
      const { data, error } = await supabase.from("tasks").select("*").in("id", taskIds);
      if (error) throw new Error(error.message);
      for (const t of (data ?? []) as Task[]) {
        items.push({
          key: t.id,
          taskId: t.id,
          title: t.title,
          durationMinutes: t.estimated_minutes ?? 60,
          priority: t.priority,
          deadline: t.due_at ? new Date(t.due_at) : null,
          preferredTime: "any",
          categoryId: t.category_id,
        });
      }
    }

    if (description) {
      const result = await structuredCompletion({
        name: "extract_tasks",
        jsonSchema: extractSchema,
        validator: extracted,
        userId: user.id,
        system: `Extract the distinct pieces of work a user wants to schedule. Current local time: ${toLocalDateTime(now, tz)} (${localWeekday(now, tz)}), zone ${tz}. Resolve relative deadlines ("by Friday" = end of that day, 18:00). Estimate realistic durations if not stated. Split large work into at most 3 sessions only when the user implies it. Categories: ${ctx.categories.map((c) => c.name).join(", ") || "none"}. Do not invent tasks the user did not mention.`,
        user: description,
      });
      result.tasks.forEach((t, i) => {
        const deadline = t.deadline ? parseLocalDateTime(t.deadline, tz) : null;
        items.push({
          key: `new-${i}`,
          taskId: null,
          title: t.title,
          durationMinutes: t.duration_minutes,
          priority: t.priority,
          deadline,
          preferredTime: t.preferred_time,
          categoryId: resolveCategoryId(t.category, ctx),
        });
      });
    }

    if (!items.length) {
      return NextResponse.json({ error: "I couldn't find any tasks in that description." }, { status: 422 });
    }

    const events = await fetchEventsBetween(supabase, now, rangeEnd);
    const placed = planTasks(
      items.map((i) => ({
        key: i.key,
        title: i.title,
        durationMinutes: i.durationMinutes,
        priority: i.priority,
        deadline: i.deadline,
        preferredTime: i.preferredTime,
      })),
      toBusy(events),
      {
        rangeStart: now,
        rangeEnd,
        timezone: tz,
        dayStart: ctx.prefs.work_start,
        dayEnd: ctx.prefs.work_end,
        weekdaysOnly: !includeWeekends,
      },
    );

    const suggestions = placed.map((p) => {
      const item = items.find((i) => i.key === p.key)!;
      return {
        key: item.key,
        taskId: item.taskId,
        title: item.title,
        durationMinutes: item.durationMinutes,
        priority: item.priority,
        categoryId: item.categoryId,
        deadline: item.deadline?.toISOString() ?? null,
        slot: p.slot,
        reason: p.reason,
      };
    });

    return NextResponse.json({ suggestions });
  } catch (err) {
    console.error("[ai/schedule]", err);
    const { message, status } = describeAIError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
