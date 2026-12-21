"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Field, Input, Select } from "@/components/ui/primitives";
import { apiFetch, ClientApiError } from "@/lib/client/api";

export function InviteForm() {
  const router = useRouter();
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const f = new FormData(form);
    setBusy(true); setMsg(null);
    try {
      await apiFetch("/api/workspaces/invitations", { method: "POST", json: { email: f.get("email"), role: f.get("role") } });
      form.reset(); setMsg({ tone: "success", text: `Invitation saved. Ask them to register with ${String(f.get("email"))}: they will join this workspace automatically on first sign-in. (BrokerFlow does not send invitation emails yet.)` });
      router.refresh();
    } catch (err) { setMsg({ tone: "error", text: err instanceof ClientApiError ? err.message : "Could not invite." }); }
    setBusy(false);
  }
  return (
    <form onSubmit={submit} className="space-y-3 p-4">
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Email" htmlFor="inv-email"><Input id="inv-email" name="email" type="email" required className="w-64" /></Field>
        <Field label="Role" htmlFor="inv-role"><Select id="inv-role" name="role" defaultValue="agent" className="w-36"><option value="agent">Sales agent</option><option value="manager">Sales manager</option></Select></Field>
        <Button type="submit" loading={busy}>Invite</Button>
      </div>
    </form>
  );
}

export function RevokeInvitation({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return <Button size="sm" variant="ghost" loading={busy} onClick={async () => { setBusy(true); try { await apiFetch(`/api/workspaces/invitations?id=${id}`, { method: "DELETE" }); router.refresh(); } finally { setBusy(false); } }}>Revoke</Button>;
}

export function MemberControls({ memberId, role, isAvailable, status, locations, propertyTypes }: { memberId: string; role: string; isAvailable: boolean; status: string; locations: string[]; propertyTypes: string[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loc, setLoc] = useState(locations.join(", "));
  const save = async (patch: object) => {
    setError(null);
    try { await apiFetch("/api/workspaces/members", { method: "PATCH", json: { member_id: memberId, ...patch } }); router.refresh(); }
    catch (e) { setError(e instanceof ClientApiError ? e.message : "Update failed"); }
  };
  if (role === "owner") return <span className="text-xs text-slate-400">Workspace owner</span>;
  return (
    <div className="space-y-2">
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label="Role" className="h-8 w-32" value={role} onChange={(e) => save({ role: e.target.value })}><option value="agent">Agent</option><option value="manager">Manager</option></Select>
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={isAvailable} onChange={(e) => save({ is_available: e.target.checked })} />Available for assignment</label>
        <Button size="sm" variant="ghost" onClick={() => save({ status: status === "active" ? "disabled" : "active" })}>{status === "active" ? "Disable" : "Enable"}</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input aria-label="Locations covered" className="h-8 w-64 text-xs" placeholder="Locations covered (comma separated)" value={loc} onChange={(e) => setLoc(e.target.value)} />
        <Select aria-label="Property type focus" className="h-8 w-40 text-xs" value={propertyTypes[0] ?? ""} onChange={(e) => save({ property_types: e.target.value ? [e.target.value] : [] })}>
          <option value="">Any property type</option><option value="apartment">Apartments</option><option value="villa">Villas</option><option value="builder_floor">Builder floors</option><option value="plot">Plots</option><option value="commercial">Commercial</option>
        </Select>
        <Button size="sm" variant="secondary" onClick={() => save({ locations: loc.split(",").map((s) => s.trim()).filter(Boolean) })}>Save locations</Button>
      </div>
    </div>
  );
}
