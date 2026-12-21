import { redirect } from "next/navigation";
import { IntakeKeyPanel, WorkspaceSettingsForm } from "@/components/settings/settings-forms";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui/primitives";
import { requirePageContext } from "@/lib/auth/context";
import { can } from "@/lib/domain/permissions";
import { unwrap } from "@/lib/services/common";
import { formatDateTime } from "@/lib/time";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await requirePageContext();
  if (!can(ctx.role, "workspace.settings") && !can(ctx.role, "audit.view")) redirect("/overview");
  const isOwner = can(ctx.role, "workspace.settings");
  const ws = unwrap<{ contact_email: string | null; contact_phone: string | null }>(await ctx.supabase.from("workspaces").select("contact_email, contact_phone").eq("id", ctx.workspaceId).single());
  const audit = can(ctx.role, "audit.view") ? unwrap<{ id: string; action: string; entity_type: string; created_at: string; user_profiles: { full_name: string; email: string | null } | null }[]>(await ctx.supabase.from("audit_logs").select("id, action, entity_type, created_at, user_profiles:actor_id(full_name, email)").eq("workspace_id", ctx.workspaceId).order("created_at", { ascending: false }).limit(30)) : [];
  return (
    <>
      <PageHeader title="Settings" />
      <div className="space-y-4">
        {isOwner && (<>
          <Card><CardHeader title="Business and assignment" /><WorkspaceSettingsForm initial={{ name: ctx.workspace.name, contact_email: ws.contact_email ?? "", contact_phone: ws.contact_phone ?? "", locations: ctx.workspace.locations.join(", "), assignment_strategy: ctx.workspace.assignment_strategy, uncontacted_after_hours: ctx.workspace.uncontacted_after_hours, escalate_to_manager: ctx.workspace.escalate_to_manager }} /></Card>
          <Card><CardHeader title="Website enquiry webhook" /><IntakeKeyPanel workspaceId={ctx.workspaceId} appUrl={process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"} /></Card>
          <Card><CardHeader title="AI" /><div className="space-y-1 p-4 text-sm"><p>Provider: <Badge>{ctx.workspace.ai_provider}</Badge></p><p className="text-xs text-slate-500">The provider is chosen by the server’s AI_PROVIDER setting and API keys are never exposed to the browser. If the provider fails, rule-based output is used and labelled. Outbound messages always require human review.</p></div></Card>
        </>)}
        {audit.length > 0 && (
          <Card><CardHeader title="Security and audit log" description="Most recent 30 administrative events" />
            <ul className="divide-y divide-slate-100">{audit.map((a) => <li key={a.id} className="flex justify-between gap-3 px-4 py-2 text-sm"><span><code className="text-xs">{a.action}</code> <span className="text-slate-500">by {a.user_profiles?.full_name || a.user_profiles?.email || "system"}</span></span><span className="text-xs text-slate-400">{formatDateTime(a.created_at, ctx.workspace.timezone)}</span></li>)}</ul></Card>)}
      </div>
    </>
  );
}
