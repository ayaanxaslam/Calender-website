import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "date-fns";
import type OpenAI from "openai";
import { z } from "zod";
import { PRIORITIES, TASK_STATUSES, EVENT_STATUSES, type CalendarEvent, type Task } from "@/lib/types";
import { proposalSchema, type Proposal } from "@/lib/proposals";
import {
  computeFreeSlots,
  dayBounds,
  localWeekday,
  parseLocalDateTime,
  toLocalDateTime,
} from "@/lib/scheduling";
import { firstIssue } from "@/lib/validation";
import {
  describeEvent,
  fetchEventsBetween,
  findConflicts,
  resolveCategoryId,
  toBusy,
  type UserContext,
} from "./context";

type Tool = OpenAI.Chat.Completions.ChatCompletionTool;

const localDate = { type: "string", description: "Local date, YYYY-MM-DD" } as const;
const localDateTime = { type: "string", description: "Local wall-clock time, YYYY-MM-DDTHH:mm" } as const;
const priority = { type: "string", enum: [...PRIORITIES] } as const;

export const ASSISTANT_TOOLS: Tool[] = [
  {
    type: "function",
    function: {
      name: "get_events",
      description: "List calendar events between two local dates (inclusive). Use this before answering questions about the schedule or editing events.",
      parameters: {
        type: "object",
        properties: { start_date: localDate, end_date: localDate },
        required: ["start_date", "end_date"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_events",
      description: "Find events whose title contains the query (case-insensitive), optionally limited to a date range. Use to locate an event the user refers to by name.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string" },
          from_date: localDate,
          to_date: localDate,
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "find_free_time",
      description: "Compute free windows within the user's working hours between two local dates. Always use this instead of guessing availability.",
      parameters: {
        type: "object",
        properties: {
          duration_minutes: { type: "integer", minimum: 5, maximum: 720 },
          start_date: localDate,
          end_date: localDate,
          earliest_time: { type: "string", description: "HH:mm, overrides the start of the working day" },
          latest_time: { type: "string", description: "HH:mm, overrides the end of the working day" },
          include_weekends: { type: "boolean" },
        },
        required: ["duration_minutes", "start_date", "end_date"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_tasks",
      description: "List the user's tasks.",
      parameters: {
        type: "object",
        properties: { status: { type: "string", enum: ["open", "done", "all"] } },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_create_event",
      description: "Propose a new event. It is shown to the user for confirmation; it is NOT saved until they confirm.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string" },
          start: localDateTime,
          end: localDateTime,
          all_day: { type: "boolean" },
          category: { type: "string", description: "One of the user's category names" },
          priority,
          description: { type: "string" },
          location: { type: "string" },
          reminder_minutes: { type: "integer", minimum: 0, maximum: 10080 },
        },
        required: ["title", "start", "end"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_update_event",
      description: "Propose changes to an existing event (e.g. move it). Requires the event id from get_events/search_events. Shown to the user for confirmation.",
      parameters: {
        type: "object",
        properties: {
          event_id: { type: "string" },
          title: { type: "string" },
          start: localDateTime,
          end: localDateTime,
          category: { type: "string" },
          priority,
          status: { type: "string", enum: [...EVENT_STATUSES] },
          description: { type: "string" },
          location: { type: "string" },
          reminder_minutes: { type: ["integer", "null"] },
        },
        required: ["event_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_delete_event",
      description: "Propose deleting an event. The user must confirm before anything is deleted.",
      parameters: {
        type: "object",
        properties: { event_id: { type: "string" } },
        required: ["event_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_create_task",
      description: "Propose a new task (to-do). Shown to the user for confirmation.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string" },
          due: localDateTime,
          priority,
          estimated_minutes: { type: "integer", minimum: 5, maximum: 1440 },
          category: { type: "string" },
          notes: { type: "string" },
        },
        required: ["title"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_update_task",
      description: "Propose changes to an existing task, e.g. mark it done. Requires the task id from get_tasks.",
      parameters: {
        type: "object",
        properties: {
          task_id: { type: "string" },
          title: { type: "string" },
          status: { type: "string", enum: [...TASK_STATUSES] },
          priority,
          due: { type: ["string", "null"], description: "YYYY-MM-DDTHH:mm or null to clear" },
        },
        required: ["task_id"],
      },
    },
  },
];

export function buildSystemPrompt(ctx: UserContext) {
  const now = new Date();
  const cats = ctx.categories.map((c) => c.name).join(", ") || "none";
  return `You are Tempo, the calendar assistant inside Tempo AI. You help ${ctx.name ?? "the user"} organise their time.

Current local time: ${toLocalDateTime(now, ctx.timezone)} (${localWeekday(now, ctx.timezone)}), time zone ${ctx.timezone}.
Working hours: ${ctx.prefs.work_start.slice(0, 5)}–${ctx.prefs.work_end.slice(0, 5)}. Default event length: ${ctx.prefs.default_event_minutes} minutes.
Categories: ${cats}.

Rules:
- Always use tools to read the calendar; never invent events, ids or availability.
- All dates/times you send to tools are local wall-clock times in ${ctx.timezone}, formatted YYYY-MM-DD or YYYY-MM-DDTHH:mm.
- Resolve relative dates ("tomorrow", "Thursday", "next week") against the current local time above. "Thursday" means the next upcoming Thursday.
- Changes are only proposals: use the propose_* tools, then tell the user briefly what you've prepared and that they can confirm it below. Never claim something is saved, moved or deleted.
- To move or edit an event, first locate it with search_events or get_events and use its id. If several events match, ask which one.
- If a proposal would overlap other events, mention the conflict and offer a free alternative using find_free_time.
- For "find time" requests, call find_free_time and suggest 2–3 concrete options. Only propose an event if the user asked you to add one.
- For priority questions, weigh task priority, due dates and today's events.
- If the request is ambiguous (e.g. missing a time), make a sensible assumption from preferences and say so, or ask one short question.
- Be concise and warm. Use short sentences, and format times like "Tue 3 Dec, 15:00–16:00". Use simple Markdown lists when listing several items. No headings.`;
}

// ── Argument schemas ─────────────────────────────────────────────────────────

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const hm = z.string().regex(/^\d{2}:\d{2}$/, "Use HH:mm");

const args = {
  get_events: z.object({ start_date: dateStr, end_date: dateStr }),
  search_events: z.object({ query: z.string().min(1).max(100), from_date: dateStr.optional(), to_date: dateStr.optional() }),
  find_free_time: z.object({
    duration_minutes: z.number().int().min(5).max(720),
    start_date: dateStr,
    end_date: dateStr,
    earliest_time: hm.optional(),
    latest_time: hm.optional(),
    include_weekends: z.boolean().optional(),
  }),
  get_tasks: z.object({ status: z.enum(["open", "done", "all"]).optional() }),
  propose_create_event: z.object({
    title: z.string().min(1).max(200),
    start: z.string(),
    end: z.string(),
    all_day: z.boolean().optional(),
    category: z.string().optional(),
    priority: z.enum(PRIORITIES).optional(),
    description: z.string().max(5000).optional(),
    location: z.string().max(300).optional(),
    reminder_minutes: z.number().int().min(0).max(10080).optional(),
  }),
  propose_update_event: z.object({
    event_id: z.string().uuid(),
    title: z.string().min(1).max(200).optional(),
    start: z.string().optional(),
    end: z.string().optional(),
    category: z.string().optional(),
    priority: z.enum(PRIORITIES).optional(),
    status: z.enum(EVENT_STATUSES).optional(),
    description: z.string().max(5000).optional(),
    location: z.string().max(300).optional(),
    reminder_minutes: z.number().int().min(0).max(10080).nullable().optional(),
  }),
  propose_delete_event: z.object({ event_id: z.string().uuid() }),
  propose_create_task: z.object({
    title: z.string().min(1).max(200),
    due: z.string().optional(),
    priority: z.enum(PRIORITIES).optional(),
    estimated_minutes: z.number().int().min(5).max(1440).optional(),
    category: z.string().optional(),
    notes: z.string().max(5000).optional(),
  }),
  propose_update_task: z.object({
    task_id: z.string().uuid(),
    title: z.string().min(1).max(200).optional(),
    status: z.enum(TASK_STATUSES).optional(),
    priority: z.enum(PRIORITIES).optional(),
    due: z.string().nullable().optional(),
  }),
};

type ToolName = keyof typeof args;

function localRange(startDate: string, endDate: string, tz: string) {
  const s = parseLocalDateTime(startDate, tz);
  const e = parseLocalDateTime(endDate, tz);
  if (!s || !e) throw new ToolError("Invalid date range");
  const start = dayBounds(s, tz).start;
  const end = dayBounds(e, tz).end;
  if (end <= start) throw new ToolError("end_date must be on or after start_date");
  if (end.getTime() - start.getTime() > 62 * 86_400_000) throw new ToolError("Range is limited to 62 days");
  return { start, end };
}

class ToolError extends Error {}

function newId() {
  return crypto.randomUUID();
}

function conflictList(events: CalendarEvent[]) {
  return events.map((e) => ({ id: e.id, title: e.title, start_at: e.start_at, end_at: e.end_at }));
}

/**
 * Runs one tool call. Read tools return data; propose_* tools validate the
 * change and record a proposal without writing anything.
 */
export async function runTool(
  name: string,
  rawArgs: string,
  supabase: SupabaseClient,
  ctx: UserContext,
  proposals: Proposal[],
): Promise<unknown> {
  if (!(name in args)) return { error: `Unknown tool ${name}` };
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawArgs || "{}");
  } catch {
    return { error: "Arguments were not valid JSON" };
  }
  const parsed = args[name as ToolName].safeParse(parsedJson);
  if (!parsed.success) return { error: `Invalid arguments: ${firstIssue(parsed.error)}` };
  const tz = ctx.timezone;

  try {
    switch (name as ToolName) {
      case "get_events": {
        const a = parsed.data as z.infer<typeof args.get_events>;
        const { start, end } = localRange(a.start_date, a.end_date, tz);
        const events = await fetchEventsBetween(supabase, start, end);
        return { count: events.length, events: events.map((e) => describeEvent(e, ctx)) };
      }

      case "search_events": {
        const a = parsed.data as z.infer<typeof args.search_events>;
        const now = new Date();
        const from = a.from_date ? localRange(a.from_date, a.from_date, tz).start : addDays(now, -14);
        const to = a.to_date ? localRange(a.to_date, a.to_date, tz).end : addDays(now, 60);
        const pattern = `%${a.query.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
        const { data, error } = await supabase
          .from("events")
          .select("*")
          .ilike("title", pattern)
          .gte("start_at", from.toISOString())
          .lte("start_at", to.toISOString())
          .order("start_at")
          .limit(20);
        if (error) throw new ToolError(error.message);
        return { matches: (data as CalendarEvent[]).map((e) => describeEvent(e, ctx)) };
      }

      case "find_free_time": {
        const a = parsed.data as z.infer<typeof args.find_free_time>;
        const { start, end } = localRange(a.start_date, a.end_date, tz);
        const events = await fetchEventsBetween(supabase, start, end);
        const slots = computeFreeSlots(toBusy(events), {
          rangeStart: start,
          rangeEnd: end,
          timezone: tz,
          dayStart: a.earliest_time ?? ctx.prefs.work_start,
          dayEnd: a.latest_time ?? ctx.prefs.work_end,
          minMinutes: a.duration_minutes,
          bufferMinutes: 5,
          weekdaysOnly: !a.include_weekends,
        });
        return {
          free_windows: slots.slice(0, 20).map((s) => ({
            start: toLocalDateTime(s.start, tz),
            end: toLocalDateTime(s.end, tz),
            weekday: localWeekday(s.start, tz),
            minutes: Math.round((new Date(s.end).getTime() - new Date(s.start).getTime()) / 60000),
          })),
          note: slots.length ? undefined : "No free windows of that length in this range.",
        };
      }

      case "get_tasks": {
        const a = parsed.data as z.infer<typeof args.get_tasks>;
        let q = supabase.from("tasks").select("*").order("due_at", { ascending: true, nullsFirst: false }).limit(100);
        if (a.status === "open" || !a.status) q = q.neq("status", "done");
        if (a.status === "done") q = q.eq("status", "done");
        const { data, error } = await q;
        if (error) throw new ToolError(error.message);
        return {
          tasks: (data as Task[]).map((t) => ({
            id: t.id,
            title: t.title,
            status: t.status,
            priority: t.priority,
            due: t.due_at ? toLocalDateTime(t.due_at, tz) : null,
            estimated_minutes: t.estimated_minutes,
            category: ctx.categories.find((c) => c.id === t.category_id)?.name ?? null,
            scheduled: Boolean(t.scheduled_event_id),
          })),
        };
      }

      case "propose_create_event": {
        const a = parsed.data as z.infer<typeof args.propose_create_event>;
        let start = parseLocalDateTime(a.start, tz);
        let end = parseLocalDateTime(a.end, tz);
        if (!start || !end) throw new ToolError("Could not parse start/end");
        if (a.all_day) {
          start = dayBounds(start, tz).start;
          end = dayBounds(end, tz).end;
        }
        const candidate = proposalSchema.safeParse({
          id: newId(),
          type: "create_event",
          event: {
            title: a.title,
            description: a.description ?? null,
            location: a.location ?? null,
            start_at: start.toISOString(),
            end_at: end.toISOString(),
            all_day: a.all_day ?? false,
            category_id: resolveCategoryId(a.category, ctx),
            priority: a.priority ?? "medium",
            status: "scheduled",
            reminder_minutes: a.reminder_minutes ?? ctx.prefs.default_reminder_minutes,
          },
          conflicts: a.all_day ? [] : conflictList(await findConflicts(supabase, start, end)),
        });
        if (!candidate.success) throw new ToolError(firstIssue(candidate.error));
        proposals.push(candidate.data);
        const conflicts = candidate.data.type === "create_event" ? candidate.data.conflicts : [];
        return {
          status: "proposed — awaiting user confirmation",
          conflicts: conflicts.map((c) => ({ title: c.title, start: toLocalDateTime(c.start_at, tz), end: toLocalDateTime(c.end_at, tz) })),
        };
      }

      case "propose_update_event": {
        const a = parsed.data as z.infer<typeof args.propose_update_event>;
        const { data: current } = await supabase.from("events").select("*").eq("id", a.event_id).maybeSingle();
        if (!current) throw new ToolError("No event with that id");
        const ev = current as CalendarEvent;
        const changes: Record<string, unknown> = {};
        if (a.title) changes.title = a.title;
        if (a.description !== undefined) changes.description = a.description;
        if (a.location !== undefined) changes.location = a.location;
        if (a.priority) changes.priority = a.priority;
        if (a.status) changes.status = a.status;
        if (a.reminder_minutes !== undefined) changes.reminder_minutes = a.reminder_minutes;
        if (a.category !== undefined) changes.category_id = resolveCategoryId(a.category, ctx);

        const duration = new Date(ev.end_at).getTime() - new Date(ev.start_at).getTime();
        let newStart: Date | null = null;
        let newEnd: Date | null = null;
        if (a.start) {
          newStart = parseLocalDateTime(a.start, tz);
          if (!newStart) throw new ToolError("Could not parse start");
          newEnd = a.end ? parseLocalDateTime(a.end, tz) : new Date(newStart.getTime() + duration);
        } else if (a.end) {
          newEnd = parseLocalDateTime(a.end, tz);
        }
        if (newStart) changes.start_at = newStart.toISOString();
        if (newEnd) changes.end_at = newEnd.toISOString();
        const effStart = newStart ?? new Date(ev.start_at);
        const effEnd = newEnd ?? new Date(ev.end_at);
        if (effEnd <= effStart) throw new ToolError("End must be after start");
        if (!Object.keys(changes).length) throw new ToolError("No changes given");

        const conflicts =
          newStart || newEnd ? conflictList(await findConflicts(supabase, effStart, effEnd, ev.id)) : [];
        const candidate = proposalSchema.safeParse({
          id: newId(),
          type: "update_event",
          eventId: ev.id,
          before: { title: ev.title, start_at: ev.start_at, end_at: ev.end_at },
          changes,
          conflicts,
        });
        if (!candidate.success) throw new ToolError(firstIssue(candidate.error));
        proposals.push(candidate.data);
        return {
          status: "proposed — awaiting user confirmation",
          conflicts: conflicts.map((c) => ({ title: c.title, start: toLocalDateTime(c.start_at, tz) })),
        };
      }

      case "propose_delete_event": {
        const a = parsed.data as z.infer<typeof args.propose_delete_event>;
        const { data: current } = await supabase.from("events").select("id,title,start_at,end_at").eq("id", a.event_id).maybeSingle();
        if (!current) throw new ToolError("No event with that id");
        proposals.push({
          id: newId(),
          type: "delete_event",
          eventId: current.id,
          before: { title: current.title, start_at: current.start_at, end_at: current.end_at },
        });
        return { status: "deletion proposed — the user must confirm" };
      }

      case "propose_create_task": {
        const a = parsed.data as z.infer<typeof args.propose_create_task>;
        const due = a.due ? parseLocalDateTime(a.due, tz) : null;
        if (a.due && !due) throw new ToolError("Could not parse due date");
        const candidate = proposalSchema.safeParse({
          id: newId(),
          type: "create_task",
          task: {
            title: a.title,
            notes: a.notes ?? null,
            due_at: due ? due.toISOString() : null,
            priority: a.priority ?? "medium",
            status: "todo",
            estimated_minutes: a.estimated_minutes ?? null,
            category_id: resolveCategoryId(a.category, ctx),
          },
        });
        if (!candidate.success) throw new ToolError(firstIssue(candidate.error));
        proposals.push(candidate.data);
        return { status: "proposed — awaiting user confirmation" };
      }

      case "propose_update_task": {
        const a = parsed.data as z.infer<typeof args.propose_update_task>;
        const { data: current } = await supabase.from("tasks").select("id,title").eq("id", a.task_id).maybeSingle();
        if (!current) throw new ToolError("No task with that id");
        const changes: Record<string, unknown> = {};
        if (a.title) changes.title = a.title;
        if (a.status) changes.status = a.status;
        if (a.priority) changes.priority = a.priority;
        if (a.due !== undefined) {
          const due = a.due ? parseLocalDateTime(a.due, tz) : null;
          if (a.due && !due) throw new ToolError("Could not parse due date");
          changes.due_at = due ? due.toISOString() : null;
        }
        if (!Object.keys(changes).length) throw new ToolError("No changes given");
        const candidate = proposalSchema.safeParse({
          id: newId(),
          type: "update_task",
          taskId: current.id,
          before: { title: current.title },
          changes,
        });
        if (!candidate.success) throw new ToolError(firstIssue(candidate.error));
        proposals.push(candidate.data);
        return { status: "proposed — awaiting user confirmation" };
      }
    }
  } catch (err) {
    if (err instanceof ToolError) return { error: err.message };
    return { error: "Tool failed to run" };
  }
}
