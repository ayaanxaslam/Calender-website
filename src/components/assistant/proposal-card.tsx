"use client";

import { format } from "date-fns";
import { AlertTriangle, ArrowRight, CalendarPlus, Check, ListPlus, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { ApiError, applyProposal } from "@/lib/ai-client";
import type { Proposal } from "@/lib/proposals";
import { cn, errorMessage } from "@/lib/utils";
import { Button } from "@/components/ui/primitives";
import { useApp } from "@/components/app/app-provider";

const when = (iso?: string) => (iso ? format(new Date(iso), "EEE d MMM, HH:mm") : "");
const timeOnly = (iso?: string) => (iso ? format(new Date(iso), "HH:mm") : "");

export function ProposalCard({
  proposal,
  state,
  onResolved,
}: {
  proposal: Proposal;
  state: "pending" | "applied" | "dismissed";
  onResolved: (state: "applied" | "dismissed", note?: string) => void;
}) {
  const { categoryById } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsOverride, setNeedsOverride] = useState(false);

  const confirm = async (allowConflicts = false) => {
    setBusy(true);
    setError(null);
    try {
      const res = await applyProposal(proposal, allowConflicts);
      onResolved("applied", res.summary);
    } catch (err) {
      if (err instanceof ApiError && err.conflict) setNeedsOverride(true);
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const meta = (() => {
    switch (proposal.type) {
      case "create_event":
        return { icon: CalendarPlus, label: "New event", title: proposal.event.title, cta: "Add to calendar" };
      case "update_event":
        return { icon: Pencil, label: "Update event", title: proposal.before.title, cta: "Apply change" };
      case "delete_event":
        return { icon: Trash2, label: "Delete event", title: proposal.before.title, cta: "Delete" };
      case "create_task":
        return { icon: ListPlus, label: "New task", title: proposal.task.title, cta: "Add task" };
      case "update_task":
        return { icon: Pencil, label: "Update task", title: proposal.before.title, cta: "Apply change" };
      case "schedule_task":
        return { icon: CalendarPlus, label: "Schedule", title: proposal.task.title, cta: "Schedule" };
    }
  })();

  const conflicts = "conflicts" in proposal ? proposal.conflicts : [];
  const destructive = proposal.type === "delete_event";

  return (
    <div
      className={cn(
        "rounded-xl border bg-bg p-3.5 transition-opacity animate-pop",
        state === "dismissed" ? "border-line opacity-55" : "border-line-strong",
      )}
    >
      <div className="flex items-start gap-2.5">
        <span
          className={cn(
            "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border",
            destructive ? "border-red-200 bg-red-50 text-red-600 dark:border-red-500/30 dark:bg-red-500/10" : "border-line bg-surface text-ink-2",
          )}
        >
          <meta.icon className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium tracking-wide text-muted uppercase">{meta.label}</p>
          <p className="truncate text-sm font-medium text-ink">{meta.title}</p>
          <div className="mt-1 space-y-0.5 text-[12.5px] text-ink-2">
            {proposal.type === "create_event" ? (
              <p>
                {proposal.event.all_day
                  ? `${format(new Date(proposal.event.start_at), "EEE d MMM")} · All day`
                  : `${when(proposal.event.start_at)} – ${timeOnly(proposal.event.end_at)}`}
                {proposal.event.category_id && categoryById.get(proposal.event.category_id)
                  ? ` · ${categoryById.get(proposal.event.category_id)!.name}`
                  : ""}
              </p>
            ) : null}
            {proposal.type === "schedule_task" ? (
              <p>
                {when(proposal.event.start_at)} – {timeOnly(proposal.event.end_at)}
              </p>
            ) : null}
            {proposal.type === "update_event" ? (
              <>
                {proposal.changes.start_at || proposal.changes.end_at ? (
                  <p className="flex flex-wrap items-center gap-1">
                    <span className="text-muted line-through">{when(proposal.before.start_at)}</span>
                    <ArrowRight className="h-3 w-3 text-muted" />
                    <span>
                      {when(proposal.changes.start_at ?? proposal.before.start_at)} –{" "}
                      {timeOnly(proposal.changes.end_at ?? proposal.before.end_at)}
                    </span>
                  </p>
                ) : null}
                {proposal.changes.title ? <p>Rename to “{proposal.changes.title}”</p> : null}
                {proposal.changes.status ? <p>Mark as {proposal.changes.status}</p> : null}
                {proposal.changes.priority ? <p>Priority → {proposal.changes.priority}</p> : null}
                {"category_id" in proposal.changes ? (
                  <p>Category → {proposal.changes.category_id ? categoryById.get(proposal.changes.category_id)?.name ?? "—" : "None"}</p>
                ) : null}
              </>
            ) : null}
            {proposal.type === "delete_event" ? (
              <p>
                {when(proposal.before.start_at)} – {timeOnly(proposal.before.end_at)} · This can&apos;t be undone
              </p>
            ) : null}
            {proposal.type === "create_task" ? (
              <p>
                {proposal.task.priority} priority
                {proposal.task.due_at ? ` · due ${when(proposal.task.due_at)}` : ""}
                {proposal.task.estimated_minutes ? ` · ~${proposal.task.estimated_minutes} min` : ""}
              </p>
            ) : null}
            {proposal.type === "update_task" ? (
              <p>
                {[
                  proposal.changes.status && `Status → ${proposal.changes.status.replace("_", " ")}`,
                  proposal.changes.priority && `Priority → ${proposal.changes.priority}`,
                  proposal.changes.title && `Rename to “${proposal.changes.title}”`,
                  proposal.changes.due_at !== undefined &&
                    (proposal.changes.due_at ? `Due ${when(proposal.changes.due_at)}` : "Clear due date"),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            ) : null}
          </div>

          {conflicts.length && state === "pending" ? (
            <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[12px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
              <span>
                Overlaps {conflicts.map((c) => `“${c.title}” (${timeOnly(c.start_at)})`).join(", ")}. Both will be kept.
              </span>
            </div>
          ) : null}
          {error ? <p className="mt-2 text-[12px] text-danger">{error}</p> : null}

          {state === "pending" ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Button
                size="sm"
                variant={destructive ? "danger" : "primary"}
                loading={busy}
                onClick={() => confirm(needsOverride || conflicts.length > 0)}
              >
                {needsOverride ? "Keep both" : meta.cta}
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => onResolved("dismissed")}>
                Dismiss
              </Button>
            </div>
          ) : (
            <p className="mt-2 flex items-center gap-1 text-[12px] text-muted">
              {state === "applied" ? (
                <>
                  <Check className="h-3 w-3 text-success" /> Done
                </>
              ) : (
                "Dismissed"
              )}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
