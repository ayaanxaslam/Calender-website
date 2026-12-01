export function SetupNotice() {
  return (
    <div className="mx-auto max-w-md rounded-xl border border-amber-200 bg-amber-50 p-4 text-[13px] leading-relaxed text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
      <p className="font-semibold">Supabase isn&apos;t configured yet</p>
      <p className="mt-1">
        Copy <code className="font-mono">.env.example</code> to <code className="font-mono">.env.local</code>, add your
        Supabase URL and anon key, run the SQL migration in <code className="font-mono">supabase/migrations</code>, then
        restart the dev server.
      </p>
    </div>
  );
}
