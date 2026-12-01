import { NextResponse } from "next/server";
import type OpenAI from "openai";
import { z } from "zod";
import { ASSISTANT_TOOLS, buildSystemPrompt, runTool } from "@/lib/ai/assistant";
import { loadUserContext } from "@/lib/ai/context";
import { describeAIError, getModel, getOpenAI, rateLimit } from "@/lib/ai/openai";
import type { Proposal } from "@/lib/proposals";
import { getAuthedClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const bodySchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(4000) }))
    .min(1)
    .max(30),
  timezone: z.string().max(64).optional(),
});

type Msg = OpenAI.Chat.Completions.ChatCompletionMessageParam;

export async function POST(request: Request) {
  const { supabase, user } = await getAuthedClient();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (!rateLimit(user.id)) {
    return NextResponse.json({ error: "You're sending messages quickly — wait a moment and try again." }, { status: 429 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const history = parsed.data.messages.slice(-20);
  if (history[history.length - 1].role !== "user") {
    return NextResponse.json({ error: "The last message must be from the user" }, { status: 400 });
  }

  try {
    const openai = getOpenAI();
    const ctx = await loadUserContext(supabase, user.id, parsed.data.timezone);
    const messages: Msg[] = [{ role: "system", content: buildSystemPrompt(ctx) }, ...history];
    const proposals: Proposal[] = [];

    for (let round = 0; round < 8; round++) {
      const completion = await openai.chat.completions.create({
        model: getModel(),
        messages,
        tools: ASSISTANT_TOOLS,
        tool_choice: "auto",
        user: user.id,
      });
      const choice = completion.choices[0]?.message;
      if (!choice) break;

      const toolCalls = (choice.tool_calls ?? []).filter((c) => c.type === "function");
      if (!toolCalls.length) {
        return NextResponse.json({ reply: choice.content?.trim() || "Done.", proposals });
      }

      messages.push({ role: "assistant", content: choice.content ?? null, tool_calls: toolCalls });
      for (const call of toolCalls) {
        const result = await runTool(call.function.name, call.function.arguments, supabase, ctx, proposals);
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
      }
      if (proposals.length > 10) break;
    }

    return NextResponse.json({
      reply: proposals.length
        ? "I've prepared the changes below — review and confirm them."
        : "I couldn't finish that request. Try rephrasing it.",
      proposals,
    });
  } catch (err) {
    console.error("[ai/chat]", err);
    const { message, status } = describeAIError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
