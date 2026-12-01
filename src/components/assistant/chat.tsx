"use client";

import { ArrowUp, RotateCcw, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { sendChat, type ChatMessage } from "@/lib/ai-client";
import { describeProposal } from "@/lib/proposals";
import { cn, errorMessage } from "@/lib/utils";
import { Markdown } from "./markdown";
import { ProposalCard } from "./proposal-card";

const STORAGE_KEY = "tempo-chat-v1";

export const SUGGESTIONS = [
  "What does my week look like?",
  "Add a meeting tomorrow at 3 PM",
  "Find two hours for studying this week",
  "What are my three most important tasks today?",
];

function loadMessages(): ChatMessage[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Serialises chat history for the model, including what happened to proposals. */
function toHistory(messages: ChatMessage[]) {
  return messages
    .filter((m) => !m.error)
    .map((m) => {
      let content = m.content;
      if (m.role === "assistant" && m.proposals?.length) {
        const notes = m.proposals.map((p) => {
          const s = m.proposalState?.[p.id]?.state ?? "pending";
          const label = s === "applied" ? "confirmed and applied" : s === "dismissed" ? "dismissed by user" : "not yet confirmed";
          return `- ${describeProposal(p)}: ${label}`;
        });
        content += `\n\n[Proposed actions]\n${notes.join("\n")}`;
      }
      return { role: m.role, content: content.slice(0, 4000) };
    })
    .slice(-20);
}

export function AssistantChat({
  variant = "page",
  initialPrompt,
  onInitialPromptSent,
}: {
  variant?: "page" | "panel";
  initialPrompt?: string;
  onInitialPromptSent?: () => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const hydrated = useRef(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setMessages(loadMessages());
    hydrated.current = true;
    setReady(true);
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {}
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const send = useCallback(
    async (text: string, base?: ChatMessage[]) => {
      const content = text.trim();
      if (!content || loading) return;
      const userMsg: ChatMessage = { id: crypto.randomUUID(), role: "user", content: content.slice(0, 4000) };
      const next = [...(base ?? messages), userMsg];
      setMessages(next);
      setInput("");
      setLoading(true);
      try {
        const res = await sendChat(toHistory(next));
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content: res.reply,
            proposals: res.proposals,
            proposalState: Object.fromEntries(res.proposals.map((p) => [p.id, { state: "pending" as const }])),
          },
        ]);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          { id: crypto.randomUUID(), role: "assistant", content: errorMessage(err), error: true },
        ]);
      } finally {
        setLoading(false);
        inputRef.current?.focus();
      }
    },
    [loading, messages],
  );

  useEffect(() => {
    if (initialPrompt && ready && !loading) {
      onInitialPromptSent?.();
      void send(initialPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt, ready]);

  const resolveProposal = (messageId: string, proposalId: string, state: "applied" | "dismissed", note?: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, proposalState: { ...m.proposalState, [proposalId]: { state, note } } } : m,
      ),
    );
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send(input);
    }
  };

  const retryLast = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (!lastUser) return;
    void send(lastUser.content, messages.slice(0, messages.lastIndexOf(lastUser)));
  };

  const empty = messages.length === 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={scrollRef} className={cn("min-h-0 flex-1 overflow-y-auto", variant === "page" ? "px-4 sm:px-6" : "px-4")}>
        <div className={cn("mx-auto w-full py-6", variant === "page" ? "max-w-2xl" : "")}>
          {empty ? (
            <div className="flex flex-col items-center pt-8 text-center animate-rise sm:pt-16">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-line bg-surface">
                <Sparkles className="h-5 w-5 text-accent" />
              </span>
              <h2 className="mt-4 text-lg font-semibold tracking-[-0.02em]">How can I help with your time?</h2>
              <p className="mt-1 max-w-sm text-[13px] text-muted">
                Ask about your schedule, add or move events, or find time for focused work. I&apos;ll always ask before
                changing anything.
              </p>
              <div className="mt-6 grid w-full max-w-md gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => void send(s)}
                    className="rounded-xl border border-line bg-bg px-3.5 py-2.5 text-left text-[13px] text-ink-2 shadow-soft transition-colors hover:border-line-strong hover:bg-hover hover:text-ink"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {messages.map((m) =>
                m.role === "user" ? (
                  <div key={m.id} className="flex justify-end animate-rise">
                    <div className="max-w-[85%] rounded-2xl rounded-br-md bg-ink px-3.5 py-2 text-[13.5px] leading-relaxed whitespace-pre-wrap text-bg">
                      {m.content}
                    </div>
                  </div>
                ) : (
                  <div key={m.id} className="flex gap-2.5 animate-rise">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-line bg-surface">
                      <Sparkles className="h-3 w-3 text-accent" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-3">
                      <div
                        className={cn(
                          "text-[13.5px] leading-relaxed",
                          m.error ? "text-danger" : "text-ink-2",
                        )}
                      >
                        <Markdown text={m.content} />
                        {m.error ? (
                          <button onClick={retryLast} className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-medium text-ink hover:underline">
                            <RotateCcw className="h-3 w-3" /> Try again
                          </button>
                        ) : null}
                      </div>
                      {m.proposals?.map((p) => (
                        <ProposalCard
                          key={p.id}
                          proposal={p}
                          state={m.proposalState?.[p.id]?.state ?? "pending"}
                          onResolved={(state, note) => resolveProposal(m.id, p.id, state, note)}
                        />
                      ))}
                    </div>
                  </div>
                ),
              )}
              {loading ? (
                <div className="flex items-center gap-2.5 animate-fade-in">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg border border-line bg-surface">
                    <Sparkles className="h-3 w-3 animate-pulse text-accent" />
                  </span>
                  <span className="flex gap-1">
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className="h-1.5 w-1.5 animate-bounce rounded-full bg-faint"
                        style={{ animationDelay: `${i * 120}ms` }}
                      />
                    ))}
                  </span>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>

      <div className={cn("border-t border-line bg-bg", variant === "page" ? "px-4 py-3 sm:px-6 sm:py-4" : "p-3")}>
        <div className={cn("mx-auto", variant === "page" ? "max-w-2xl" : "")}>
          <div className="flex items-end gap-2 rounded-2xl border border-line-strong bg-bg p-1.5 pl-3.5 shadow-soft transition-shadow focus-within:border-ink/30 focus-within:ring-4 focus-within:ring-ink/5">
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              maxLength={4000}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
              }}
              onKeyDown={onKeyDown}
              placeholder="Ask Tempo anything about your time…"
              className="max-h-40 min-h-[32px] flex-1 resize-none bg-transparent py-1.5 text-sm text-ink outline-none placeholder:text-faint"
              aria-label="Message the assistant"
            />
            <button
              onClick={() => void send(input)}
              disabled={!input.trim() || loading}
              aria-label="Send"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ink text-bg transition-opacity hover:opacity-90 disabled:opacity-30"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2 flex items-center justify-between px-1 text-[11.5px] text-faint">
            <span>Changes always need your confirmation.</span>
            {!empty ? (
              <button onClick={() => setMessages([])} className="hover:text-ink">
                Clear conversation
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
