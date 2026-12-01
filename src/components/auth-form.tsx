"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { getSiteUrl, isSupabaseConfigured } from "@/lib/env";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/utils";
import { Logo } from "@/components/brand";
import { SetupNotice } from "@/components/setup-notice";
import { Button, Field, Input } from "@/components/ui/primitives";

const schema = z.object({
  name: z.string().trim().max(120).optional(),
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(8, "Use at least 8 characters").max(72),
});

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const isSignup = mode === "signup";

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = schema.safeParse({ name: isSignup ? name : undefined, email, password });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    setLoading(true);
    const supabase = getSupabase();
    try {
      if (isSignup) {
        const { data, error } = await supabase.auth.signUp({
          email: parsed.data.email,
          password: parsed.data.password,
          options: {
            data: { full_name: parsed.data.name ?? "" },
            emailRedirectTo: `${typeof window !== "undefined" ? window.location.origin : getSiteUrl()}/auth/callback`,
          },
        });
        if (error) throw error;
        if (!data.session) {
          setNotice(`We sent a confirmation link to ${parsed.data.email}. Open it to activate your account.`);
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: parsed.data.email,
          password: parsed.data.password,
        });
        if (error) throw error;
      }
      router.replace("/overview");
      router.refresh();
    } catch (err) {
      setFormError(errorMessage(err, "Authentication failed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-surface px-4 py-12">
      <Link href="/" className="mb-8">
        <Logo />
      </Link>
      <div className="w-full max-w-[380px] rounded-2xl border border-line bg-bg p-6 shadow-float animate-pop sm:p-7">
        <h1 className="text-lg font-semibold tracking-[-0.02em]">{isSignup ? "Create your account" : "Welcome back"}</h1>
        <p className="mt-1 text-[13px] text-muted">
          {isSignup ? "Start organising your time intelligently." : "Sign in to continue to Tempo."}
        </p>

        {!isSupabaseConfigured ? (
          <div className="mt-5">
            <SetupNotice />
          </div>
        ) : notice ? (
          <div className="mt-5 rounded-lg border border-line bg-surface p-3.5 text-[13px] leading-relaxed text-ink-2 animate-fade-in">
            {notice}
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-5 space-y-3.5" noValidate>
            {isSignup ? (
              <Field label="Name" htmlFor="name" error={errors.name}>
                <Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex Morgan" />
              </Field>
            ) : null}
            <Field label="Email" htmlFor="email" error={errors.email}>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                aria-invalid={!!errors.email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
              />
            </Field>
            <Field label="Password" htmlFor="password" error={errors.password}>
              <Input
                id="password"
                type="password"
                autoComplete={isSignup ? "new-password" : "current-password"}
                value={password}
                aria-invalid={!!errors.password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSignup ? "At least 8 characters" : "••••••••"}
              />
            </Field>
            {formError ? <p className="text-[13px] text-danger animate-fade-in">{formError}</p> : null}
            <Button type="submit" variant="primary" className="w-full justify-center" loading={loading}>
              {isSignup ? "Create account" : "Sign in"}
            </Button>
          </form>
        )}
      </div>
      <p className="mt-6 text-[13px] text-muted">
        {isSignup ? "Already have an account? " : "New to Tempo? "}
        <Link href={isSignup ? "/login" : "/signup"} className="font-medium text-ink hover:underline">
          {isSignup ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </div>
  );
}
