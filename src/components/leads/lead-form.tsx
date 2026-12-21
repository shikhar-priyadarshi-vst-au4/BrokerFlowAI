"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { Alert, Button, Card, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { PROPERTY_TYPES, TIMELINES, PRIORITIES, TEMPERATURES } from "@/lib/domain/constants";
import { titleCase } from "@/lib/utils";
import { leadInputSchema, type LeadInput } from "@/lib/validation/lead";
import type { LeadRow } from "@/types/db";

/** Raw form state: everything is a string until Zod parses it. */
export interface LeadFormValues {
  customer_name: string; mobile: string; email: string; alt_phone: string; preferred_channel: string;
  property_type: string; transaction_type: string; preferred_location: string; budget_min: string; budget_max: string;
  bedrooms: string; property_preferences: string; timeline: string; additional_requirements: string;
  source_id: string; campaign_name: string; assigned_agent_id: string; priority: string; temperature: string;
  email_consent: string; whatsapp_consent: string;
}

const EMPTY: LeadFormValues = {
  customer_name: "", mobile: "", email: "", alt_phone: "", preferred_channel: "phone", property_type: "", transaction_type: "buy",
  preferred_location: "", budget_min: "", budget_max: "", bedrooms: "", property_preferences: "", timeline: "unknown", additional_requirements: "",
  source_id: "", campaign_name: "", assigned_agent_id: "", priority: "medium", temperature: "warm", email_consent: "unknown", whatsapp_consent: "unknown",
};

export function leadToFormValues(l: LeadRow): LeadFormValues {
  const s = (v: unknown) => (v == null ? "" : String(v));
  return { ...EMPTY, customer_name: l.customer_name, mobile: l.mobile, email: s(l.email), alt_phone: s(l.alt_phone), preferred_channel: l.preferred_channel,
    property_type: s(l.property_type), transaction_type: l.transaction_type, preferred_location: s(l.preferred_location), budget_min: s(l.budget_min), budget_max: s(l.budget_max),
    bedrooms: s(l.bedrooms), property_preferences: s(l.property_preferences), timeline: l.timeline, additional_requirements: s(l.additional_requirements),
    priority: l.priority, temperature: l.temperature, email_consent: l.email_consent, whatsapp_consent: l.whatsapp_consent, campaign_name: s(l.campaign_name) };
}

interface DuplicateInfo { matches: { id: string; name: string; reasons: string[] }[] }

export function LeadForm({ mode, leadId, initial, sources, agents, canAssign, locations }: {
  mode: "create" | "edit"; leadId?: string; initial?: LeadFormValues; sources: { id: string; name: string }[]; agents: { id: string; name: string }[]; canAssign: boolean; locations: string[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [dupes, setDupes] = useState<DuplicateInfo | null>(null);
  const form = useForm<LeadFormValues, unknown, LeadInput>({
    defaultValues: initial ?? EMPTY,
    resolver: zodResolver(leadInputSchema) as unknown as Resolver<LeadFormValues, unknown, LeadInput>,
  });
  const { register, handleSubmit, setError: setFieldError, formState: { errors, isSubmitting } } = form;
  const err = (k: keyof LeadFormValues) => errors[k]?.message as string | undefined;

  async function onSubmit(values: LeadInput, allowDuplicate = false) {
    setError(null);
    try {
      if (mode === "create") {
        const res = await apiFetch<{ kind: "created"; lead: { id: string } }>("/api/leads", { method: "POST", json: { ...values, allow_duplicate: allowDuplicate } });
        router.push(`/leads/${res.lead.id}`);
      } else {
        const n = (v: unknown) => (v === undefined || v === "" ? null : v);
        await apiFetch(`/api/leads/${leadId}`, { method: "PATCH", json: {
          customer_name: values.customer_name, mobile: values.mobile, email: n(values.email), alt_phone: n(values.alt_phone), preferred_channel: values.preferred_channel,
          property_type: n(values.property_type), transaction_type: values.transaction_type, preferred_location: n(values.preferred_location),
          budget_min: n(values.budget_min), budget_max: n(values.budget_max), bedrooms: n(values.bedrooms), property_preferences: n(values.property_preferences),
          timeline: values.timeline, additional_requirements: n(values.additional_requirements), priority: values.priority, temperature: values.temperature,
          email_consent: values.email_consent, whatsapp_consent: values.whatsapp_consent,
        } });
        router.push(`/leads/${leadId}`); router.refresh();
      }
    } catch (e) {
      if (e instanceof ClientApiError && e.code === "DUPLICATE_LEAD") { setDupes(e.details as DuplicateInfo); return; }
      if (e instanceof ClientApiError && e.code === "VALIDATION_ERROR" && Array.isArray(e.details)) {
        (e.details as { path: string; message: string }[]).forEach((d) => setFieldError(d.path as keyof LeadFormValues, { message: d.message }));
        setError("Please fix the highlighted fields."); return;
      }
      setError(e instanceof ClientApiError ? e.message : "Could not save the lead.");
    }
  }

  return (
    <form onSubmit={handleSubmit((v) => onSubmit(v))} noValidate className="space-y-6">
      {error && <Alert tone="error">{error}</Alert>}
      {dupes && (
        <Alert tone="warn">
          <p className="font-medium">A lead with the same mobile number or email already exists.</p>
          <ul className="mt-1 list-disc pl-5">{dupes.matches.map((m) => <li key={m.id}><Link className="underline" href={`/leads/${m.id}`} target="_blank">{m.name}</Link> (matches {m.reasons.join(", ").replaceAll("_", " ")})</li>)}</ul>
          <div className="mt-2 flex gap-2"><Button size="sm" variant="secondary" onClick={handleSubmit((v) => onSubmit(v, true))}>Create anyway</Button><Button size="sm" variant="ghost" onClick={() => setDupes(null)}>Cancel</Button></div>
        </Alert>
      )}
      <Card className="space-y-4 p-4">
        <h2 className="text-sm font-semibold">Customer</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Customer name *" htmlFor="customer_name" error={err("customer_name")}><Input id="customer_name" {...register("customer_name")} autoComplete="off" /></Field>
          <Field label="Mobile number *" htmlFor="mobile" error={err("mobile")} hint="Indian numbers can be entered with or without +91"><Input id="mobile" type="tel" inputMode="tel" {...register("mobile")} /></Field>
          <Field label="Email" htmlFor="email" error={err("email")}><Input id="email" type="email" {...register("email")} /></Field>
          <Field label="Alternate number" htmlFor="alt_phone" error={err("alt_phone")}><Input id="alt_phone" type="tel" {...register("alt_phone")} /></Field>
          <Field label="Preferred channel" htmlFor="preferred_channel"><Select id="preferred_channel" {...register("preferred_channel")}><option value="phone">Phone call</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option></Select></Field>
        </div>
      </Card>
      <Card className="space-y-4 p-4">
        <h2 className="text-sm font-semibold">Requirement</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Buy or rent" htmlFor="transaction_type"><Select id="transaction_type" {...register("transaction_type")}><option value="buy">Buy</option><option value="rent">Rent</option></Select></Field>
          <Field label="Property type" htmlFor="property_type"><Select id="property_type" {...register("property_type")}><option value="">Not specified</option>{PROPERTY_TYPES.map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}</Select></Field>
          <Field label="Preferred location" htmlFor="preferred_location" error={err("preferred_location")}><Input id="preferred_location" list="locations" {...register("preferred_location")} /><datalist id="locations">{locations.map((l) => <option key={l} value={l} />)}</datalist></Field>
          <Field label="Bedrooms (BHK)" htmlFor="bedrooms" error={err("bedrooms")}><Input id="bedrooms" type="number" min={0} max={20} {...register("bedrooms")} /></Field>
          <Field label="Budget minimum (₹)" htmlFor="budget_min" error={err("budget_min")}><Input id="budget_min" type="number" min={0} step="any" inputMode="numeric" {...register("budget_min")} /></Field>
          <Field label="Budget maximum (₹)" htmlFor="budget_max" error={err("budget_max")}><Input id="budget_max" type="number" min={0} step="any" inputMode="numeric" {...register("budget_max")} /></Field>
          <Field label="Timeline" htmlFor="timeline"><Select id="timeline" {...register("timeline")}>{TIMELINES.map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}</Select></Field>
        </div>
        <Field label="Property preferences" htmlFor="property_preferences"><Textarea id="property_preferences" {...register("property_preferences")} placeholder="Facing, floor, parking, society type…" /></Field>
        <Field label="Additional requirements" htmlFor="additional_requirements"><Textarea id="additional_requirements" {...register("additional_requirements")} /></Field>
      </Card>
      <Card className="space-y-4 p-4">
        <h2 className="text-sm font-semibold">Management</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {mode === "create" && <Field label="Lead source" htmlFor="source_id"><Select id="source_id" {...register("source_id")}><option value="">Manual entry</option>{sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>}
          {mode === "create" && <Field label="Campaign" htmlFor="campaign_name"><Input id="campaign_name" {...register("campaign_name")} /></Field>}
          {mode === "create" && canAssign && <Field label="Assign to" htmlFor="assigned_agent_id" hint="Leave blank to use the workspace assignment rule"><Select id="assigned_agent_id" {...register("assigned_agent_id")}><option value="">Automatic</option>{agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>}
          <Field label="Priority" htmlFor="priority"><Select id="priority" {...register("priority")}>{PRIORITIES.map((p) => <option key={p} value={p}>{titleCase(p)}</option>)}</Select></Field>
          <Field label="Temperature" htmlFor="temperature"><Select id="temperature" {...register("temperature")}>{TEMPERATURES.map((p) => <option key={p} value={p}>{titleCase(p)}</option>)}</Select></Field>
        </div>
      </Card>
      <Card className="space-y-4 p-4">
        <div><h2 className="text-sm font-semibold">Consent</h2><p className="text-xs text-slate-500">Record consent only if the customer has actually given it. Messages are never sent without it.</p></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="WhatsApp consent" htmlFor="whatsapp_consent"><Select id="whatsapp_consent" {...register("whatsapp_consent")}><option value="unknown">Not recorded</option><option value="granted">Granted</option><option value="denied">Denied</option></Select></Field>
          <Field label="Email consent" htmlFor="email_consent"><Select id="email_consent" {...register("email_consent")}><option value="unknown">Not recorded</option><option value="granted">Granted</option><option value="denied">Denied</option></Select></Field>
        </div>
      </Card>
      <div className="flex justify-end gap-2"><Link href={mode === "edit" ? `/leads/${leadId}` : "/leads"} className="inline-flex h-10 items-center rounded-md border border-slate-300 bg-white px-4 text-sm hover:bg-slate-50">Cancel</Link><Button type="submit" loading={isSubmitting}>{mode === "create" ? "Create lead" : "Save changes"}</Button></div>
    </form>
  );
}
