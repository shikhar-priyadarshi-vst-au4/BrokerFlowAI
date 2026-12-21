# Testing and KPI definitions

## Tests (`npm test`, 75 tests)
* `tests/db/rls.test.ts`: applies the **actual migrations** to PGlite with a stubbed `auth` schema and runs as a non-superuser role: tenant isolation (read/insert), agent visibility, agent cannot reassign, secrets unreadable, audit immutability, workspace creation defaults, `dashboard_stats`, invitations, merge (history moved, blanks filled only, duplicate archived, audit written, agents refused). This found and fixed a real bug in `merge_leads`.
* `tests/unit/*`: phone/email normalisation, duplicates, validation, assignment strategies, permissions, consent gate, scoring, automation eligibility and timezone classification, property matching, CSV, AI service (fallback, invalid output, fenced JSON, no invented prices), signatures/replay, rate limit, day boundaries (IST and DST).

**Not covered:** route handlers and services against a real PostgREST/Supabase, UI rendering, Playwright journeys, live OpenAI/Gemini calls. Add Playwright once a Supabase instance (`supabase start`) is available in CI.

## KPI calculations

All computed in `dashboard_stats`; agents' figures are limited to their own leads by RLS.
| KPI | Definition |
|---|---|
| Total leads | Non-archived leads created in the selected period (workspace time zone) matching agent/source filters |
| New today | Leads created since local midnight (ignores period) |
| Uncontacted | In period, status `new` and `last_contacted_at` null |
| High priority | In period, priority high/urgent, not won/lost |
| Follow-ups due today | Open tasks for in-scope leads due within today (local) |
| Overdue follow-ups | Open tasks with `due_at < now()` |
| Site visits scheduled | In-period leads whose status is Site Visit Scheduled (proxy until the visits module exists) |
| Converted / Conversion rate | In-period leads with status Won; rate = won ÷ received, one decimal |
| Funnel | In-period leads grouped by **current** status (not a cohort-progression funnel) |
| Agent table | Per active agent/manager: in-period leads assigned, of which won; overdue = their open past-due tasks (all-time) |
| Automation | Runs in the last 7 days by status |
