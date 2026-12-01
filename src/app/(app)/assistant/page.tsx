import type { Metadata } from "next";
import { Sparkles } from "lucide-react";
import { redirect } from "next/navigation";
import { AssistantChat } from "@/components/assistant/chat";
import { DEMO_MODE } from "@/lib/demo";

export const metadata: Metadata = { title: "AI Assistant" };

export default function AssistantPage() {
  if (DEMO_MODE) redirect("/overview");
  return (
    <div className="flex h-[calc(100dvh-56px)] flex-col lg:h-[calc(100dvh-16px)]">
      <div className="flex items-center gap-2 border-b border-line px-4 py-4 sm:px-6">
        <Sparkles className="h-4 w-4 text-accent" />
        <div>
          <h1 className="text-[17px] font-semibold tracking-[-0.02em]">AI Assistant</h1>
          <p className="text-[12.5px] text-muted">Manage your calendar in plain language.</p>
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <AssistantChat variant="page" />
      </div>
    </div>
  );
}
