import { addDays } from "date-fns";
import { NextResponse } from "next/server";
import { z } from "zod";
import { fetchEventsBetween, loadUserContext, toBusy } from "@/lib/ai/context";
import { describeAIError, rateLimit } from "@/lib/ai/openai";
import { structuredCompletion } from "@/lib/ai/structured";
import { computeFreeSlots, localWeekday, toLocalDateTime, zonedTime } from "@/lib/scheduling";
import { getAuthedClient } from "@/lib/supabase/server";
import type { CalendarEvent, TimeSlot } from "@/lib/types";

export const maxDuration = 60;

const bodySchema = z.object({ eventId: z.string().uuid(), timezone: z.string().max(64).optional() });

const pickSchema = z.object({
  options: z.array(z.object({ candidate: z.number().int().min(0), reason: z.string().max(200) })).min(1).max(3),
});

/**
 * Smart rescheduling: availability is computed on the server; the model only
 * ranks the real candidate slots and explains why. Nothing is changed here —
 * the client must confirm a choice through /api/ai/apply.
 */
export async function POST(request: Request) {
  const { supabase, user } = await getAuthedClient();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (!rateLimit(`${user.id}:reschedule`, 15)) {
    return NextResponse.json({ error: "Please wait a moment and try again." }, { status: 429 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  try {
    const { data: ev } = await supabase.from("events").select("*").eq("id", parsed.data.eventId).maybeSingle();
    if (!ev) return NextResponse.json({ error: "Event not found" }, { status: 404 });
    const event = ev as CalendarEvent;
    const ctx = await loadUserContext(supabase, user.id, parsed.data.timezone);
    const tz = ctx.timezone;
    const durationMin = Math.max(
      15,
      Math.round((new Date(event.end_at).getTime() - new Date(event.start_at).getTime()) / 60000),
    );

    const now = new Date();
    const rangeEnd = addDays(now, 7);
    const events = await fetchEventsBetween(supabase, now, rangeEnd);
    const free = computeFreeSlots(toBusy(events, event.id), {
      rangeStart: now,
      rangeEnd,
      timezone: tz,
      dayStart: ctx.prefs.work_start,
      dayEnd: ctx.prefs.work_end,
      minMinutes: durationMin,
      bufferMinutes: 10,
      weekdaysOnly: false,
    });

    // Candidate starts: beginning of each free window, plus the original time of day if it fits.
    const candidates: TimeSlot[] = [];
    const originalLocal = toLocalDateTime(event.start_at, tz).slice(11);
    for (const w of free) {
      const ws = new Date(w.start).getTime();
      const we = new Date(w.end).getTime();
      const push = (startMs: number) => {
        if (startMs >= ws && startMs + durationMin * 60000 <= we && candidates.length < 16) {
          candidates.push({ start: new Date(startMs).toISOString(), end: new Date(startMs + durationMin * 60000).toISOString() });
        }
      };
      push(ws);
      const sameTime = zonedTime(new Date(w.start), originalLocal, tz).getTime();
      if (sameTime !== ws) push(sameTime);
    }
    candidates.sort((a, b) => a.start.localeCompare(b.start));
    if (!candidates.length) {
      return NextResponse.json({ options: [], message: "No free time of that length in the next 7 days." });
    }

    let options: { start: string; end: string; reason: string }[];
    let source: "ai" | "availability" = "ai";
    try {
      const picks = await structuredCompletion({
        name: "rank_slots",
        validator: pickSchema,
        userId: user.id,
        jsonSchema: {
          type: "object",
          additionalProperties: false,
          required: ["options"],
          properties: {
            options: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["candidate", "reason"],
                properties: {
                  candidate: { type: "integer", description: "Index into the candidates list" },
                  reason: { type: "string", description: "Short reason, under 15 words" },
                },
              },
            },
          },
        },
        system:
          "You help reschedule a missed calendar event. Pick the best 3 distinct candidate slots (by index) considering: sooner is generally better, similar time of day to the original, the event's priority, and avoiding very late slots. Only choose from the given candidates.",
        user: JSON.stringify({
          now: `${toLocalDateTime(now, tz)} (${localWeekday(now, tz)})`,
          event: { title: event.title, priority: event.priority, original_start: toLocalDateTime(event.start_at, tz), duration_minutes: durationMin },
          candidates: candidates.map((c, i) => ({ index: i, start: toLocalDateTime(c.start, tz), weekday: localWeekday(c.start, tz) })),
        }),
      });
      const seen = new Set<number>();
      options = picks.options
        .filter((p) => p.candidate < candidates.length && !seen.has(p.candidate) && seen.add(p.candidate))
        .map((p) => ({ ...candidates[p.candidate], reason: p.reason }));
      if (!options.length) throw new Error("no valid picks");
    } catch (err) {
      // If the AI is unavailable, still offer real free slots — clearly labelled.
      console.error("[ai/reschedule] ranking failed", err);
      source = "availability";
      options = candidates.slice(0, 3).map((c) => ({ ...c, reason: "Next available free time" }));
    }

    return NextResponse.json({ options, source, durationMinutes: durationMin });
  } catch (err) {
    console.error("[ai/reschedule]", err);
    const { message, status } = describeAIError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
