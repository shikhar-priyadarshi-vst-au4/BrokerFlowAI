"use client";
import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Input, Select } from "@/components/ui/primitives";
import { LEAD_STATUSES, STATUS_LABELS, TEMPERATURES } from "@/lib/domain/constants";

export function LeadFilters({ agents, sources, canFilterAgent }: { agents: { id: string; name: string }[]; sources: { id: string; name: string }[]; canFilterAgent: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");

  const apply = (patch: Record<string, string>) => {
    const p = new URLSearchParams(sp.toString());
    Object.entries(patch).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    p.delete("page");
    router.replace(`${path}?${p.toString()}`);
  };
  useEffect(() => {
    if (q === (sp.get("q") ?? "")) return;
    const t = setTimeout(() => apply({ q }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const hasFilters = ["q", "status", "temperature", "source", "agent", "location", "from", "to"].some((k) => sp.get(k));
  return (
    <div className="flex flex-wrap items-end gap-2" role="search" aria-label="Filter leads">
      <div className="relative min-w-56 flex-1"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden /><Input className="pl-9" placeholder="Search name, phone or email" aria-label="Search leads" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <Select aria-label="Status" className="w-44" value={sp.get("status") ?? ""} onChange={(e) => apply({ status: e.target.value })}><option value="">All statuses</option>{LEAD_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}</Select>
      <Select aria-label="Temperature" className="w-36" value={sp.get("temperature") ?? ""} onChange={(e) => apply({ temperature: e.target.value })}><option value="">Any temperature</option>{TEMPERATURES.map((t) => <option key={t} value={t}>{t[0]!.toUpperCase() + t.slice(1)}</option>)}</Select>
      <Select aria-label="Source" className="w-40" value={sp.get("source") ?? ""} onChange={(e) => apply({ source: e.target.value })}><option value="">All sources</option>{sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
      {canFilterAgent && <Select aria-label="Agent" className="w-40" value={sp.get("agent") ?? ""} onChange={(e) => apply({ agent: e.target.value })}><option value="">All agents</option><option value="none">Unassigned</option>{agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>}
      <Input aria-label="Location contains" className="w-40" placeholder="Location" defaultValue={sp.get("location") ?? ""} onBlur={(e) => apply({ location: e.target.value.trim() })} onKeyDown={(e) => { if (e.key === "Enter") apply({ location: e.currentTarget.value.trim() }); }} />
      <Input aria-label="Created from" type="date" className="w-36" value={sp.get("from") ?? ""} onChange={(e) => apply({ from: e.target.value })} />
      <Input aria-label="Created to" type="date" className="w-36" value={sp.get("to") ?? ""} onChange={(e) => apply({ to: e.target.value })} />
      {hasFilters && <Button variant="ghost" onClick={() => { setQ(""); router.replace(path); }}>Clear</Button>}
    </div>
  );
}
