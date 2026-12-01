"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  DATA_CHANGED,
  fetchCategories,
  fetchEvents,
  fetchPreferences,
  fetchProfile,
  fetchTasks,
  upsertProfile,
} from "@/lib/data";
import {
  DEFAULT_PREFERENCES,
  type CalendarEvent,
  type Category,
  type Profile,
  type Task,
  type UserPreferences,
} from "@/lib/types";
import { browserTimezone, errorMessage } from "@/lib/utils";
import { DEMO_MODE, demoSampleDay } from "@/lib/demo";
import { useToast } from "@/components/ui/toast";

type Prefs = Omit<UserPreferences, "user_id" | "updated_at">;

export interface EditorRequest {
  kind: "event" | "task";
  /** Existing record to edit. */
  event?: CalendarEvent;
  task?: Task;
  /** Defaults for a new record. */
  defaults?: Partial<CalendarEvent> & Partial<Task>;
}

interface AppContextValue {
  userId: string;
  email: string;
  profile: Profile | null;
  prefs: Prefs;
  categories: Category[];
  categoryById: Map<string, Category>;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  displayName: string;
  timezone: string;
  // global UI
  editor: EditorRequest | null;
  openEditor: (req: EditorRequest) => void;
  closeEditor: () => void;
  assistantOpen: boolean;
  setAssistantOpen: (open: boolean) => void;
  /** Opens the assistant panel and sends a prompt straight away. */
  askAssistant: (prompt: string) => void;
  pendingPrompt: string | null;
  clearPendingPrompt: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({
  userId,
  email,
  children,
}: {
  userId: string;
  email: string;
  children: ReactNode;
}) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFERENCES);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const [editor, setEditor] = useState<EditorRequest | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const tzSynced = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const [p, pr, c] = await Promise.all([fetchProfile(), fetchPreferences(), fetchCategories()]);
      setProfile(p);
      if (pr) {
        const { user_id: _u, updated_at: _t, ...rest } = pr;
        void _u;
        void _t;
        setPrefs(rest);
      }
      setCategories(c);
      setError(null);

      // Keep the stored time zone aligned with the browser so AI date maths is correct.
      const tz = browserTimezone();
      if (!tzSynced.current && (!p || p.timezone !== tz)) {
        tzSynced.current = true;
        upsertProfile({ timezone: tz }).then(setProfile).catch(() => {});
      }
    } catch (err) {
      setError(errorMessage(err, "Could not load your workspace"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    void refresh();
    const onChange = () => void refresh();
    window.addEventListener(DATA_CHANGED, onChange);
    return () => window.removeEventListener(DATA_CHANGED, onChange);
  }, [refresh]);

  // Theme
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = prefs.theme === "dark" || (prefs.theme === "system" && media.matches);
      root.dataset.theme = dark ? "dark" : "light";
      try {
        localStorage.setItem("tempo-theme", prefs.theme);
      } catch {}
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [prefs.theme]);

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const displayName = profile?.full_name?.trim() || email.split("@")[0] || "there";

  const value = useMemo<AppContextValue>(
    () => ({
      userId,
      email,
      profile,
      prefs,
      categories,
      categoryById,
      loading,
      error,
      refresh,
      displayName,
      timezone: browserTimezone(),
      editor,
      openEditor: (req: EditorRequest) => {
        if (req.event?.id.startsWith("demo-")) {
          toast.info("Sample event", "This is part of the sample day, so it can't be edited.");
          return;
        }
        setEditor(req);
      },
      closeEditor: () => setEditor(null),
      assistantOpen,
      setAssistantOpen,
      askAssistant: (prompt: string) => {
        setPendingPrompt(prompt);
        setAssistantOpen(true);
      },
      pendingPrompt,
      clearPendingPrompt: () => setPendingPrompt(null),
    }),
    [userId, email, profile, prefs, categories, categoryById, loading, error, refresh, displayName, editor, assistantOpen, pendingPrompt, toast],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

/** Events overlapping [start, end), refetched whenever data changes anywhere. */
export function useEvents(start: Date, end: Date, includeSample = true) {
  const { categories } = useApp();
  const [fetched, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const startMs = start.getTime();
  const endMs = end.getTime();

  const load = useCallback(async () => {
    try {
      const data = await fetchEvents(new Date(startMs), new Date(endMs));
      setEvents(data);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, "Could not load events"));
    } finally {
      setLoading(false);
    }
  }, [startMs, endMs]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch on range change
    setLoading(true);
    void load();
    const onChange = () => void load();
    window.addEventListener(DATA_CHANGED, onChange);
    return () => window.removeEventListener(DATA_CHANGED, onChange);
  }, [load]);

  // Demo mode: add a full sample day (tomorrow) to the calendar.
  const events = useMemo(() => {
    if (!DEMO_MODE || !includeSample) return fetched;
    const sample = demoSampleDay(categories).filter(
      (e) => new Date(e.start_at).getTime() < endMs && new Date(e.end_at).getTime() > startMs,
    );
    return [...fetched, ...sample].sort((a, b) => a.start_at.localeCompare(b.start_at));
  }, [fetched, categories, includeSample, startMs, endMs]);

  return { events, loading, error, reload: load };
}

export function useTasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setTasks(await fetchTasks());
      setError(null);
    } catch (err) {
      setError(errorMessage(err, "Could not load tasks"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    void load();
    const onChange = () => void load();
    window.addEventListener(DATA_CHANGED, onChange);
    return () => window.removeEventListener(DATA_CHANGED, onChange);
  }, [load]);

  return { tasks, loading, error, reload: load, setTasks };
}
