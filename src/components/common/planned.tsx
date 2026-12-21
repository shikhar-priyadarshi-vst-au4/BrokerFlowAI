import { PageHeader, Card, EmptyState } from "@/components/ui/primitives";

export function PlannedModule({ title, phase, description }: { title: string; phase: string; description: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Card>
        <EmptyState title={`Planned for ${phase}`} description={`${description} The database tables for this module already exist; the screens are not built yet.`} />
      </Card>
    </>
  );
}
