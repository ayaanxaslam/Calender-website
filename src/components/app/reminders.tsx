"use client";

import { addHours, addMinutes } from "date-fns";
import { useEffect, useRef } from "react";
import { fetchEvents } from "@/lib/data";
import { formatTime } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";
import { useApp } from "./app-provider";

/**
 * Fires in-app (and, if permitted, system) notifications for events with a
 * reminder. Checks every 30s while the app is open.
 */
export function ReminderWatcher() {
  const toast = useToast();
  const { prefs } = useApp();
  const fired = useRef<Set<string>>(new Set());

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem("tempo-fired-reminders") ?? "[]");
      if (Array.isArray(saved)) fired.current = new Set(saved);
    } catch {}

    let cancelled = false;
    const check = async () => {
      try {
        const now = new Date();
        const events = await fetchEvents(addMinutes(now, -1), addHours(now, 25));
        if (cancelled) return;
        for (const ev of events) {
          if (ev.reminder_minutes == null || ev.status !== "scheduled" || ev.all_day) continue;
          const start = new Date(ev.start_at);
          const fireAt = addMinutes(start, -ev.reminder_minutes);
          const key = `${ev.id}:${ev.start_at}:${ev.reminder_minutes}`;
          if (now >= fireAt && now < start && !fired.current.has(key)) {
            fired.current.add(key);
            const when = formatTime(start, prefs.time_format);
            toast.info(`Upcoming: ${ev.title}`, `Starts at ${when}`);
            if (typeof Notification !== "undefined" && Notification.permission === "granted") {
              try {
                new Notification(ev.title, { body: `Starts at ${when}`, tag: key });
              } catch {}
            }
          }
        }
        try {
          sessionStorage.setItem("tempo-fired-reminders", JSON.stringify([...fired.current].slice(-200)));
        } catch {}
      } catch {
        // Network hiccup — try again on the next tick.
      }
    };

    void check();
    const id = window.setInterval(check, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [toast, prefs.time_format]);

  return null;
}
