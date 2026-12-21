import { z } from "zod";
import {
  CONSENT_STATES,
  LEAD_STATUSES,
  PRIORITIES,
  PROPERTY_TYPES,
  TASK_TYPES,
  TEMPERATURES,
  TIMELINES,
} from "@/lib/domain/constants";
import { normalizePhone } from "@/lib/domain/phone";

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optionalText = (max: number) => z.preprocess(blank, z.string().trim().max(max).optional());
const optionalNumber = z.preprocess(blank, z.coerce.number().nonnegative().finite().optional());

const phone = z
  .string()
  .trim()
  .refine((v) => normalizePhone(v) !== null, "Enter a valid mobile number (e.g. 98100 12345)");

export const leadInputSchema = z
  .object({
    customer_name: z.string().trim().min(2, "Name is required").max(120),
    mobile: phone,
    email: z.preprocess(blank, z.string().trim().email("Enter a valid email").max(200).optional()),
    alt_phone: z.preprocess(blank, phone.optional()),
    preferred_channel: z.enum(["phone", "whatsapp", "email"]).default("phone"),
    property_type: z.preprocess(blank, z.enum(PROPERTY_TYPES).optional()),
    transaction_type: z.enum(["buy", "rent"]).default("buy"),
    preferred_location: optionalText(120),
    budget_min: optionalNumber,
    budget_max: optionalNumber,
    bedrooms: z.preprocess(blank, z.coerce.number().int().min(0).max(20).optional()),
    property_preferences: optionalText(1000),
    timeline: z.enum(TIMELINES).default("unknown"),
    additional_requirements: optionalText(2000),
    source_id: z.preprocess(blank, z.string().uuid().optional()),
    campaign_name: optionalText(120),
    assigned_agent_id: z.preprocess(blank, z.string().uuid().optional()),
    priority: z.enum(PRIORITIES).default("medium"),
    temperature: z.enum(TEMPERATURES).default("warm"),
    email_consent: z.enum(CONSENT_STATES).default("unknown"),
    whatsapp_consent: z.enum(CONSENT_STATES).default("unknown"),
    consent_source: optionalText(120),
  })
  .refine((v) => v.budget_min == null || v.budget_max == null || v.budget_max >= v.budget_min, {
    message: "Maximum budget must be at least the minimum",
    path: ["budget_max"],
  });
export type LeadInput = z.infer<typeof leadInputSchema>;

export const leadUpdateSchema = z
  .object({
    customer_name: z.string().trim().min(2).max(120),
    mobile: phone,
    email: z.string().trim().email().max(200).nullable(),
    alt_phone: phone.nullable(),
    preferred_channel: z.enum(["phone", "whatsapp", "email"]),
    property_type: z.enum(PROPERTY_TYPES).nullable(),
    transaction_type: z.enum(["buy", "rent"]),
    preferred_location: z.string().trim().max(120).nullable(),
    budget_min: z.number().nonnegative().nullable(),
    budget_max: z.number().nonnegative().nullable(),
    bedrooms: z.number().int().min(0).max(20).nullable(),
    property_preferences: z.string().trim().max(1000).nullable(),
    timeline: z.enum(TIMELINES),
    additional_requirements: z.string().trim().max(2000).nullable(),
    priority: z.enum(PRIORITIES),
    temperature: z.enum(TEMPERATURES),
    status: z.enum(LEAD_STATUSES),
    lost_reason: z.string().trim().max(300).nullable(),
    email_consent: z.enum(CONSENT_STATES),
    whatsapp_consent: z.enum(CONSENT_STATES),
    opted_out: z.boolean(),
  })
  .partial();
export type LeadUpdate = z.infer<typeof leadUpdateSchema>;

export const leadListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(LEAD_STATUSES).optional(),
  temperature: z.enum(TEMPERATURES).optional(),
  source: z.string().uuid().optional(),
  agent: z.string().uuid().optional(),
  location: z.string().trim().max(120).optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
  sort: z.enum(["created_at", "customer_name", "next_follow_up_at", "last_activity_at"]).default("created_at"),
  dir: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(25),
});
export type LeadListQuery = z.infer<typeof leadListQuerySchema>;

export const assignSchema = z.object({
  agent_id: z.string().uuid().nullable(),
  reason: z.string().trim().max(300).optional(),
});
export const bulkAssignSchema = z.object({
  lead_ids: z.array(z.string().uuid()).min(1).max(500),
  agent_id: z.string().uuid(),
});
export const noteSchema = z.object({ body: z.string().trim().min(1, "Note cannot be empty").max(5000) });
export const mergeSchema = z.object({ secondary_id: z.string().uuid() });

export const taskInputSchema = z.object({
  lead_id: z.string().uuid(),
  title: z.string().trim().min(1, "Title is required").max(200),
  description: optionalText(1000),
  due_at: z.string().datetime({ offset: true }),
  priority: z.enum(PRIORITIES).default("medium"),
  task_type: z.enum(TASK_TYPES).default("follow_up_call"),
  assigned_to: z.preprocess(blank, z.string().uuid().optional()),
});
export type TaskInput = z.infer<typeof taskInputSchema>;

export const taskUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(1000).nullable(),
    due_at: z.string().datetime({ offset: true }),
    priority: z.enum(PRIORITIES),
    assigned_to: z.string().uuid().nullable(),
    status: z.enum(["open", "cancelled"]),
  })
  .partial();

export const workspaceCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  timezone: z.string().trim().default("Asia/Kolkata"),
  locations: z.array(z.string().trim().min(1).max(80)).max(50).default([]),
  contact_email: z.preprocess(blank, z.string().email().optional()),
  contact_phone: optionalText(30),
});

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(["manager", "agent"]),
});

export const workspaceSettingsSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    contact_email: z.string().email().nullable(),
    contact_phone: z.string().trim().max(30).nullable(),
    locations: z.array(z.string().trim().min(1).max(80)).max(50),
    assignment_strategy: z.enum(["manual", "round_robin", "location", "property_type", "availability"]),
    uncontacted_after_hours: z.number().int().min(1).max(720),
    escalate_to_manager: z.boolean(),
  })
  .partial();

/** Public website enquiry (webhook). Strict: unknown fields are rejected, honeypot must be empty. */
export const publicEnquirySchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    mobile: phone,
    email: z.preprocess(blank, z.string().trim().email().max(200).optional()),
    message: optionalText(2000),
    property_type: z.preprocess(blank, z.enum(PROPERTY_TYPES).optional()),
    transaction_type: z.enum(["buy", "rent"]).optional(),
    preferred_location: optionalText(120),
    budget_min: optionalNumber,
    budget_max: optionalNumber,
    bedrooms: z.preprocess(blank, z.coerce.number().int().min(0).max(20).optional()),
    campaign_name: optionalText(120),
    whatsapp_consent: z.boolean().optional(),
    email_consent: z.boolean().optional(),
    website: z.string().max(0).optional(), // honeypot
  })
  .strict();
export type PublicEnquiry = z.infer<typeof publicEnquirySchema>;
