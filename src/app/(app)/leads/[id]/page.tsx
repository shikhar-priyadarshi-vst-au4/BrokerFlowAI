import Link from "next/link";
import { notFound } from "next/navigation";
import { LeadStatusBadge, LeadTemperatureBadge, PriorityBadge } from "@/components/common/badges";
import { AiInsightPanel } from "@/components/ai/insight-panel";
import { DuplicatePanel, LeadActions, LogContactForm, NoteForm } from "@/components/leads/lead-actions";
import { TaskForm } from "@/components/tasks/task-form";
import { TaskList } from "@/components/tasks/task-list";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/primitives";
import { ApiError } from "@/lib/api/errors";
import { requirePageContext } from "@/lib/auth/context";
import { can } from "@/lib/domain/permissions";
import { getLeadDetail } from "@/lib/services/leads";
import { listMembers } from "@/lib/services/team";
import { formatDateTime } from "@/lib/time";
import { formatBudget, titleCase } from "@/lib/utils";

export const metadata = { title: "Lead" };

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between gap-4 py-1.5 text-sm"><dt className="text-slate-500">{k}</dt><dd className="text-right font-medium text-slate-900">{v || "—"}</dd></div>;
}

export default async function LeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requirePageContext();
  let d;
  try { d = await getLeadDetail(ctx, id); } catch (e) { if (e instanceof ApiError && e.status === 404) notFound(); throw e; }
  const members = can(ctx.role, "lead.assign") ? await listMembers(ctx) : [];
  const agents = members.filter((m) => m.status === "active").map((m) => ({ id: m.user_id, name: m.user_profiles?.full_name || m.user_profiles?.email || "Member" }));
  const { lead } = d;
  const tz = ctx.workspace.timezone;
  const consent = (c: string) => (c === "granted" ? <Badge tone="green">Granted</Badge> : c === "denied" ? <Badge tone="red">Denied</Badge> : <Badge>Not recorded</Badge>);

  return (
    <>
      <PageHeader title={lead.customer_name} description={`${lead.mobile}${lead.email ? ` · ${lead.email}` : ""}`}
        actions={<><Link className="inline-flex h-10 items-center rounded-md border border-slate-300 bg-white px-4 text-sm hover:bg-slate-50" href="/leads">Back</Link><Link className="inline-flex h-10 items-center rounded-md border border-slate-300 bg-white px-4 text-sm hover:bg-slate-50" href={`/leads/${lead.id}/edit`}>Edit</Link></>} />
      <div className="mb-4 flex flex-wrap items-center gap-2"><LeadStatusBadge status={lead.status} /><LeadTemperatureBadge temperature={lead.temperature} /><PriorityBadge priority={lead.priority} />{lead.opted_out && <Badge tone="red">Opted out</Badge>}{lead.flagged_uncontacted_at && !lead.last_contacted_at && <Badge tone="amber">Flagged: not contacted</Badge>}{lead.status === "lost" && lead.lost_reason && <Badge>Lost: {lead.lost_reason}</Badge>}</div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <DuplicatePanel leadId={lead.id} duplicates={d.duplicates.map((x) => ({ id: x.lead.id, name: x.lead.customer_name, reasons: x.reasons }))} canMerge={can(ctx.role, "lead.merge")} />
          <Card className="p-4"><LeadActions leadId={lead.id} status={lead.status} agentId={lead.assigned_agent_id} agents={agents} canAssign={can(ctx.role, "lead.assign")} /></Card>
          <Card><CardHeader title="Follow-ups" />
            <TaskList tasks={d.tasks} timezone={tz} emptyTitle="No follow-ups yet" />
            <TaskForm leadId={lead.id} /></Card>
          <Card><CardHeader title="Notes" /><NoteForm leadId={lead.id} />
            {d.notes.length === 0 ? <p className="px-4 pb-4 text-sm text-slate-500">No notes yet.</p> : <ul className="divide-y divide-slate-100 border-t border-slate-100">{d.notes.map((n) => <li key={n.id} className="px-4 py-3"><p className="whitespace-pre-wrap text-sm">{n.body}</p><p className="mt-1 text-xs text-slate-400">{n.author?.full_name || n.author?.email || "Unknown"} · {formatDateTime(n.created_at, tz)}</p></li>)}</ul>}</Card>
          <Card><CardHeader title="Activity timeline" />
            <LogContactForm leadId={lead.id} />
            {d.activities.length === 0 ? <EmptyState title="No activity yet" /> : (
              <ol className="border-t border-slate-100 px-4 py-2">{d.activities.map((a) => (
                <li key={a.id} className="flex gap-3 py-2 text-sm"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" aria-hidden /><div><p>{a.summary}</p><p className="text-xs text-slate-400">{titleCase(a.type)} · {a.actor?.full_name || a.actor?.email || "System"} · {formatDateTime(a.created_at, tz)}</p></div></li>))}</ol>)}</Card>
        </div>
        <div className="space-y-4">
          <AiInsightPanel leadId={lead.id} insights={d.insights} timezone={tz} />
          <Card><CardHeader title="Requirement" /><dl className="divide-y divide-slate-100 px-4 py-2">
            <Row k="Looking to" v={lead.transaction_type === "rent" ? "Rent" : "Buy"} /><Row k="Property" v={lead.property_type ? `${lead.bedrooms != null ? `${lead.bedrooms} BHK ` : ""}${titleCase(lead.property_type)}` : null} />
            <Row k="Location" v={lead.preferred_location} /><Row k="Budget" v={formatBudget(lead.budget_min, lead.budget_max)} /><Row k="Timeline" v={titleCase(lead.timeline)} />
            {lead.property_preferences && <Row k="Preferences" v={lead.property_preferences} />}{lead.additional_requirements && <Row k="Other" v={lead.additional_requirements} />}</dl></Card>
          <Card><CardHeader title="Lead details" /><dl className="divide-y divide-slate-100 px-4 py-2">
            <Row k="Source" v={lead.lead_sources?.name} /><Row k="Campaign" v={lead.campaign_name} /><Row k="Agent" v={lead.agent?.full_name || lead.agent?.email} />
            <Row k="Created" v={formatDateTime(lead.created_at, tz)} /><Row k="Last contacted" v={formatDateTime(lead.last_contacted_at, tz)} /><Row k="Next follow-up" v={formatDateTime(lead.next_follow_up_at, tz)} />
            <Row k="Preferred channel" v={titleCase(lead.preferred_channel)} /><Row k="Alternate no." v={lead.alt_phone} /></dl></Card>
          <Card><CardHeader title="Consent" description="Required before any WhatsApp or email is sent" /><dl className="divide-y divide-slate-100 px-4 py-2">
            <Row k="WhatsApp" v={consent(lead.whatsapp_consent)} /><Row k="Email" v={consent(lead.email_consent)} />{lead.consent_at && <Row k="Recorded" v={`${formatDateTime(lead.consent_at, tz)}${lead.consent_source ? ` · ${lead.consent_source}` : ""}`} />}</dl></Card>
          {d.assignments.length > 0 && <Card><CardHeader title="Assignment history" /><ul className="divide-y divide-slate-100 px-4 py-1 text-xs text-slate-600">{d.assignments.map((a) => <li key={a.id} className="py-2">{a.from_agent?.full_name ?? "Unassigned"} → <b>{a.to_agent?.full_name ?? "Unassigned"}</b><br /><span className="text-slate-400">{formatDateTime(a.created_at, tz)}{a.reason ? ` · ${a.reason}` : ""}</span></li>)}</ul></Card>}
        </div>
      </div>
    </>
  );
}
