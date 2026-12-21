"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button } from "@/components/ui/primitives";
import { apiFetch, ClientApiError } from "@/lib/client/api";

export function WorkflowControls({ id, enabled, runnable, canManage }: { id: string; enabled: boolean; runnable: boolean; canManage: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  if (!canManage) return null;
  async function act(key: string, fn: () => Promise<string>) {
    setBusy(key); setMsg(null);
    try { setMsg({ tone: "success", text: await fn() }); router.refresh(); } catch (e) { setMsg({ tone: "error", text: e instanceof ClientApiError ? e.message : "Failed" }); }
    setBusy(null);
  }
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" loading={busy === "t"} onClick={() => act("t", async () => { await apiFetch(`/api/automations/${id}/toggle`, { method: "POST", json: { enabled: !enabled } }); return enabled ? "Workflow disabled." : "Workflow enabled."; })}>{enabled ? "Disable" : "Enable"}</Button>
        {runnable && <Button size="sm" disabled={!enabled} loading={busy === "r"} onClick={() => act("r", async () => { const r = await apiFetch<{ status: string; result: Record<string, unknown>; error?: string }>(`/api/automations/${id}/run`, { method: "POST" }); if (r.status === "failed") throw new ClientApiError(500, "FAILED", r.error ?? "Run failed"); return `Run ${r.status}: ${JSON.stringify(r.result)}`; })}>Run now</Button>}
      </div>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
    </div>
  );
}
