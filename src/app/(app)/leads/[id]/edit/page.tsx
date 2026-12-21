import { LeadForm, leadToFormValues } from "@/components/leads/lead-form";
import { PageHeader } from "@/components/ui/primitives";
import { requirePageContext } from "@/lib/auth/context";
import { getLeadDetail } from "@/lib/services/leads";
import { notFound } from "next/navigation";

export const metadata = { title: "Edit lead" };

export default async function EditLeadPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePageContext();
  const detail = await getLeadDetail(ctx, (await params).id).catch(() => null);
  if (!detail) notFound();
  return (<><PageHeader title={`Edit ${detail.lead.customer_name}`} /><div className="max-w-3xl"><LeadForm mode="edit" leadId={detail.lead.id} initial={leadToFormValues(detail.lead)} sources={[]} agents={[]} canAssign={false} locations={ctx.workspace.locations} /></div></>);
}
