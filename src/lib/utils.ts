import clsx, { type ClassValue } from "clsx";
import { format } from "date-fns";
import type { CategoryColor, Priority } from "./types";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

/** Tailwind classes per category colour (kept literal so Tailwind can see them). */
export const COLOR_STYLES: Record<
  CategoryColor,
  { dot: string; chip: string; block: string; hex: string; hexDark: string }
> = {
  slate: {
    dot: "bg-[#898781]",
    chip: "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300",
    block: "bg-slate-50 border-slate-300 text-slate-800 dark:bg-slate-500/15 dark:border-slate-500/50 dark:text-slate-200",
    hex: "#898781",
    hexDark: "#898781",
  },
  blue: {
    dot: "bg-[#2a78d6] dark:bg-[#3987e5]",
    chip: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
    block: "bg-blue-50 border-blue-400 text-blue-900 dark:bg-blue-500/15 dark:border-blue-400/60 dark:text-blue-100",
    hex: "#2a78d6",
    hexDark: "#3987e5",
  },
  violet: {
    dot: "bg-[#6250d6] dark:bg-[#9085e9]",
    chip: "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
    block: "bg-violet-50 border-violet-400 text-violet-900 dark:bg-violet-500/15 dark:border-violet-400/60 dark:text-violet-100",
    hex: "#6250d6",
    hexDark: "#9085e9",
  },
  green: {
    dot: "bg-[#008300] dark:bg-[#0ca30c]",
    chip: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    block: "bg-emerald-50 border-emerald-400 text-emerald-900 dark:bg-emerald-500/15 dark:border-emerald-400/60 dark:text-emerald-100",
    hex: "#008300",
    hexDark: "#0ca30c",
  },
  amber: {
    dot: "bg-[#eda100] dark:bg-[#c98500]",
    chip: "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
    block: "bg-amber-50 border-amber-400 text-amber-900 dark:bg-amber-500/15 dark:border-amber-400/60 dark:text-amber-100",
    hex: "#eda100",
    hexDark: "#c98500",
  },
  rose: {
    dot: "bg-[#e87ba4] dark:bg-[#d55181]",
    chip: "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
    block: "bg-rose-50 border-rose-400 text-rose-900 dark:bg-rose-500/15 dark:border-rose-400/60 dark:text-rose-100",
    hex: "#e87ba4",
    hexDark: "#d55181",
  },
  teal: {
    dot: "bg-[#1baf7a] dark:bg-[#199e70]",
    chip: "bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300",
    block: "bg-teal-50 border-teal-400 text-teal-900 dark:bg-teal-500/15 dark:border-teal-400/60 dark:text-teal-100",
    hex: "#1baf7a",
    hexDark: "#199e70",
  },
  orange: {
    dot: "bg-[#eb6834] dark:bg-[#d95926]",
    chip: "bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
    block: "bg-orange-50 border-orange-400 text-orange-900 dark:bg-orange-500/15 dark:border-orange-400/60 dark:text-orange-100",
    hex: "#eb6834",
    hexDark: "#d95926",
  },
};

export const PRIORITY_STYLES: Record<Priority, { label: string; className: string }> = {
  low: { label: "Low", className: "text-muted" },
  medium: { label: "Medium", className: "text-sky-600 dark:text-sky-400" },
  high: { label: "High", className: "text-amber-600 dark:text-amber-400" },
  urgent: { label: "Urgent", className: "text-rose-600 dark:text-rose-400" },
};

export function formatTime(date: Date | string, timeFormat: "12h" | "24h" = "24h") {
  return format(new Date(date), timeFormat === "12h" ? "h:mm a" : "HH:mm");
}

export function formatRange(start: Date | string, end: Date | string, timeFormat: "12h" | "24h" = "24h") {
  return `${formatTime(start, timeFormat)} – ${formatTime(end, timeFormat)}`;
}

export function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

/** Value for <input type="datetime-local"> in the browser's local zone. */
export function toInputDateTime(date: Date | string) {
  return format(new Date(date), "yyyy-MM-dd'T'HH:mm");
}

export function toInputDate(date: Date | string) {
  return format(new Date(date), "yyyy-MM-dd");
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 5) return "Good evening";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export function errorMessage(err: unknown, fallback = "Something went wrong") {
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object" && "message" in err && typeof err.message === "string") {
    return err.message;
  }
  return fallback;
}

export function browserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}
