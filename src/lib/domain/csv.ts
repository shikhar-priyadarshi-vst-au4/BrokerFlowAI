/** Minimal RFC 4180 parser/serialiser (quoted fields, escaped quotes, embedded newlines). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== "")) rows.push(row);
  return rows;
}

/** Neutralises spreadsheet formula injection, then quotes when needed. */
export function csvCell(value: unknown): string {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function toCsv(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  return [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\n") + "\n";
}

export const IMPORT_COLUMNS = [
  "customer_name",
  "mobile",
  "email",
  "alt_phone",
  "property_type",
  "transaction_type",
  "preferred_location",
  "budget_min",
  "budget_max",
  "bedrooms",
  "timeline",
  "source",
  "campaign_name",
  "notes",
] as const;

/** Maps a parsed CSV (first row = headers) into keyed records, tolerating header case/spacing. */
export function csvToRecords(rows: string[][]): { records: Record<string, string>[]; unknownHeaders: string[] } {
  const [header, ...body] = rows;
  if (!header) return { records: [], unknownHeaders: [] };
  const keys = header.map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  const known = new Set<string>(IMPORT_COLUMNS);
  return {
    unknownHeaders: header.filter((_, i) => !known.has(keys[i]!)),
    records: body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()]))),
  };
}
