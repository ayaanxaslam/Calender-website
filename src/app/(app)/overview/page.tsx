"use client";

import { addDays, endOfDay, format, isToday, startOfDay } from "date-fns";
import { ArrowRight, ArrowUp, CalendarDays, CheckSquare, Clock, Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { useApp, useEvents, useTasks } from "@/components/app/app-provider";
import { MiniMonth } from "@/components/calendar/mini-month";
import { eventColor } from "@/components/calendar/event-chip";
import { DailyBriefing } from "@/components/overview/daily-briefing";
import { MissedEvents } from "@/components/scheduling/reschedule";
import { TaskRow } from "@/components/tasks/task-row";
import { Button, Card, CardHeader, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/primitives";
import { SUGGESTIONS } from "@/components/assistant/chat";
import { DEMO_MODE } from "@/lib/demo";
import { PRIORITY_WEIGHT } from "@/lib/scheduling";
import type { CalendarEvent } from "@/lib/types";
import { cn, formatDuration, formatRange, greeting } from "@/lib/utils";

export default function OverviewPage() {
  const { displayName, prefs, categoryById, openEditor, askAssistant } = useApp();
  const [now] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState(() => startOfDay(new Date()));
  const rangeStart = useMemo(() => startOfDay(now), [now]);
  const rangeEnd = useMemo(() => addDays(rangeStart, 8), [rangeStart]);
  const { events, loading: eventsLoading, error: eventsError, reload } = useEvents(rangeStart, rangeEnd);
  const { tasks, loading: tasksLoading } = useTasks();
  const [prompt, setPrompt] = useState("");

  const todayEvents = events.filter((e) => new Date(e.start_at) < endOfDay(now) && new Date(e.end_at) > rangeStart);
  const upcoming = events
    .filter((e) => new Date(e.start_at) >= endOfDay(now) && e.status === "scheduled")
    .slice(0, 6);
  const remainingToday = todayEvents.filter((e) => new Date(e.end_at) > now && e.status === "scheduled");
  const next = remainingToday.find((e) => !e.all_day);

  const todaysTasks = useMemo(() => {
    const eod = endOfDay(now);
    return tasks
      .filter((t) => t.status !== "done" && ((t.due_at && new Date(t.due_at) <= eod) || t.priority === "urgent"))
      .concat(
        tasks.filter(
          (t) =>
            t.status === "done" &&
            t.completed_at &&
            isToday(new Date(t.completed_at)),
        ),
      )
      .sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority])
      .slice(0, 8);
  }, [tasks, now]);

  const scheduledMinutes = todayEvents
    .filter((e) => !e.all_day && e.status !== "cancelled")
    .reduce((s, e) => s + (Math.min(new Date(e.end_at).getTime(), endOfDay(now).getTime()) - Math.max(new Date(e.start_at).getTime(), rangeStart.getTime())) / 60000, 0);

  const submitPrompt = (e: FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    askAssistant(prompt.trim());
    setPrompt("");
  };

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6 sm:py-8">
      {/* Greeting */}
      <div className="animate-rise">
        <p className="text-[13px] font-medium text-muted">{format(now, "EEEE, d MMMM yyyy")}</p>
        <h1 className="mt-1 text-[28px] leading-tight font-semibold tracking-[-0.035em] text-ink sm:text-[32px]">
          {greeting(now)}, {displayName.split(" ")[0]}.
        </h1>
        <p className="mt-1.5 text-[14px] text-muted">
          {eventsLoading
            ? "Loading your day…"
            : remainingToday.length
              ? `You have ${remainingToday.length} more ${remainingToday.length === 1 ? "event" : "events"} today${next ? ` — next up is ${next.title} at ${format(new Date(next.start_at), "HH:mm")}` : ""}.`
              : "Your calendar is clear for the rest of today."}
        </p>
      </div>

      {/* AI entry point */}
      {DEMO_MODE ? null : (
      <>
      <form
        onSubmit={submitPrompt}
        className="mt-6 flex items-center gap-2 rounded-2xl border border-line-strong bg-bg p-1.5 pl-4 shadow-soft transition-shadow animate-rise focus-within:border-ink/30 focus-within:ring-4 focus-within:ring-ink/5"
      >
        <Sparkles className="h-4 w-4 shrink-0 text-accent" />
        <input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          maxLength={4000}
          placeholder="Ask Tempo to plan, add or find time…"
          className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-faint"
          aria-label="Ask Tempo"
        />
        <button
          type="submit"
          disabled={!prompt.trim()}
          aria-label="Ask"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ink text-bg transition-opacity hover:opacity-90 disabled:opacity-30"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      </form>
      <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            onClick={() => askAssistant(s)}
            className="shrink-0 rounded-full border border-line px-3 py-1 text-[12px] text-muted transition-colors hover:border-line-strong hover:text-ink"
          >
            {s}
          </button>
        ))}
      </div>
      </>
      )}

      {/* Stat strip */}
      <div className="mt-6 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-line bg-line">
        <Stat icon={<CalendarDays className="h-3.5 w-3.5" />} label="Events today" value={eventsLoading ? "–" : String(todayEvents.length)} />
        <Stat icon={<Clock className="h-3.5 w-3.5" />} label="Scheduled" value={eventsLoading ? "–" : formatDuration(Math.max(0, Math.round(scheduledMinutes)))} />
        <Stat
          icon={<CheckSquare className="h-3.5 w-3.5" />}
          label="Open tasks"
          value={tasksLoading ? "–" : String(tasks.filter((t) => t.status !== "done").length)}
        />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          {DEMO_MODE ? null : <DailyBriefing />}

          <div className="grid gap-5 md:grid-cols-2">
            {/* Today's schedule */}
            <Card>
              <CardHeader
                title="Today"
                description={format(now, "EEEE d MMM")}
                action={
                  <Button size="icon" variant="ghost" aria-label="New event" onClick={() => openEditor({ kind: "event" })}>
                    <Plus className="h-4 w-4" />
                  </Button>
                }
              />
              {eventsError ? (
                <div className="px-5 pb-4">
                  <ErrorNotice message={eventsError} onRetry={reload} />
                </div>
              ) : eventsLoading ? (
                <ListSkeleton />
              ) : todayEvents.length ? (
                <ul className="px-2 pb-2">
                  {todayEvents.map((e) => (
                    <AgendaItem key={e.id} event={e} now={now} onOpen={() => openEditor({ kind: "event", event: e })} />
                  ))}
                </ul>
              ) : (
                <EmptyState
                  title="Nothing scheduled"
                  description="Enjoy the space, or ask Tempo to plan something."
                  action={
                    <Button size="sm" onClick={() => openEditor({ kind: "event" })}>
                      <Plus className="h-3.5 w-3.5" /> Add event
                    </Button>
                  }
                />
              )}
            </Card>

            {/* Today's tasks */}
            <Card className="overflow-hidden">
              <CardHeader
                title="Today's tasks"
                description="Due today or urgent"
                action={
                  <Link href="/tasks" className="flex items-center gap-1 text-[12px] font-medium text-muted hover:text-ink">
                    All <ArrowRight className="h-3 w-3" />
                  </Link>
                }
              />
              {tasksLoading ? (
                <ListSkeleton />
              ) : todaysTasks.length ? (
                <div className="divide-y divide-line border-t border-line">
                  {todaysTasks.map((t) => (
                    <TaskRow key={`${t.id}-${t.status}`} task={t} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No tasks due today"
                  description="Tasks with today's due date appear here."
                  action={
                    <Button size="sm" onClick={() => openEditor({ kind: "task" })}>
                      <Plus className="h-3.5 w-3.5" /> Add task
                    </Button>
                  }
                />
              )}
            </Card>
          </div>

          <MissedEvents compact />
        </div>

        <div className="space-y-5">
          <Card className="p-4">
            <MiniMonth
              weekStartsOn={prefs.week_starts_on}
              selected={selectedDay}
              onSelect={(d) => {
                setSelectedDay(d);
                openEditor({
                  kind: "event",
                  defaults: {
                    start_at: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9).toISOString(),
                  },
                });
              }}
            />
            <Link
              href="/calendar"
              className="mt-3 flex items-center justify-center gap-1 rounded-lg border border-line py-2 text-[12.5px] font-medium text-ink-2 transition-colors hover:bg-hover"
            >
              Open calendar <ArrowRight className="h-3 w-3" />
            </Link>
          </Card>

          <Card>
            <CardHeader title="Upcoming" description="Next 7 days" />
            {eventsLoading ? (
              <ListSkeleton />
            ) : upcoming.length ? (
              <ul className="px-2 pb-2">
                {upcoming.map((e) => {
                  const color = eventColor(e, categoryById);
                  return (
                    <li key={e.id}>
                      <button
                        onClick={() => openEditor({ kind: "event", event: e })}
                        className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-hover"
                      >
                        <div className="w-10 shrink-0 text-center">
                          <p className="text-[10.5px] font-medium text-muted uppercase">{format(new Date(e.start_at), "EEE")}</p>
                          <p className="text-[15px] leading-tight font-semibold tabular-nums">{format(new Date(e.start_at), "d")}</p>
                        </div>
                        <span className={cn("h-7 w-[3px] shrink-0 rounded-full", color.dot)} />
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium">{e.title}</p>
                          <p className="text-[12px] text-muted">
                            {e.all_day ? "All day" : formatRange(e.start_at, e.end_at, prefs.time_format)}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState title="Nothing coming up" description="Your next week is wide open." />
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="bg-bg px-4 py-3.5">
      <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted">
        {icon}
        <span className="truncate">{label}</span>
      </p>
      <p className="mt-1 text-xl font-semibold tracking-[-0.02em] tabular-nums">{value}</p>
    </div>
  );
}

function AgendaItem({ event, now, onOpen }: { event: CalendarEvent; now: Date; onOpen: () => void }) {
  const { categoryById, prefs } = useApp();
  const color = eventColor(event, categoryById);
  const past = new Date(event.end_at) < now;
  const live = new Date(event.start_at) <= now && new Date(event.end_at) > now;
  return (
    <li>
      <button
        onClick={onOpen}
        className={cn("flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-hover", past && "opacity-50")}
      >
        <span className={cn("mt-1 h-8 w-[3px] shrink-0 rounded-full", color.dot)} />
        <div className="min-w-0 flex-1">
          <p className={cn("truncate text-[13.5px] font-medium", event.status === "completed" && "line-through")}>{event.title}</p>
          <p className="text-[12px] text-muted tabular-nums">
            {event.all_day ? "All day" : formatRange(event.start_at, event.end_at, prefs.time_format)}
            {event.location ? ` · ${event.location}` : ""}
          </p>
        </div>
        {live ? (
          <span className="mt-0.5 rounded-full bg-accent-soft px-2 py-0.5 text-[10.5px] font-semibold text-accent">Now</span>
        ) : null}
      </button>
    </li>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-2.5 px-5 pb-5">
      <Skeleton className="h-10" />
      <Skeleton className="h-10" />
      <Skeleton className="h-10 w-4/5" />
    </div>
  );
}
