"use client";

import { addDays, addMonths, format, isSameDay, isSameMonth, isToday } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import type { CalendarEvent } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useEvents } from "@/components/app/app-provider";
import { monthGridRange } from "./month-grid";

export function MiniMonth({
  weekStartsOn,
  selected,
  onSelect,
}: {
  weekStartsOn: number;
  selected?: Date;
  onSelect: (day: Date) => void;
}) {
  const [month, setMonth] = useState(() => new Date());
  const { start, end } = monthGridRange(month, weekStartsOn);
  const { events } = useEvents(start, end);

  const startMs = start.getTime();
  const endMs = end.getTime();
  const days = useMemo(() => {
    const out: Date[] = [];
    for (let d = new Date(startMs); d.getTime() < endMs; d = addDays(d, 1)) out.push(d);
    return out;
  }, [startMs, endMs]);

  const busyDays = useMemo(() => {
    const set = new Set<string>();
    for (const e of events as CalendarEvent[]) {
      for (let d = new Date(e.start_at); d < new Date(e.end_at); d = addDays(d, 1)) {
        set.add(d.toDateString());
        if (set.size > 400) break;
      }
      set.add(new Date(e.start_at).toDateString());
    }
    return set;
  }, [events]);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[13px] font-semibold">{format(month, "MMMM yyyy")}</span>
        <div className="flex">
          <button aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))} className="rounded-md p-1 text-muted hover:bg-hover hover:text-ink">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))} className="rounded-md p-1 text-muted hover:bg-hover hover:text-ink">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center">
        {days.slice(0, 7).map((d) => (
          <span key={d.toISOString()} className="pb-1 text-[10.5px] font-medium text-faint">
            {format(d, "EEEEE")}
          </span>
        ))}
        {days.map((d) => {
          const sel = selected && isSameDay(d, selected);
          return (
            <button
              key={d.toISOString()}
              onClick={() => onSelect(d)}
              className={cn(
                "relative mx-auto flex h-8 w-8 items-center justify-center rounded-full text-[12px] tabular-nums transition-colors",
                isToday(d) ? "bg-accent font-semibold text-white" : sel ? "bg-ink text-bg" : "hover:bg-hover",
                !isSameMonth(d, month) && !isToday(d) && !sel && "text-faint",
              )}
            >
              {format(d, "d")}
              {busyDays.has(d.toDateString()) && !isToday(d) && !sel ? (
                <span className="absolute bottom-1 h-1 w-1 rounded-full bg-ink/35" />
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
