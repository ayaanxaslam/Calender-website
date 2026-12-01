import { z } from "zod";
import { eventInputSchema, eventPatchSchema, taskInputSchema } from "./validation";

/**
 * A proposal is an AI-suggested change that has been validated on the server
 * but NOT yet applied. The user must confirm it, at which point the server
 * re-validates and executes it.
 */
const snapshot = z.object({
  title: z.string(),
  start_at: z.string().optional(),
  end_at: z.string().optional(),
});

const conflict = z.object({ id: z.string(), title: z.string(), start_at: z.string(), end_at: z.string() });

export const proposalSchema = z.discriminatedUnion("type", [
  z.object({
    id: z.string(),
    type: z.literal("create_event"),
    event: eventInputSchema,
    conflicts: z.array(conflict).default([]),
  }),
  z.object({
    id: z.string(),
    type: z.literal("update_event"),
    eventId: z.string().uuid(),
    before: snapshot,
    changes: eventPatchSchema,
    conflicts: z.array(conflict).default([]),
  }),
  z.object({
    id: z.string(),
    type: z.literal("delete_event"),
    eventId: z.string().uuid(),
    before: snapshot,
  }),
  z.object({
    id: z.string(),
    type: z.literal("create_task"),
    task: taskInputSchema,
  }),
  z.object({
    id: z.string(),
    type: z.literal("update_task"),
    taskId: z.string().uuid(),
    before: snapshot,
    changes: taskInputSchema.partial(),
  }),
  z.object({
    id: z.string(),
    type: z.literal("schedule_task"),
    /** Existing task to schedule, or a new one to create. */
    taskId: z.string().uuid().nullable(),
    task: taskInputSchema,
    event: eventInputSchema,
    conflicts: z.array(conflict).default([]),
  }),
]);

export type Proposal = z.infer<typeof proposalSchema>;
export type ProposalConflict = z.infer<typeof conflict>;
export type ProposalState = "pending" | "applying" | "applied" | "dismissed" | "failed";

export function describeProposal(p: Proposal): string {
  switch (p.type) {
    case "create_event":
      return `create event "${p.event.title}"`;
    case "update_event":
      return `update event "${p.before.title}"`;
    case "delete_event":
      return `delete event "${p.before.title}"`;
    case "create_task":
      return `create task "${p.task.title}"`;
    case "update_task":
      return `update task "${p.before.title}"`;
    case "schedule_task":
      return `schedule "${p.task.title}"`;
  }
}
