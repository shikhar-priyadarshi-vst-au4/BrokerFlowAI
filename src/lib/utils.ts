import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/** Indian-grouped rupee amount, abbreviated to lakh/crore. */
export function formatBudget(min: number | null, max: number | null): string {
  const f = (n: number) => (n >= 10_000_000 ? `₹${+(n / 10_000_000).toFixed(2)} Cr` : n >= 100_000 ? `₹${+(n / 100_000).toFixed(2)} L` : `₹${n.toLocaleString("en-IN")}`);
  if (min != null && max != null) return `${f(Number(min))} – ${f(Number(max))}`;
  if (max != null) return `up to ${f(Number(max))}`;
  if (min != null) return `from ${f(Number(min))}`;
  return "—";
}
export const titleCase = (s: string) => s.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
