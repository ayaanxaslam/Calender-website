"use client";

import { addDays, addMinutes, format, isSameDay, isToday, startOfDay } from "date-fns";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CalendarEvent, Category } from "@/lib/types";
import { cn, formatRange } from "@/lib/utils";
import { EventPill, eventColor } from "./event-chip";
import { layoutDay } from "./layout";

const HOUR_PX = 52;

export function TimeGrid({
  days,
  events,
  categoryById,
  timeFormat,
  workStart,
  onCreate,
  onOpen,
}: {
  days: Date[];
  events: CalendarEvent[];
  categoryById: Map<string, Category>;
  timeFormat: "12h" | "24h";
  workStart: string;
  onCreate: (start: Date, allDay?: boolean) => void;
  onOpen: (event: CalendarEvent) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Scroll to an hour before work starts (or now) on mount.
  useEffect(() => {
    const showsToday = days.some((d) => isToday(d));
    const hour = showsToday ? Math.max(new Date().getHours() - 2, 0) : Math.max(Number(workStart.slice(0, 2)) - 1, 0);
    scrollRef.current?.scrollTo({ top: hour * HOUR_PX });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days[0]?.getTime()]);

  const perDay = useMemo(
    () =>
      days.map((day) => {
        const start = startOfDay(day);
        const end = addDays(start, 1);
        const dayEvents = events.filter((e) => new Date(e.start_at) < end && new Date(e.end_at) > start);
        return {
          day,
          allDay: dayEvents.filter((e) => e.all_day),
          timed: layoutDay(dayEvents.filter((e) => !e.all_day), start),
        };
      }),
    [days, events],
  );
  const hasAllDay = perDay.some((d) => d.allDay.length);
  const cols = `56px repeat(${days.length}, minmax(0, 1fr))`;

  const handleGridClick = (day: Date, e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const minutes = Math.floor((y / HOUR_PX) * 60 / 30) * 30;
    onCreate(addMinutes(startOfDay(day), minutes));
  };

  return (
    <div ref={scrollRef} className="relative h-full min-h-0 overflow-y-auto">
      <div className="sticky top-0 z-20 bg-bg">
      {/* Day headers */}
      <div className="grid border-b border-line" style={{ gridTemplateColumns: cols }}>
        <div />
        {days.map((d) => (
          <div key={d.toISOString()} className="flex items-baseline justify-center gap-1.5 py-2.5">
            <span className="text-[12px] font-medium text-muted">{format(d, days.length > 1 ? "EEE" : "EEEE")}</span>
            <span
              className={cn(
                "flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[13px] font-semibold tabular-nums",
                isToday(d) ? "bg-accent text-white" : "text-ink",
              )}
            >
              {format(d, "d")}
            </span>
          </div>
        ))}
      </div>

      {hasAllDay ? (
        <div className="grid border-b border-line" style={{ gridTemplateColumns: cols }}>
          <div className="py-1.5 pr-2 text-right text-[10.5px] text-faint">all-day</div>
          {perDay.map(({ day, allDay }) => (
            <div key={day.toISOString()} className="space-y-0.5 border-l border-line p-1">
              {allDay.map((ev) => (
                <EventPill key={ev.id} event={ev} categoryById={categoryById} timeFormat={timeFormat} onClick={() => onOpen(ev)} />
              ))}
            </div>
          ))}
        </div>
      ) : null}
      </div>

      {/* Hours */}
      <div>
        <div className="grid" style={{ gridTemplateColumns: cols, height: HOUR_PX * 24 }}>
          <div className="relative">
            {Array.from({ length: 24 }, (_, h) => (
              <span
                key={h}
                className="absolute right-2 -translate-y-1/2 text-[10.5px] text-faint tabular-nums"
                style={{ top: h * HOUR_PX }}
              >
                {h === 0 ? "" : format(new Date(2000, 0, 1, h), timeFormat === "12h" ? "h a" : "HH:mm")}
              </span>
            ))}
          </div>
          {perDay.map(({ day, timed }) => (
            <div
              key={day.toISOString()}
              className={cn("relative cursor-pointer border-l border-line", isToday(day) && "bg-accent-soft/30")}
              onClick={(e) => handleGridClick(day, e)}
            >
              {Array.from({ length: 24 }, (_, h) => (
                <div key={h} className="pointer-events-none absolute inset-x-0 border-t border-line/70" style={{ top: h * HOUR_PX }} />
              ))}
              {timed.map(({ event, startMin, endMin, column, columns }) => {
                const color = eventColor(event, categoryById);
                const height = ((endMin - startMin) / 60) * HOUR_PX;
                const compact = height < 38;
                const inactive = event.status !== "scheduled";
                return (
                  <button
                    key={event.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(event);
                    }}
                    title={`${event.title} · ${formatRange(event.start_at, event.end_at, timeFormat)}`}
                    className={cn(
                      "absolute overflow-hidden rounded-md border-l-[3px] px-1.5 text-left transition-[filter,box-shadow] hover:shadow-soft hover:brightness-[0.97] animate-fade-in",
                      color.block,
                      compact ? "py-0.5" : "py-1",
                      inactive && "opacity-55",
                    )}
                    style={{
                      top: (startMin / 60) * HOUR_PX + 1,
                      height: Math.max(height - 2, 18),
                      left: `calc(${(column / columns) * 100}% + 2px)`,
                      width: `calc(${100 / columns}% - 4px)`,
                    }}
                  >
                    <p className={cn("truncate text-[11.5px] leading-tight font-semibold", event.status === "completed" && "line-through")}>
                      {event.title}
                    </p>
                    {!compact ? (
                      <p className="truncate text-[10.5px] leading-tight opacity-75 tabular-nums">
                        {formatRange(event.start_at, event.end_at, timeFormat)}
                      </p>
                    ) : null}
                  </button>
                );
              })}
              {isSameDay(day, now) ? (
                <div
                  className="pointer-events-none absolute inset-x-0 z-10 flex items-center"
                  style={{ top: ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR_PX }}
                >
                  <span className="-ml-1 h-2 w-2 rounded-full bg-accent" />
                  <span className="h-px flex-1 bg-accent" />
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
