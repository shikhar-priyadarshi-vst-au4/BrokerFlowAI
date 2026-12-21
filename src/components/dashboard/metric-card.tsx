import Link from "next/link";
import { Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export function DashboardMetricCard({ label, value, hint, href, alert }: { label: string; value: string | number; hint?: string; href?: string; alert?: boolean }) {
  const body = (
    <Card className={cn("p-4 transition", href && "hover:border-brand-500")}>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={cn("mt-1 text-2xl font-semibold tabular-nums", alert ? "text-red-700" : "text-slate-900")}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}
