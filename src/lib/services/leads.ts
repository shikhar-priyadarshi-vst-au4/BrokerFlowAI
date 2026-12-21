import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Ctx } from "@/lib/auth/context";
import { requirePermission } from "@/lib/auth/context";
import { ApiError, notFound } from "@/lib/api/errors";
import { chooseAgent, type AssignableAgent } from "@/lib/domain/assignment";
import { CLOSED_STATUSES, type AssignmentStrategy } from "@/lib/domain/constants";
import { csvToRecords, parseCsv, toCsv } from "@/lib/domain/csv";
import { findDuplicates, type DuplicateMatch, type ExistingLeadKey } from "@/lib/domain/duplicates";
import { normalizeEmail, normalizePhone } from "@/lib/domain/phone";
import {
  leadInputSchema,
  type LeadInput,
  type LeadListQuery,
  type LeadUpdate,
} from "@/lib/validation/lead";
import type { ActivityRow, InsightRow, LeadListItem, LeadRow, NoteRow, TaskRow } from "@/types/db";
import { dayBounds } from "@/lib/time";
import { logActivity, notify, unwrap, writeAudit } from "./common";

export const LEAD_SELECT = "*, lead_sources(name), agent:user_profiles!leads_assigned_agent_id_fkey(id, full_name, email)";

/* ------------------------------------------------------------------ listing */

export async function listLeads(ctx: Ctx, q: LeadListQuery): Promise<{ items: LeadListItem[]; total: number }> {
  let query = ctx.supabase.from("leads").select(LEAD_SELECT, { count: "exact" }).eq("workspace_id", ctx.workspaceId).is("archived_at", null);
  if (q.q) {
    const term = q.q.replace(/[^\p{L}\p{N}\s@.+-]/gu, "").trim();
    if (term) {
      const digits = term.replace(/\D/g, "");
      const parts = [`customer_name.ilike.%${term}%`, `email.ilike.%${term}%`, `mobile.ilike.%${term}%`];
      if (digits.length >= 4) parts.push(`phone_normalized.ilike.%${digits}%`);
      query = query.or(parts.join(","));
    }
  }
  if (q.status) query = query.eq("status", q.status);
  if (q.temperature) query = query.eq("temperature", q.temperature);
  if (q.source) query = query.eq("source_id", q.source);
  if (q.agent) query = q.agent === "none" ? query.is("assigned_agent_id", null) : query.eq("assigned_agent_id", q.agent);
  if (q.location) query = query.ilike("preferred_location", `%${q.location.replace(/[%,()]/g, "")}%`);
  if (q.from) query = query.gte("created_at", dayBounds(new Date(`${q.from}T12:00:00Z`), ctx.workspace.timezone).start.toISOString());
  if (q.to) query = query.lt("created_at", dayBounds(new Date(`${q.to}T12:00:00Z`), ctx.workspace.timezone).end.toISOString());
  const from = (q.page - 1) * q.pageSize;
  const res = await query.order(q.sort, { ascending: q.dir === "asc", nullsFirst: false }).range(from, from + q.pageSize - 1);
  if (res.error) throw res.error;
  return { items: (res.data ?? []) as unknown as LeadListItem[], total: res.count ?? 0 };
}

export interface LeadDetail {
  lead: LeadListItem;
  notes: NoteRow[];
  activities: ActivityRow[];
  tasks: TaskRow[];
  insights: InsightRow[];
  duplicates: DuplicateMatch[];
  assignments: { id: string; created_at: string; strategy: string; reason: string | null; from_agent: { full_name: string } | null; to_agent: { full_name: string } | null }[];
}

export async function getLeadDetail(ctx: Ctx, id: string): Promise<LeadDetail> {
  const leadRes = await ctx.supabase.from("leads").select(LEAD_SELECT).eq("id", id).eq("workspace_id", ctx.workspaceId).maybeSingle();
  if (leadRes.error) throw leadRes.error;
  if (!leadRes.data) throw notFound("Lead");
  const lead = leadRes.data as unknown as LeadListItem;
  const profile = "user_profiles!{fk}(id, full_name, email)";
  const [notes, activities, tasks, insights, assignments, dupes] = await Promise.all([
    ctx.supabase.from("lead_notes").select(`id, body, created_at, author:${profile.replace("{fk}", "lead_notes_author_id_fkey")}`).eq("lead_id", id).order("created_at", { ascending: false }).limit(100),
    ctx.supabase.from("lead_activities").select(`id, lead_id, type, summary, metadata, created_at, actor:${profile.replace("{fk}", "lead_activities_actor_id_fkey")}`).eq("lead_id", id).order("created_at", { ascending: false }).limit(200),
    ctx.supabase.from("follow_up_tasks").select("*").eq("lead_id", id).order("due_at", { ascending: true }),
    ctx.supabase.from("ai_insights").select("id, lead_id, kind, provider, model, source, output, confidence, status, created_at").eq("lead_id", id).order("created_at", { ascending: false }).limit(20),
    ctx.supabase.from("lead_assignments").select("id, created_at, strategy, reason, from_agent:user_profiles!lead_assignments_from_agent_id_fkey(full_name), to_agent:user_profiles!lead_assignments_to_agent_id_fkey(full_name)").eq("lead_id", id).order("created_at", { ascending: false }).limit(20),
    findDuplicatesFor(ctx.supabase, ctx.workspaceId, lead, id),
  ]);
  return {
    lead,
    notes: unwrap<NoteRow[]>(notes),
    activities: unwrap<ActivityRow[]>(activities),
    tasks: unwrap<TaskRow[]>(tasks),
    insights: unwrap<InsightRow[]>(insights),
    assignments: unwrap<LeadDetail["assignments"]>(assignments),
    duplicates: dupes,
  };
}

/* --------------------------------------------------------------- duplicates */

export async function findDuplicatesFor(
  db: SupabaseClient,
  workspaceId: string,
  keys: { phone_normalized: string | null; alt_phone_normalized?: string | null; email_normalized: string | null },
  excludeId?: string,
): Promise<DuplicateMatch[]> {
  const phones = [keys.phone_normalized, keys.alt_phone_normalized].filter((p): p is string => !!p);
  const clauses: string[] = [];
  if (phones.length) {
    const list = phones.map((p) => `"${p}"`).join(",");
    clauses.push(`phone_normalized.in.(${list})`, `alt_phone_normalized.in.(${list})`);
  }
  if (keys.email_normalized) clauses.push(`email_normalized.eq."${keys.email_normalized.replace(/"/g, "")}"`);
  if (!clauses.length) return [];
  let q = db
    .from("leads")
    .select("id, customer_name, phone_normalized, alt_phone_normalized, email_normalized, archived_at")
    .eq("workspace_id", workspaceId)
    .is("archived_at", null)
    .or(clauses.join(","))
    .limit(10);
  if (excludeId) q = q.neq("id", excludeId);
  const rows = unwrap<ExistingLeadKey[]>(await q);
  return findDuplicates({ phone_normalized: keys.phone_normalized, alt_phone_normalized: keys.alt_phone_normalized ?? null, email_normalized: keys.email_normalized }, rows);
}

/* -------------------------------------------------------------- assignment */

export async function loadAssignableAgents(db: SupabaseClient, workspaceId: string): Promise<AssignableAgent[]> {
  const members = unwrap<
    { user_id: string; is_available: boolean; locations: string[]; property_types: string[]; last_assigned_at: string | null }[]
  >(
    await db.from("workspace_members").select("user_id, is_available, locations, property_types, last_assigned_at").eq("workspace_id", workspaceId).eq("status", "active").eq("role", "agent"),
  );
  const open = unwrap<{ assigned_agent_id: string | null }[]>(
    await db.from("leads").select("assigned_agent_id").eq("workspace_id", workspaceId).is("archived_at", null).not("status", "in", `(${CLOSED_STATUSES.join(",")})`).not("assigned_agent_id", "is", null),
  );
  const counts = new Map<string, number>();
  for (const l of open) counts.set(l.assigned_agent_id!, (counts.get(l.assigned_agent_id!) ?? 0) + 1);
  return members.map((m) => ({
    id: m.user_id,
    isAvailable: m.is_available,
    locations: m.locations,
    propertyTypes: m.property_types,
    openLeadCount: counts.get(m.user_id) ?? 0,
    lastAssignedAt: m.last_assigned_at,
  }));
}

/* ----------------------------------------------------------------- create */

export interface CreateLeadOptions {
  actorId: string | null;
  strategy: AssignmentStrategy;
  /** Explicit agent chosen by an authorised user; skips the assignment engine. */
  forcedAgentId?: string | null;
  sourceName?: string;
  initialNote?: string;
  allowDuplicate?: boolean;
  /** Treat a duplicate as a repeat enquiry on the existing lead instead of throwing (public webhook). */
  repeatEnquiryMode?: boolean;
}

export type CreateLeadResult =
  | { kind: "created"; lead: LeadRow; assignmentReason: string }
  | { kind: "repeat"; existingId: string };

export async function createLeadCore(
  db: SupabaseClient,
  workspaceId: string,
  input: LeadInput,
  opts: CreateLeadOptions,
): Promise<CreateLeadResult> {
  const phone = normalizePhone(input.mobile)!;
  const alt = normalizePhone(input.alt_phone);
  const email = normalizeEmail(input.email);

  const dupes = await findDuplicatesFor(db, workspaceId, { phone_normalized: phone, alt_phone_normalized: alt, email_normalized: email });
  if (dupes.length && !opts.allowDuplicate) {
    if (opts.repeatEnquiryMode) {
      const existing = dupes[0]!.lead;
      await logActivity(db, { workspaceId, leadId: existing.id, actorId: opts.actorId, type: "repeat_enquiry", summary: `Repeat enquiry received via ${opts.sourceName ?? "website"}${opts.initialNote ? `: ${opts.initialNote.slice(0, 200)}` : ""}` });
      return { kind: "repeat", existingId: existing.id };
    }
    throw new ApiError(409, "DUPLICATE_LEAD", "A lead with this mobile number or email already exists", {
      matches: dupes.map((d) => ({ id: d.lead.id, name: d.lead.customer_name, reasons: d.reasons })),
    });
  }

  let sourceId = input.source_id ?? null;
  if (!sourceId && opts.sourceName) {
    const s = unwrap<{ id: string }[]>(await db.from("lead_sources").select("id").eq("workspace_id", workspaceId).ilike("name", opts.sourceName).limit(1));
    sourceId = s[0]?.id ?? null;
  }

  let agentId: string | null = null;
  let reason = "Left unassigned";
  let strategyUsed: string = "manual";
  if (opts.forcedAgentId) {
    agentId = opts.forcedAgentId;
    reason = "Chosen by user";
  } else {
    const agents = await loadAssignableAgents(db, workspaceId);
    const d = chooseAgent(opts.strategy, { preferredLocation: input.preferred_location, propertyType: input.property_type }, agents);
    agentId = d.agentId;
    reason = d.reason;
    strategyUsed = d.strategyUsed;
  }

  const row = {
    workspace_id: workspaceId,
    customer_name: input.customer_name,
    mobile: input.mobile,
    phone_normalized: phone,
    email: input.email ?? null,
    email_normalized: email,
    alt_phone: input.alt_phone ?? null,
    alt_phone_normalized: alt,
    preferred_channel: input.preferred_channel,
    property_type: input.property_type ?? null,
    transaction_type: input.transaction_type,
    preferred_location: input.preferred_location ?? null,
    budget_min: input.budget_min ?? null,
    budget_max: input.budget_max ?? null,
    bedrooms: input.bedrooms ?? null,
    property_preferences: input.property_preferences ?? null,
    timeline: input.timeline,
    additional_requirements: input.additional_requirements ?? null,
    source_id: sourceId,
    campaign_name: input.campaign_name ?? null,
    assigned_agent_id: agentId,
    priority: input.priority,
    temperature: input.temperature,
    email_consent: input.email_consent,
    whatsapp_consent: input.whatsapp_consent,
    consent_source: input.consent_source ?? (input.email_consent === "granted" || input.whatsapp_consent === "granted" ? opts.sourceName ?? null : null),
    consent_at: input.email_consent === "granted" || input.whatsapp_consent === "granted" ? new Date().toISOString() : null,
    created_by: opts.actorId,
  };
  const lead = unwrap<LeadRow>(await db.from("leads").insert(row).select("*").single());

  await logActivity(db, { workspaceId, leadId: lead.id, actorId: opts.actorId, type: "created", summary: `Lead created via ${opts.sourceName ?? "manual entry"}`, metadata: { duplicate_override: dupes.length > 0 } });
  if (opts.initialNote) {
    await db.from("lead_notes").insert({ workspace_id: workspaceId, lead_id: lead.id, author_id: opts.actorId, body: opts.initialNote.slice(0, 5000) });
  }
  if (agentId) {
    await db.from("lead_assignments").insert({ workspace_id: workspaceId, lead_id: lead.id, from_agent_id: null, to_agent_id: agentId, assigned_by: opts.actorId, strategy: strategyUsed, reason });
    await logActivity(db, { workspaceId, leadId: lead.id, actorId: opts.actorId, type: "assigned", summary: `Assigned automatically: ${reason}` });
    await db.from("workspace_members").update({ last_assigned_at: new Date().toISOString() }).eq("workspace_id", workspaceId).eq("user_id", agentId);
    if (agentId !== opts.actorId) {
      await notify(db, { workspaceId, userId: agentId, type: input.priority === "high" || input.priority === "urgent" ? "high_priority_lead" : "lead_assigned", title: `New lead: ${lead.customer_name}`, body: reason, link: `/leads/${lead.id}` });
    }
  }
  return { kind: "created", lead, assignmentReason: reason };
}

export async function createLead(ctx: Ctx, input: LeadInput, allowDuplicate = false): Promise<CreateLeadResult> {
  requirePermission(ctx, "lead.create");
  const isAgent = ctx.role === "agent";
  let forced: string | null | undefined;
  if (isAgent) forced = ctx.userId; // RLS also requires this
  else if (input.assigned_agent_id) {
    await assertActiveMember(ctx, input.assigned_agent_id);
    forced = input.assigned_agent_id;
  }
  const res = await createLeadCore(ctx.supabase, ctx.workspaceId, input, {
    actorId: ctx.userId,
    strategy: ctx.workspace.assignment_strategy,
    forcedAgentId: forced,
    sourceName: input.source_id ? undefined : "Manual Entry",
    allowDuplicate,
  });
  return res;
}

async function assertActiveMember(ctx: Ctx, userId: string): Promise<void> {
  const rows = unwrap<{ user_id: string }[]>(await ctx.supabase.from("workspace_members").select("user_id").eq("workspace_id", ctx.workspaceId).eq("user_id", userId).eq("status", "active").limit(1));
  if (!rows.length) throw new ApiError(400, "INVALID_AGENT", "That user is not an active member of this workspace");
}

/* ------------------------------------------------------------------ update */

export async function updateLead(ctx: Ctx, id: string, patch: LeadUpdate): Promise<LeadRow> {
  const before = unwrap<LeadRow | null>(await ctx.supabase.from("leads").select("*").eq("id", id).eq("workspace_id", ctx.workspaceId).maybeSingle());
  if (!before) throw notFound("Lead");

  const update: Record<string, unknown> = { ...patch };
  if (patch.mobile !== undefined) update.phone_normalized = normalizePhone(patch.mobile);
  if (patch.alt_phone !== undefined) update.alt_phone_normalized = normalizePhone(patch.alt_phone);
  if (patch.email !== undefined) update.email_normalized = normalizeEmail(patch.email);
  if (patch.email_consent === "granted" || patch.whatsapp_consent === "granted") {
    update.consent_at = new Date().toISOString();
    update.consent_source = `Recorded by ${ctx.fullName}`;
  }
  if (patch.status === "contacted" && !before.last_contacted_at) update.last_contacted_at = new Date().toISOString();
  if (patch.status && patch.status !== "lost") update.lost_reason = null;

  const after = unwrap<LeadRow>(await ctx.supabase.from("leads").update(update).eq("id", id).eq("workspace_id", ctx.workspaceId).select("*").single());

  const changed = Object.keys(patch).filter((k) => JSON.stringify((before as unknown as Record<string, unknown>)[k]) !== JSON.stringify((after as unknown as Record<string, unknown>)[k]));
  if (patch.status && patch.status !== before.status) {
    await logActivity(ctx.supabase, { workspaceId: ctx.workspaceId, leadId: id, actorId: ctx.userId, type: "status_changed", summary: `Status changed from ${before.status} to ${patch.status}`, metadata: { from: before.status, to: patch.status, lost_reason: patch.lost_reason ?? null } });
  }
  const others = changed.filter((k) => k !== "status");
  if (others.length) {
    await logActivity(ctx.supabase, { workspaceId: ctx.workspaceId, leadId: id, actorId: ctx.userId, type: "updated", summary: `Updated ${others.map((k) => k.replaceAll("_", " ")).join(", ")}`, metadata: { fields: others } });
  }
  if (patch.status === "won" || patch.status === "lost") {
    await writeAudit(ctx.supabase, { workspaceId: ctx.workspaceId, actorId: ctx.userId, action: `lead.${patch.status}`, entityType: "lead", entityId: id, before: { status: before.status }, after: { status: patch.status } });
  }
  return after;
}

export async function archiveLead(ctx: Ctx, id: string): Promise<void> {
  requirePermission(ctx, "lead.delete");
  const res = await ctx.supabase.from("leads").update({ archived_at: new Date().toISOString() }).eq("id", id).eq("workspace_id", ctx.workspaceId).is("archived_at", null).select("id");
  if (res.error) throw res.error;
  if (!res.data?.length) throw notFound("Lead");
  await writeAudit(ctx.supabase, { workspaceId: ctx.workspaceId, actorId: ctx.userId, action: "lead.archived", entityType: "lead", entityId: id });
}

/* ------------------------------------------------------- assign / notes etc */

export async function assignLead(ctx: Ctx, id: string, agentId: string | null, reason?: string): Promise<LeadRow> {
  requirePermission(ctx, "lead.assign");
  if (agentId) await assertActiveMember(ctx, agentId);
  const before = unwrap<LeadRow | null>(await ctx.supabase.from("leads").select("*").eq("id", id).eq("workspace_id", ctx.workspaceId).maybeSingle());
  if (!before) throw notFound("Lead");
  const after = unwrap<LeadRow>(await ctx.supabase.from("leads").update({ assigned_agent_id: agentId }).eq("id", id).eq("workspace_id", ctx.workspaceId).select("*").single());
  await recordAssignment(ctx, [{ lead: before, toAgent: agentId }], reason);
  return after;
}

export async function bulkAssign(ctx: Ctx, ids: string[], agentId: string): Promise<{ updated: number }> {
  requirePermission(ctx, "lead.bulk_assign");
  await assertActiveMember(ctx, agentId);
  const leads = unwrap<LeadRow[]>(await ctx.supabase.from("leads").select("*").eq("workspace_id", ctx.workspaceId).in("id", ids).is("archived_at", null));
  if (!leads.length) return { updated: 0 };
  unwrap(await ctx.supabase.from("leads").update({ assigned_agent_id: agentId }).eq("workspace_id", ctx.workspaceId).in("id", leads.map((l) => l.id)));
  await recordAssignment(ctx, leads.map((lead) => ({ lead, toAgent: agentId })), "Bulk assignment");
  return { updated: leads.length };
}

async function recordAssignment(ctx: Ctx, items: { lead: LeadRow; toAgent: string | null }[], reason?: string): Promise<void> {
  const changed = items.filter((i) => i.lead.assigned_agent_id !== i.toAgent);
  if (!changed.length) return;
  unwrap(await ctx.supabase.from("lead_assignments").insert(changed.map((i) => ({ workspace_id: ctx.workspaceId, lead_id: i.lead.id, from_agent_id: i.lead.assigned_agent_id, to_agent_id: i.toAgent, assigned_by: ctx.userId, strategy: "manual", reason: reason ?? null }))));
  unwrap(await ctx.supabase.from("lead_activities").insert(changed.map((i) => ({ workspace_id: ctx.workspaceId, lead_id: i.lead.id, actor_id: ctx.userId, type: "reassigned", summary: i.toAgent ? "Lead reassigned" : "Lead unassigned", metadata: { from: i.lead.assigned_agent_id, to: i.toAgent, reason: reason ?? null } }))));
  await writeAudit(ctx.supabase, { workspaceId: ctx.workspaceId, actorId: ctx.userId, action: changed.length > 1 ? "lead.bulk_reassigned" : "lead.reassigned", entityType: "lead", entityId: changed.length === 1 ? changed[0]!.lead.id : null, before: changed.map((i) => ({ lead: i.lead.id, agent: i.lead.assigned_agent_id })), after: { agent: changed[0]!.toAgent, count: changed.length } });
  const target = changed[0]!.toAgent;
  if (target && target !== ctx.userId) {
    await notify(ctx.supabase, {
      workspaceId: ctx.workspaceId, userId: target, type: "lead_reassigned",
      title: changed.length === 1 ? `Lead assigned to you: ${changed[0]!.lead.customer_name}` : `${changed.length} leads assigned to you`,
      link: changed.length === 1 ? `/leads/${changed[0]!.lead.id}` : "/leads",
    });
  }
}

export async function addNote(ctx: Ctx, leadId: string, body: string): Promise<NoteRow> {
  const lead = unwrap<{ id: string } | null>(await ctx.supabase.from("leads").select("id").eq("id", leadId).eq("workspace_id", ctx.workspaceId).maybeSingle());
  if (!lead) throw notFound("Lead");
  const note = unwrap<NoteRow>(await ctx.supabase.from("lead_notes").insert({ workspace_id: ctx.workspaceId, lead_id: leadId, author_id: ctx.userId, body }).select("id, body, created_at").single());
  await logActivity(ctx.supabase, { workspaceId: ctx.workspaceId, leadId, actorId: ctx.userId, type: "note", summary: body.length > 140 ? `${body.slice(0, 140)}…` : body });
  return note;
}

export const CONTACT_TYPES = ["call", "whatsapp", "email", "meeting"] as const;
export async function logContact(ctx: Ctx, leadId: string, type: (typeof CONTACT_TYPES)[number], summary: string): Promise<void> {
  const lead = unwrap<LeadRow | null>(await ctx.supabase.from("leads").select("id, status, last_contacted_at").eq("id", leadId).eq("workspace_id", ctx.workspaceId).maybeSingle());
  if (!lead) throw notFound("Lead");
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { last_contacted_at: now };
  if (lead.status === "new") patch.status = "contacted";
  unwrap(await ctx.supabase.from("leads").update(patch).eq("id", leadId).eq("workspace_id", ctx.workspaceId));
  await logActivity(ctx.supabase, { workspaceId: ctx.workspaceId, leadId, actorId: ctx.userId, type, summary });
}

export async function mergeLeads(ctx: Ctx, primaryId: string, secondaryId: string): Promise<void> {
  requirePermission(ctx, "lead.merge");
  const { error } = await ctx.supabase.rpc("merge_leads", { p_primary: primaryId, p_secondary: secondaryId });
  if (error) throw error;
}

/* ------------------------------------------------------------ import/export */

export type { ImportResult } from "./leads-types";
import type { ImportResult } from "./leads-types";
export const MAX_IMPORT_ROWS = 500;

export async function importLeadsFromCsv(ctx: Ctx, csvText: string): Promise<ImportResult> {
  requirePermission(ctx, "lead.import");
  const { records, unknownHeaders } = csvToRecords(parseCsv(csvText));
  if (!records.length) throw new ApiError(400, "EMPTY_FILE", "The file has no data rows");
  if (records.length > MAX_IMPORT_ROWS) throw new ApiError(400, "TOO_MANY_ROWS", `Import at most ${MAX_IMPORT_ROWS} rows at a time`);

  const result: ImportResult = { created: 0, duplicates: [], errors: [], unknownHeaders };
  const sources = unwrap<{ id: string; name: string }[]>(await ctx.supabase.from("lead_sources").select("id, name").eq("workspace_id", ctx.workspaceId));
  const sourceByName = new Map(sources.map((s) => [s.name.toLowerCase(), s.id]));
  const defaultSource = sourceByName.get("csv import") ?? null;
  const existing = unwrap<ExistingLeadKey[]>(await ctx.supabase.from("leads").select("id, customer_name, phone_normalized, alt_phone_normalized, email_normalized, archived_at").eq("workspace_id", ctx.workspaceId).is("archived_at", null).limit(20000));
  const agents = await loadAssignableAgents(ctx.supabase, ctx.workspaceId);

  const seen: ExistingLeadKey[] = [...existing];
  const toInsert: { row: Record<string, unknown>; note?: string }[] = [];

  records.forEach((rec, i) => {
    const rowNo = i + 2;
    const parsed = leadInputSchema.safeParse({
      customer_name: rec.customer_name, mobile: rec.mobile, email: rec.email, alt_phone: rec.alt_phone,
      property_type: rec.property_type?.toLowerCase().replace(/\s+/g, "_"), transaction_type: rec.transaction_type?.toLowerCase() || undefined,
      preferred_location: rec.preferred_location, budget_min: rec.budget_min, budget_max: rec.budget_max, bedrooms: rec.bedrooms,
      timeline: rec.timeline?.toLowerCase().replace(/\s+/g, "_") || undefined, campaign_name: rec.campaign_name,
    });
    if (!parsed.success) {
      result.errors.push({ row: rowNo, message: parsed.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ") });
      return;
    }
    const d = parsed.data;
    const keys = { phone_normalized: normalizePhone(d.mobile)!, alt_phone_normalized: normalizePhone(d.alt_phone), email_normalized: normalizeEmail(d.email) };
    const dup = findDuplicates(keys, seen)[0];
    if (dup) {
      result.duplicates.push({ row: rowNo, name: d.customer_name, reason: `Matches existing lead "${dup.lead.customer_name}" (${dup.reasons.join(", ")})` });
      return;
    }
    seen.push({ id: `row-${rowNo}`, customer_name: d.customer_name, ...keys });
    const decision = chooseAgent(ctx.workspace.assignment_strategy, { preferredLocation: d.preferred_location, propertyType: d.property_type }, agents);
    if (decision.agentId) {
      const a = agents.find((x) => x.id === decision.agentId)!;
      a.openLeadCount += 1;
      a.lastAssignedAt = new Date(Date.now() + i).toISOString();
    }
    toInsert.push({
      note: rec.notes || undefined,
      row: {
        workspace_id: ctx.workspaceId, customer_name: d.customer_name, mobile: d.mobile, phone_normalized: keys.phone_normalized,
        email: d.email ?? null, email_normalized: keys.email_normalized, alt_phone: d.alt_phone ?? null, alt_phone_normalized: keys.alt_phone_normalized,
        property_type: d.property_type ?? null, transaction_type: d.transaction_type, preferred_location: d.preferred_location ?? null,
        budget_min: d.budget_min ?? null, budget_max: d.budget_max ?? null, bedrooms: d.bedrooms ?? null, timeline: d.timeline,
        campaign_name: d.campaign_name ?? null, source_id: (rec.source && sourceByName.get(rec.source.toLowerCase())) || defaultSource,
        assigned_agent_id: decision.agentId, created_by: ctx.userId,
      },
    });
  });

  if (toInsert.length) {
    const inserted = unwrap<{ id: string; assigned_agent_id: string | null; customer_name: string }[]>(await ctx.supabase.from("leads").insert(toInsert.map((t) => t.row)).select("id, assigned_agent_id, customer_name"));
    result.created = inserted.length;
    unwrap(await ctx.supabase.from("lead_activities").insert(inserted.map((l) => ({ workspace_id: ctx.workspaceId, lead_id: l.id, actor_id: ctx.userId, type: "created", summary: "Lead created via CSV import" }))));
    const assigned = inserted.filter((l) => l.assigned_agent_id);
    if (assigned.length) {
      unwrap(await ctx.supabase.from("lead_assignments").insert(assigned.map((l) => ({ workspace_id: ctx.workspaceId, lead_id: l.id, to_agent_id: l.assigned_agent_id, assigned_by: ctx.userId, strategy: ctx.workspace.assignment_strategy, reason: "CSV import auto-assignment" }))));
      const perAgent = new Map<string, number>();
      assigned.forEach((l) => perAgent.set(l.assigned_agent_id!, (perAgent.get(l.assigned_agent_id!) ?? 0) + 1));
      for (const [agentId, n] of perAgent) {
        await notify(ctx.supabase, { workspaceId: ctx.workspaceId, userId: agentId, type: "lead_assigned", title: `${n} imported lead${n > 1 ? "s" : ""} assigned to you`, link: "/leads" });
      }
    }
    const notes = inserted.map((l, i) => ({ l, note: toInsert[i]?.note })).filter((x) => x.note);
    if (notes.length) await ctx.supabase.from("lead_notes").insert(notes.map((x) => ({ workspace_id: ctx.workspaceId, lead_id: x.l.id, author_id: ctx.userId, body: x.note!.slice(0, 5000) })));
  }
  await writeAudit(ctx.supabase, { workspaceId: ctx.workspaceId, actorId: ctx.userId, action: "lead.imported", entityType: "lead", entityId: null, after: { created: result.created, duplicates: result.duplicates.length, errors: result.errors.length } });
  return result;
}

export const EXPORT_HEADERS = ["Customer name", "Mobile", "Email", "Property type", "Buy/Rent", "Location", "Budget min (INR)", "Budget max (INR)", "BHK", "Source", "Temperature", "Status", "Priority", "Assigned agent", "Next follow-up", "Last contacted", "Created"] as const;

export async function exportLeadsCsv(ctx: Ctx, q: LeadListQuery): Promise<string> {
  requirePermission(ctx, "lead.export");
  const { items } = await listLeads(ctx, { ...q, page: 1, pageSize: 100 });
  const rows: LeadListItem[] = [...items];
  // page through the rest (hard cap 5,000 rows)
  for (let page = 2; rows.length < 5000 && rows.length === (page - 1) * 100; page++) {
    const next = await listLeads(ctx, { ...q, page, pageSize: 100 });
    rows.push(...next.items);
    if (next.items.length < 100) break;
  }
  await writeAudit(ctx.supabase, { workspaceId: ctx.workspaceId, actorId: ctx.userId, action: "lead.exported", entityType: "lead", entityId: null, after: { rows: rows.length } });
  return toCsv(EXPORT_HEADERS, rows.map((l) => [l.customer_name, l.mobile, l.email, l.property_type, l.transaction_type, l.preferred_location, l.budget_min, l.budget_max, l.bedrooms, l.lead_sources?.name, l.temperature, l.status, l.priority, l.agent?.full_name || l.agent?.email, l.next_follow_up_at, l.last_contacted_at, l.created_at]));
}
