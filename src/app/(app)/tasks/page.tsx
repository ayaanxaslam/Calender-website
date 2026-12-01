"use client";

import { endOfDay } from "date-fns";
import { CheckSquare, Plus } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useApp, useTasks } from "@/components/app/app-provider";
import { PageHeader } from "@/components/app/shell";
import { MissedEvents } from "@/components/scheduling/reschedule";
import { SmartScheduler } from "@/components/scheduling/smart-scheduler";
import { TaskRow } from "@/components/tasks/task-row";
import { Button, Card, EmptyState, ErrorNotice, Input, SegmentedControl, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { createTask } from "@/lib/data";
import { PRIORITY_WEIGHT } from "@/lib/scheduling";
import type { Task } from "@/lib/types";
import { errorMessage } from "@/lib/utils";

type Filter = "open" | "today" | "upcoming" | "done";

function sortTasks(a: Task, b: Task) {
  const da = a.due_at ? new Date(a.due_at).getTime() : Infinity;
  const db = b.due_at ? new Date(b.due_at).getTime() : Infinity;
  if (da !== db) return da - db;
  return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
}

export default function TasksPage() {
  const { openEditor } = useApp();
  const toast = useToast();
  const { tasks, loading, error, reload } = useTasks();
  const [filter, setFilter] = useState<Filter>("open");
  const [quick, setQuick] = useState("");
  const [adding, setAdding] = useState(false);

  const filtered = useMemo(() => {
    const eod = endOfDay(new Date());
    const list = tasks.filter((t) => {
      if (filter === "done") return t.status === "done";
      if (t.status === "done") return false;
      if (filter === "today") return t.due_at && new Date(t.due_at) <= eod;
      if (filter === "upcoming") return t.due_at && new Date(t.due_at) > eod;
      return true;
    });
    return filter === "done"
      ? list.sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""))
      : list.sort(sortTasks);
  }, [tasks, filter]);

  const unscheduled = useMemo(
    () => tasks.filter((t) => t.status !== "done" && !t.scheduled_event_id).sort(sortTasks),
    [tasks],
  );

  const quickAdd = async (e: FormEvent) => {
    e.preventDefault();
    const title = quick.trim();
    if (!title) return;
    setAdding(true);
    try {
      await createTask({ title, priority: "medium", status: "todo" });
      setQuick("");
    } catch (err) {
      toast.error("Couldn't add task", errorMessage(err));
    } finally {
      setAdding(false);
    }
  };

  const counts = {
    open: tasks.filter((t) => t.status !== "done").length,
    done: tasks.filter((t) => t.status === "done").length,
  };

  return (
    <div>
      <PageHeader
        title="Tasks"
        description={`${counts.open} open · ${counts.done} completed`}
        actions={
          <Button variant="primary" size="sm" onClick={() => openEditor({ kind: "task" })}>
            <Plus className="h-3.5 w-3.5" /> New task
          </Button>
        }
      />
      <div className="grid gap-5 p-4 sm:p-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <SegmentedControl
              value={filter}
              onChange={setFilter}
              options={[
                { value: "open", label: "All open" },
                { value: "today", label: "Today" },
                { value: "upcoming", label: "Upcoming" },
                { value: "done", label: "Done" },
              ]}
            />
          </div>
          <form onSubmit={quickAdd} className="flex items-center gap-2 border-b border-line px-4 py-2.5 sm:px-5">
            <Plus className="h-4 w-4 shrink-0 text-faint" />
            <Input
              value={quick}
              maxLength={200}
              onChange={(e) => setQuick(e.target.value)}
              placeholder="Add a task and press Enter"
              className="h-8 border-none px-0 shadow-none focus:ring-0"
              aria-label="Quick add task"
            />
            {quick.trim() ? (
              <Button type="submit" size="sm" variant="primary" loading={adding}>
                Add
              </Button>
            ) : null}
          </form>

          {error ? (
            <div className="p-4">
              <ErrorNotice message={error} onRetry={reload} />
            </div>
          ) : loading ? (
            <div className="space-y-3 p-5">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-9" />
              ))}
            </div>
          ) : filtered.length ? (
            <div className="divide-y divide-line">
              {filtered.map((t) => (
                <TaskRow key={`${t.id}-${t.status}`} task={t} />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<CheckSquare className="h-4 w-4" />}
              title={filter === "done" ? "Nothing completed yet" : "No tasks here"}
              description={filter === "done" ? "Completed tasks will show up here." : "Add a task above, or describe your work to Smart scheduling."}
            />
          )}
        </Card>

        <div className="space-y-5">
          <SmartScheduler unscheduled={unscheduled} />
          <MissedEvents />
        </div>
      </div>
    </div>
  );
}
