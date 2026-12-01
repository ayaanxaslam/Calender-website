import { TZDate } from "@date-fns/tz";
import { addDays, startOfDay } from "date-fns";
import type { Priority, TimeSlot } from "./types";

export interface BusyInterval {
  start: Date;
  end: Date;
}

export interface FreeSlotOptions {
  rangeStart: Date;
  rangeEnd: Date;
  timezone: string;
  /** "HH:MM" or "HH:MM:SS" local working-day bounds. */
  dayStart: string;
  dayEnd: string;
  /** Minimum length of a returned slot in minutes. */
  minMinutes?: number;
  /** Breathing room kept around existing events. */
  bufferMinutes?: number;
  /** Never return slots before this instant (defaults to now). */
  notBefore?: Date;
  /** Skip Saturdays & Sundays. */
  weekdaysOnly?: boolean;
}

function parseHM(value: string): [number, number] {
  const [h, m] = value.split(":").map((n) => Number.parseInt(n, 10));
  return [Number.isFinite(h) ? h : 0, Number.isFinite(m) ? m : 0];
}

/** Build an instant for a local wall-clock time in the given zone. */
export function zonedTime(day: Date, hm: string, timezone: string): Date {
  const local = new TZDate(day.getTime(), timezone);
  const [h, m] = parseHM(hm);
  return new Date(
    new TZDate(local.getFullYear(), local.getMonth(), local.getDate(), h, m, 0, timezone).getTime(),
  );
}

/** Parse "YYYY-MM-DDTHH:mm" as wall-clock time in the given zone. */
export function parseLocalDateTime(value: string, timezone: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(value.trim());
  if (!match) {
    // Accept full ISO strings with offsets as a fallback.
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const [, y, mo, d, h = "0", mi = "0", s = "0"] = match;
  const date = new TZDate(+y, +mo - 1, +d, +h, +mi, +s, timezone);
  const result = new Date(date.getTime());
  return Number.isNaN(result.getTime()) ? null : result;
}

/** Format an instant as "YYYY-MM-DDTHH:mm" wall-clock in a zone (for AI context). */
export function toLocalDateTime(date: Date | string, timezone: string): string {
  const d = new TZDate(new Date(date).getTime(), timezone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function localWeekday(date: Date | string, timezone: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: timezone }).format(new Date(date));
}

function mergeBusy(busy: BusyInterval[], bufferMs: number): BusyInterval[] {
  const sorted = busy
    .map((b) => ({ start: new Date(b.start.getTime() - bufferMs), end: new Date(b.end.getTime() + bufferMs) }))
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  const merged: BusyInterval[] = [];
  for (const b of sorted) {
    const last = merged[merged.length - 1];
    if (last && b.start <= last.end) {
      if (b.end > last.end) last.end = b.end;
    } else {
      merged.push({ ...b });
    }
  }
  return merged;
}

/**
 * Deterministically compute free windows inside working hours, excluding busy
 * intervals. Used by the assistant, smart scheduling and rescheduling.
 */
export function computeFreeSlots(busy: BusyInterval[], opts: FreeSlotOptions): TimeSlot[] {
  const minMs = (opts.minMinutes ?? 15) * 60_000;
  const merged = mergeBusy(busy, (opts.bufferMinutes ?? 0) * 60_000);
  const notBefore = opts.notBefore ?? new Date();
  const slots: TimeSlot[] = [];

  // Iterate local days in the user's zone.
  const firstLocal = new TZDate(opts.rangeStart.getTime(), opts.timezone);
  let cursorDay = startOfDay(firstLocal);
  let guard = 0;

  while (cursorDay.getTime() < opts.rangeEnd.getTime() && guard < 120) {
    guard++;
    const dow = new TZDate(cursorDay.getTime(), opts.timezone).getDay();
    if (!(opts.weekdaysOnly && (dow === 0 || dow === 6))) {
      let windowStart = zonedTime(cursorDay, opts.dayStart, opts.timezone);
      let windowEnd = zonedTime(cursorDay, opts.dayEnd, opts.timezone);
      const lower = Math.max(windowStart.getTime(), opts.rangeStart.getTime(), notBefore.getTime());
      const upper = Math.min(windowEnd.getTime(), opts.rangeEnd.getTime());
      windowStart = new Date(roundUpTo(lower, 15));
      windowEnd = new Date(upper);

      let cursor = windowStart.getTime();
      for (const b of merged) {
        if (b.end.getTime() <= cursor) continue;
        if (b.start.getTime() >= windowEnd.getTime()) break;
        if (b.start.getTime() - cursor >= minMs) {
          slots.push({ start: new Date(cursor).toISOString(), end: b.start.toISOString() });
        }
        cursor = Math.max(cursor, roundUpTo(b.end.getTime(), 5));
      }
      if (windowEnd.getTime() - cursor >= minMs) {
        slots.push({ start: new Date(cursor).toISOString(), end: windowEnd.toISOString() });
      }
    }
    cursorDay = startOfDay(addDays(cursorDay, 1));
  }
  return slots;
}

function roundUpTo(ms: number, minutes: number) {
  const step = minutes * 60_000;
  return Math.ceil(ms / step) * step;
}

export function overlaps(a: BusyInterval, b: BusyInterval) {
  return a.start < b.end && b.start < a.end;
}

export const PRIORITY_WEIGHT: Record<Priority, number> = { urgent: 4, high: 3, medium: 2, low: 1 };

export interface PlannableTask {
  key: string;
  title: string;
  durationMinutes: number;
  priority: Priority;
  deadline?: Date | null;
  preferredTime?: "morning" | "afternoon" | "evening" | "any";
}

export interface PlacedTask {
  key: string;
  slot: TimeSlot | null;
  reason: string;
}

/**
 * Greedy planner: places higher priority / earlier deadline work first into the
 * earliest free window that fits, respecting time-of-day preferences.
 * Placed items become busy so suggestions never overlap each other.
 */
export function planTasks(
  tasks: PlannableTask[],
  busy: BusyInterval[],
  opts: FreeSlotOptions,
): PlacedTask[] {
  const ordered = [...tasks].sort((a, b) => {
    const da = a.deadline ? a.deadline.getTime() : Number.POSITIVE_INFINITY;
    const db = b.deadline ? b.deadline.getTime() : Number.POSITIVE_INFINITY;
    if (PRIORITY_WEIGHT[b.priority] !== PRIORITY_WEIGHT[a.priority]) {
      return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
    }
    return da - db;
  });

  const occupied = [...busy];
  const results: PlacedTask[] = [];

  for (const task of ordered) {
    const durMs = task.durationMinutes * 60_000;
    // Evening work may run past the working day, up to 21:00.
    const dayEnd = task.preferredTime === "evening" && opts.dayEnd < "21:00" ? "21:00" : opts.dayEnd;
    const free = computeFreeSlots(occupied, { ...opts, dayEnd, minMinutes: task.durationMinutes, bufferMinutes: 10 });
    const PREF_WINDOWS = { morning: ["00:00", "12:00"], afternoon: ["12:00", "17:00"], evening: ["17:00", "23:59"] } as const;
    const deadlineOk = (startMs: number) => !task.deadline || startMs + durMs <= task.deadline.getTime();

    /** Earliest start inside a free window, optionally clipped to a time-of-day band. */
    const placeIn = (slot: TimeSlot, pref?: keyof typeof PREF_WINDOWS): number | null => {
      let s = new Date(slot.start).getTime();
      let e = new Date(slot.end).getTime();
      if (pref) {
        const [bs, be] = PREF_WINDOWS[pref];
        s = Math.max(s, zonedTime(new Date(slot.start), bs, opts.timezone).getTime());
        e = Math.min(e, zonedTime(new Date(slot.start), be, opts.timezone).getTime());
      }
      return e - s >= durMs && deadlineOk(s) ? s : null;
    };

    const pref = task.preferredTime && task.preferredTime !== "any" ? task.preferredTime : undefined;
    let startMs: number | null = null;
    let reason = pref ? `Earliest free ${pref} window` : "Earliest free window that fits";
    for (const slot of free) {
      startMs = placeIn(slot, pref);
      if (startMs !== null) break;
    }
    if (startMs === null && pref) {
      for (const slot of free) {
        startMs = placeIn(slot);
        if (startMs !== null) break;
      }
      reason = `No ${pref} window available — earliest alternative`;
    }
    const chosen = startMs !== null ? { start: new Date(startMs).toISOString(), end: "" } : null;
    if (chosen) {
      const start = new Date(chosen.start);
      const end = new Date(start.getTime() + durMs);
      occupied.push({ start, end });
      if (task.deadline) reason += " before the deadline";
      results.push({ key: task.key, slot: { start: start.toISOString(), end: end.toISOString() }, reason });
    } else {
      results.push({
        key: task.key,
        slot: null,
        reason: task.deadline
          ? "No free window long enough before the deadline"
          : "No free window long enough in the planning range",
      });
    }
  }
  return results;
}

export function dayBounds(date: Date, timezone: string) {
  const local = new TZDate(date.getTime(), timezone);
  const start = new TZDate(local.getFullYear(), local.getMonth(), local.getDate(), timezone);
  const end = addDays(start, 1);
  return { start: new Date(start.getTime()), end: new Date(end.getTime()) };
}
