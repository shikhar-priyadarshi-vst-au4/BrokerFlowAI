"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Field, Input, Select } from "@/components/ui/primitives";
import { apiFetch, ClientApiError } from "@/lib/client/api";

export function WorkspaceSettingsForm({ initial }: { initial: { name: string; contact_email: string; contact_phone: string; locations: string; assignment_strategy: string; uncontacted_after_hours: number; escalate_to_manager: boolean } }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    setBusy(true); setMsg(null);
    try {
      await apiFetch("/api/workspaces/current", { method: "PATCH", json: {
        name: f.get("name"), contact_email: String(f.get("email") ?? "") || null, contact_phone: String(f.get("phone") ?? "") || null,
        locations: String(f.get("locations")).split(",").map((s) => s.trim()).filter(Boolean), assignment_strategy: f.get("strategy"),
        uncontacted_after_hours: Number(f.get("hours")), escalate_to_manager: f.get("escalate") === "on",
      } });
      setMsg({ tone: "success", text: "Settings saved." }); router.refresh();
    } catch (err) { setMsg({ tone: "error", text: err instanceof ClientApiError ? err.message : "Could not save." }); }
    setBusy(false);
  }
  return (
    <form onSubmit={submit} className="space-y-4 p-4">
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Business name" htmlFor="s-name"><Input id="s-name" name="name" defaultValue={initial.name} required /></Field>
        <Field label="Business email" htmlFor="s-email"><Input id="s-email" name="email" type="email" defaultValue={initial.contact_email} /></Field>
        <Field label="Business phone" htmlFor="s-phone"><Input id="s-phone" name="phone" defaultValue={initial.contact_phone} /></Field>
        <Field label="Locations" htmlFor="s-loc" hint="Comma separated"><Input id="s-loc" name="locations" defaultValue={initial.locations} /></Field>
        <Field label="Lead assignment" htmlFor="s-strategy" hint="Applied to new leads without a chosen agent">
          <Select id="s-strategy" name="strategy" defaultValue={initial.assignment_strategy}><option value="manual">Manual (leave unassigned)</option><option value="round_robin">Round-robin</option><option value="location">By location</option><option value="property_type">By property type</option><option value="availability">By availability / lightest workload</option></Select>
        </Field>
        <Field label="Flag leads not contacted after (hours)" htmlFor="s-hours"><Input id="s-hours" name="hours" type="number" min={1} max={720} defaultValue={initial.uncontacted_after_hours} /></Field>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="escalate" defaultChecked={initial.escalate_to_manager} />Escalate to managers when a lead is still uncontacted after twice that period</label>
      <Button type="submit" loading={busy}>Save settings</Button>
    </form>
  );
}

export function IntakeKeyPanel({ workspaceId, appUrl }: { workspaceId: string; appUrl: string }) {
  const [key, setKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function generate() {
    if (!window.confirm("Generate a new key? Any website form using the old key will stop working.")) return;
    setBusy(true); setError(null);
    try { setKey((await apiFetch<{ key: string }>("/api/workspaces/intake-key", { method: "POST" })).key); } catch (e) { setError(e instanceof ClientApiError ? e.message : "Could not generate a key."); }
    setBusy(false);
  }
  return (
    <div className="space-y-3 p-4 text-sm">
      <p className="text-slate-600">Connect your website enquiry form (or any tool that can send a webhook) to create leads automatically.</p>
      {error && <Alert tone="error">{error}</Alert>}
      <Button variant="secondary" loading={busy} onClick={generate}>Generate new API key</Button>
      {key && <Alert tone="warn"><p>Copy this key now. It is shown once and only a hash is stored.</p><code className="mt-1 block break-all rounded bg-white p-2 text-xs">{key}</code></Alert>}
      <pre className="overflow-x-auto rounded bg-slate-900 p-3 text-xs text-slate-100">{`curl -X POST ${appUrl}/api/webhooks/leads \\
  -H "content-type: application/json" \\
  -H "x-workspace-id: ${workspaceId}" \\
  -H "x-api-key: <your key>" \\
  -d '{"name":"Asha Rao","mobile":"98100 12345","email":"asha@example.com","preferred_location":"Golf Course Road","bedrooms":3,"message":"Looking for a 3 BHK"}'`}</pre>
      <p className="text-xs text-slate-500">Call this from your website’s server, not from browser JavaScript, so the key stays private.</p>
    </div>
  );
}
