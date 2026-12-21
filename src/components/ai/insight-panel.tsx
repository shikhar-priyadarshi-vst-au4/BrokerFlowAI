"use client";
import { Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LeadTemperatureBadge } from "@/components/common/badges";
import { Alert, Badge, Button, Card, CardHeader, Select } from "@/components/ui/primitives";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { DRAFT_PURPOSES } from "@/lib/ai/types";
import { titleCase } from "@/lib/utils";
import type { InsightRow } from "@/types/db";

type Out = Record<string, unknown>;

function InsightBody({ i }: { i: InsightRow }) {
  const o = i.output as Out;
  if (i.kind === "classification") {
    const ev = (o.evidence as string[] | undefined) ?? [];
    return (<div className="space-y-1 text-sm">
      <div className="flex items-center gap-2"><LeadTemperatureBadge temperature={o.temperature as "hot" | "warm" | "cold"} /><span className="text-xs text-slate-500">information-based confidence {Math.round(Number(i.confidence ?? 0) * 100)}%</span></div>
      <p>{String(o.explanation)}</p>
      {ev.length > 0 && <ul className="list-disc pl-5 text-xs text-slate-600">{ev.map((e) => <li key={e}>{e}</li>)}</ul>}
      <p className="text-xs"><b>Suggested next step:</b> {String(o.recommended_action)}</p>
    </div>);
  }
  if (i.kind === "summary") return <p className="text-sm">{String(o.summary)}</p>;
  if (i.kind === "next_action") return <ul className="list-disc pl-5 text-sm">{((o.actions as string[]) ?? []).map((a) => <li key={a}>{a}</li>)}</ul>;
  return (<div className="space-y-1 text-sm">{o.subject ? <p className="font-medium">{String(o.subject)}</p> : null}<pre className="whitespace-pre-wrap rounded bg-white p-2 font-sans text-sm">{String(o.body)}</pre>
    <p className="text-xs text-slate-500">Draft only: nothing has been sent. Copy it into your own email/WhatsApp after reviewing.</p></div>);
}

export function AiInsightPanel({ leadId, insights, timezone }: { leadId: string; insights: InsightRow[]; timezone: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [purpose, setPurpose] = useState<string>("follow_up");
  const [channel, setChannel] = useState<string>("whatsapp");
  const call = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key); setError(null);
    try { await fn(); router.refresh(); } catch (e) { setError(e instanceof ClientApiError ? e.message : "AI request failed."); }
    setBusy(null);
  };
  const gen = (path: string, extra?: object) => apiFetch(`/api/ai/${path}`, { method: "POST", json: { lead_id: leadId, ...extra } });
  const visible = insights.filter((i) => i.status !== "dismissed").slice(0, 6);

  return (
    <Card>
      <CardHeader title="AI insights" description="Suggestions only. They are kept separate from confirmed customer data." action={<Sparkles className="h-4 w-4 text-brand-500" aria-hidden />} />
      <div className="space-y-3 p-4">
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" loading={busy === "c"} onClick={() => call("c", () => gen("classify-lead"))}>Classify</Button>
          <Button size="sm" variant="secondary" loading={busy === "s"} onClick={() => call("s", () => gen("summarise-lead"))}>Summarise</Button>
          <Button size="sm" variant="secondary" loading={busy === "a"} onClick={() => call("a", () => gen("recommend-action"))}>Next best action</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select aria-label="Draft purpose" className="h-8 w-52" value={purpose} onChange={(e) => setPurpose(e.target.value)}>{DRAFT_PURPOSES.map((p) => <option key={p} value={p}>{titleCase(p)}</option>)}</Select>
          <Select aria-label="Draft channel" className="h-8 w-32" value={channel} onChange={(e) => setChannel(e.target.value)}><option value="whatsapp">WhatsApp</option><option value="email">Email</option></Select>
          <Button size="sm" variant="secondary" loading={busy === "d"} onClick={() => call("d", () => gen("draft-message", { purpose, channel }))}>Draft message</Button>
        </div>
        {visible.length === 0 && <p className="text-sm text-slate-500">No insights yet. Choose an action above.</p>}
        {visible.map((i) => (
          <div key={i.id} className="rounded-md border border-slate-200 bg-slate-50 p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge tone="purple">AI suggestion · {titleCase(i.kind)}</Badge>
              <Badge tone={i.source === "fallback" ? "amber" : "slate"}>{i.source === "rules" ? "Rule-based (mock provider)" : i.source === "fallback" ? "Fallback rules (AI provider unavailable)" : `${i.provider} · ${i.model}`}</Badge>
              <span className="text-xs text-slate-400">{new Intl.DateTimeFormat("en-IN", { timeZone: timezone, dateStyle: "medium", timeStyle: "short" }).format(new Date(i.created_at))}</span>
              {i.status === "applied" && <Badge tone="green">Applied</Badge>}
            </div>
            <InsightBody i={i} />
            <div className="mt-2 flex gap-2">
              {i.kind === "classification" && i.status === "suggested" && <Button size="sm" loading={busy === `ap${i.id}`} onClick={() => call(`ap${i.id}`, () => apiFetch(`/api/ai/insights/${i.id}`, { method: "PATCH", json: { action: "apply" } }))}>Apply temperature</Button>}
              {i.status === "suggested" && <Button size="sm" variant="ghost" loading={busy === `di${i.id}`} onClick={() => call(`di${i.id}`, () => apiFetch(`/api/ai/insights/${i.id}`, { method: "PATCH", json: { action: "dismiss" } }))}>Dismiss</Button>}
            </div>
          </div>))}
      </div>
    </Card>
  );
}
