import { redirect } from "next/navigation";
import { AppShell } from "@/components/app/shell";
import { SetupNotice } from "@/components/setup-notice";
import { isSupabaseConfigured } from "@/lib/env";
import { getAuthedClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  if (!isSupabaseConfigured) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <SetupNotice />
      </div>
    );
  }
  const { user } = await getAuthedClient();
  if (!user) redirect("/login");

  return (
    <AppShell userId={user.id} email={user.email ?? ""}>
      {children}
    </AppShell>
  );
}
