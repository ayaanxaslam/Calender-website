"use client";

import {
  addDays,
  addMonths,
  addWeeks,
  endOfWeek,
  format,
  isSameMonth,
  setHours,
  startOfDay,
  startOfWeek,
} from "date-fns";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useApp, useEvents } from "@/components/app/app-provider";
import { MonthGrid, monthGridRange } from "@/components/calendar/month-grid";
import { TimeGrid } from "@/components/calendar/time-grid";
import { Button, ErrorNotice, SegmentedControl, Spinner } from "@/components/ui/primitives";
import { COLOR_STYLES, cn } from "@/lib/utils";

type View = "day" | "week" | "month";

export default function CalendarPage() {
  const { prefs, categoryById, categories, openEditor } = useApp();
  const [view, setView] = useState<View>("week");
  const [cursor, setCursor] = useState(() => new Date());
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const ws = prefs.week_starts_on as 0 | 1 | 2 | 3 | 4 | 5 | 6;

  useEffect(() => {
    try {
      const saved = localStorage.getItem("tempo-cal-view") as View | null;
      // Small screens start on the day view.
      const initial = saved ?? (window.innerWidth < 640 ? "day" : "week");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore saved view after mount
      if (initial === "day" || initial === "week" || initial === "month") setView(initial);
    } catch {}
  }, []);

  const changeView = (v: View) => {
    setView(v);
    try {
      localStorage.setItem("tempo-cal-view", v);
    } catch {}
  };

  const range = useMemo(() => {
    if (view === "day") {
      const s = startOfDay(cursor);
      return { start: s, end: addDays(s, 1) };
    }
    if (view === "week") {
      const s = startOfWeek(cursor, { weekStartsOn: ws });
      return { start: s, end: addDays(s, 7) };
    }
    return monthGridRange(cursor, ws);
  }, [view, cursor, ws]);

  const { events, loading, error, reload } = useEvents(range.start, range.end);
  const visibleEvents = useMemo(
    () => events.filter((e) => !hidden.has(e.category_id ?? "none")),
    [events, hidden],
  );

  const days = useMemo(() => {
    if (view === "month") return [];
    const n = view === "day" ? 1 : 7;
    return Array.from({ length: n }, (_, i) => addDays(range.start, i));
  }, [view, range.start]);

  const step = (dir: 1 | -1) => {
    if (view === "day") setCursor((c) => addDays(c, dir));
    else if (view === "week") setCursor((c) => addWeeks(c, dir));
    else setCursor((c) => addMonths(c, dir));
  };

  // Keyboard navigation: ←/→ to move, T for today.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("input,textarea,select,[role=dialog]") || e.metaKey || e.ctrlKey) return;
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
      if (e.key.toLowerCase() === "t") setCursor(new Date());
      if (e.key.toLowerCase() === "d") changeView("day");
      if (e.key.toLowerCase() === "w") changeView("week");
      if (e.key.toLowerCase() === "m") changeView("month");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const title =
    view === "day"
      ? format(cursor, "EEEE, d MMMM yyyy")
      : view === "week"
        ? (() => {
            const s = range.start;
            const e = endOfWeek(s, { weekStartsOn: ws });
            return isSameMonth(s, e) ? format(s, "MMMM yyyy") : `${format(s, "MMM")} – ${format(e, "MMM yyyy")}`;
          })()
        : format(cursor, "MMMM yyyy");

  const createAt = (start: Date) =>
    openEditor({
      kind: "event",
      defaults: {
        start_at: start.toISOString(),
        end_at: new Date(start.getTime() + prefs.default_event_minutes * 60_000).toISOString(),
      },
    });

  const toggleCategory = (id: string) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="flex h-[calc(100dvh-56px)] flex-col lg:h-[calc(100dvh-16px)]">
      <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:px-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => setCursor(new Date())}>
            Today
          </Button>
          <div className="flex">
            <Button size="icon" variant="ghost" aria-label="Previous" onClick={() => step(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button size="icon" variant="ghost" aria-label="Next" onClick={() => step(1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <h1 className="truncate text-[17px] font-semibold tracking-[-0.02em]">{title}</h1>
          {loading ? <Spinner className="ml-1" /> : null}
        </div>
        <div className="flex items-center gap-2">
          <SegmentedControl
            value={view}
            onChange={changeView}
            options={[
              { value: "day", label: "Day" },
              { value: "week", label: "Week" },
              { value: "month", label: "Month" },
            ]}
          />
          <Button size="sm" variant="primary" onClick={() => createAt(setHours(startOfDay(cursor), 9))} className="ml-auto md:ml-0">
            <Plus className="h-3.5 w-3.5" /> Event
          </Button>
        </div>
      </div>

      {categories.length ? (
        <div className="flex gap-1.5 overflow-x-auto border-b border-line px-4 py-2 sm:px-5">
          {categories.map((c) => {
            const off = hidden.has(c.id);
            return (
              <button
                key={c.id}
                onClick={() => toggleCategory(c.id)}
                aria-pressed={!off}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium transition-all",
                  off ? "border-line text-faint" : "border-line-strong text-ink-2 hover:bg-hover",
                )}
              >
                <span className={cn("h-2 w-2 rounded-full", off ? "bg-line-strong" : COLOR_STYLES[c.color].dot)} />
                {c.name}
              </button>
            );
          })}
        </div>
      ) : null}

      {error ? (
        <div className="p-4">
          <ErrorNotice message={error} onRetry={reload} />
        </div>
      ) : null}

      <div className="min-h-0 flex-1">
        {view === "month" ? (
          <MonthGrid
            month={cursor}
            weekStartsOn={ws}
            events={visibleEvents}
            categoryById={categoryById}
            timeFormat={prefs.time_format}
            onDayClick={(d) => createAt(setHours(startOfDay(d), 9))}
            onOpen={(ev) => openEditor({ kind: "event", event: ev })}
            onShowDay={(d) => {
              setCursor(d);
              changeView("day");
            }}
          />
        ) : (
          <TimeGrid
            days={days}
            events={visibleEvents}
            categoryById={categoryById}
            timeFormat={prefs.time_format}
            workStart={prefs.work_start}
            onCreate={createAt}
            onOpen={(ev) => openEditor({ kind: "event", event: ev })}
          />
        )}
      </div>
    </div>
  );
}
