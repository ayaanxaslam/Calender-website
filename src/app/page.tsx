import { ArrowRight, BarChart3, Bell, CalendarClock, CalendarDays, CheckSquare, RefreshCcw, Sparkles, Sun } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand";
import { DEMO_MODE } from "@/lib/demo";

const aiFeatures = [
  {
    icon: Sparkles,
    title: "An assistant that acts",
    body: "Add, move and review events in plain language. Every change is checked on the server and confirmed by you.",
  },
  {
    icon: CalendarDays,
    title: "Smart scheduling",
    body: "Describe what you need to get done. Tempo finds real gaps in your week and proposes where it fits.",
  },
  {
    icon: RefreshCcw,
    title: "Graceful rescheduling",
    body: "Missed something? Get a few sensible alternatives — nothing is ever overwritten without your say.",
  },
  {
    icon: Sun,
    title: "A daily briefing",
    body: "Start each morning with your schedule, priorities, deadlines and free time in one calm summary.",
  },
  {
    icon: BarChart3,
    title: "Time, made visible",
    body: "See where your hours go by category, how your week is trending and what you have completed.",
  },
];

const demoFeatures = [
  {
    icon: CalendarDays,
    title: "A calendar that feels calm",
    body: "Day, week and month views with categories, priorities and reminders, all in one clean place.",
  },
  {
    icon: CheckSquare,
    title: "Tasks that fit your day",
    body: "Capture to-dos with due dates, estimates and priorities, and tick them off as you go.",
  },
  {
    icon: CalendarClock,
    title: "Smart scheduling",
    body: "Pick your open tasks and Tempo finds real gaps in your week for each one.",
  },
  {
    icon: RefreshCcw,
    title: "Graceful rescheduling",
    body: "Missed something? Get a few sensible new times, without touching the rest of your plans.",
  },
  {
    icon: BarChart3,
    title: "Time, made visible",
    body: "See where your hours go by category, how your week is trending and what you have completed.",
  },
  {
    icon: Bell,
    title: "Gentle reminders",
    body: "A heads-up before every event, in the app or as a notification, so nothing slips by.",
  },
];

const features = DEMO_MODE ? demoFeatures : aiFeatures;

const previewEvents = [
  { day: 0, top: 18, h: 22, title: "Team standup", color: "bg-blue-50 border-blue-400 text-blue-900 dark:bg-blue-500/15 dark:text-blue-100" },
  { day: 0, top: 52, h: 30, title: "Deep work", color: "bg-amber-50 border-amber-400 text-amber-900 dark:bg-amber-500/15 dark:text-amber-100" },
  { day: 1, top: 30, h: 26, title: "Design review", color: "bg-violet-50 border-violet-400 text-violet-900 dark:bg-violet-500/15 dark:text-violet-100" },
  { day: 2, top: 12, h: 18, title: "Gym", color: "bg-emerald-50 border-emerald-400 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-100" },
  { day: 2, top: 60, h: 24, title: "1:1 with Sam", color: "bg-blue-50 border-blue-400 text-blue-900 dark:bg-blue-500/15 dark:text-blue-100" },
  { day: 3, top: 40, h: 34, title: "Study block", color: "bg-amber-50 border-amber-400 text-amber-900 dark:bg-amber-500/15 dark:text-amber-100" },
  { day: 4, top: 20, h: 20, title: "Planning", color: "bg-blue-50 border-blue-400 text-blue-900 dark:bg-blue-500/15 dark:text-blue-100" },
  { day: 4, top: 66, h: 20, title: "Dinner", color: "bg-rose-50 border-rose-400 text-rose-900 dark:bg-rose-500/15 dark:text-rose-100" },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-bg">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <nav className="flex items-center gap-1.5">
          <Link href="/login" className="h-9 rounded-lg px-3 text-sm leading-9 font-medium text-ink-2 hover:bg-hover">
            Sign in
          </Link>
          <Link href="/signup" className="h-9 rounded-lg bg-ink px-3.5 text-sm leading-9 font-medium text-bg hover:opacity-90">
            Get started
          </Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 pt-16 pb-12 text-center sm:px-6 sm:pt-24">
          <p className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted animate-rise">
            {DEMO_MODE ? (
              <>
                <CalendarDays className="h-3 w-3 text-accent" /> Smart calendar
              </>
            ) : (
              <>
                <Sparkles className="h-3 w-3 text-accent" /> AI-native calendar
              </>
            )}
          </p>
          <h1 className="mx-auto mt-6 max-w-3xl text-[40px] leading-[1.05] font-semibold tracking-[-0.04em] text-ink animate-rise sm:text-6xl">
            Your time, intelligently organised.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-muted animate-rise sm:text-lg">
            {DEMO_MODE
              ? "Tempo brings your events, tasks and time together. It finds room for what matters, helps you recover when plans slip and shows where your week goes."
              : "Tempo is a calendar with a real assistant at its core. It understands your week, finds time for what matters and keeps you a step ahead."}
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-2 animate-rise sm:flex-row">
            <Link
              href="/signup"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-ink px-5 text-sm font-medium text-bg shadow-soft transition-opacity hover:opacity-90"
            >
              Start for free <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex h-11 items-center rounded-xl border border-line-strong px-5 text-sm font-medium text-ink hover:bg-hover"
            >
              I have an account
            </Link>
          </div>
        </section>

        {/* Product illustration */}
        <section className="mx-auto max-w-5xl px-4 pb-20 sm:px-6" aria-hidden>
          <div className="overflow-hidden rounded-2xl border border-line bg-surface p-2 shadow-float">
            <div className="grid grid-cols-1 gap-2 md:grid-cols-[1fr_280px]">
              <div className="rounded-xl border border-line bg-bg p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-sm font-semibold">This week</span>
                  <span className="rounded-md bg-subtle px-2 py-0.5 text-[11px] text-muted">Week</span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {["Mon", "Tue", "Wed", "Thu", "Fri"].map((d, i) => (
                    <div key={d}>
                      <p className="mb-2 text-[11px] font-medium text-muted">{d}</p>
                      <div className="relative h-56 rounded-lg border border-dashed border-line">
                        {previewEvents
                          .filter((e) => e.day === i)
                          .map((e) => (
                            <div
                              key={e.title}
                              className={`absolute inset-x-1 rounded-md border-l-2 px-1.5 py-1 text-[10px] font-medium ${e.color}`}
                              style={{ top: `${e.top}%`, height: `${e.h}%` }}
                            >
                              {e.title}
                            </div>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              {DEMO_MODE ? (
                <div className="flex flex-col gap-2 rounded-xl border border-line bg-bg p-4 text-left">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <RefreshCcw className="h-4 w-4 text-accent" /> Needs attention
                  </div>
                  <div className="rounded-lg border border-line p-2.5">
                    <p className="text-[12px] font-medium">Gym session</p>
                    <p className="text-[11px] text-muted">Yesterday · 07:00 – 08:00</p>
                  </div>
                  <p className="pt-1 text-[11px] font-medium tracking-wide text-muted uppercase">Suggested times</p>
                  {[
                    ["Tomorrow · 07:00", "Same time, calendar is clear"],
                    ["Today · 15:00", "Soonest free window"],
                    ["Thu · 10:00", "Quiet morning"],
                  ].map(([when, why], i) => (
                    <div key={when} className={`rounded-lg border px-2.5 py-2 ${i === 0 ? "border-ink/30 bg-surface" : "border-line"}`}>
                      <p className="text-[12px] font-medium">{when}</p>
                      <p className="text-[11px] text-muted">{why}</p>
                    </div>
                  ))}
                </div>
              ) : (
              <div className="flex flex-col gap-2 rounded-xl border border-line bg-bg p-4 text-left">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Sparkles className="h-4 w-4 text-accent" /> Assistant
                </div>
                <div className="ml-auto max-w-[85%] rounded-xl bg-ink px-3 py-2 text-[12px] text-bg">
                  Find two hours for studying before Friday
                </div>
                <div className="max-w-[90%] rounded-xl bg-subtle px-3 py-2 text-[12px] leading-relaxed text-ink-2">
                  Thursday 13:00–15:00 is open and clear of your other plans. Want me to add it?
                </div>
                <div className="rounded-lg border border-line p-2.5">
                  <p className="text-[11px] text-muted">New event</p>
                  <p className="text-[12px] font-medium">Study block · Thu 13:00</p>
                  <div className="mt-2 flex gap-1.5">
                    <span className="rounded-md bg-ink px-2 py-1 text-[10px] font-medium text-bg">Add</span>
                    <span className="rounded-md border border-line px-2 py-1 text-[10px] font-medium">Dismiss</span>
                  </div>
                </div>
              </div>
              )}
            </div>
          </div>
        </section>

        <section className="border-t border-line bg-surface">
          <div className="mx-auto grid max-w-6xl gap-px px-4 py-20 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="rounded-xl p-6">
                <f.icon className="h-5 w-5 text-ink" strokeWidth={1.75} />
                <h3 className="mt-4 text-[15px] font-semibold tracking-[-0.01em]">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{f.body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl items-center justify-between px-4 py-8 text-[13px] text-muted sm:px-6">
        <Logo />
        <span>Your time, intelligently organised.</span>
      </footer>
    </div>
  );
}
