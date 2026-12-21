import Link from "next/link";
import { TaskList } from "@/components/tasks/task-list";
import { Card, PageHeader } from "@/components/ui/primitives";
import { requirePageContext } from "@/lib/auth/context";
import type { TaskView } from "@/lib/domain/automation";
import { can } from "@/lib/domain/permissions";
import { listTasks } from "@/lib/services/tasks";
import { cn } from "@/lib/utils";

export const metadata = { title: "Follow-ups" };
const VIEWS: { id: TaskView; label: string; manager?: boolean }[] = [
  { id: "mine", label: "My tasks" }, { id: "today", label: "Today" }, { id: "upcoming", label: "Upcoming" },
  { id: "overdue", label: "Overdue" }, { id: "completed", label: "Completed" }, { id: "team", label: "Team tasks", manager: true },
];

export default async function FollowUpsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const ctx = await requirePageContext();
  const requested = (await searchParams).view;
  const views = VIEWS.filter((v) => !v.manager || can(ctx.role, "task.view_team"));
  const view = (views.find((v) => v.id === requested)?.id ?? "mine") as TaskView;
  const tasks = await listTasks(ctx, view);
  return (
    <>
      <PageHeader title="Follow-ups" description="Tasks and reminders across your leads." />
      <nav aria-label="Follow-up views" className="mb-4 flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1">
        {views.map((v) => <Link key={v.id} href={`/follow-ups?view=${v.id}`} aria-current={v.id === view ? "page" : undefined} className={cn("rounded-md px-3 py-1.5 text-sm", v.id === view ? "bg-brand-50 font-medium text-brand-700" : "text-slate-600 hover:bg-slate-100")}>{v.label}</Link>)}
      </nav>
      <Card><TaskList tasks={tasks} timezone={ctx.workspace.timezone} showLead showAssignee={view === "team"} emptyTitle={view === "overdue" ? "Nothing overdue 🎉" : "No tasks in this view"} /></Card>
    </>
  );
}
