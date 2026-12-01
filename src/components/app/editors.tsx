"use client";

import { addMinutes } from "date-fns";
import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { createEvent, createTask, deleteEvent, deleteTask, updateEvent, updateTask } from "@/lib/data";
import { EVENT_STATUSES, PRIORITIES, TASK_STATUSES, type Task } from "@/lib/types";
import { errorMessage, toInputDate, toInputDateTime } from "@/lib/utils";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { Button, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { useApp, type EditorRequest } from "./app-provider";

const REMINDER_OPTIONS = [
  { value: "", label: "No reminder" },
  { value: "0", label: "At start time" },
  { value: "5", label: "5 minutes before" },
  { value: "10", label: "10 minutes before" },
  { value: "15", label: "15 minutes before" },
  { value: "30", label: "30 minutes before" },
  { value: "60", label: "1 hour before" },
  { value: "1440", label: "1 day before" },
];

const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace("_", " ");

export function GlobalEditor() {
  const { editor, closeEditor } = useApp();
  if (!editor) return null;
  // Remount per request so form state resets.
  const key = `${editor.kind}-${editor.event?.id ?? editor.task?.id ?? "new"}-${editor.defaults?.start_at ?? ""}`;
  return editor.kind === "event" ? (
    <EventEditor key={key} request={editor} onClose={closeEditor} />
  ) : (
    <TaskEditor key={key} request={editor} onClose={closeEditor} />
  );
}

function EventEditor({ request, onClose }: { request: EditorRequest; onClose: () => void }) {
  const { prefs, categories } = useApp();
  const toast = useToast();
  const existing = request.event;
  const d = request.defaults ?? {};

  const initialStart = existing?.start_at ?? d.start_at ?? roundedNow().toISOString();
  const initialEnd =
    existing?.end_at ?? d.end_at ?? addMinutes(new Date(initialStart), prefs.default_event_minutes).toISOString();

  const [title, setTitle] = useState(existing?.title ?? d.title ?? "");
  const [allDay, setAllDay] = useState(existing?.all_day ?? d.all_day ?? false);
  const [start, setStart] = useState(allDay ? toInputDate(initialStart) : toInputDateTime(initialStart));
  // All-day events store an exclusive end; the form shows the inclusive last day.
  const [end, setEnd] = useState(
    allDay ? toInputDate(addMinutes(new Date(initialEnd), -1)) : toInputDateTime(initialEnd),
  );
  const [categoryId, setCategoryId] = useState(existing?.category_id ?? d.category_id ?? "");
  const [priority, setPriority] = useState(existing?.priority ?? d.priority ?? "medium");
  const [status, setStatus] = useState(existing?.status ?? "scheduled");
  const [reminder, setReminder] = useState(
    existing
      ? existing.reminder_minutes?.toString() ?? ""
      : prefs.default_reminder_minutes?.toString() ?? "",
  );
  const [location, setLocation] = useState(existing?.location ?? "");
  const [description, setDescription] = useState(existing?.description ?? d.description ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const toggleAllDay = (next: boolean) => {
    setAllDay(next);
    if (next) {
      setStart(start.slice(0, 10));
      setEnd(end.slice(0, 10));
    } else {
      setStart(`${start.slice(0, 10)}T09:00`);
      setEnd(`${end.slice(0, 10)}T10:00`);
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!title.trim()) next.title = "Give your event a title";
    const startDate = allDay ? new Date(`${start}T00:00`) : new Date(start);
    let endDate = allDay ? new Date(`${end}T00:00`) : new Date(end);
    if (allDay) endDate = addMinutes(endDate, 24 * 60); // inclusive end day
    if (Number.isNaN(startDate.getTime())) next.start = "Pick a valid start";
    if (Number.isNaN(endDate.getTime())) next.end = "Pick a valid end";
    else if (endDate <= startDate) next.end = allDay ? "End day can't be before the start" : "End must be after the start";
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      location: location.trim() || null,
      start_at: startDate.toISOString(),
      end_at: endDate.toISOString(),
      all_day: allDay,
      category_id: categoryId || null,
      priority,
      status,
      reminder_minutes: reminder === "" ? null : Number(reminder),
    };
    try {
      if (existing) {
        await updateEvent(existing.id, payload);
        toast.success("Event updated");
      } else {
        await createEvent(payload);
        toast.success("Event created", title.trim());
      }
      onClose();
    } catch (err) {
      toast.error("Couldn't save event", errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!existing) return;
    setDeleting(true);
    try {
      await deleteEvent(existing.id);
      toast.success("Event deleted");
      onClose();
    } catch (err) {
      toast.error("Couldn't delete event", errorMessage(err));
      setDeleting(false);
    }
  };

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={existing ? "Edit event" : "New event"}
        footer={
          <>
            {existing ? (
              <Button variant="ghost" className="mr-auto text-danger hover:text-danger" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="h-4 w-4" /> Delete
              </Button>
            ) : null}
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="event-form" loading={saving}>
              {existing ? "Save changes" : "Create event"}
            </Button>
          </>
        }
      >
        <form id="event-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          <Field label="Title" htmlFor="ev-title" error={errors.title}>
            <Input
              id="ev-title"
              value={title}
              maxLength={200}
              placeholder="Design review"
              aria-invalid={!!errors.title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>

          <label className="flex w-fit cursor-pointer items-center gap-2 text-[13px] text-ink-2">
            <input
              type="checkbox"
              checked={allDay}
              onChange={(e) => toggleAllDay(e.target.checked)}
              className="h-4 w-4 rounded border-line-strong accent-[var(--ink)]"
            />
            All-day
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Starts" htmlFor="ev-start" error={errors.start}>
              <Input
                id="ev-start"
                type={allDay ? "date" : "datetime-local"}
                value={start}
                aria-invalid={!!errors.start}
                onChange={(e) => {
                  const value = e.target.value;
                  // Keep duration when moving the start.
                  if (!allDay && start && end && value) {
                    const dur = new Date(end).getTime() - new Date(start).getTime();
                    if (dur > 0) setEnd(toInputDateTime(new Date(new Date(value).getTime() + dur)));
                  }
                  setStart(value);
                }}
              />
            </Field>
            <Field label="Ends" htmlFor="ev-end" error={errors.end}>
              <Input
                id="ev-end"
                type={allDay ? "date" : "datetime-local"}
                value={end}
                aria-invalid={!!errors.end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Category" htmlFor="ev-cat">
              <Select id="ev-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">None</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Priority" htmlFor="ev-pri">
              <Select id="ev-pri" value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)}>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {label(p)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Reminder" htmlFor="ev-rem">
              <Select id="ev-rem" value={reminder} onChange={(e) => setReminder(e.target.value)}>
                {REMINDER_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          {existing ? (
            <Field label="Status" htmlFor="ev-status">
              <Select id="ev-status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
                {EVENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {label(s)}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          <Field label="Location" htmlFor="ev-loc" hint="Optional">
            <Input id="ev-loc" value={location} maxLength={300} placeholder="Room 4B or a link" onChange={(e) => setLocation(e.target.value)} />
          </Field>
          <Field label="Notes" htmlFor="ev-desc" hint="Optional">
            <Textarea id="ev-desc" value={description} maxLength={5000} rows={3} onChange={(e) => setDescription(e.target.value)} />
          </Field>
        </form>
      </Modal>
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={onDelete}
        loading={deleting}
        destructive
        title="Delete this event?"
        description={<>“{existing?.title}” will be permanently removed from your calendar.</>}
        confirmLabel="Delete event"
      />
    </>
  );
}

function TaskEditor({ request, onClose }: { request: EditorRequest; onClose: () => void }) {
  const { categories } = useApp();
  const toast = useToast();
  const existing: Task | undefined = request.task;
  const d = request.defaults ?? {};

  const [title, setTitle] = useState(existing?.title ?? d.title ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [due, setDue] = useState(existing?.due_at ? toInputDateTime(existing.due_at) : d.due_at ? toInputDateTime(d.due_at) : "");
  const [priority, setPriority] = useState(existing?.priority ?? d.priority ?? "medium");
  const [status, setStatus] = useState(existing?.status ?? "todo");
  const [estimate, setEstimate] = useState(existing?.estimated_minutes?.toString() ?? "");
  const [categoryId, setCategoryId] = useState(existing?.category_id ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!title.trim()) next.title = "Give your task a title";
    if (due && Number.isNaN(new Date(due).getTime())) next.due = "Pick a valid date";
    const est = estimate ? Number(estimate) : null;
    if (est !== null && (!Number.isInteger(est) || est < 5 || est > 1440)) next.estimate = "Between 5 and 1440 minutes";
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    const payload = {
      title: title.trim(),
      notes: notes.trim() || null,
      due_at: due ? new Date(due).toISOString() : null,
      priority,
      status,
      estimated_minutes: est,
      category_id: categoryId || null,
    };
    try {
      if (existing) {
        await updateTask(existing.id, payload);
        toast.success("Task updated");
      } else {
        await createTask(payload);
        toast.success("Task added", title.trim());
      }
      onClose();
    } catch (err) {
      toast.error("Couldn't save task", errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!existing) return;
    setDeleting(true);
    try {
      await deleteTask(existing.id);
      toast.success("Task deleted");
      onClose();
    } catch (err) {
      toast.error("Couldn't delete task", errorMessage(err));
      setDeleting(false);
    }
  };

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={existing ? "Edit task" : "New task"}
        footer={
          <>
            {existing ? (
              <Button variant="ghost" className="mr-auto text-danger hover:text-danger" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="h-4 w-4" /> Delete
              </Button>
            ) : null}
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="task-form" loading={saving}>
              {existing ? "Save changes" : "Add task"}
            </Button>
          </>
        }
      >
        <form id="task-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          <Field label="Title" htmlFor="tk-title" error={errors.title}>
            <Input
              id="tk-title"
              value={title}
              maxLength={200}
              placeholder="Finish quarterly report"
              aria-invalid={!!errors.title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Due" htmlFor="tk-due" error={errors.due} hint="Optional">
              <Input id="tk-due" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
            </Field>
            <Field label="Estimate (minutes)" htmlFor="tk-est" error={errors.estimate} hint="Optional">
              <Input
                id="tk-est"
                type="number"
                inputMode="numeric"
                min={5}
                max={1440}
                step={5}
                placeholder="60"
                value={estimate}
                aria-invalid={!!errors.estimate}
                onChange={(e) => setEstimate(e.target.value)}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Priority" htmlFor="tk-pri">
              <Select id="tk-pri" value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)}>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {label(p)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status" htmlFor="tk-status">
              <Select id="tk-status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {label(s)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Category" htmlFor="tk-cat">
              <Select id="tk-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">None</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Notes" htmlFor="tk-notes" hint="Optional">
            <Textarea id="tk-notes" value={notes} maxLength={5000} rows={3} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </form>
      </Modal>
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={onDelete}
        loading={deleting}
        destructive
        title="Delete this task?"
        description={<>“{existing?.title}” will be permanently removed.</>}
        confirmLabel="Delete task"
      />
    </>
  );
}

function roundedNow() {
  const d = new Date();
  d.setMinutes(Math.ceil(d.getMinutes() / 30) * 30, 0, 0);
  return d;
}
