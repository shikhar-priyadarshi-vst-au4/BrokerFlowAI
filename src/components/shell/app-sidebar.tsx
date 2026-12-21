"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Bell, Bot, Building2, CalendarCheck, CheckSquare, LayoutDashboard, Plug, Settings, Users, Workflow } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/overview", label: "Overview", icon: LayoutDashboard },
  { href: "/leads", label: "Leads", icon: Users },
  { href: "/follow-ups", label: "Follow-ups", icon: CheckSquare },
  { href: "/properties", label: "Properties", icon: Building2, planned: true },
  { href: "/site-visits", label: "Site Visits", icon: CalendarCheck, planned: true },
  { href: "/team", label: "Team", icon: Users },
  { href: "/automation", label: "Automation Centre", icon: Workflow },
  { href: "/ai-assistant", label: "AI Assistant", icon: Bot, planned: true },
  { href: "/reports", label: "Reports", icon: BarChart3, planned: true },
  { href: "/integrations", label: "Integrations", icon: Plug, planned: true },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppSidebar({ workspaceName, onNavigate }: { workspaceName: string; onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex h-full flex-col">
      <div className="border-b border-slate-200 px-4 py-4">
        <div className="flex items-center gap-2 text-brand-700"><Bell className="hidden" /><span className="text-base font-bold">BrokerFlow AI</span></div>
        <p className="mt-1 truncate text-xs text-slate-500" title={workspaceName}>{workspaceName}</p>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto p-2">
        {NAV.map(({ href, label, icon: Icon, planned }) => {
          const active = path === href || path.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link href={href} onClick={onNavigate} aria-current={active ? "page" : undefined} className={cn("flex items-center gap-3 rounded-md px-3 py-2 text-sm", active ? "bg-brand-50 font-medium text-brand-700" : "text-slate-700 hover:bg-slate-100")}>
                <Icon className="h-4 w-4 shrink-0" aria-hidden />
                <span className="flex-1">{label}</span>
                {planned && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">Soon</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
