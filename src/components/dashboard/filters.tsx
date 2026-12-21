"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Input, Select } from "@/components/ui/primitives";

export function DashboardFilters({ agents, sources }: { agents: { id: string; name: string }[]; sources: { id: string; name: string }[] }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const set = (k: string, v: string) => {
    const p = new URLSearchParams(sp.toString());
    if (v && v !== "all") p.set(k, v); else p.delete(k);
    if (k === "range" && v !== "custom") { p.delete("from"); p.delete("to"); }
    router.replace(`${path}?${p.toString()}`);
  };
  const range = sp.get("range") ?? "30d";
  return (
    <div className="mb-4 flex flex-wrap items-end gap-3" role="group" aria-label="Dashboard filters">
      <label className="text-xs font-medium text-slate-600">Period
        <Select className="mt-1 w-40" value={range} onChange={(e) => set("range", e.target.value)}>
          <option value="today">Today</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="custom">Custom range</option>
        </Select>
      </label>
      {range === "custom" && (<>
        <label className="text-xs font-medium text-slate-600">From<Input className="mt-1" type="date" value={sp.get("from") ?? ""} onChange={(e) => set("from", e.target.value)} /></label>
        <label className="text-xs font-medium text-slate-600">To<Input className="mt-1" type="date" value={sp.get("to") ?? ""} onChange={(e) => set("to", e.target.value)} /></label>
      </>)}
      {agents.length > 0 && (
        <label className="text-xs font-medium text-slate-600">Agent
          <Select className="mt-1 w-44" value={sp.get("agent") ?? "all"} onChange={(e) => set("agent", e.target.value)}><option value="all">All agents</option>{agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
        </label>)}
      <label className="text-xs font-medium text-slate-600">Source
        <Select className="mt-1 w-44" value={sp.get("source") ?? "all"} onChange={(e) => set("source", e.target.value)}><option value="all">All sources</option>{sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
      </label>
    </div>
  );
}
