"use client";

import { Maximize2, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { useApp } from "@/components/app/app-provider";
import { AssistantChat } from "./chat";

/** Slide-over assistant available from every page (⌘K). */
export function AssistantPanel() {
  const { assistantOpen, setAssistantOpen, pendingPrompt, clearPendingPrompt } = useApp();

  useEffect(() => {
    if (!assistantOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAssistantOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [assistantOpen, setAssistantOpen]);

  if (!assistantOpen) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/10 animate-fade-in dark:bg-black/40" onClick={() => setAssistantOpen(false)} />
      <aside className="relative flex h-full w-full max-w-[440px] flex-col border-l border-line bg-bg shadow-float animate-slide-in sm:m-2 sm:h-[calc(100%-16px)] sm:rounded-2xl sm:border">
        <div className="flex h-13 shrink-0 items-center justify-between border-b border-line px-4 py-3">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-accent" /> Tempo Assistant
          </span>
          <div className="flex items-center gap-0.5">
            <Link
              href="/assistant"
              onClick={() => setAssistantOpen(false)}
              aria-label="Open full screen"
              className="rounded-md p-1.5 text-muted transition-colors hover:bg-hover hover:text-ink"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </Link>
            <button
              onClick={() => setAssistantOpen(false)}
              aria-label="Close assistant"
              className="rounded-md p-1.5 text-muted transition-colors hover:bg-hover hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1">
          <AssistantChat variant="panel" initialPrompt={pendingPrompt ?? undefined} onInitialPromptSent={clearPendingPrompt} />
        </div>
      </aside>
    </div>
  );
}
