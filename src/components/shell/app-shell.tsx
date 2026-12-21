"use client";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { AppSidebar } from "./app-sidebar";
import { NotificationBell } from "./notification-bell";
import { UserMenu } from "./user-menu";

export function AppShell({ workspaceName, userName, role, isDemo, children }: { workspaceName: string; userName: string; role: string; isDemo: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="hidden border-r border-slate-200 bg-white lg:block"><div className="sticky top-0 h-screen"><AppSidebar workspaceName={workspaceName} /></div></aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64 bg-white shadow-xl"><AppSidebar workspaceName={workspaceName} onNavigate={() => setOpen(false)} /></div>
        </div>
      )}
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4">
          <button className="rounded p-2 hover:bg-slate-100 lg:hidden" onClick={() => setOpen((o) => !o)} aria-label={open ? "Close menu" : "Open menu"}>{open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
          <div className="hidden text-sm text-slate-500 lg:block">{isDemo && <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Demo workspace · fictional data</span>}</div>
          <div className="flex items-center gap-2"><NotificationBell /><UserMenu name={userName} role={role} /></div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
