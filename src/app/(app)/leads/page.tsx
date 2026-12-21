import Link from "next/link";
import { Download, Upload } from "lucide-react";
import { LeadFilters } from "@/components/leads/lead-filters";
import { LeadsTable } from "@/components/leads/leads-table";
import { PageHeader } from "@/components/ui/primitives";
import { requirePageContext } from "@/lib/auth/context";
import { can } from "@/lib/domain/permissions";
import { listLeads } from "@/lib/services/leads";
import { listMembers } from "@/lib/services/team";
import { unwrap } from "@/lib/services/common";
import { leadListQuerySchema } from "@/lib/validation/lead";

export const metadata = { title: "Leads" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const raw = await searchParams;
  const ctx = await requirePageContext();
  const parsed = leadListQuerySchema.safeParse(Object.fromEntries(Object.entries(raw).filter(([, v]) => v)));
  const query = parsed.success ? parsed.data : leadListQuerySchema.parse({});
  const [{ items, total }, members, sources] = await Promise.all([
    listLeads(ctx, query), listMembers(ctx),
    ctx.supabase.from("lead_sources").select("id, name").eq("workspace_id", ctx.workspaceId).order("name").then((r) => unwrap<{ id: string; name: string }[]>(r)),
  ]);
  const agents = members.filter((m) => m.status === "active").map((m) => ({ id: m.user_id, name: m.user_profiles?.full_name || m.user_profiles?.email || "Member" }));
  const exportQs = new URLSearchParams(Object.entries(raw).filter(([k, v]) => v && !["page", "pageSize"].includes(k)) as [string, string][]).toString();
  return (
    <>
      <PageHeader title="Leads" description={ctx.role === "agent" ? "Leads assigned to you." : "All leads in your workspace."} actions={<>
        {can(ctx.role, "lead.export") && <a className="inline-flex h-10 items-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm hover:bg-slate-50" href={`/api/leads/export?${exportQs}`}><Download className="h-4 w-4" aria-hidden />Export CSV</a>}
        {can(ctx.role, "lead.import") && <Link className="inline-flex h-10 items-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm hover:bg-slate-50" href="/leads/import"><Upload className="h-4 w-4" aria-hidden />Import</Link>}
        <Link className="inline-flex h-10 items-center rounded-md bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700" href="/leads/new">Add lead</Link>
      </>} />
      <div className="mb-4"><LeadFilters agents={agents} sources={sources} canFilterAgent={ctx.role !== "agent"} /></div>
      <LeadsTable items={items} total={total} page={query.page} pageSize={query.pageSize} timezone={ctx.workspace.timezone} agents={agents} canBulkAssign={can(ctx.role, "lead.bulk_assign")} />
    </>
  );
}
