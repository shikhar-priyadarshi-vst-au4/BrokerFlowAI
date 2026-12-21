"use client";
import { useState } from "react";
import { Alert, Button, Card } from "@/components/ui/primitives";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { IMPORT_COLUMNS } from "@/lib/domain/csv";
import type { ImportResult } from "@/lib/services/leads-types";

export function CsvImport() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const file = new FormData(e.currentTarget).get("file");
    if (!(file instanceof File) || file.size === 0) { setError("Choose a CSV file first."); return; }
    setBusy(true); setError(null); setResult(null);
    const fd = new FormData(); fd.set("file", file);
    try { setResult(await apiFetch<ImportResult>("/api/leads/import", { method: "POST", body: fd })); }
    catch (err) { setError(err instanceof ClientApiError ? err.message : "Import failed."); }
    setBusy(false);
  }
  const template = `data:text/csv;charset=utf-8,${encodeURIComponent(IMPORT_COLUMNS.join(",") + "\n")}`;
  return (
    <div className="max-w-2xl space-y-4">
      <Card className="space-y-3 p-4">
        <p className="text-sm text-slate-600">Upload a CSV (max 500 rows, 2 MB). Required columns: <code>customer_name</code>, <code>mobile</code>. Optional: {IMPORT_COLUMNS.slice(2).map((c) => <code key={c} className="mr-1">{c}</code>)}. Duplicates (by mobile or email) are skipped and listed, never overwritten.</p>
        <a className="text-sm text-brand-600 underline" href={template} download="brokerflow-leads-template.csv">Download template</a>
        <form onSubmit={submit} className="flex flex-wrap items-center gap-3"><input type="file" name="file" accept=".csv,text/csv" aria-label="CSV file" className="text-sm" /><Button type="submit" loading={busy}>Import</Button></form>
      </Card>
      {error && <Alert tone="error">{error}</Alert>}
      {result && (
        <Card className="space-y-3 p-4">
          <Alert tone={result.created > 0 ? "success" : "warn"}>{result.created} lead{result.created === 1 ? "" : "s"} imported · {result.duplicates.length} duplicate{result.duplicates.length === 1 ? "" : "s"} skipped · {result.errors.length} row{result.errors.length === 1 ? "" : "s"} with errors</Alert>
          {result.unknownHeaders.length > 0 && <Alert tone="info">Ignored unknown columns: {result.unknownHeaders.join(", ")}</Alert>}
          {result.duplicates.length > 0 && <div><h3 className="text-sm font-semibold">Skipped duplicates</h3><ul className="mt-1 list-disc pl-5 text-sm text-slate-600">{result.duplicates.map((d) => <li key={d.row}>Row {d.row} ({d.name}): {d.reason}</li>)}</ul></div>}
          {result.errors.length > 0 && <div><h3 className="text-sm font-semibold">Rows with errors</h3><ul className="mt-1 list-disc pl-5 text-sm text-red-700">{result.errors.map((d) => <li key={d.row}>Row {d.row}: {d.message}</li>)}</ul></div>}
        </Card>)}
    </div>
  );
}
