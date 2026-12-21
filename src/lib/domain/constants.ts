export const LEAD_STATUSES = [
  "new",
  "contacted",
  "qualified",
  "site_visit_scheduled",
  "site_visit_completed",
  "negotiation",
  "won",
  "lost",
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  site_visit_scheduled: "Site Visit Scheduled",
  site_visit_completed: "Site Visit Completed",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};

export const TEMPERATURES = ["hot", "warm", "cold"] as const;
export type Temperature = (typeof TEMPERATURES)[number];

export const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const PROPERTY_TYPES = ["apartment", "villa", "builder_floor", "plot", "commercial", "other"] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

export const TIMELINES = ["immediate", "within_1_month", "within_3_months", "within_6_months", "later", "unknown"] as const;
export type Timeline = (typeof TIMELINES)[number];

export const TASK_TYPES = [
  "initial_call",
  "follow_up_call",
  "share_property_details",
  "schedule_site_visit",
  "post_visit_follow_up",
  "document_collection",
  "negotiation_follow_up",
  "other",
] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const ROLES = ["owner", "manager", "agent"] as const;
export type Role = (typeof ROLES)[number];

export const ASSIGNMENT_STRATEGIES = ["manual", "round_robin", "location", "property_type", "availability"] as const;
export type AssignmentStrategy = (typeof ASSIGNMENT_STRATEGIES)[number];

export const CONSENT_STATES = ["unknown", "granted", "denied"] as const;
export type ConsentState = (typeof CONSENT_STATES)[number];

export const CLOSED_STATUSES: readonly LeadStatus[] = ["won", "lost"];
