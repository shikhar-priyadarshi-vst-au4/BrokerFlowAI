import { redirect } from "next/navigation";
import { CsvImport } from "@/components/leads/csv-import";
import { PageHeader } from "@/components/ui/primitives";
import { requirePageContext } from "@/lib/auth/context";
import { can } from "@/lib/domain/permissions";

export const metadata = { title: "Import leads" };

export default async function ImportPage() {
  const ctx = await requirePageContext();
  if (!can(ctx.role, "lead.import")) redirect("/leads");
  return (<><PageHeader title="Import leads" description="Bring leads in from a spreadsheet export." /><CsvImport /></>);
}
