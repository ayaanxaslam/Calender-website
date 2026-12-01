import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_PREFERENCES, type CalendarEvent, type Category, type UserPreferences } from "@/lib/types";
import { timezoneSchema } from "@/lib/validation";
import { localWeekday, toLocalDateTime, type BusyInterval } from "@/lib/scheduling";

export interface UserContext {
  userId: string;
  name: string | null;
  timezone: string;
  prefs: Omit<UserPreferences, "user_id" | "updated_at">;
  categories: Category[];
}

export async function loadUserContext(
  supabase: SupabaseClient,
  userId: string,
  requestedTz?: unknown,
): Promise<UserContext> {
  const [profileRes, prefsRes, catsRes] = await Promise.all([
    supabase.from("profiles").select("full_name,timezone").eq("id", userId).maybeSingle(),
    supabase.from("user_preferences").select("*").eq("user_id", userId).maybeSingle(),
    supabase.from("categories").select("*").order("created_at"),
  ]);
  const tzParsed = timezoneSchema.safeParse(requestedTz);
  const profileTz = timezoneSchema.safeParse(profileRes.data?.timezone);
  const timezone = tzParsed.success ? tzParsed.data : profileTz.success ? profileTz.data : "UTC";
  const prefs = prefsRes.data ? { ...DEFAULT_PREFERENCES, ...prefsRes.data } : DEFAULT_PREFERENCES;

  return {
    userId,
    name: profileRes.data?.full_name ?? null,
    timezone,
    prefs,
    categories: (catsRes.data ?? []) as Category[],
  };
}

export async function fetchEventsBetween(supabase: SupabaseClient, start: Date, end: Date) {
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .lt("start_at", end.toISOString())
    .gt("end_at", start.toISOString())
    .neq("status", "cancelled")
    .order("start_at")
    .limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []) as CalendarEvent[];
}

export function toBusy(events: CalendarEvent[], excludeId?: string): BusyInterval[] {
  return events
    .filter((e) => e.id !== excludeId && e.status !== "cancelled" && !e.all_day)
    .map((e) => ({ start: new Date(e.start_at), end: new Date(e.end_at) }));
}

export async function findConflicts(
  supabase: SupabaseClient,
  start: Date,
  end: Date,
  excludeId?: string,
) {
  const events = await fetchEventsBetween(supabase, start, end);
  return events.filter((e) => e.id !== excludeId && !e.all_day && e.status === "scheduled");
}

/** Compact representation for the model, in the user's local time. */
export function describeEvent(e: CalendarEvent, ctx: UserContext) {
  const cat = ctx.categories.find((c) => c.id === e.category_id);
  return {
    id: e.id,
    title: e.title,
    start: toLocalDateTime(e.start_at, ctx.timezone),
    end: toLocalDateTime(e.end_at, ctx.timezone),
    weekday: localWeekday(e.start_at, ctx.timezone),
    all_day: e.all_day,
    category: cat?.name ?? null,
    priority: e.priority,
    status: e.status,
    location: e.location,
  };
}

export function resolveCategoryId(name: string | null | undefined, ctx: UserContext) {
  if (!name) return null;
  const match = ctx.categories.find((c) => c.name.toLowerCase() === name.trim().toLowerCase());
  return match?.id ?? null;
}
