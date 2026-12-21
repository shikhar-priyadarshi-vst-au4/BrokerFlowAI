import { LeadForm } from "@/components/leads/lead-form";
import { PageHeader } from "@/components/ui/primitives";
import { requirePageContext } from "@/lib/auth/context";
import { can } from "@/lib/domain/permissions";
import { unwrap } from "@/lib/services/common";
import { listMembers } from "@/lib/services/team";

export const metadata = { title: "Add lead" };

export default async function NewLeadPage() {
  const ctx = await requirePageContext();
  const [members, sources] = await Promise.all([listMembers(ctx), ctx.supabase.from("lead_sources").select("id, name").eq("workspace_id", ctx.workspaceId).order("name").then((r) => unwrap<{ id: string; name: string }[]>(r))]);
  const agents = members.filter((m) => m.status === "active").map((m) => ({ id: m.user_id, name: m.user_profiles?.full_name || m.user_profiles?.email || "Member" }));
  return (<><PageHeader title="Add lead" description="Duplicates are checked on mobile number and email before saving." /><div className="max-w-3xl"><LeadForm mode="create" sources={sources} agents={agents} canAssign={can(ctx.role, "lead.assign")} locations={ctx.workspace.locations} /></div></>);
}
