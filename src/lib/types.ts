export const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const EVENT_STATUSES = ["scheduled", "completed", "missed", "cancelled"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const TASK_STATUSES = ["todo", "in_progress", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const CATEGORY_COLORS = [
  "slate",
  "blue",
  "violet",
  "green",
  "amber",
  "rose",
  "teal",
  "orange",
] as const;
export type CategoryColor = (typeof CATEGORY_COLORS)[number];

export interface Profile {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  color: CategoryColor;
  created_at: string;
}

export interface CalendarEvent {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  location: string | null;
  start_at: string;
  end_at: string;
  all_day: boolean;
  category_id: string | null;
  priority: Priority;
  status: EventStatus;
  reminder_minutes: number | null;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  user_id: string;
  title: string;
  notes: string | null;
  due_at: string | null;
  priority: Priority;
  status: TaskStatus;
  estimated_minutes: number | null;
  category_id: string | null;
  scheduled_event_id: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserPreferences {
  user_id: string;
  work_start: string; // "HH:MM:SS"
  work_end: string;
  week_starts_on: number;
  default_event_minutes: number;
  default_reminder_minutes: number | null;
  time_format: "12h" | "24h";
  theme: "light" | "dark" | "system";
  updated_at: string;
}

export const DEFAULT_PREFERENCES: Omit<UserPreferences, "user_id" | "updated_at"> = {
  work_start: "09:00:00",
  work_end: "18:00:00",
  week_starts_on: 1,
  default_event_minutes: 60,
  default_reminder_minutes: 15,
  time_format: "24h",
  theme: "system",
};

export interface TimeSlot {
  start: string; // ISO
  end: string; // ISO
}
