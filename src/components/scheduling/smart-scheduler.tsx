"use client";

import { format } from "date-fns";
import { CalendarCheck, Check, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { applyProposal, requestSchedule, type ScheduleSuggestion } from "@/lib/ai-client";
import { DEMO_MODE } from "@/lib/demo";
import type { Task } from "@/lib/types";
import { cn, errorMessage, formatDuration, PRIORITY_STYLES } from "@/lib/utils";
import { Button, Card, ErrorNotice, Select, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { useApp } from "@/components/app/app-provider";

type RowState = "pending" | "saving" | "added" | "skipped";

export function SmartScheduler({ unscheduled }: { unscheduled: Task[] }) {
  const { categoryById } = useApp();
  const toast = useToast();
  const [description, setDescription] = useState("");
  const [selectedTasks, setSelectedTasks] = useState<Set<string>>(new Set());
  const [horizon, setHorizon] = useState("7");
  const [weekends, setWeekends] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<ScheduleSuggestion[] | null>(null);
  const [rows, setRows] = useState<Record<string, RowState>>({});

  const run = async () => {
    if (!description.trim() && !selectedTasks.size) {
      setError(DEMO_MODE ? "Select at least one task to schedule." : "Describe what you need to do, or select tasks below.");
      return;
    }
    setLoading(true);
    setError(null);
    setSuggestions(null);
    try {
      const res = await requestSchedule({
        description: description.trim() || undefined,
        taskIds: [...selectedTasks],
        horizonDays: Number(horizon),
        includeWeekends: weekends,
      });
      setSuggestions(res.suggestions);
      setRows(Object.fromEntries(res.suggestions.map((s) => [s.key, "pending" as RowState])));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const accept = async (s: ScheduleSuggestion, allowConflicts = false) => {
    if (!s.slot) return;
    setRows((r) => ({ ...r, [s.key]: "saving" }));
    try {
      await applyProposal(
        {
          id: s.key,
          type: "schedule_task",
          taskId: s.taskId,
          task: {
            title: s.title,
            priority: s.priority,
            status: "todo",
            estimated_minutes: s.durationMinutes,
            due_at: s.deadline,
            category_id: s.categoryId,
          },
          event: {
            title: s.title,
            start_at: s.slot.start,
            end_at: s.slot.end,
            all_day: false,
            priority: s.priority,
            status: "scheduled",
            category_id: s.categoryId,
            reminder_minutes: 10,
          },
          conflicts: [],
        },
        allowConflicts,
      );
      setRows((r) => ({ ...r, [s.key]: "added" }));
      setSelectedTasks((prev) => {
        const next = new Set(prev);
        if (s.taskId) next.delete(s.taskId);
        return next;
      });
    } catch (err) {
      setRows((r) => ({ ...r, [s.key]: "pending" }));
      toast.error("Couldn't schedule", errorMessage(err));
    }
  };

  const acceptAll = async () => {
    for (const s of suggestions ?? []) {
      if (s.slot && rows[s.key] === "pending") await accept(s);
    }
  };

  const toggleTask = (id: string) =>
    setSelectedTasks((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const pendingCount = suggestions?.filter((s) => s.slot && rows[s.key] === "pending").length ?? 0;

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-line px-5 pt-4 pb-4">
        <div className="flex items-center gap-2">
          {DEMO_MODE ? <CalendarCheck className="h-4 w-4 text-accent" /> : <Sparkles className="h-4 w-4 text-accent" />}
          <h3 className="text-sm font-semibold">Smart scheduling</h3>
        </div>
        <p className="mt-1 text-[13px] text-muted">
          {DEMO_MODE
            ? "Pick open tasks and Tempo finds real free time around your calendar for each one."
            : "Describe what you need to get done. Tempo finds real free time around your calendar and proposes slots."}
        </p>
        {DEMO_MODE ? null : <Textarea
          className="mt-3"
          rows={3}
          maxLength={3000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="e.g. Write the project proposal (about 3 hours) by Thursday, revise for my stats exam in the mornings, and call the bank"
        />}

        {unscheduled.length ? (
          <div className="mt-3">
            <p className="mb-1.5 text-[12px] font-medium text-muted">{DEMO_MODE ? "Open tasks" : "Or pick open tasks to schedule"}</p>
            <div className="flex flex-wrap gap-1.5">
              {unscheduled.slice(0, 12).map((t) => {
                const on = selectedTasks.has(t.id);
                return (
                  <button
                    key={t.id}
                    onClick={() => toggleTask(t.id)}
                    aria-pressed={on}
                    className={cn(
                      "flex max-w-[220px] items-center gap-1 truncate rounded-full border px-2.5 py-1 text-[12px] transition-colors",
                      on ? "border-ink bg-ink text-bg" : "border-line-strong text-ink-2 hover:bg-hover",
                    )}
                  >
                    {on ? <Check className="h-3 w-3 shrink-0" /> : null}
                    <span className="truncate">{t.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Select value={horizon} onChange={(e) => setHorizon(e.target.value)} className="h-8 w-auto text-[13px]" aria-label="Planning range">
            <option value="2">Next 2 days</option>
            <option value="7">Next 7 days</option>
            <option value="14">Next 14 days</option>
          </Select>
          <label className="flex items-center gap-1.5 text-[13px] text-ink-2">
            <input type="checkbox" checked={weekends} onChange={(e) => setWeekends(e.target.checked)} className="h-3.5 w-3.5 accent-[var(--ink)]" />
            Include weekends
          </label>
          <Button variant="primary" size="sm" className="ml-auto" onClick={run} loading={loading}>
            {loading ? "Finding time…" : "Find time"}
          </Button>
        </div>
        {error ? (
          <div className="mt-3">
            <ErrorNotice message={error} />
          </div>
        ) : null}
      </div>

      {suggestions ? (
        <div className="animate-fade-in">
          <div className="flex items-center justify-between px-5 py-2.5">
            <p className="text-[12px] font-medium text-muted">{suggestions.length} suggestion{suggestions.length === 1 ? "" : "s"}</p>
            {pendingCount > 1 ? (
              <Button size="sm" variant="ghost" onClick={acceptAll}>
                <CalendarCheck className="h-3.5 w-3.5" /> Add all
              </Button>
            ) : null}
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {suggestions.map((s) => {
              const state = rows[s.key];
              const cat = s.categoryId ? categoryById.get(s.categoryId) : null;
              return (
                <li key={s.key} className={cn("flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center", state === "skipped" && "opacity-50")}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium">{s.title}</p>
                    <p className="mt-0.5 text-[12px] text-muted">
                      {s.slot ? (
                        <span className="text-ink-2">
                          {format(new Date(s.slot.start), "EEE d MMM, HH:mm")}–{format(new Date(s.slot.end), "HH:mm")}
                        </span>
                      ) : (
                        <span className="text-danger">No slot found</span>
                      )}
                      {" · "}
                      {formatDuration(s.durationMinutes)}
                      {" · "}
                      <span className={PRIORITY_STYLES[s.priority].className}>{PRIORITY_STYLES[s.priority].label}</span>
                      {cat ? ` · ${cat.name}` : ""}
                      {s.deadline ? ` · due ${format(new Date(s.deadline), "EEE d MMM")}` : ""}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-faint">{s.reason}</p>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    {state === "added" ? (
                      <span className="flex items-center gap-1 text-[12px] font-medium text-success">
                        <Check className="h-3.5 w-3.5" /> Added
                      </span>
                    ) : state === "skipped" ? (
                      <span className="text-[12px] text-muted">Skipped</span>
                    ) : s.slot ? (
                      <>
                        <Button size="sm" variant="primary" loading={state === "saving"} onClick={() => accept(s)}>
                          Add
                        </Button>
                        <Button size="sm" variant="ghost" aria-label="Skip" onClick={() => setRows((r) => ({ ...r, [s.key]: "skipped" }))}>
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}
