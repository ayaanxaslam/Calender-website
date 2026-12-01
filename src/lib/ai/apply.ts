import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Proposal } from "@/lib/proposals";
import { findConflicts } from "./context";

export class ApplyError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

async function ensureCategory(supabase: SupabaseClient, categoryId: string | null | undefined) {
  if (!categoryId) return null;
  const { data } = await supabase.from("categories").select("id").eq("id", categoryId).maybeSingle();
  return data ? categoryId : null;
}

/**
 * Executes a confirmed proposal as the current user. RLS guarantees rows belong
 * to the user; we additionally verify targets exist and re-check for conflicts
 * so nothing is silently double-booked or overwritten.
 */
export async function applyProposal(
  supabase: SupabaseClient,
  userId: string,
  proposal: Proposal,
  opts: { allowConflicts: boolean },
) {
  switch (proposal.type) {
    case "create_event": {
      const ev = proposal.event;
      if (!opts.allowConflicts) {
        const conflicts = await findConflicts(supabase, new Date(ev.start_at), new Date(ev.end_at));
        if (conflicts.length) {
          throw new ApplyError(`This now overlaps “${conflicts[0].title}”. Confirm again to keep both.`, 409);
        }
      }
      const { data, error } = await supabase
        .from("events")
        .insert({ ...ev, category_id: await ensureCategory(supabase, ev.category_id), user_id: userId })
        .select("id,title")
        .single();
      if (error) throw new ApplyError(error.message);
      return { summary: `Created “${data.title}”` };
    }

    case "update_event": {
      const { data: current, error: readErr } = await supabase
        .from("events")
        .select("*")
        .eq("id", proposal.eventId)
        .maybeSingle();
      if (readErr) throw new ApplyError(readErr.message);
      if (!current) throw new ApplyError("That event no longer exists.", 404);

      const changes = { ...proposal.changes };
      if ("category_id" in changes) changes.category_id = await ensureCategory(supabase, changes.category_id);
      const start = new Date(changes.start_at ?? current.start_at);
      const end = new Date(changes.end_at ?? current.end_at);
      if (end <= start) throw new ApplyError("End time must be after the start time.");

      if (!opts.allowConflicts && (changes.start_at || changes.end_at)) {
        const conflicts = await findConflicts(supabase, start, end, current.id);
        if (conflicts.length) {
          throw new ApplyError(`This now overlaps “${conflicts[0].title}”. Confirm again to keep both.`, 409);
        }
      }
      const { error } = await supabase.from("events").update(changes).eq("id", current.id);
      if (error) throw new ApplyError(error.message);
      return { summary: `Updated “${current.title}”` };
    }

    case "delete_event": {
      const { data, error } = await supabase
        .from("events")
        .delete()
        .eq("id", proposal.eventId)
        .select("id,title");
      if (error) throw new ApplyError(error.message);
      if (!data?.length) throw new ApplyError("That event no longer exists.", 404);
      return { summary: `Deleted “${data[0].title}”` };
    }

    case "create_task": {
      const t = proposal.task;
      const { data, error } = await supabase
        .from("tasks")
        .insert({
          ...t,
          category_id: await ensureCategory(supabase, t.category_id),
          user_id: userId,
          completed_at: t.status === "done" ? new Date().toISOString() : null,
        })
        .select("id,title")
        .single();
      if (error) throw new ApplyError(error.message);
      return { summary: `Added task “${data.title}”` };
    }

    case "update_task": {
      const changes: Record<string, unknown> = { ...proposal.changes };
      if ("category_id" in changes) {
        changes.category_id = await ensureCategory(supabase, changes.category_id as string | null);
      }
      if (proposal.changes.status) {
        changes.completed_at = proposal.changes.status === "done" ? new Date().toISOString() : null;
      }
      const { data, error } = await supabase
        .from("tasks")
        .update(changes)
        .eq("id", proposal.taskId)
        .select("id,title");
      if (error) throw new ApplyError(error.message);
      if (!data?.length) throw new ApplyError("That task no longer exists.", 404);
      return { summary: `Updated task “${data[0].title}”` };
    }

    case "schedule_task": {
      const ev = proposal.event;
      if (!opts.allowConflicts) {
        const conflicts = await findConflicts(supabase, new Date(ev.start_at), new Date(ev.end_at));
        if (conflicts.length) {
          throw new ApplyError(`This slot now overlaps “${conflicts[0].title}”. Confirm again to keep both.`, 409);
        }
      }
      const categoryId = await ensureCategory(supabase, ev.category_id ?? proposal.task.category_id);
      const { data: event, error: evErr } = await supabase
        .from("events")
        .insert({ ...ev, category_id: categoryId, user_id: userId })
        .select("id,title")
        .single();
      if (evErr) throw new ApplyError(evErr.message);

      if (proposal.taskId) {
        const { data, error } = await supabase
          .from("tasks")
          .update({ scheduled_event_id: event.id })
          .eq("id", proposal.taskId)
          .select("id");
        if (error || !data?.length) {
          await supabase.from("events").delete().eq("id", event.id);
          throw new ApplyError(error?.message ?? "That task no longer exists.", 404);
        }
      } else {
        const { error } = await supabase.from("tasks").insert({
          ...proposal.task,
          category_id: categoryId,
          user_id: userId,
          scheduled_event_id: event.id,
        });
        if (error) {
          await supabase.from("events").delete().eq("id", event.id);
          throw new ApplyError(error.message);
        }
      }
      return { summary: `Scheduled “${event.title}”` };
    }
  }
}
