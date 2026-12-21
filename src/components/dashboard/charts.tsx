"use client";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const BLUE = "#257de0"; // validated default categorical slot 1
const INK2 = "#666666";
const GRID = "#efefef";

interface Row { label: string; value: number }

function DataTable({ rows, caption, col }: { rows: Row[]; caption: string; col: string }) {
  return (
    <details className="mt-2 text-xs text-slate-600">
      <summary className="cursor-pointer select-none">View as table</summary>
      <table className="mt-1 w-full"><caption className="sr-only">{caption}</caption>
        <thead><tr><th className="text-left font-medium">{col}</th><th className="text-right font-medium">Leads</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.label}><td>{r.label}</td><td className="text-right tabular-nums">{r.value}</td></tr>)}</tbody>
      </table>
    </details>
  );
}

const tip = { contentStyle: { fontSize: 12, borderRadius: 6, border: "1px solid #e5e5e5" }, cursor: { fill: "#f4f4f4" } };

export function HorizontalBars({ rows, caption, col, height }: { rows: Row[]; caption: string; col: string; height?: number }) {
  const h = height ?? Math.max(160, rows.length * 34 + 20);
  return (
    <div>
      <div style={{ height: h }} role="img" aria-label={caption}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 36, top: 4, bottom: 4 }} barCategoryGap={10}>
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis type="number" allowDecimals={false} tick={{ fill: INK2, fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="label" width={130} tick={{ fill: INK2, fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip {...tip} formatter={(v: number) => [v, "Leads"]} />
            <Bar dataKey="value" fill={BLUE} radius={[0, 4, 4, 0]} barSize={14} label={{ position: "right", fill: "#191919", fontSize: 11 }} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable rows={rows} caption={caption} col={col} />
    </div>
  );
}

export function LeadsOverTime({ rows }: { rows: Row[] }) {
  return (
    <div>
      <div className="h-56" role="img" aria-label="Leads received per day">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ left: -16, right: 8, top: 8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tick={{ fill: INK2, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
            <YAxis allowDecimals={false} tick={{ fill: INK2, fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip {...tip} cursor={{ stroke: "#d0d0d0" }} formatter={(v: number) => [v, "Leads"]} />
            <Line type="monotone" dataKey="value" stroke={BLUE} strokeWidth={2} dot={{ r: 4, stroke: "#fff", strokeWidth: 2, fill: BLUE }} activeDot={{ r: 5 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <DataTable rows={rows} caption="Leads received per day" col="Date" />
    </div>
  );
}
