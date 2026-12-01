"use client";

import { format, isPast, isToday, isTomorrow } from "date-fns";
import { CalendarCheck, Check } from "lucide-react";
import { useState } from "react";
import { updateTask } from "@/lib/data";
import type { Task } from "@/lib/types";
import { cn, COLOR_STYLES, errorMessage, formatDuration, PRIORITY_STYLES } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";
import { useApp } from "@/components/app/app-provider";

export function dueLabel(due: string) {
  const d = new Date(due);
  if (isToday(d)) return `Today ${format(d, "HH:mm")}`;
  if (isTomorrow(d)) return `Tomorrow ${format(d, "HH:mm")}`;
  return format(d, "EEE d MMM");
}

export function TaskRow({ task, onToggled }: { task: Task; onToggled?: (task: Task) => void }) {
  const { categoryById, openEditor } = useApp();
  const toast = useToast();
  const [optimisticDone, setOptimisticDone] = useState<boolean | null>(null);
  const done = optimisticDone ?? task.status === "done";
  const cat = task.category_id ? categoryById.get(task.category_id) : null;
  const overdue = !done && task.due_at && isPast(new Date(task.due_at));

  const toggle = async () => {
    const next = !done;
    setOptimisticDone(next);
    try {
      const updated = await updateTask(task.id, { status: next ? "done" : "todo" });
      onToggled?.(updated);
    } catch (err) {
      setOptimisticDone(null);
      toast.error("Couldn't update task", errorMessage(err));
    }
  };

  return (
    <div className="group flex items-start gap-3 px-4 py-2.5 transition-colors hover:bg-surface sm:px-5">
      <button
        onClick={toggle}
        aria-label={done ? "Mark as not done" : "Mark as done"}
        className={cn(
          "mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-all",
          done ? "border-ink bg-ink text-bg" : "border-line-strong hover:border-ink",
        )}
      >
        {done ? <Check className="h-3 w-3 animate-pop" strokeWidth={3} /> : null}
      </button>
      <button onClick={() => openEditor({ kind: "task", task })} className="min-w-0 flex-1 text-left">
        <p className={cn("truncate text-[13.5px] font-medium transition-colors", done ? "text-faint line-through" : "text-ink")}>
          {task.title}
        </p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted">
          {task.priority !== "medium" ? (
            <span className={PRIORITY_STYLES[task.priority].className}>{PRIORITY_STYLES[task.priority].label}</span>
          ) : null}
          {task.due_at ? <span className={cn(overdue && "text-danger")}>{overdue ? "Overdue · " : ""}{dueLabel(task.due_at)}</span> : null}
          {task.estimated_minutes ? <span>{formatDuration(task.estimated_minutes)}</span> : null}
          {cat ? (
            <span className="flex items-center gap-1">
              <span className={cn("h-1.5 w-1.5 rounded-full", COLOR_STYLES[cat.color].dot)} />
              {cat.name}
            </span>
          ) : null}
          {task.scheduled_event_id ? (
            <span className="flex items-center gap-1">
              <CalendarCheck className="h-3 w-3" /> Scheduled
            </span>
          ) : null}
        </div>
      </button>
    </div>
  );
}
