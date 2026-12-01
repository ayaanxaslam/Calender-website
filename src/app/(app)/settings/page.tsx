"use client";

import { Bell, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useApp } from "@/components/app/app-provider";
import { PageHeader } from "@/components/app/shell";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { Button, Card, Field, Input, Select } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { DEMO_MODE } from "@/lib/demo";
import { createCategory, deleteCategory, updateCategory, upsertPreferences, upsertProfile } from "@/lib/data";
import { CATEGORY_COLORS, type Category, type CategoryColor } from "@/lib/types";
import { cn, COLOR_STYLES, errorMessage } from "@/lib/utils";

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 border-b border-line py-7 last:border-0 md:grid-cols-[240px_minmax(0,1fr)] md:gap-10">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export default function SettingsPage() {
  const { profile, prefs, email, timezone, loading } = useApp();
  const toast = useToast();

  const [name, setName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [form, setForm] = useState(prefs);
  const [prefError, setPrefError] = useState<string | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [notif, setNotif] = useState<NotificationPermission | "unsupported">("default");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync form once data loads
    setName(profile?.full_name ?? "");
  }, [profile?.full_name]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync form once data loads
    setForm(prefs);
  }, [prefs]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read browser capability after mount
    setNotif(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  }, []);

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (DEMO_MODE) return;
    if (name.trim().length > 120) return;
    setSavingProfile(true);
    try {
      await upsertProfile({ full_name: name.trim() || null });
      toast.success("Profile saved");
    } catch (err) {
      toast.error("Couldn't save profile", errorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const savePrefs = async (e: FormEvent) => {
    e.preventDefault();
    if (DEMO_MODE) return;
    setPrefError(null);
    if (form.work_end.slice(0, 5) <= form.work_start.slice(0, 5)) {
      setPrefError("Your working day must end after it starts.");
      return;
    }
    setSavingPrefs(true);
    try {
      await upsertPreferences({
        ...form,
        work_start: form.work_start.slice(0, 5),
        work_end: form.work_end.slice(0, 5),
      });
      toast.success("Preferences saved");
    } catch (err) {
      setPrefError(errorMessage(err));
    } finally {
      setSavingPrefs(false);
    }
  };

  const requestNotifications = async () => {
    if (typeof Notification === "undefined") return;
    const result = await Notification.requestPermission();
    setNotif(result);
    if (result === "granted") toast.success("Notifications enabled");
  };

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <div>
      <PageHeader title="Settings" description="Manage your profile, preferences and categories." />
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        {DEMO_MODE ? (
          <div className="mt-6 flex items-center gap-2.5 rounded-xl border border-line bg-surface px-4 py-3 text-[13px] text-ink-2">
            <Lock className="h-4 w-4 shrink-0 text-muted" />
            Settings are locked in this demo.
          </div>
        ) : null}
        <fieldset disabled={DEMO_MODE} className="min-w-0 disabled:[&_button]:pointer-events-none">
        <Section title="Profile" description="How Tempo greets you.">
          <form onSubmit={saveProfile} className="max-w-md space-y-4">
            <Field label="Name" htmlFor="name">
              <Input id="name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} disabled={loading} />
            </Field>
            <Field label="Email" htmlFor="email">
              <Input id="email" value={email} disabled readOnly />
            </Field>
            <Field label="Time zone" htmlFor="tz" hint="Detected from your browser">
              <Input id="tz" value={timezone} disabled readOnly />
            </Field>
            <Button type="submit" variant="primary" loading={savingProfile}>
              Save profile
            </Button>
          </form>
        </Section>

        <Section title="Preferences" description="Used by your calendar views and by the assistant when finding time.">
          <form onSubmit={savePrefs} className="max-w-md space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Working day starts" htmlFor="ws">
                <Input id="ws" type="time" value={form.work_start.slice(0, 5)} onChange={(e) => set("work_start", e.target.value)} />
              </Field>
              <Field label="Working day ends" htmlFor="we">
                <Input id="we" type="time" value={form.work_end.slice(0, 5)} onChange={(e) => set("work_end", e.target.value)} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Week starts on" htmlFor="wso">
                <Select id="wso" value={form.week_starts_on} onChange={(e) => set("week_starts_on", Number(e.target.value))}>
                  <option value={1}>Monday</option>
                  <option value={0}>Sunday</option>
                  <option value={6}>Saturday</option>
                </Select>
              </Field>
              <Field label="Time format" htmlFor="tf">
                <Select id="tf" value={form.time_format} onChange={(e) => set("time_format", e.target.value as "12h" | "24h")}>
                  <option value="24h">24-hour</option>
                  <option value="12h">12-hour</option>
                </Select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Default event length" htmlFor="del">
                <Select id="del" value={form.default_event_minutes} onChange={(e) => set("default_event_minutes", Number(e.target.value))}>
                  {[15, 30, 45, 60, 90, 120].map((m) => (
                    <option key={m} value={m}>
                      {m} minutes
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Default reminder" htmlFor="drm">
                <Select
                  id="drm"
                  value={form.default_reminder_minutes ?? ""}
                  onChange={(e) => set("default_reminder_minutes", e.target.value === "" ? null : Number(e.target.value))}
                >
                  <option value="">None</option>
                  {[0, 5, 10, 15, 30, 60].map((m) => (
                    <option key={m} value={m}>
                      {m === 0 ? "At start" : `${m} min before`}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Appearance" htmlFor="theme">
              <Select id="theme" value={form.theme} onChange={(e) => set("theme", e.target.value as typeof form.theme)}>
                <option value="system">Match system</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </Select>
            </Field>
            {prefError ? <p className="text-[13px] text-danger">{prefError}</p> : null}
            <Button type="submit" variant="primary" loading={savingPrefs}>
              Save preferences
            </Button>
          </form>
        </Section>

        <Section title="Reminders" description="Reminders appear in Tempo while it's open. Allow browser notifications to see them in other tabs too.">
          <div className="flex max-w-md items-center justify-between gap-3 rounded-xl border border-line p-4">
            <div className="flex items-center gap-3">
              <Bell className="h-4 w-4 text-muted" />
              <div>
                <p className="text-[13.5px] font-medium">Browser notifications</p>
                <p className="text-[12px] text-muted">
                  {notif === "granted"
                    ? "Enabled"
                    : notif === "denied"
                      ? "Blocked — change this in your browser's site settings"
                      : notif === "unsupported"
                        ? "Not supported in this browser"
                        : "Not enabled"}
                </p>
              </div>
            </div>
            {notif === "default" ? (
              <Button size="sm" onClick={requestNotifications}>
                Enable
              </Button>
            ) : null}
          </div>
        </Section>

        <Section title="Categories" description="Colour-code events and tasks. The assistant can file things into these by name.">
          <CategoryManager />
        </Section>
        </fieldset>
      </div>
    </div>
  );
}

function CategoryManager() {
  const { categories } = useApp();
  const toast = useToast();
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteCategory(deleting.id);
      toast.success("Category deleted");
      setDeleting(null);
    } catch (err) {
      toast.error("Couldn't delete", errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md">
      <Card className="divide-y divide-line">
        {categories.map((c) => (
          <div key={c.id} className="group flex items-center gap-3 px-4 py-2.5">
            <span className={cn("h-2.5 w-2.5 rounded-full", COLOR_STYLES[c.color].dot)} />
            <span className="flex-1 text-[13.5px] font-medium">{c.name}</span>
            <button onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`} className="rounded-md p-1.5 text-muted hover:bg-hover hover:text-ink">
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button onClick={() => setDeleting(c)} aria-label={`Delete ${c.name}`} className="rounded-md p-1.5 text-muted hover:bg-hover hover:text-danger">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        {!categories.length ? <p className="px-4 py-4 text-[13px] text-muted">No categories yet.</p> : null}
      </Card>
      <Button size="sm" className="mt-3" onClick={() => setEditing("new")}>
        <Plus className="h-3.5 w-3.5" /> Add category
      </Button>

      {editing ? (
        <CategoryEditor key={editing === "new" ? "new" : editing.id} category={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        loading={busy}
        destructive
        title={`Delete “${deleting?.name}”?`}
        description="Events and tasks in this category will be kept, just without a category."
        confirmLabel="Delete category"
      />
    </div>
  );
}

function CategoryEditor({ category, onClose }: { category: Category | null; onClose: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(category?.name ?? "");
  const [color, setColor] = useState<CategoryColor>(category?.color ?? "blue");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Give the category a name");
      return;
    }
    setSaving(true);
    try {
      if (category) await updateCategory(category.id, { name, color });
      else await createCategory({ name, color });
      toast.success(category ? "Category updated" : "Category added");
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={category ? "Edit category" : "New category"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="cat-form" loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <form id="cat-form" onSubmit={save} className="space-y-4" noValidate>
        <Field label="Name" htmlFor="cat-name" error={error}>
          <Input id="cat-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} aria-invalid={!!error} />
        </Field>
        <div>
          <p className="mb-2 text-[13px] font-medium text-ink-2">Colour</p>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_COLORS.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setColor(c)}
                aria-label={c}
                aria-pressed={color === c}
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-full border-2 transition-transform hover:scale-105",
                  color === c ? "border-ink" : "border-transparent",
                )}
              >
                <span className={cn("h-5 w-5 rounded-full", COLOR_STYLES[c].dot)} />
              </button>
            ))}
          </div>
        </div>
      </form>
    </Modal>
  );
}
