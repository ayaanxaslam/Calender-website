import { NextResponse } from "next/server";
import { z } from "zod";
import { applyProposal, ApplyError } from "@/lib/ai/apply";
import { proposalSchema } from "@/lib/proposals";
import { getAuthedClient } from "@/lib/supabase/server";
import { firstIssue } from "@/lib/validation";

const bodySchema = z.object({ proposal: proposalSchema, allowConflicts: z.boolean().default(false) });

/** Executes an AI proposal only after explicit user confirmation. */
export async function POST(request: Request) {
  const { supabase, user } = await getAuthedClient();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: `Invalid action: ${firstIssue(parsed.error)}` }, { status: 400 });
  }

  try {
    const result = await applyProposal(supabase, user.id, parsed.data.proposal, {
      allowConflicts: parsed.data.allowConflicts,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ApplyError) {
      return NextResponse.json({ error: err.message, conflict: err.status === 409 }, { status: err.status });
    }
    console.error("[ai/apply]", err);
    return NextResponse.json({ error: "Couldn't apply that change." }, { status: 500 });
  }
}
