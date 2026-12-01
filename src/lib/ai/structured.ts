import "server-only";

import type { z } from "zod";
import { getModel, getOpenAI } from "./openai";

/**
 * Calls the model with a strict JSON schema and validates the result with zod,
 * so malformed AI output never reaches the client or the database.
 */
export async function structuredCompletion<T>({
  name,
  jsonSchema,
  validator,
  system,
  user,
  userId,
}: {
  name: string;
  jsonSchema: Record<string, unknown>;
  validator: z.ZodType<T>;
  system: string;
  user: string;
  userId: string;
}): Promise<T> {
  const completion = await getOpenAI().chat.completions.create({
    model: getModel(),
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    response_format: { type: "json_schema", json_schema: { name, strict: true, schema: jsonSchema } },
    user: userId,
  });
  const content = completion.choices[0]?.message?.content;
  if (!content) throw new Error("The AI returned an empty response");
  const parsed = validator.safeParse(JSON.parse(content));
  if (!parsed.success) throw new Error("The AI returned an unexpected response");
  return parsed.data;
}
