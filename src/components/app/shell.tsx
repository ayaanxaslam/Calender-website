"use client";

import {
  BarChart3,
  CalendarDays,
  CheckSquare,
  LayoutGrid,
  LogOut,
  Menu,
  Plus,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { DEMO_MODE } from "@/lib/demo";
import { getSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/brand";
import { AssistantPanel } from "@/components/assistant/assistant-panel";
import { Kbd } from "@/components/ui/primitives";
import { AppProvider, useApp } from "./app-provider";
import { GlobalEditor } from "./editors";
import { ReminderWatcher } from "./reminders";

const ALL_NAV = [
  { href: "/overview", label: "Overview", icon: LayoutGrid },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/assistant", label: "AI Assistant", icon: Sparkles },
  { href: "/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];
const NAV = DEMO_MODE ? ALL_NAV.filter((n) => n.href !== "/assistant") : ALL_NAV;

export function AppShell({ userId, email, children }: { userId: string; email: string; children: ReactNode }) {
  return (
    <AppProvider userId={userId} email={email}>
      <ShellInner>{children}</ShellInner>
    </AppProvider>
  );
}

function ShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { setAssistantOpen, assistantOpen, openEditor } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close the drawer whenever navigation happens.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!DEMO_MODE && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (pathname !== "/assistant") setAssistantOpen(!assistantOpen);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [assistantOpen, pathname, setAssistantOpen]);

  return (
    <div className="flex min-h-dvh bg-surface">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <SidebarContent onNewEvent={() => openEditor({ kind: "event" })} />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/20 animate-fade-in" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[260px] flex-col border-r border-line bg-surface shadow-float animate-slide-in">
            <button
              aria-label="Close menu"
              onClick={() => setMobileOpen(false)}
              className="absolute top-3.5 right-3 rounded-md p-1.5 text-muted hover:bg-hover"
            >
              <X className="h-4 w-4" />
            </button>
            <SidebarContent
              onNewEvent={() => {
                setMobileOpen(false);
                openEditor({ kind: "event" });
              }}
            />
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-bg/85 px-3 backdrop-blur lg:hidden">
          <button aria-label="Open menu" onClick={() => setMobileOpen(true)} className="rounded-md p-2 text-ink-2 hover:bg-hover">
            <Menu className="h-5 w-5" />
          </button>
          <Logo />
          {DEMO_MODE ? (
            <button aria-label="New event" onClick={() => openEditor({ kind: "event" })} className="rounded-md p-2 text-ink-2 hover:bg-hover">
              <Plus className="h-5 w-5" />
            </button>
          ) : (
            <button
              aria-label="Ask Tempo"
              onClick={() => setAssistantOpen(true)}
              className="rounded-md p-2 text-ink-2 hover:bg-hover"
            >
              <Sparkles className="h-5 w-5" />
            </button>
          )}
        </div>
        <main className="min-w-0 flex-1 bg-bg lg:my-2 lg:mr-2 lg:rounded-xl lg:border lg:border-line lg:shadow-soft">
          {children}
        </main>
      </div>

      <GlobalEditor />
      {!DEMO_MODE && pathname !== "/assistant" ? <AssistantPanel /> : null}
      <ReminderWatcher />
    </div>
  );
}

function SidebarContent({ onNewEvent }: { onNewEvent: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { displayName, email, setAssistantOpen } = useApp();
  const [signingOut, setSigningOut] = useState(false);

  const signOut = async () => {
    setSigningOut(true);
    await getSupabase().auth.signOut();
    router.replace("/login");
    router.refresh();
  };

  return (
    <>
      <div className="flex h-14 items-center px-4">
        <Link href="/overview">
          <Logo />
        </Link>
      </div>

      <div className="space-y-1 px-3 pb-3">
        <button
          onClick={onNewEvent}
          className="flex h-9 w-full items-center gap-2 rounded-lg border border-line-strong bg-bg px-3 text-sm font-medium text-ink shadow-soft transition-colors hover:bg-hover"
        >
          <Plus className="h-4 w-4" /> New event
        </button>
        {DEMO_MODE ? null : <button
          onClick={() => setAssistantOpen(true)}
          className="flex h-9 w-full items-center justify-between rounded-lg px-3 text-sm text-muted transition-colors hover:bg-hover hover:text-ink"
        >
          <span className="flex items-center gap-2">
            <Sparkles className="h-4 w-4" /> Ask Tempo
          </span>
          <span className="hidden gap-0.5 lg:flex">
            <Kbd>⌘</Kbd>
            <Kbd>K</Kbd>
          </span>
        </button>}
      </div>

      <nav className="flex-1 space-y-0.5 px-3 pt-1">
        {NAV.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors",
                active ? "bg-bg text-ink shadow-soft ring-1 ring-line" : "text-ink-2 hover:bg-hover hover:text-ink",
              )}
            >
              <item.icon className={cn("h-4 w-4", active ? "text-ink" : "text-muted group-hover:text-ink")} strokeWidth={1.9} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-line p-3">
        <div className="flex items-center gap-2.5 rounded-lg px-1.5 py-1">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink text-[12px] font-semibold text-bg uppercase">
            {displayName.slice(0, 1)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-ink">{displayName}</p>
            <p className="truncate text-[11.5px] text-muted">{email}</p>
          </div>
          <button
            onClick={signOut}
            disabled={signingOut}
            aria-label="Sign out"
            title="Sign out"
            className="rounded-md p-1.5 text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-[-0.025em] text-ink">{title}</h1>
        {description ? <p className="mt-0.5 text-[13px] text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
