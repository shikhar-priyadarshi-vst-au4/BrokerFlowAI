import { AppShell } from "@/components/shell/app-shell";
import { requirePageContext } from "@/lib/auth/context";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePageContext();
  return <AppShell workspaceName={ctx.workspace.name} userName={ctx.fullName} role={ctx.role} isDemo={ctx.workspace.is_demo}>{children}</AppShell>;
}
