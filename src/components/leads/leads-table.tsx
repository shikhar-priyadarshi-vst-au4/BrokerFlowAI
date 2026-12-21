"use client";
import { ArrowDown, ArrowUp, Columns3 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { LeadStatusBadge, LeadTemperatureBadge } from "@/components/common/badges";
import { Alert, Button, Card, EmptyState, Select } from "@/components/ui/primitives";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { formatDateTime } from "@/lib/time";
import { formatBudget, titleCase } from "@/lib/utils";
import type { LeadListItem } from "@/types/db";

interface Col { id: string; label: string; sort?: string; render: (l: LeadListItem, tz: string) => React.ReactNode }
const COLUMNS: Col[] = [
  { id: "name", label: "Customer", sort: "customer_name", render: (l) => <Link href={`/leads/${l.id}`} className="font-medium text-brand-700 hover:underline">{l.customer_name}</Link> },
  { id: "mobile", label: "Contact", render: (l) => l.mobile },
  { id: "location", label: "Location", render: (l) => l.preferred_location ?? "—" },
  { id: "type", label: "Property", render: (l) => (l.property_type ? `${l.bedrooms != null ? `${l.bedrooms} BHK ` : ""}${titleCase(l.property_type)} · ${l.transaction_type}` : "—") },
  { id: "budget", label: "Budget", render: (l) => formatBudget(l.budget_min, l.budget_max) },
  { id: "source", label: "Source", render: (l) => l.lead_sources?.name ?? "—" },
  { id: "temp", label: "Temp", render: (l) => <LeadTemperatureBadge temperature={l.temperature} /> },
  { id: "status", label: "Status", render: (l) => <LeadStatusBadge status={l.status} /> },
  { id: "agent", label: "Agent", render: (l) => l.agent?.full_name || l.agent?.email || <span className="text-slate-400">Unassigned</span> },
  { id: "followup", label: "Next follow-up", sort: "next_follow_up_at", render: (l, tz) => formatDateTime(l.next_follow_up_at, tz) },
  { id: "activity", label: "Last activity", sort: "last_activity_at", render: (l, tz) => formatDateTime(l.last_activity_at, tz) },
  { id: "created", label: "Created", sort: "created_at", render: (l, tz) => formatDateTime(l.created_at, tz) },
];
const DEFAULT_VISIBLE = ["name", "mobile", "location", "type", "budget", "source", "temp", "status", "agent", "followup", "activity"];
const STORAGE_KEY = "brokerflow.leadColumns";

export function LeadsTable({ items, total, page, pageSize, timezone, agents, canBulkAssign }: { items: LeadListItem[]; total: number; page: number; pageSize: number; timezone: string; agents: { id: string; name: string }[]; canBulkAssign: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [visible, setVisible] = useState<string[]>(DEFAULT_VISIBLE);
  const [menu, setMenu] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [agent, setAgent] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    try { const s = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as string[] | null; if (Array.isArray(s) && s.length) setVisible(s); } catch { /* ignore */ }
  }, []);
  const toggleCol = (id: string) => {
    const next = visible.includes(id) ? visible.filter((c) => c !== id) : [...visible, id];
    if (!next.length) return;
    setVisible(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  };
  const sort = sp.get("sort") ?? "created_at";
  const dir = sp.get("dir") ?? "desc";
  const setSort = (s: string) => {
    const p = new URLSearchParams(sp.toString());
    p.set("sort", s); p.set("dir", sort === s && dir === "asc" ? "desc" : "asc"); p.delete("page");
    router.replace(`${path}?${p.toString()}`);
  };
  const pageHref = (n: number) => { const p = new URLSearchParams(sp.toString()); p.set("page", String(n)); return `${path}?${p.toString()}`; };
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const allSelected = items.length > 0 && items.every((i) => selected.has(i.id));
  const cols = COLUMNS.filter((c) => visible.includes(c.id));

  async function bulkAssign() {
    setBusy(true); setMsg(null);
    try {
      const r = await apiFetch<{ updated: number }>("/api/leads/bulk-assign", { method: "POST", json: { lead_ids: [...selected], agent_id: agent } });
      setMsg({ tone: "success", text: `${r.updated} lead${r.updated === 1 ? "" : "s"} reassigned.` });
      setSelected(new Set()); router.refresh();
    } catch (e) { setMsg({ tone: "error", text: e instanceof ClientApiError ? e.message : "Bulk assignment failed." }); }
    setBusy(false);
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2">
        <p className="text-sm text-slate-600" aria-live="polite">{total} lead{total === 1 ? "" : "s"}{selected.size > 0 && ` · ${selected.size} selected`}</p>
        <div className="flex items-center gap-2">
          {canBulkAssign && selected.size > 0 && (<>
            <Select aria-label="Assign selected to" className="h-8 w-44" value={agent} onChange={(e) => setAgent(e.target.value)}><option value="">Assign selected to…</option>{agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
            <Button size="sm" disabled={!agent} loading={busy} onClick={bulkAssign}>Assign</Button>
          </>)}
          <div className="relative">
            <Button size="sm" variant="secondary" onClick={() => setMenu((m) => !m)} aria-expanded={menu}><Columns3 className="h-4 w-4" aria-hidden />Columns</Button>
            {menu && <div className="absolute right-0 z-20 mt-1 w-44 rounded-md border border-slate-200 bg-white p-2 shadow-lg">{COLUMNS.map((c) => <label key={c.id} className="flex items-center gap-2 px-1 py-1 text-sm"><input type="checkbox" checked={visible.includes(c.id)} onChange={() => toggleCol(c.id)} />{c.label}</label>)}</div>}
          </div>
        </div>
      </div>
      {msg && <div className="px-4 pt-3"><Alert tone={msg.tone}>{msg.text}</Alert></div>}
      {items.length === 0 ? <EmptyState title="No leads found" description="Adjust the filters, add a lead manually, or import a CSV." action={<Link className="text-sm text-brand-600 underline" href="/leads/new">Add a lead</Link>} /> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                {canBulkAssign && <th className="w-10 px-4 py-2"><input type="checkbox" aria-label="Select all on this page" checked={allSelected} onChange={(e) => setSelected(e.target.checked ? new Set(items.map((i) => i.id)) : new Set())} /></th>}
                {cols.map((c) => (
                  <th key={c.id} className="whitespace-nowrap px-3 py-2 font-medium" aria-sort={c.sort && sort === c.sort ? (dir === "asc" ? "ascending" : "descending") : undefined}>
                    {c.sort ? <button className="inline-flex items-center gap-1 hover:text-slate-900" onClick={() => setSort(c.sort!)}>{c.label}{sort === c.sort && (dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}</button> : c.label}
                  </th>))}
              </tr>
            </thead>
            <tbody>
              {items.map((l) => (
                <tr key={l.id} className="border-t border-slate-100 hover:bg-slate-50">
                  {canBulkAssign && <td className="px-4 py-2"><input type="checkbox" aria-label={`Select ${l.customer_name}`} checked={selected.has(l.id)} onChange={(e) => { const n = new Set(selected); if (e.target.checked) n.add(l.id); else n.delete(l.id); setSelected(n); }} /></td>}
                  {cols.map((c) => <td key={c.id} className="whitespace-nowrap px-3 py-2">{c.render(l, timezone)}</td>)}
                </tr>))}
            </tbody>
          </table>
        </div>)}
      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2 text-sm">
        <span className="text-slate-500">Page {page} of {pages}</span>
        <div className="flex gap-2">
          {page > 1 ? <Link className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-50" href={pageHref(page - 1)}>Previous</Link> : <span className="rounded border border-slate-200 px-3 py-1 text-slate-300">Previous</span>}
          {page < pages ? <Link className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-50" href={pageHref(page + 1)}>Next</Link> : <span className="rounded border border-slate-200 px-3 py-1 text-slate-300">Next</span>}
        </div>
      </div>
    </Card>
  );
}
