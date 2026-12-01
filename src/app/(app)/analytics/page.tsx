"use client";

import {
  addDays,
  addWeeks,
  differenceInMinutes,
  endOfDay,
  format,
  isWithinInterval,
  max as maxDate,
  min as minDate,
  startOfDay,
  startOfWeek,
} from "date-fns";
import { BarChart3, Table2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApp, useEvents, useTasks } from "@/components/app/app-provider";
import { PageHeader } from "@/components/app/shell";
import { Card, CardHeader, EmptyState, ErrorNotice, SegmentedControl, Skeleton } from "@/components/ui/primitives";
import { DEMO_MODE, demoCategories, demoEvents, demoTasks } from "@/lib/demo";
import type { CalendarEvent, Category } from "@/lib/types";
import { COLOR_STYLES, cn, formatDuration, formatRange } from "@/lib/utils";

type TipProps = { active?: boolean; payload?: ReadonlyArray<{ payload?: unknown }> };

const UNCATEGORISED = { id: "none", name: "Uncategorised", color: "slate" } as const;

function useIsDark() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const update = () => setDark(root.dataset.theme === "dark");
    update();
    const obs = new MutationObserver(update);
    obs.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

/** Minutes of an event that fall inside [from, to). All-day events are excluded from time totals. */
function minutesWithin(e: CalendarEvent, from: Date, to: Date) {
  if (e.all_day || e.status === "cancelled") return 0;
  const s = maxDate([new Date(e.start_at), from]);
  const en = minDate([new Date(e.end_at), to]);
  return Math.max(0, differenceInMinutes(en, s));
}

export default function AnalyticsPage() {
  const { prefs, categories: userCategories } = useApp();
  const isDark = useIsDark();
  const ws = prefs.week_starts_on as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  const [now] = useState(() => new Date());
  const weekStart = useMemo(() => startOfWeek(now, { weekStartsOn: ws }), [now, ws]);
  const fetchStart = useMemo(() => addWeeks(weekStart, -7), [weekStart]);
  const fetchEnd = useMemo(() => addDays(startOfDay(now), 8), [now]);
  const real = useEvents(fetchStart, fetchEnd, false);
  const realTasks = useTasks();

  // Demo mode swaps in realistic sample data so every chart looks populated.
  const categories = useMemo(() => (DEMO_MODE ? demoCategories(userCategories) : userCategories), [userCategories]);
  const events = useMemo(
    () => (DEMO_MODE ? demoEvents(categories, fetchStart, fetchEnd, now) : real.events),
    [categories, fetchStart, fetchEnd, now, real.events],
  );
  const tasks = useMemo(() => (DEMO_MODE ? demoTasks(weekStart, now) : realTasks.tasks), [weekStart, now, realTasks.tasks]);
  const loading = DEMO_MODE ? false : real.loading;
  const error = DEMO_MODE ? null : real.error;
  const reload = real.reload;
  const tasksLoading = DEMO_MODE ? false : realTasks.loading;
  const [period, setPeriod] = useState<"week" | "30d">("week");
  const [showTable, setShowTable] = useState(false);

  const palette = (c: Pick<Category, "color">) => (isDark ? COLOR_STYLES[c.color].hexDark : COLOR_STYLES[c.color].hex);
  const ink = { text: isDark ? "#c3c2b7" : "#52514e", muted: "#898781", grid: isDark ? "#2c2c2a" : "#e1e0d9", surface: isDark ? "#0d0d0f" : "#ffffff" };

  const allCats = useMemo(() => [...categories, UNCATEGORISED as unknown as Category], [categories]);

  // Time by category
  const byCategory = useMemo(() => {
    const from = period === "week" ? weekStart : addDays(startOfDay(now), -29);
    const to = period === "week" ? addDays(weekStart, 7) : endOfDay(now);
    const totals = new Map<string, number>();
    for (const e of events) {
      const m = minutesWithin(e, from, to);
      if (!m) continue;
      const key = e.category_id ?? "none";
      totals.set(key, (totals.get(key) ?? 0) + m);
    }
    return allCats
      .map((c) => ({ id: c.id, name: c.name, color: c.color, minutes: totals.get(c.id) ?? 0 }))
      .filter((r) => r.minutes > 0)
      .sort((a, b) => b.minutes - a.minutes)
      .map((r) => ({ ...r, hours: Math.round((r.minutes / 60) * 10) / 10 }));
  }, [events, period, weekStart, now, allCats]);
  const totalMinutes = byCategory.reduce((s, r) => s + r.minutes, 0);

  // Weekly overview: hours per day this week, stacked by category
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const usedCats = useMemo(() => {
    const ids = new Set(events.map((e) => e.category_id ?? "none"));
    return allCats.filter((c) => ids.has(c.id));
  }, [events, allCats]);
  const weekly = useMemo(
    () =>
      weekDays.map((d) => {
        const row: Record<string, number | string> = { day: format(d, "EEE"), date: format(d, "EEE d MMM") };
        let total = 0;
        for (const c of usedCats) {
          const m = events
            .filter((e) => (e.category_id ?? "none") === c.id)
            .reduce((s, e) => s + minutesWithin(e, d, addDays(d, 1)), 0);
          row[c.id] = Math.round((m / 60) * 10) / 10;
          total += m;
        }
        row.total = Math.round((total / 60) * 10) / 10;
        return row;
      }),
    [weekDays, usedCats, events],
  );
  const stackOrder = usedCats.filter((c) => weekly.some((r) => Number(r[c.id]) > 0));

  // Completed tasks per week (last 8 weeks)
  const completedWeekly = useMemo(
    () =>
      Array.from({ length: 8 }, (_, i) => {
        const s = addWeeks(weekStart, i - 7);
        const e = addWeeks(s, 1);
        const count = tasks.filter(
          (t) => t.status === "done" && t.completed_at && isWithinInterval(new Date(t.completed_at), { start: s, end: e }),
        ).length;
        return { week: format(s, "d MMM"), label: i === 7 ? "This week" : `Week of ${format(s, "d MMM")}`, count };
      }),
    [tasks, weekStart],
  );

  // Headline numbers
  const weekMinutes = events.reduce((s, e) => s + minutesWithin(e, weekStart, addDays(weekStart, 7)), 0);
  const lastWeekMinutes = events.reduce((s, e) => s + minutesWithin(e, addWeeks(weekStart, -1), weekStart), 0);
  const pastEvents = events.filter((e) => new Date(e.end_at) < now && new Date(e.start_at) >= addDays(now, -30) && !e.all_day);
  const completionRate = pastEvents.length
    ? Math.round((pastEvents.filter((e) => e.status === "completed").length / pastEvents.length) * 100)
    : null;
  const tasksThisWeek = completedWeekly[7]?.count ?? 0;
  const upcoming = events
    .filter((e) => new Date(e.start_at) > now && e.status === "scheduled")
    .sort((a, b) => a.start_at.localeCompare(b.start_at));
  const delta = lastWeekMinutes ? Math.round(((weekMinutes - lastWeekMinutes) / lastWeekMinutes) * 100) : null;

  return (
    <div>
      <PageHeader title="Analytics" description="Where your time goes, and how your week is shaping up." />
      <div className="space-y-5 p-4 sm:p-6">
        {error ? <ErrorNotice message={error} onRetry={reload} /> : null}

        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">
          <Hero
            label="Scheduled this week"
            value={loading ? null : formatDuration(weekMinutes)}
            sub={delta === null ? "No data for last week" : `${delta >= 0 ? "+" : ""}${delta}% vs last week`}
          />
          <Hero label="Tasks completed" value={tasksLoading ? null : String(tasksThisWeek)} sub="This week" />
          <Hero
            label="Event completion"
            value={loading ? null : completionRate === null ? "—" : `${completionRate}%`}
            sub="Past 30 days, marked completed"
          />
          <Hero label="Upcoming" value={loading ? null : String(upcoming.length)} sub="Commitments in the next 7 days" />
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader
              title="Time by category"
              description={totalMinutes ? `${formatDuration(totalMinutes)} total` : undefined}
              action={
                <div className="flex items-center gap-1.5">
                  <SegmentedControl
                    value={period}
                    onChange={setPeriod}
                    options={[
                      { value: "week", label: "This week" },
                      { value: "30d", label: "30 days" },
                    ]}
                  />
                  <button
                    onClick={() => setShowTable((v) => !v)}
                    aria-pressed={showTable}
                    aria-label={showTable ? "Show chart" : "Show table"}
                    title={showTable ? "Show chart" : "Show table"}
                    className="rounded-md p-1.5 text-muted transition-colors hover:bg-hover hover:text-ink"
                  >
                    {showTable ? <BarChart3 className="h-4 w-4" /> : <Table2 className="h-4 w-4" />}
                  </button>
                </div>
              }
            />
            <div className="px-3 pb-4 sm:px-5">
              {loading ? (
                <Skeleton className="h-56" />
              ) : !byCategory.length ? (
                <EmptyState title="No tracked time yet" description="Timed events in this period will be summarised here." />
              ) : showTable ? (
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-b border-line text-left text-[12px] text-muted">
                      <th className="py-2 font-medium">Category</th>
                      <th className="py-2 text-right font-medium">Time</th>
                      <th className="py-2 text-right font-medium">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byCategory.map((r) => (
                      <tr key={r.id} className="border-b border-line last:border-0">
                        <td className="py-2">
                          <span className="flex items-center gap-2">
                            <span className="h-2 w-2 rounded-full" style={{ background: palette(r) }} />
                            {r.name}
                          </span>
                        </td>
                        <td className="py-2 text-right tabular-nums">{formatDuration(r.minutes)}</td>
                        <td className="py-2 text-right text-muted tabular-nums">{Math.round((r.minutes / totalMinutes) * 100)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div style={{ height: Math.max(140, byCategory.length * 44 + 20) }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={byCategory} layout="vertical" margin={{ top: 4, right: 56, bottom: 4, left: 4 }} barCategoryGap={10}>
                      <XAxis type="number" hide />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={104}
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: ink.text, fontSize: 12.5 }}
                      />
                      <Tooltip cursor={{ fill: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.03)" }} content={(p) => <CategoryTip {...p} total={totalMinutes} />} />
                      <Bar dataKey="hours" radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive>
                        {byCategory.map((r) => (
                          <Cell key={r.id} fill={palette(r)} />
                        ))}
                        <LabelList
                          dataKey="minutes"
                          position="right"
                          formatter={(v) => formatDuration(Number(v))}
                          style={{ fill: ink.text, fontSize: 12, fontVariantNumeric: "tabular-nums" }}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Weekly overview" description={`Hours scheduled per day · week of ${format(weekStart, "d MMM")}`} />
            <div className="px-3 pb-4 sm:px-5">
              {loading ? (
                <Skeleton className="h-56" />
              ) : !stackOrder.length ? (
                <EmptyState title="A quiet week so far" description="Add events to see your daily load." />
              ) : (
                <>
                  <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 px-1">
                    {stackOrder.map((c) => (
                      <span key={c.id} className="flex items-center gap-1.5 text-[12px] text-ink-2">
                        <span className="h-2 w-2 rounded-sm" style={{ background: palette(c) }} />
                        {c.name}
                      </span>
                    ))}
                  </div>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={weekly} margin={{ top: 16, right: 4, bottom: 0, left: -18 }} barCategoryGap="28%">
                        <CartesianGrid vertical={false} stroke={ink.grid} strokeWidth={1} />
                        <XAxis dataKey="day" tickLine={false} axisLine={{ stroke: ink.grid }} tick={{ fill: ink.muted, fontSize: 12 }} />
                        <YAxis tickLine={false} axisLine={false} tick={{ fill: ink.muted, fontSize: 11 }} allowDecimals={false} unit="h" />
                        <Tooltip
                          cursor={{ fill: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.03)" }}
                          content={(p) => <WeeklyTip {...p} cats={stackOrder} palette={palette} />}
                        />
                        {stackOrder.map((c, i) => (
                          <Bar
                            key={c.id}
                            dataKey={c.id}
                            name={c.name}
                            stackId="day"
                            fill={palette(c)}
                            stroke={ink.surface}
                            strokeWidth={2}
                            radius={i === stackOrder.length - 1 ? [4, 4, 0, 0] : 0}
                            maxBarSize={36}
                          >
                            {i === stackOrder.length - 1 ? (
                              <LabelList
                                dataKey="total"
                                position="top"
                                formatter={(v) => (Number(v) ? `${v}h` : "")}
                                style={{ fill: ink.text, fontSize: 11 }}
                              />
                            ) : null}
                          </Bar>
                        ))}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Completed tasks" description="Per week, last 8 weeks" />
            <div className="px-3 pb-4 sm:px-5">
              {tasksLoading ? (
                <Skeleton className="h-48" />
              ) : !completedWeekly.some((w) => w.count) ? (
                <EmptyState title="No completed tasks yet" description="Tick off tasks to build your track record." />
              ) : (
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={completedWeekly} margin={{ top: 16, right: 4, bottom: 0, left: -24 }} barCategoryGap="30%">
                      <CartesianGrid vertical={false} stroke={ink.grid} />
                      <XAxis dataKey="week" tickLine={false} axisLine={{ stroke: ink.grid }} tick={{ fill: ink.muted, fontSize: 11 }} />
                      <YAxis tickLine={false} axisLine={false} allowDecimals={false} tick={{ fill: ink.muted, fontSize: 11 }} />
                      <Tooltip
                        cursor={{ fill: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.03)" }}
                        content={({ active, payload }) =>
                          active && payload?.length ? (
                            <TipBox>
                              <p className="font-medium text-ink">{payload[0].payload.label}</p>
                              <p className="text-ink-2 tabular-nums">{payload[0].payload.count} completed</p>
                            </TipBox>
                          ) : null
                        }
                      />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={28}>
                        {completedWeekly.map((w, i) => (
                          <Cell key={w.week} fill={isDark ? "#3987e5" : "#2a78d6"} fillOpacity={i === 7 ? 1 : 0.55} />
                        ))}
                        <LabelList dataKey="count" position="top" formatter={(v) => (Number(v) ? String(v) : "")} style={{ fill: ink.text, fontSize: 11 }} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Upcoming commitments" description="Next 7 days" />
            {loading ? (
              <div className="space-y-2 px-5 pb-5">
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
              </div>
            ) : upcoming.length ? (
              <ul className="divide-y divide-line border-t border-line">
                {upcoming.slice(0, 7).map((e) => (
                  <UpcomingRow key={e.id} event={e} palette={palette} allCats={allCats} timeFormat={prefs.time_format} />
                ))}
              </ul>
            ) : (
              <EmptyState title="Nothing scheduled" description="Your next 7 days are open." />
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function Hero({ label, value, sub }: { label: string; value: string | null; sub: string }) {
  return (
    <div className="bg-bg px-4 py-4 sm:px-5">
      <p className="text-[12px] font-medium text-muted">{label}</p>
      {value === null ? <Skeleton className="mt-2 h-7 w-20" /> : <p className="mt-1 text-[26px] leading-tight font-semibold tracking-[-0.03em] tabular-nums">{value}</p>}
      <p className="mt-0.5 text-[11.5px] text-faint">{sub}</p>
    </div>
  );
}

function TipBox({ children }: { children: React.ReactNode }) {
  return <div className="rounded-lg border border-line bg-bg px-3 py-2 text-[12px] shadow-float">{children}</div>;
}

function CategoryTip({ active, payload, total }: TipProps & { total: number }) {
  if (!active || !payload?.length) return null;
  const r = payload[0].payload as unknown as { name: string; minutes: number };
  return (
    <TipBox>
      <p className="font-medium text-ink">{r.name}</p>
      <p className="text-ink-2 tabular-nums">
        {formatDuration(r.minutes)} · {Math.round((r.minutes / total) * 100)}%
      </p>
    </TipBox>
  );
}

function WeeklyTip({
  active,
  payload,
  cats,
  palette,
}: TipProps & { cats: Category[]; palette: (c: Category) => string }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload as unknown as Record<string, number | string>;
  return (
    <TipBox>
      <p className="mb-1 font-medium text-ink">{row.date}</p>
      {cats
        .filter((c) => Number(row[c.id]) > 0)
        .map((c) => (
          <p key={c.id} className="flex items-center justify-between gap-4 text-ink-2">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm" style={{ background: palette(c) }} />
              {c.name}
            </span>
            <span className="tabular-nums">{row[c.id]}h</span>
          </p>
        ))}
      <p className="mt-1 border-t border-line pt-1 text-ink tabular-nums">Total {row.total}h</p>
    </TipBox>
  );
}

function UpcomingRow({
  event,
  palette,
  allCats,
  timeFormat,
}: {
  event: CalendarEvent;
  palette: (c: Category) => string;
  allCats: Category[];
  timeFormat: "12h" | "24h";
}) {
  const { openEditor } = useApp();
  const cat = allCats.find((c) => c.id === (event.category_id ?? "none"))!;
  return (
    <li>
      <button
        onClick={() => (event.id.startsWith("demo-") ? undefined : openEditor({ kind: "event", event }))}
        className="flex w-full items-center gap-3 px-5 py-2.5 text-left hover:bg-surface">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: palette(cat) }} />
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{event.title}</span>
        <span className={cn("shrink-0 text-[12px] text-muted tabular-nums")}>
          {format(new Date(event.start_at), "EEE d")} · {event.all_day ? "All day" : formatRange(event.start_at, event.end_at, timeFormat)}
        </span>
      </button>
    </li>
  );
}
