import { addDays } from "date-fns";
import { NextResponse } from "next/server";
import { z } from "zod";
import { describeEvent, fetchEventsBetween, loadUserContext, toBusy } from "@/lib/ai/context";
import { describeAIError, rateLimit } from "@/lib/ai/openai";
import { structuredCompletion } from "@/lib/ai/structured";
import { computeFreeSlots, dayBounds, localWeekday, toLocalDateTime } from "@/lib/scheduling";
import { getAuthedClient } from "@/lib/supabase/server";
import type { Task } from "@/lib/types";

export const maxDuration = 60;

const briefingSchema = z.object({
  headline: z.string().max(140),
  summary: z.string().max(900),
  priorities: z.array(z.string().max(200)).max(3),
  heads_up: z.array(z.string().max(200)).max(3),
});

const jsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "summary", "priorities", "heads_up"],
  properties: {
    headline: { type: "string", description: "One short sentence capturing the shape of the day" },
    summary: { type: "string", description: "2-3 sentences: what the day holds and how to approach it" },
    priorities: { type: "array", items: { type: "string" }, description: "Up to 3 most important things to focus on today" },
    heads_up: { type: "array", items: { type: "string" }, description: "Up to 3 deadlines, overlaps or risks worth knowing" },
  },
};

export async function POST(request: Request) {
  const { supabase, user } = await getAuthedClient();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (!rateLimit(`${user.id}:briefing`, 10)) {
    return NextResponse.json({ error: "Please wait a moment before regenerating." }, { status: 429 });
  }
  const body = z.object({ timezone: z.string().max(64).optional() }).safeParse(await request.json().catch(() => ({})));

  try {
    const ctx = await loadUserContext(supabase, user.id, body.success ? body.data.timezone : undefined);
    const now = new Date();
    const { start, end } = dayBounds(now, ctx.timezone);
    const [events, tasksRes] = await Promise.all([
      fetchEventsBetween(supabase, start, end),
      supabase.from("tasks").select("*").neq("status", "done").limit(200),
    ]);
    if (tasksRes.error) throw new Error(tasksRes.error.message);
    const tasks = (tasksRes.data ?? []) as Task[];
    const horizon = addDays(end, 7);
    const relevantTasks = tasks
      .filter((t) => !t.due_at || new Date(t.due_at) < horizon || t.priority === "high" || t.priority === "urgent")
      .slice(0, 40)
      .map((t) => ({
        title: t.title,
        priority: t.priority,
        status: t.status,
        due: t.due_at ? `${toLocalDateTime(t.due_at, ctx.timezone)} (${localWeekday(t.due_at, ctx.timezone)})` : null,
        overdue: t.due_at ? new Date(t.due_at) < now : false,
      }));
    const free = computeFreeSlots(toBusy(events), {
      rangeStart: start,
      rangeEnd: end,
      timezone: ctx.timezone,
      dayStart: ctx.prefs.work_start,
      dayEnd: ctx.prefs.work_end,
      minMinutes: 30,
      notBefore: now,
    });
    const freeMinutes = free.reduce((sum, s) => sum + (new Date(s.end).getTime() - new Date(s.start).getTime()) / 60000, 0);

    const briefing = await structuredCompletion({
      name: "daily_briefing",
      jsonSchema,
      validator: briefingSchema,
      userId: user.id,
      system:
        "You write a calm, concise daily briefing for a calendar app. Only use the data provided — never invent events or tasks. Refer to times in 24h local time. Plain text only, no Markdown.",
      user: JSON.stringify({
        name: ctx.name,
        now: `${toLocalDateTime(now, ctx.timezone)} (${localWeekday(now, ctx.timezone)})`,
        working_hours: `${ctx.prefs.work_start.slice(0, 5)}-${ctx.prefs.work_end.slice(0, 5)}`,
        todays_events: events.map((e) => describeEvent(e, ctx)),
        open_tasks: relevantTasks,
        remaining_free_windows: free.map((s) => `${toLocalDateTime(s.start, ctx.timezone).slice(11)}-${toLocalDateTime(s.end, ctx.timezone).slice(11)}`),
      }),
    });

    return NextResponse.json({
      briefing,
      generatedAt: now.toISOString(),
      freeMinutes: Math.round(freeMinutes),
      freeSlots: free,
    });
  } catch (err) {
    console.error("[ai/briefing]", err);
    const { message, status } = describeAIError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
