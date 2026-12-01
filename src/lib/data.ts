"use client";

import { getSupabase } from "./supabase/client";
import type { CalendarEvent, Category, Profile, Task, UserPreferences } from "./types";
import {
  categoryInputSchema,
  eventInputSchema,
  eventPatchSchema,
  firstIssue,
  taskInputSchema,
  type EventInput,
  type EventPatch,
  type TaskInput,
} from "./validation";

/** Broadcast so every mounted view refetches after a mutation (incl. AI actions). */
export const DATA_CHANGED = "tempo:data-changed";
export function notifyDataChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(DATA_CHANGED));
}

async function requireUserId() {
  const { data, error } = await getSupabase().auth.getUser();
  if (error || !data.user) throw new Error("Your session has expired. Please sign in again.");
  return data.user.id;
}

function fail(error: { message: string } | null): never {
  throw new Error(error?.message ?? "Request failed");
}

// ── Events ───────────────────────────────────────────────────────────────────

export async function fetchEvents(rangeStart: Date, rangeEnd: Date): Promise<CalendarEvent[]> {
  const { data, error } = await getSupabase()
    .from("events")
    .select("*")
    .lt("start_at", rangeEnd.toISOString())
    .gt("end_at", rangeStart.toISOString())
    .order("start_at", { ascending: true })
    .limit(2000);
  if (error) fail(error);
  return data as CalendarEvent[];
}

export async function createEvent(input: EventInput): Promise<CalendarEvent> {
  const parsed = eventInputSchema.safeParse(input);
  if (!parsed.success) throw new Error(firstIssue(parsed.error));
  const user_id = await requireUserId();
  const { data, error } = await getSupabase()
    .from("events")
    .insert({ ...parsed.data, user_id })
    .select()
    .single();
  if (error) fail(error);
  notifyDataChanged();
  return data as CalendarEvent;
}

export async function updateEvent(id: string, patch: EventPatch): Promise<CalendarEvent> {
  const parsed = eventPatchSchema.safeParse(patch);
  if (!parsed.success) throw new Error(firstIssue(parsed.error));
  if (parsed.data.start_at && parsed.data.end_at && new Date(parsed.data.end_at) <= new Date(parsed.data.start_at)) {
    throw new Error("End time must be after the start time");
  }
  const { data, error } = await getSupabase()
    .from("events")
    .update(parsed.data)
    .eq("id", id)
    .select()
    .single();
  if (error) fail(error);
  notifyDataChanged();
  return data as CalendarEvent;
}

export async function deleteEvent(id: string) {
  const { error } = await getSupabase().from("events").delete().eq("id", id);
  if (error) fail(error);
  notifyDataChanged();
}

// ── Tasks ────────────────────────────────────────────────────────────────────

export async function fetchTasks(): Promise<Task[]> {
  const { data, error } = await getSupabase()
    .from("tasks")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) fail(error);
  return data as Task[];
}

export async function createTask(input: TaskInput): Promise<Task> {
  const parsed = taskInputSchema.safeParse(input);
  if (!parsed.success) throw new Error(firstIssue(parsed.error));
  const user_id = await requireUserId();
  const { data, error } = await getSupabase()
    .from("tasks")
    .insert({
      ...parsed.data,
      user_id,
      completed_at: parsed.data.status === "done" ? new Date().toISOString() : null,
    })
    .select()
    .single();
  if (error) fail(error);
  notifyDataChanged();
  return data as Task;
}

export async function updateTask(id: string, patch: Partial<TaskInput> & { scheduled_event_id?: string | null }) {
  const parsed = taskInputSchema.partial().safeParse(patch);
  if (!parsed.success) throw new Error(firstIssue(parsed.error));
  const update: Record<string, unknown> = { ...parsed.data };
  if ("scheduled_event_id" in patch) update.scheduled_event_id = patch.scheduled_event_id;
  if (parsed.data.status) {
    update.completed_at = parsed.data.status === "done" ? new Date().toISOString() : null;
  }
  const { data, error } = await getSupabase().from("tasks").update(update).eq("id", id).select().single();
  if (error) fail(error);
  notifyDataChanged();
  return data as Task;
}

export async function deleteTask(id: string) {
  const { error } = await getSupabase().from("tasks").delete().eq("id", id);
  if (error) fail(error);
  notifyDataChanged();
}

// ── Categories ───────────────────────────────────────────────────────────────

export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await getSupabase().from("categories").select("*").order("created_at");
  if (error) fail(error);
  return data as Category[];
}

export async function createCategory(input: { name: string; color: string }) {
  const parsed = categoryInputSchema.safeParse(input);
  if (!parsed.success) throw new Error(firstIssue(parsed.error));
  const user_id = await requireUserId();
  const { data, error } = await getSupabase()
    .from("categories")
    .insert({ ...parsed.data, user_id })
    .select()
    .single();
  if (error) {
    if (error.code === "23505") throw new Error("A category with that name already exists");
    fail(error);
  }
  notifyDataChanged();
  return data as Category;
}

export async function updateCategory(id: string, input: { name: string; color: string }) {
  const parsed = categoryInputSchema.safeParse(input);
  if (!parsed.success) throw new Error(firstIssue(parsed.error));
  const { error } = await getSupabase().from("categories").update(parsed.data).eq("id", id);
  if (error) {
    if (error.code === "23505") throw new Error("A category with that name already exists");
    fail(error);
  }
  notifyDataChanged();
}

export async function deleteCategory(id: string) {
  const { error } = await getSupabase().from("categories").delete().eq("id", id);
  if (error) fail(error);
  notifyDataChanged();
}

// ── Profile & preferences ────────────────────────────────────────────────────

export async function fetchProfile(): Promise<Profile | null> {
  const id = await requireUserId();
  const { data, error } = await getSupabase().from("profiles").select("*").eq("id", id).maybeSingle();
  if (error) fail(error);
  return data as Profile | null;
}

export async function upsertProfile(patch: Partial<Pick<Profile, "full_name" | "timezone">>) {
  const id = await requireUserId();
  const { data, error } = await getSupabase()
    .from("profiles")
    .upsert({ id, ...patch })
    .select()
    .single();
  if (error) fail(error);
  notifyDataChanged();
  return data as Profile;
}

export async function fetchPreferences(): Promise<UserPreferences | null> {
  const user_id = await requireUserId();
  const { data, error } = await getSupabase()
    .from("user_preferences")
    .select("*")
    .eq("user_id", user_id)
    .maybeSingle();
  if (error) fail(error);
  return data as UserPreferences | null;
}

export async function upsertPreferences(patch: Partial<Omit<UserPreferences, "user_id" | "updated_at">>) {
  const user_id = await requireUserId();
  const { data, error } = await getSupabase()
    .from("user_preferences")
    .upsert({ user_id, ...patch })
    .select()
    .single();
  if (error) {
    if (error.message.includes("prefs_work_hours")) throw new Error("Work day must end after it starts");
    fail(error);
  }
  notifyDataChanged();
  return data as UserPreferences;
}
