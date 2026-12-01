"use client";

import { addDays, format } from "date-fns";
import { CalendarClock, Check, RefreshCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { applyProposal, requestReschedule, type RescheduleOption } from "@/lib/ai-client";
import { updateEvent } from "@/lib/data";
import { DEMO_MODE, demoMissedEvents, demoRescheduleOptions } from "@/lib/demo";
import type { CalendarEvent } from "@/lib/types";
import { errorMessage, formatRange } from "@/lib/utils";
import { Modal } from "@/components/ui/modal";
import { Button, Card, CardHeader, EmptyState, ErrorNotice, Spinner } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { useApp, useEvents } from "@/components/app/app-provider";

/** Past events still marked "scheduled" — likely missed. */
export function MissedEvents({ compact }: { compact?: boolean }) {
  const { prefs } = useApp();
  const toast = useToast();
  const [now] = useState(() => new Date());
  const start = useMemo(() => addDays(now, -7), [now]);
  const { events, loading } = useEvents(start, now, false);
  const [target, setTarget] = useState<CalendarEvent | null>(null);
  // Sample missed events in demo mode, removed locally once handled.
  const [demoItems, setDemoItems] = useState<CalendarEvent[]>(() => (DEMO_MODE ? demoMissedEvents(now) : []));
  const resolveDemo = (id: string) => setDemoItems((prev) => prev.filter((e) => e.id !== id));

  const missed = [
    ...demoItems,
    ...events
      .filter((e) => !e.all_day && (e.status === "missed" || (e.status === "scheduled" && new Date(e.end_at) < now)))
      .slice(-5)
      .reverse(),
  ].slice(0, 5);

  const markDone = async (ev: CalendarEvent) => {
    if (ev.id.startsWith("demo-")) {
      resolveDemo(ev.id);
      toast.success("Marked as completed");
      return;
    }
    try {
      await updateEvent(ev.id, { status: "completed" });
      toast.success("Marked as completed");
    } catch (err) {
      toast.error("Couldn't update", errorMessage(err));
    }
  };

  if (compact && !loading && !missed.length) return null;

  return (
    <>
      <Card>
        <CardHeader
          icon={<RefreshCcw className="h-4 w-4" />}
          title="Needs attention"
          description="Past events you haven't marked as done"
        />
        {loading ? (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        ) : missed.length ? (
          <ul className="divide-y divide-line border-t border-line">
            {missed.map((ev) => (
              <li key={ev.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium">{ev.title}</p>
                  <p className="text-[12px] text-muted">
                    {format(new Date(ev.start_at), "EEE d MMM")} · {formatRange(ev.start_at, ev.end_at, prefs.time_format)}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <Button size="sm" variant="ghost" onClick={() => markDone(ev)}>
                    <Check className="h-3.5 w-3.5" /> Done
                  </Button>
                  <Button size="sm" onClick={() => setTarget(ev)}>
                    <CalendarClock className="h-3.5 w-3.5" /> Reschedule
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="You're all caught up" description="Nothing from the past week needs rescheduling." />
        )}
      </Card>
      {target ? (
        <RescheduleDialog event={target} onClose={() => setTarget(null)} onRescheduled={() => resolveDemo(target.id)} />
      ) : null}
    </>
  );
}

export function RescheduleDialog({
  event,
  onClose,
  onRescheduled,
}: {
  event: CalendarEvent;
  onClose: () => void;
  onRescheduled?: () => void;
}) {
  const isDemo = event.id.startsWith("demo-");
  const { prefs } = useApp();
  const toast = useToast();
  const [options, setOptions] = useState<RescheduleOption[] | null>(null);
  const [source, setSource] = useState<"ai" | "availability" | undefined>();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [choosing, setChoosing] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    if (isDemo) {
      await new Promise((r) => setTimeout(r, 900));
      setOptions(demoRescheduleOptions(event));
      setSource("ai");
      setLoading(false);
      return;
    }
    try {
      const res = await requestReschedule(event.id);
      setOptions(res.options);
      setSource(res.source);
      setMessage(res.message ?? null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch options when the dialog opens
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event.id]);

  const choose = async (opt: RescheduleOption) => {
    setChoosing(opt.start);
    if (isDemo) {
      await new Promise((r) => setTimeout(r, 500));
      toast.success("Event rescheduled", `${event.title} → ${format(new Date(opt.start), "EEE d MMM, HH:mm")}`);
      onRescheduled?.();
      onClose();
      return;
    }
    try {
      await applyProposal({
        id: crypto.randomUUID(),
        type: "update_event",
        eventId: event.id,
        before: { title: event.title, start_at: event.start_at, end_at: event.end_at },
        changes: { start_at: opt.start, end_at: opt.end, status: "scheduled" },
        conflicts: [],
      });
      toast.success("Event rescheduled", `${event.title} → ${format(new Date(opt.start), "EEE d MMM, HH:mm")}`);
      onClose();
    } catch (err) {
      toast.error("Couldn't reschedule", errorMessage(err));
      setChoosing(null);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Reschedule “${event.title}”`}
      description="Pick a new time. Your other events won't be touched."
    >
      {loading ? (
        <div className="flex flex-col items-center gap-2 py-8 text-[13px] text-muted">
          <Spinner /> Looking at your availability…
        </div>
      ) : error ? (
        <ErrorNotice message={error} onRetry={load} />
      ) : options && options.length ? (
        <div className="space-y-2">
          {options.map((o) => (
            <button
              key={o.start}
              disabled={!!choosing}
              onClick={() => choose(o)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-line-strong px-4 py-3 text-left transition-colors hover:bg-hover disabled:opacity-60"
            >
              <div>
                <p className="text-[13.5px] font-medium">
                  {format(new Date(o.start), "EEEE d MMM")} · {formatRange(o.start, o.end, prefs.time_format)}
                </p>
                <p className="mt-0.5 text-[12px] text-muted">{o.reason}</p>
              </div>
              {choosing === o.start ? <Spinner /> : <span className="text-[12px] font-medium text-ink">Move here</span>}
            </button>
          ))}
          <p className="pt-1 text-[11.5px] text-faint">
            {DEMO_MODE
              ? "Suggested from your free time."
              : source === "ai"
                ? "Ranked by Tempo AI from your real free time."
                : "AI ranking unavailable — showing your next free slots."}
          </p>
        </div>
      ) : (
        <EmptyState title="No free time found" description={message ?? "Try freeing up some time in the next week."} />
      )}
    </Modal>
  );
}
