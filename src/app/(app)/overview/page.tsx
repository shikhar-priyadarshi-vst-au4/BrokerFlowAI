import Link from "next/link";
import { DashboardFilters } from "@/components/dashboard/filters";
import { HorizontalBars, LeadsOverTime } from "@/components/dashboard/charts";
import { DashboardMetricCard } from "@/components/dashboard/metric-card";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/primitives";
import { requirePageContext } from "@/lib/auth/context";
import { STATUS_LABELS } from "@/lib/domain/constants";
import { getDashboard, type RangeKey } from "@/lib/services/dashboard";
import { listMembers } from "@/lib/services/team";
import { unwrap } from "@/lib/services/common";
import { formatDateTime } from "@/lib/time";

export const metadata = { title: "Overview" };
type SP = Promise<Record<string, string | undefined>>;

export default async function OverviewPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await requirePageContext();
  const range = (["today", "7d", "30d", "custom"].includes(sp.range ?? "") ? sp.range : "30d") as RangeKey;
  const [data, members, sources] = await Promise.all([
    getDashboard(ctx, { range, from: sp.from, to: sp.to, agent: sp.agent, source: sp.source }),
    listMembers(ctx),
    ctx.supabase.from("lead_sources").select("id, name").eq("workspace_id", ctx.workspaceId).order("name").then((r) => unwrap<{ id: string; name: string }[]>(r)),
  ]);
  const k = data.kpis;
  const tz = ctx.workspace.timezone;
  const agents = ctx.role === "agent" ? [] : members.filter((m) => m.role !== "owner" || true).map((m) => ({ id: m.user_id, name: m.user_profiles?.full_name || m.user_profiles?.email || "Member" }));

  return (
    <>
      <PageHeader title="Overview" description="Live figures calculated from your lead records." actions={<Link className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700" href="/leads/new">Add lead</Link>} />
      <DashboardFilters agents={agents} sources={sources} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DashboardMetricCard label="Total leads" value={k.total_leads} hint="Received in period" href="/leads" />
        <DashboardMetricCard label="New today" value={k.new_today} />
        <DashboardMetricCard label="Uncontacted" value={k.uncontacted} hint="Status New, never contacted" alert={k.uncontacted > 0} href="/leads?status=new" />
        <DashboardMetricCard label="High priority" value={k.high_priority} hint="High/urgent and still open" />
        <DashboardMetricCard label="Follow-ups due today" value={k.followups_due_today} href="/follow-ups?view=today" />
        <DashboardMetricCard label="Overdue follow-ups" value={k.overdue_followups} alert={k.overdue_followups > 0} href="/follow-ups?view=overdue" />
        <DashboardMetricCard label="Site visits scheduled" value={k.site_visits_scheduled} hint="Leads at that stage" />
        <DashboardMetricCard label="Converted" value={k.converted} hint={data.conversionRate == null ? "No leads in period" : `${data.conversionRate}% conversion (won ÷ received)`} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Lead funnel" description="Leads in the period by current stage" />
          <div className="p-4">{k.total_leads === 0 ? <EmptyState title="No leads in this period" /> : <HorizontalBars rows={data.funnel.map((f) => ({ label: STATUS_LABELS[f.status], value: f.count }))} caption="Leads by stage" col="Stage" />}</div>
        </Card>
        <Card>
          <CardHeader title="Leads received" description="Per day" />
          <div className="p-4">{data.overTime.length === 0 ? <EmptyState title="No leads in this period" /> : <LeadsOverTime rows={data.overTime.map((d) => ({ label: d.date.slice(5), value: Number(d.count) }))} />}</div>
        </Card>
        <Card>
          <CardHeader title="Lead sources" />
          <div className="p-4">{data.bySource.length === 0 ? <EmptyState title="No leads in this period" /> : <HorizontalBars rows={data.bySource.map((s) => ({ label: s.source, value: Number(s.count) }))} caption="Leads by source" col="Source" />}</div>
        </Card>
        <Card>
          <CardHeader title="Agent performance" description="Leads received in period; overdue = open tasks past due" />
          {data.byAgent.length === 0 ? <EmptyState title="No agents yet" description="Invite team members from the Team page." /> : (
            <table className="w-full text-sm"><thead className="text-left text-xs text-slate-500"><tr><th className="px-4 py-2 font-medium">Agent</th><th className="px-2 font-medium">Assigned</th><th className="px-2 font-medium">Won</th><th className="px-4 font-medium">Overdue</th></tr></thead>
              <tbody>{data.byAgent.map((a) => <tr key={a.agent_id} className="border-t border-slate-100"><td className="px-4 py-2">{a.name}</td><td className="px-2 tabular-nums">{a.assigned}</td><td className="px-2 tabular-nums">{a.won}</td><td className={`px-4 tabular-nums ${Number(a.overdue) > 0 ? "font-medium text-red-700" : ""}`}>{a.overdue}</td></tr>)}</tbody></table>)}
        </Card>
        <Card>
          <CardHeader title="Follow-ups due" action={<Link className="text-xs text-brand-600 underline" href="/follow-ups">View all</Link>} />
          {data.dueToday.length === 0 ? <EmptyState title="Nothing due" description="No open follow-ups are due today or overdue." /> : (
            <ul className="divide-y divide-slate-100">{data.dueToday.map((t) => (
              <li key={t.id}><Link href={`/leads/${t.lead_id}`} className="flex items-center justify-between gap-3 px-4 py-2 hover:bg-slate-50">
                <div className="min-w-0"><p className="truncate text-sm font-medium">{t.title}</p><p className="truncate text-xs text-slate-500">{t.leads?.customer_name}</p></div>
                <Badge tone={Date.parse(t.due_at) < Date.now() ? "red" : "amber"}>{formatDateTime(t.due_at, tz)}</Badge></Link></li>))}</ul>)}
        </Card>
        <Card>
          <CardHeader title="Automation, last 7 days" action={<Link className="text-xs text-brand-600 underline" href="/automation">Open</Link>} />
          <div className="grid grid-cols-3 gap-3 p-4 text-center">
            {(["success", "failed", "skipped"] as const).map((s) => <div key={s}><p className="text-xl font-semibold tabular-nums">{Number(data.automation[s] ?? 0)}</p><p className="text-xs capitalize text-slate-500">{s}</p></div>)}
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Recent activity" />
          {data.recent.length === 0 ? <EmptyState title="No activity yet" /> : (
            <ul className="divide-y divide-slate-100">{data.recent.map((a) => (
              <li key={a.id}><Link href={`/leads/${a.lead_id}`} className="flex items-baseline justify-between gap-3 px-4 py-2 text-sm hover:bg-slate-50"><span className="min-w-0 truncate"><span className="font-medium">{a.leads?.customer_name ?? "Lead"}</span> · {a.summary}</span><span className="shrink-0 text-xs text-slate-400">{formatDateTime(a.created_at, tz)}</span></Link></li>))}</ul>)}
        </Card>
      </div>
    </>
  );
}
