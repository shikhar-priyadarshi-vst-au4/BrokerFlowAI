"use client";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/client/api";
import type { NotificationRow } from "@/types/db";
import { Button } from "@/components/ui/primitives";

export function NotificationBell() {
  const [data, setData] = useState<{ items: NotificationRow[]; unread: number } | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      setData(await apiFetch("/api/notifications"));
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, []);

  async function mark(body: { all: true } | { ids: string[] }) {
    try { await apiFetch("/api/notifications", { method: "POST", json: body }); await load(); } catch { setError(true); }
  }

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="relative rounded p-2 text-slate-600 hover:bg-slate-100" aria-label={`Notifications${data?.unread ? `, ${data.unread} unread` : ""}`} aria-expanded={open}>
        <Bell className="h-5 w-5" />
        {!!data?.unread && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">{data.unread > 99 ? "99+" : data.unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 rounded-lg border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <span className="text-sm font-semibold">Notifications</span>
            <Button size="sm" variant="ghost" disabled={!data?.unread} onClick={() => mark({ all: true })}>Mark all read</Button>
          </div>
          <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {error && <li className="p-4 text-sm text-red-600">Could not load notifications.</li>}
            {!error && data && data.items.length === 0 && <li className="p-4 text-sm text-slate-500">You’re all caught up.</li>}
            {data?.items.map((n) => (
              <li key={n.id} className={n.read_at ? "" : "bg-brand-50/50"}>
                <Link href={n.link ?? "#"} onClick={() => { setOpen(false); if (!n.read_at) void mark({ ids: [n.id] }); }} className="block px-3 py-2 hover:bg-slate-50">
                  <p className="text-sm font-medium text-slate-900">{n.title}</p>
                  {n.body && <p className="text-xs text-slate-600">{n.body}</p>}
                  <p className="mt-0.5 text-xs text-slate-400">{new Date(n.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
