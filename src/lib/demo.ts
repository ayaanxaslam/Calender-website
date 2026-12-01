import { addDays, addWeeks, setHours, setMinutes, startOfDay } from "date-fns";
import type { CalendarEvent, Category, CategoryColor, Priority, Task } from "./types";

/**
 * Demo mode (on by default): hides AI features, shows sample analytics and
 * rescheduling, and locks settings. Set NEXT_PUBLIC_DEMO_MODE=false to turn off.
 */
export const DEMO_MODE = (process.env.NEXT_PUBLIC_DEMO_MODE ?? "true").trim().toLowerCase() !== "false";

/** Deterministic PRNG so sample data looks the same on every load. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEMO_CATEGORY_DEFS: { key: string; name: string; color: CategoryColor }[] = [
  { key: "work", name: "Work", color: "blue" },
  { key: "personal", name: "Personal", color: "orange" },
  { key: "health", name: "Health", color: "teal" },
  { key: "study", name: "Study", color: "amber" },
  { key: "social", name: "Social", color: "rose" },
];

/** Use the user's own categories when they match, otherwise sample ones. */
export function demoCategories(userCategories: Category[]): Category[] {
  return DEMO_CATEGORY_DEFS.map((d) => {
    const match = userCategories.find((c) => c.name.toLowerCase() === d.name.toLowerCase());
    return (
      match ?? {
        id: `demo-${d.key}`,
        user_id: "demo",
        name: d.name,
        color: d.color,
        created_at: new Date(0).toISOString(),
      }
    );
  });
}

const TITLES: Record<string, string[]> = {
  work: ["Team standup", "Product review", "Deep work", "Client call", "Sprint planning", "Design critique"],
  personal: ["Groceries", "Call Mum", "Dentist", "Admin & bills", "Laundry"],
  health: ["Gym", "Morning run", "Yoga", "Swim"],
  study: ["Statistics revision", "Reading: Chapter 4", "Essay draft", "Practice problems"],
  social: ["Dinner with friends", "Coffee with Sam", "Football", "Movie night"],
};

function makeEvent(
  id: string,
  title: string,
  categoryId: string | null,
  start: Date,
  minutes: number,
  status: CalendarEvent["status"],
  priority: Priority = "medium",
): CalendarEvent {
  const iso = start.toISOString();
  return {
    id,
    user_id: "demo",
    title,
    description: null,
    location: null,
    start_at: iso,
    end_at: new Date(start.getTime() + minutes * 60_000).toISOString(),
    all_day: false,
    category_id: categoryId,
    priority,
    status,
    reminder_minutes: 10,
    created_at: iso,
    updated_at: iso,
  };
}

/** Realistic sample events covering [from, to) for the analytics page. */
export function demoEvents(categories: Category[], from: Date, to: Date, now = new Date()): CalendarEvent[] {
  const cat = (key: string) => categories[DEMO_CATEGORY_DEFS.findIndex((d) => d.key === key)]?.id ?? `demo-${key}`;
  const events: CalendarEvent[] = [];
  let n = 0;

  for (let day = startOfDay(from); day < to; day = addDays(day, 1)) {
    const r = rng(Math.floor(day.getTime() / 86_400_000));
    const dow = day.getDay();
    const weekend = dow === 0 || dow === 6;
    const at = (h: number, m = 0) => setMinutes(setHours(day, h), m);
    const pick = (key: string) => TITLES[key][Math.floor(r() * TITLES[key].length)];
    const add = (key: string, title: string, start: Date, minutes: number, priority?: Priority) => {
      const past = start.getTime() + minutes * 60_000 < now.getTime();
      const status = past ? (r() < 0.87 ? "completed" : "scheduled") : "scheduled";
      events.push(makeEvent(`demo-ev-${n++}`, title, cat(key), start, minutes, status, priority));
    };

    if (!weekend) {
      add("work", "Team standup", at(9), 30);
      add("work", pick("work"), at(10), 90 + Math.round(r() * 2) * 30, r() < 0.3 ? "high" : "medium");
      if (r() < 0.8) add("work", pick("work"), at(14), 60 + Math.round(r() * 2) * 30);
      if (r() < 0.65) add("study", pick("study"), at(16, 30), 60 + Math.round(r()) * 30);
      if (r() < 0.75) add("health", pick("health"), at(7), 45 + Math.round(r()) * 15);
      if (r() < 0.45) add("personal", pick("personal"), at(18, 30), 30 + Math.round(r() * 2) * 15);
      if (r() < 0.3) add("social", pick("social"), at(19, 30), 120);
    } else {
      if (r() < 0.7) add("health", pick("health"), at(9), 60);
      add("personal", pick("personal"), at(11), 60 + Math.round(r() * 2) * 30);
      if (r() < 0.55) add("study", pick("study"), at(14), 90);
      if (r() < 0.75) add("social", pick("social"), at(18), 150);
    }
  }
  return events;
}

/** Completed tasks spread over the last 8 weeks with a gentle upward trend. */
export function demoTasks(weekStart: Date, now = new Date()): Task[] {
  const perWeek = [6, 8, 7, 10, 9, 12, 11, 7];
  const tasks: Task[] = [];
  perWeek.forEach((count, i) => {
    const ws = addWeeks(weekStart, i - 7);
    for (let j = 0; j < count; j++) {
      const r = rng(i * 100 + j);
      let done = addDays(setHours(ws, 9 + Math.floor(r() * 9)), Math.floor(r() * 7));
      if (done > now) done = new Date(now.getTime() - (j + 1) * 3_600_000);
      const iso = done.toISOString();
      tasks.push({
        id: `demo-task-${i}-${j}`,
        user_id: "demo",
        title: "Sample task",
        notes: null,
        due_at: null,
        priority: "medium",
        status: "done",
        estimated_minutes: null,
        category_id: null,
        scheduled_event_id: null,
        completed_at: iso,
        created_at: iso,
        updated_at: iso,
      });
    }
  });
  return tasks;
}

/** Sample "missed" events from the last couple of days. */
export function demoMissedEvents(now = new Date()): CalendarEvent[] {
  const y = addDays(startOfDay(now), -1);
  const d2 = addDays(startOfDay(now), -2);
  return [
    makeEvent("demo-missed-1", "Gym session", null, setHours(y, 7), 60, "scheduled"),
    makeEvent("demo-missed-2", "Statistics revision", null, setMinutes(setHours(y, 16), 30), 90, "scheduled", "high"),
    makeEvent("demo-missed-3", "Call with Sam", null, setHours(d2, 17), 30, "scheduled"),
  ];
}

/** Believable reschedule options for a sample missed event. */
export function demoRescheduleOptions(event: CalendarEvent, now = new Date()) {
  const minutes = Math.round((new Date(event.end_at).getTime() - new Date(event.start_at).getTime()) / 60_000);
  const original = new Date(event.start_at);
  const today = startOfDay(now);
  const slot = (day: Date, h: number, m: number) => {
    const start = setMinutes(setHours(day, h), m);
    return { start: start.toISOString(), end: new Date(start.getTime() + minutes * 60_000).toISOString() };
  };
  const laterToday = now.getHours() < 17 ? slot(today, Math.max(now.getHours() + 2, 12), 0) : slot(addDays(today, 1), 12, 30);
  return [
    { ...slot(addDays(today, 1), original.getHours(), original.getMinutes()), reason: "Same time tomorrow, and your calendar is clear" },
    { ...laterToday, reason: "Soonest free window that fits" },
    { ...slot(addDays(today, 2), 10, 0), reason: "Quiet morning with nothing booked around it" },
  ];
}

const SAMPLE_DAY: { title: string; key: string; start: [number, number]; minutes: number; priority?: Priority }[] = [
  { title: "Wake up & breakfast", key: "personal", start: [6, 30], minutes: 30 },
  { title: "Gym", key: "health", start: [7, 0], minutes: 60, priority: "high" },
  { title: "Working at desk", key: "study", start: [8, 15], minutes: 60, priority: "high" },
  { title: "Reading", key: "study", start: [9, 30], minutes: 45 },
  { title: "Working at desk", key: "study", start: [10, 30], minutes: 60, priority: "high" },
  { title: "Football with friends", key: "social", start: [11, 45], minutes: 90 },
  { title: "Chilling", key: "personal", start: [13, 30], minutes: 60, priority: "low" },
  { title: "Working at desk", key: "study", start: [14, 45], minutes: 60, priority: "high" },
  { title: "Walk outside", key: "health", start: [16, 0], minutes: 30 },
  { title: "Gaming with friends", key: "social", start: [16, 45], minutes: 75, priority: "low" },
  { title: "Family dinner", key: "personal", start: [18, 15], minutes: 45 },
  { title: "Chilling", key: "personal", start: [19, 15], minutes: 60, priority: "low" },
  { title: "Wind down & read", key: "personal", start: [20, 30], minutes: 30 },
  { title: "Sleep", key: "health", start: [21, 0], minutes: 180, priority: "high" },
];

/** A full sample day (today) shown on the calendar in demo mode. */
export function demoSampleDay(categories: Category[], now = new Date()): CalendarEvent[] {
  const today = startOfDay(now);
  return SAMPLE_DAY.map((s, i) => {
    const start = setMinutes(setHours(today, s.start[0]), s.start[1]);
    const done = start.getTime() + s.minutes * 60_000 < now.getTime();
    const categoryId = categories.find((c) => c.name.toLowerCase() === s.key)?.id ?? null;
    return makeEvent(`demo-day-${i}`, s.title, categoryId, start, s.minutes, done ? "completed" : "scheduled", s.priority);
  });
}
