"use client";

import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { useMemo } from "react";
import type { CalendarEvent, Category } from "@/lib/types";
import { cn } from "@/lib/utils";
import { EventPill } from "./event-chip";

export function monthGridRange(month: Date, weekStartsOn: number) {
  const ws = weekStartsOn as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  const start = startOfWeek(startOfMonth(month), { weekStartsOn: ws });
  const end = addDays(endOfWeek(endOfMonth(month), { weekStartsOn: ws }), 1);
  return { start: startOfDay(start), end: startOfDay(end) };
}

export function MonthGrid({
  month,
  weekStartsOn,
  events,
  categoryById,
  timeFormat,
  onDayClick,
  onOpen,
  onShowDay,
}: {
  month: Date;
  weekStartsOn: number;
  events: CalendarEvent[];
  categoryById: Map<string, Category>;
  timeFormat: "12h" | "24h";
  onDayClick: (day: Date) => void;
  onOpen: (event: CalendarEvent) => void;
  onShowDay: (day: Date) => void;
}) {
  const { start, end } = monthGridRange(month, weekStartsOn);
  const startMs = start.getTime();
  const endMs = end.getTime();
  const days = useMemo(() => {
    const out: Date[] = [];
    for (let d = new Date(startMs); d.getTime() < endMs; d = addDays(d, 1)) out.push(d);
    return out;
  }, [startMs, endMs]);

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const d of days) {
      const ds = d.getTime();
      const de = addDays(d, 1).getTime();
      map.set(
        d.toDateString(),
        events
          .filter((e) => new Date(e.start_at).getTime() < de && new Date(e.end_at).getTime() > ds)
          .sort((a, b) => Number(b.all_day) - Number(a.all_day) || a.start_at.localeCompare(b.start_at)),
      );
    }
    return map;
  }, [days, events]);

  const weeks = days.length / 7;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="grid shrink-0 grid-cols-7 border-b border-line">
        {days.slice(0, 7).map((d) => (
          <div key={d.toISOString()} className="py-2 text-center text-[12px] font-medium text-muted">
            <span className="sm:hidden">{format(d, "EEEEE")}</span>
            <span className="hidden sm:inline">{format(d, "EEE")}</span>
          </div>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-7" style={{ gridTemplateRows: `repeat(${weeks}, minmax(92px, 1fr))` }}>
        {days.map((d, i) => {
          const list = byDay.get(d.toDateString()) ?? [];
          const visible = list.slice(0, 3);
          const more = list.length - visible.length;
          return (
            <div
              key={d.toISOString()}
              onClick={() => onDayClick(d)}
              className={cn(
                "group min-w-0 cursor-pointer border-line p-1 transition-colors hover:bg-surface",
                i % 7 !== 0 && "border-l",
                i >= 7 && "border-t",
                !isSameMonth(d, month) && "bg-surface/60",
              )}
            >
              <div className="mb-0.5 flex justify-end px-0.5">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onShowDay(d);
                  }}
                  className={cn(
                    "flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[12px] font-medium tabular-nums transition-colors",
                    isToday(d)
                      ? "bg-accent text-white"
                      : isSameMonth(d, month)
                        ? "text-ink hover:bg-hover"
                        : "text-faint hover:bg-hover",
                  )}
                >
                  {format(d, "d")}
                </button>
              </div>
              <div className="hidden space-y-0.5 sm:block">
                {visible.map((ev) => (
                  <EventPill key={ev.id} event={ev} categoryById={categoryById} timeFormat={timeFormat} onClick={() => onOpen(ev)} />
                ))}
                {more > 0 ? (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onShowDay(d);
                    }}
                    className="px-1.5 text-[11px] font-medium text-muted hover:text-ink"
                  >
                    +{more} more
                  </button>
                ) : null}
              </div>
              {/* Mobile: dots */}
              <div className="flex flex-wrap justify-center gap-0.5 sm:hidden">
                {list.slice(0, 4).map((ev) => (
                  <span key={ev.id} className="h-1.5 w-1.5 rounded-full bg-ink/40" />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
