"use client";

import { notifyDataChanged } from "./data";
import type { Proposal } from "./proposals";
import type { Priority, TimeSlot } from "./types";
import { browserTimezone } from "./utils";

export class ApiError extends Error {
  constructor(message: string, public status: number, public conflict = false) {
    super(message);
  }
}

async function post<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError("You appear to be offline. Check your connection and try again.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status, Boolean(data.conflict));
  return data as T;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  proposals?: Proposal[];
  proposalState?: Record<string, { state: "pending" | "applied" | "dismissed"; note?: string }>;
  error?: boolean;
}

export function sendChat(messages: { role: "user" | "assistant"; content: string }[]) {
  return post<{ reply: string; proposals: Proposal[] }>("/api/ai/chat", {
    messages,
    timezone: browserTimezone(),
  });
}

export async function applyProposal(proposal: Proposal, allowConflicts = false) {
  const result = await post<{ summary: string }>("/api/ai/apply", { proposal, allowConflicts });
  notifyDataChanged();
  return result;
}

export interface Briefing {
  briefing: { headline: string; summary: string; priorities: string[]; heads_up: string[] };
  generatedAt: string;
  freeMinutes: number;
  freeSlots: TimeSlot[];
}

export function fetchBriefing() {
  return post<Briefing>("/api/ai/briefing", { timezone: browserTimezone() });
}

export interface ScheduleSuggestion {
  key: string;
  taskId: string | null;
  title: string;
  durationMinutes: number;
  priority: Priority;
  categoryId: string | null;
  deadline: string | null;
  slot: TimeSlot | null;
  reason: string;
}

export function requestSchedule(input: {
  description?: string;
  taskIds?: string[];
  horizonDays?: number;
  includeWeekends?: boolean;
}) {
  return post<{ suggestions: ScheduleSuggestion[] }>("/api/ai/schedule", { ...input, timezone: browserTimezone() });
}

export interface RescheduleOption extends TimeSlot {
  reason: string;
}

export function requestReschedule(eventId: string) {
  return post<{ options: RescheduleOption[]; source?: "ai" | "availability"; message?: string }>(
    "/api/ai/reschedule",
    { eventId, timezone: browserTimezone() },
  );
}
