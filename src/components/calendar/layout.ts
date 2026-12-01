import type { CalendarEvent } from "@/lib/types";

export interface PositionedEvent {
  event: CalendarEvent;
  startMin: number; // minutes from day start (clipped)
  endMin: number;
  column: number;
  columns: number;
}

/**
 * Lays out timed events for a single day into side-by-side columns when they
 * overlap (like Google/Apple Calendar).
 */
export function layoutDay(events: CalendarEvent[], dayStart: Date): PositionedEvent[] {
  const dayStartMs = dayStart.getTime();
  const dayEndMs = dayStartMs + 24 * 60 * 60_000;
  const items = events
    .filter((e) => !e.all_day)
    .map((event) => {
      const s = Math.max(new Date(event.start_at).getTime(), dayStartMs);
      const e = Math.min(new Date(event.end_at).getTime(), dayEndMs);
      return {
        event,
        startMin: (s - dayStartMs) / 60_000,
        endMin: Math.max((e - dayStartMs) / 60_000, (s - dayStartMs) / 60_000 + 20),
        column: 0,
        columns: 1,
      };
    })
    .filter((i) => i.endMin > 0 && i.startMin < 24 * 60)
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const result: PositionedEvent[] = [];
  let cluster: PositionedEvent[] = [];
  let clusterEnd = -1;

  const flush = () => {
    const colEnds: number[] = [];
    for (const item of cluster) {
      let col = colEnds.findIndex((end) => end <= item.startMin);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(item.endMin);
      } else {
        colEnds[col] = item.endMin;
      }
      item.column = col;
    }
    for (const item of cluster) item.columns = colEnds.length;
    result.push(...cluster);
    cluster = [];
  };

  for (const item of items) {
    if (cluster.length && item.startMin >= clusterEnd) {
      flush();
      clusterEnd = -1;
    }
    cluster.push(item);
    clusterEnd = Math.max(clusterEnd, item.endMin);
  }
  if (cluster.length) flush();
  return result;
}
