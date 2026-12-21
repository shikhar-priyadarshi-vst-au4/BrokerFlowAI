import { CLOSED_STATUSES, type LeadStatus } from "./constants";

export interface UncontactedCandidate {
  id: string;
  status: LeadStatus;
  created_at: string;
  last_contacted_at: string | null;
  assigned_agent_id: string | null;
  archived_at: string | null;
}

/** A lead is eligible when it is open, never contacted, and older than the configured threshold. */
export function isUncontactedEligible(lead: UncontactedCandidate, now: Date, thresholdHours: number): boolean {
  if (lead.archived_at || lead.last_contacted_at) return false;
  if (CLOSED_STATUSES.includes(lead.status)) return false;
  const ageMs = now.getTime() - Date.parse(lead.created_at);
  return ageMs >= thresholdHours * 3_600_000;
}

/** Stable key so the same lead can never have two open automation tasks for the same reason. */
export function uncontactedTaskKey(leadId: string): string {
  return `lead_not_contacted:${leadId}`;
}

export function dueNotificationKey(taskId: string): string {
  return `follow_up_due:${taskId}`;
}

/** Default due time for a new follow-up: next business hour, never in the past. */
export function defaultFollowUpDue(now: Date, offsetHours = 2): Date {
  return new Date(now.getTime() + offsetHours * 3_600_000);
}

export type TaskView = "mine" | "today" | "upcoming" | "overdue" | "completed" | "team";

export function classifyTask(
  task: { status: "open" | "completed" | "cancelled"; due_at: string },
  now: Date,
  timezone: string,
): "completed" | "overdue" | "today" | "upcoming" {
  if (task.status !== "open") return "completed";
  const due = new Date(task.due_at);
  if (due.getTime() < now.getTime()) return "overdue";
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" });
  return fmt.format(due) === fmt.format(now) ? "today" : "upcoming";
}
