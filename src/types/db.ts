import type { LeadStatus, Priority, Role, TaskType, Temperature } from "@/lib/domain/constants";

export interface ProfileRef {
  id: string;
  full_name: string;
  email: string | null;
}

export interface LeadRow {
  id: string;
  workspace_id: string;
  customer_name: string;
  mobile: string;
  phone_normalized: string;
  email: string | null;
  email_normalized: string | null;
  alt_phone: string | null;
  alt_phone_normalized: string | null;
  preferred_channel: "phone" | "whatsapp" | "email";
  property_type: string | null;
  transaction_type: "buy" | "rent";
  preferred_location: string | null;
  budget_min: number | null;
  budget_max: number | null;
  bedrooms: number | null;
  property_preferences: string | null;
  timeline: string;
  additional_requirements: string | null;
  source_id: string | null;
  campaign_name: string | null;
  assigned_agent_id: string | null;
  status: LeadStatus;
  lost_reason: string | null;
  priority: Priority;
  temperature: Temperature;
  next_follow_up_at: string | null;
  last_contacted_at: string | null;
  last_activity_at: string | null;
  flagged_uncontacted_at: string | null;
  email_consent: "unknown" | "granted" | "denied";
  whatsapp_consent: "unknown" | "granted" | "denied";
  consent_source: string | null;
  consent_at: string | null;
  opted_out: boolean;
  is_demo: boolean;
  archived_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeadListItem extends LeadRow {
  lead_sources: { name: string } | null;
  agent: ProfileRef | null;
}

export interface ActivityRow {
  id: string;
  lead_id: string;
  type: string;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
  actor: ProfileRef | null;
}

export interface NoteRow {
  id: string;
  body: string;
  created_at: string;
  author: ProfileRef | null;
}

export interface TaskRow {
  id: string;
  lead_id: string;
  assigned_to: string | null;
  title: string;
  description: string | null;
  due_at: string;
  priority: Priority;
  task_type: TaskType;
  status: "open" | "completed" | "cancelled";
  automation_key: string | null;
  created_at: string;
  completed_at: string | null;
  leads?: { customer_name: string; mobile: string } | null;
  assignee?: ProfileRef | null;
}

export interface MemberRow {
  id: string;
  user_id: string;
  role: Role;
  status: "active" | "disabled";
  is_available: boolean;
  locations: string[];
  property_types: string[];
  last_assigned_at: string | null;
  user_profiles: ProfileRef | null;
}

export interface NotificationRow {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface InsightRow {
  id: string;
  lead_id: string;
  kind: "classification" | "summary" | "next_action" | "draft_message";
  provider: string;
  model: string | null;
  source: "model" | "rules" | "fallback";
  output: Record<string, unknown>;
  confidence: number | null;
  status: "suggested" | "applied" | "dismissed";
  created_at: string;
}
