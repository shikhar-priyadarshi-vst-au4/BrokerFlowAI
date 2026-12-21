import { InviteForm, MemberControls, RevokeInvitation } from "@/components/team/team-controls";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui/primitives";
import { requirePageContext } from "@/lib/auth/context";
import { can } from "@/lib/domain/permissions";
import { listInvitations, listMembers } from "@/lib/services/team";
import { formatDate } from "@/lib/time";

export const metadata = { title: "Team" };

export default async function TeamPage() {
  const ctx = await requirePageContext();
  const [members, invites] = await Promise.all([listMembers(ctx), listInvitations(ctx)]);
  const isOwner = can(ctx.role, "team.manage");
  return (
    <>
      <PageHeader title="Team" description="People in your workspace and what they can do." />
      <Card>
        <CardHeader title={`Members (${members.length})`} />
        <ul className="divide-y divide-slate-100">
          {members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
              <div><p className="text-sm font-medium">{m.user_profiles?.full_name || m.user_profiles?.email}</p><p className="text-xs text-slate-500">{m.user_profiles?.email}</p>
                <div className="mt-1 flex gap-1"><Badge tone={m.role === "owner" ? "purple" : m.role === "manager" ? "blue" : "slate"}>{m.role === "agent" ? "Sales agent" : m.role === "manager" ? "Sales manager" : "Owner"}</Badge>{m.status === "disabled" && <Badge tone="red">Disabled</Badge>}{!m.is_available && m.status === "active" && <Badge tone="amber">Unavailable</Badge>}</div>
                {m.locations.length > 0 && <p className="mt-1 text-xs text-slate-500">Covers: {m.locations.join(", ")}</p>}</div>
              {isOwner && <MemberControls memberId={m.id} role={m.role} isAvailable={m.is_available} status={m.status} locations={m.locations} propertyTypes={m.property_types} />}
            </li>))}
        </ul>
      </Card>
      {can(ctx.role, "team.invite") && (
        <Card className="mt-4"><CardHeader title="Invite a team member" description="Role permissions: managers see and assign all leads; agents see only their own." /><InviteForm />
          {invites.length > 0 && <ul className="divide-y divide-slate-100 border-t border-slate-100">{invites.map((i) => <li key={i.id} className="flex items-center justify-between px-4 py-2 text-sm"><span>{i.email} <span className="text-xs text-slate-500">· {i.role} · invited {formatDate(i.created_at, ctx.workspace.timezone)}</span></span><RevokeInvitation id={i.id} /></li>)}</ul>}</Card>)}
    </>
  );
}
