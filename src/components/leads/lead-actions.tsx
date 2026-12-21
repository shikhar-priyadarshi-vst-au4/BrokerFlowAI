"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Card, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { LEAD_STATUSES, STATUS_LABELS, type LeadStatus } from "@/lib/domain/constants";

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key); setError(null);
    try { await fn(); router.refresh(); } catch (e) { setError(e instanceof ClientApiError ? e.message : "Action failed. Please try again."); }
    setBusy(null);
  }
  return { busy, error, run };
}

export function LeadActions({ leadId, status, agentId, agents, canAssign }: { leadId: string; status: LeadStatus; agentId: string | null; agents: { id: string; name: string }[]; canAssign: boolean }) {
  const { busy, error, run } = useAction();
  const [lostOpen, setLostOpen] = useState(false);
  const [reason, setReason] = useState("");
  const patch = (json: unknown) => apiFetch(`/api/leads/${leadId}`, { method: "PATCH", json });
  return (
    <div className="space-y-3">
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Status" htmlFor="status">
          <Select id="status" className="w-52" value={status} disabled={busy === "status"} onChange={(e) => run("status", () => patch({ status: e.target.value }))}>
            {LEAD_STATUSES.filter((s) => s !== "lost").map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}{status === "lost" && <option value="lost">Lost</option>}
          </Select>
        </Field>
        {canAssign && (
          <Field label="Assigned agent" htmlFor="agent">
            <Select id="agent" className="w-52" value={agentId ?? ""} disabled={busy === "assign"} onChange={(e) => run("assign", () => apiFetch(`/api/leads/${leadId}/assign`, { method: "POST", json: { agent_id: e.target.value || null } }))}>
              <option value="">Unassigned</option>{agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>)}
        {status !== "won" && <Button variant="secondary" loading={busy === "won"} onClick={() => { if (window.confirm("Mark this lead as Won? This is recorded in the audit log.")) void run("won", () => patch({ status: "won" })); }}>Mark won</Button>}
        {status !== "lost" && <Button variant="secondary" onClick={() => setLostOpen((o) => !o)}>Mark lost</Button>}
      </div>
      {lostOpen && (
        <div className="flex flex-wrap items-end gap-2 rounded-md border border-slate-200 bg-slate-50 p-3">
          <Field label="Reason (optional)" htmlFor="lost-reason"><Input id="lost-reason" className="w-72" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Bought elsewhere, budget mismatch…" /></Field>
          <Button variant="danger" loading={busy === "lost"} onClick={() => run("lost", () => patch({ status: "lost", lost_reason: reason || null }).then(() => setLostOpen(false)))}>Confirm lost</Button>
        </div>)}
    </div>
  );
}

export function LogContactForm({ leadId }: { leadId: string }) {
  const { busy, error, run } = useAction();
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const f = new FormData(form);
    await run("log", async () => { await apiFetch(`/api/leads/${leadId}/activities`, { method: "POST", json: { type: f.get("type"), summary: f.get("summary") } }); form.reset(); });
  }
  return (
    <form onSubmit={submit} className="space-y-2 p-4">
      {error && <Alert tone="error">{error}</Alert>}
      <p className="text-xs text-slate-500">Record a conversation you had outside BrokerFlow. This marks the lead as contacted.</p>
      <div className="flex flex-wrap gap-2"><Select name="type" aria-label="Contact type" className="w-36"><option value="call">Call</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option><option value="meeting">Meeting</option></Select><Input name="summary" aria-label="What was discussed" required maxLength={500} placeholder="Spoke for 5 mins, wants 3 BHK" className="min-w-52 flex-1" /><Button type="submit" size="sm" className="h-10" loading={busy === "log"}>Log contact</Button></div>
    </form>
  );
}

export function NoteForm({ leadId }: { leadId: string }) {
  const { busy, error, run } = useAction();
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const f = new FormData(form);
    await run("note", async () => { await apiFetch(`/api/leads/${leadId}/notes`, { method: "POST", json: { body: f.get("body") } }); form.reset(); });
  }
  return (
    <form onSubmit={submit} className="space-y-2 p-4">
      {error && <Alert tone="error">{error}</Alert>}
      <Textarea name="body" aria-label="Note" required maxLength={5000} placeholder="Add a note…" />
      <Button type="submit" size="sm" loading={busy === "note"}>Add note</Button>
    </form>
  );
}

export function DuplicatePanel({ leadId, duplicates, canMerge }: { leadId: string; duplicates: { id: string; name: string; reasons: string[] }[]; canMerge: boolean }) {
  const { busy, error, run } = useAction();
  if (!duplicates.length) return null;
  return (
    <Card className="border-amber-300 bg-amber-50 p-4">
      <p className="text-sm font-medium text-amber-900">Possible duplicate{duplicates.length > 1 ? "s" : ""}</p>
      {error && <div className="mt-2"><Alert tone="error">{error}</Alert></div>}
      <ul className="mt-2 space-y-2">
        {duplicates.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span><a className="font-medium underline" href={`/leads/${d.id}`}>{d.name}</a> <span className="text-amber-800">matches on {d.reasons.join(", ").replaceAll("_", " ")}</span></span>
            {canMerge && <Button size="sm" variant="secondary" loading={busy === d.id} onClick={() => { if (window.confirm(`Merge "${d.name}" into this lead? Its notes, tasks and history move here; blank fields are filled; nothing is overwritten.`)) void run(d.id, () => apiFetch(`/api/leads/${leadId}/merge`, { method: "POST", json: { secondary_id: d.id } })); }}>Merge into this lead</Button>}
          </li>))}
      </ul>
    </Card>
  );
}
