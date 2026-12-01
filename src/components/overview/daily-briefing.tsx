"use client";

import { format } from "date-fns";
import { AlertCircle, RefreshCcw, Sun, Target } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { fetchBriefing, type Briefing } from "@/lib/ai-client";
import { errorMessage, formatDuration } from "@/lib/utils";
import { Button, Card, ErrorNotice, Skeleton } from "@/components/ui/primitives";
import { useApp } from "@/components/app/app-provider";

const cacheKey = (userId: string) => `tempo-briefing:${userId}:${format(new Date(), "yyyy-MM-dd")}`;

export function DailyBriefing() {
  const { userId } = useApp();
  const [data, setData] = useState<Briefing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const generate = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchBriefing();
      setData(res);
      try {
        localStorage.setItem(cacheKey(userId), JSON.stringify(res));
      } catch {}
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    try {
      const cached = localStorage.getItem(cacheKey(userId));
      if (cached) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate cached briefing
        setData(JSON.parse(cached));
        setLoading(false);
        return;
      }
    } catch {}
    void generate();
  }, [userId, generate]);

  return (
    <Card className="overflow-hidden">
      <div className="flex items-start justify-between gap-3 px-5 pt-4">
        <div className="flex items-center gap-2">
          <Sun className="h-4 w-4 text-amber-500" />
          <h3 className="text-sm font-semibold">Daily briefing</h3>
        </div>
        <Button size="sm" variant="ghost" onClick={generate} loading={loading && !!data} disabled={loading} aria-label="Regenerate briefing">
          {!loading || !data ? <RefreshCcw className="h-3.5 w-3.5" /> : null}
          <span className="hidden sm:inline">Refresh</span>
        </Button>
      </div>

      <div className="px-5 pt-2 pb-5">
        {error && !data ? (
          <div className="pt-2">
            <ErrorNotice message={error} onRetry={generate} />
          </div>
        ) : !data ? (
          <div className="space-y-2.5 pt-2">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
          </div>
        ) : (
          <div className="animate-fade-in">
            <p className="text-[17px] leading-snug font-semibold tracking-[-0.02em] text-ink">{data.briefing.headline}</p>
            <p className="mt-2 text-[13.5px] leading-relaxed text-ink-2">{data.briefing.summary}</p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {data.briefing.priorities.length ? (
                <div className="rounded-xl border border-line bg-surface p-3.5">
                  <p className="mb-2 flex items-center gap-1.5 text-[11.5px] font-medium tracking-wide text-muted uppercase">
                    <Target className="h-3 w-3" /> Focus
                  </p>
                  <ol className="space-y-1.5">
                    {data.briefing.priorities.map((p, i) => (
                      <li key={i} className="flex gap-2 text-[13px] text-ink-2">
                        <span className="font-semibold text-ink tabular-nums">{i + 1}.</span>
                        {p}
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}
              {data.briefing.heads_up.length ? (
                <div className="rounded-xl border border-line bg-surface p-3.5">
                  <p className="mb-2 flex items-center gap-1.5 text-[11.5px] font-medium tracking-wide text-muted uppercase">
                    <AlertCircle className="h-3 w-3" /> Heads up
                  </p>
                  <ul className="space-y-1.5">
                    {data.briefing.heads_up.map((p, i) => (
                      <li key={i} className="text-[13px] text-ink-2">
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-faint">
              <span>
                {data.freeMinutes > 0 ? `${formatDuration(data.freeMinutes)} of free time left in your working day` : "No free time left in your working day"}
              </span>
              <span>Generated {format(new Date(data.generatedAt), "HH:mm")}</span>
            </div>
            {error ? <p className="mt-2 text-[12px] text-danger">{error}</p> : null}
          </div>
        )}
      </div>
    </Card>
  );
}
