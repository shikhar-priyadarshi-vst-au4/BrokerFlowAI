import { Badge } from "@/components/ui/primitives";
import { STATUS_LABELS, type LeadStatus, type Priority, type Temperature } from "@/lib/domain/constants";

const STATUS_TONE: Record<LeadStatus, "slate" | "blue" | "purple" | "amber" | "orange" | "green" | "red"> = {
  new: "blue", contacted: "slate", qualified: "purple", site_visit_scheduled: "amber", site_visit_completed: "orange", negotiation: "orange", won: "green", lost: "red",
};
export function LeadStatusBadge({ status }: { status: LeadStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABELS[status]}</Badge>;
}
export function LeadTemperatureBadge({ temperature }: { temperature: Temperature }) {
  const tone = temperature === "hot" ? "red" : temperature === "warm" ? "amber" : "blue";
  return <Badge tone={tone}>{temperature[0]!.toUpperCase() + temperature.slice(1)}</Badge>;
}
export function PriorityBadge({ priority }: { priority: Priority }) {
  const tone = priority === "urgent" ? "red" : priority === "high" ? "orange" : priority === "medium" ? "slate" : "blue";
  return <Badge tone={tone}>{priority[0]!.toUpperCase() + priority.slice(1)}</Badge>;
}
