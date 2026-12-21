# Services

`src/lib/services/*` orchestrates database access. Each function takes a `Ctx` (user, role, workspace, timezone and a user-scoped Supabase client) so the workspace is never taken from request input.

| Module | Key functions |
|---|---|
| `common.ts` | `unwrap` (throw PostgREST errors, mapped later to API errors), `writeAudit`, `logActivity`, `notify` (idempotent via `dedupe_key`) |
| `leads.ts` | `listLeads`, `getLeadDetail`, `findDuplicatesFor`, `createLeadCore` / `createLead`, `updateLead`, `archiveLead`, `assignLead`, `bulkAssign`, `addNote`, `logContact`, `mergeLeads`, `importLeadsFromCsv` (max 500 rows), `exportLeadsCsv` |
| `tasks.ts` | `listTasks(view)`, `createTask`, `completeTask`, `updateTask`, `refreshNextFollowUp` |
| `notifications.ts` | `listNotifications` (with unread count), `markRead` |
| `dashboard.ts` | `resolveRange` (today, 7d, 30d, custom in workspace time zone), `getDashboard` (calls `dashboard_stats`) |
| `team.ts` | Members, invitations, `updateWorkspace`, `regenerateIntakeKey` (returns the plaintext key once; stores only its hash) |
| `automation.ts` | `runWorkflow`, `toggleWorkflow`, `emitToN8n` |
| `ai.ts` | `buildLeadContext`, `generateInsight`, `resolveInsight` |

## Cross-cutting API helpers

| File | Role |
|---|---|
| `lib/api/http.ts` | JSON responses (`{data}` / `{error}`), body parsing with size caps |
| `lib/api/errors.ts` | Maps Zod, Postgres and permission errors to safe responses; internal errors never leak |
| `lib/client/api.ts` | Browser `fetch` wrapper that unwraps the envelope |
| `lib/validation/lead.ts` | Zod schemas for leads, tasks, workspace, invites and the public enquiry |
| `lib/security/signature.ts` | HMAC sign / verify with replay window |
| `lib/security/rate-limit.ts` | In-memory sliding-window limiter (per instance) |
| `lib/time.ts` | `dayBounds(timezone)` for correct IST/DST day edges |

## CSV import and export

- **Import** (managers and owners): up to 500 rows and 2 MB, header mapping with unknown headers reported, per-row validation, duplicates skipped and reported. The result lists created, skipped (with reasons) and failed rows.
- **Export**: same filters as the list. Cells starting with `=`, `+`, `-` or `@` are neutralised to prevent spreadsheet formula injection. Each export writes an audit log entry.
