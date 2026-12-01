"use client";

import { CheckCircle2 } from "lucide-react";
import type { CalendarEvent, Category } from "@/lib/types";
import { cn, COLOR_STYLES, formatTime } from "@/lib/utils";

export function eventColor(event: CalendarEvent, categoryById: Map<string, Category>) {
  const cat = event.category_id ? categoryById.get(event.category_id) : undefined;
  return COLOR_STYLES[cat?.color ?? "slate"];
}

/** Compact single-line event used in month cells and all-day rows. */
export function EventPill({
  event,
  categoryById,
  timeFormat,
  onClick,
}: {
  event: CalendarEvent;
  categoryById: Map<string, Category>;
  timeFormat: "12h" | "24h";
  onClick: () => void;
}) {
  const color = eventColor(event, categoryById);
  const done = event.status === "completed";
  const inactive = event.status === "cancelled" || event.status === "missed";
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={event.title}
      className={cn(
        "flex w-full items-center gap-1.5 truncate rounded-md px-1.5 py-[3px] text-left text-[11.5px] leading-tight transition-colors hover:bg-hover",
        event.all_day && cn("border-l-2", color.block),
        (done || inactive) && "opacity-55",
      )}
    >
      {!event.all_day ? <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", color.dot)} /> : null}
      {!event.all_day ? <span className="shrink-0 text-muted tabular-nums">{formatTime(event.start_at, timeFormat)}</span> : null}
      <span className={cn("truncate font-medium text-ink", (done || event.status === "cancelled") && "line-through")}>{event.title}</span>
      {done ? <CheckCircle2 className="h-3 w-3 shrink-0 text-success" /> : null}
    </button>
  );
}
