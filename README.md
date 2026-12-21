# BrokerFlow AI

Multi-tenant lead management and follow-up automation for real estate brokers (primary market: Gurugram and Faridabad).
Next.js 15 (App Router) · TypeScript strict · Tailwind · Supabase (Postgres, Auth, RLS) · provider-independent AI layer · optional n8n.

> **Status: Phase 1 MVP complete and tested at the database and business-logic level; parts of Phase 2 done.**
> See [Implementation status](#implementation-status) for exactly what exists and what does not. Nothing here has been run
> against a hosted Supabase project yet, so do the smoke test in [Setup](#setup) first.

## What works today

- Register, sign in, create a workspace (onboarding), invite teammates (by email match), roles: owner / manager / agent.
- Leads: create, edit, search, filter, sort, paginate, configurable columns, bulk assign, CSV import and export, duplicate detection and controlled merge, notes, contact logging, activity timeline, assignment history, won/lost.
- Assignment engine: manual, round-robin, location, property type, availability, with audit trail.
- Follow-ups: my / today / upcoming / overdue / completed / team views; complete tasks; `next_follow_up_at` kept in sync.
- Dashboard: KPIs, funnel, leads over time, sources, agent performance, due follow-ups, recent activity, automation summary, all computed in SQL (`dashboard_stats`).
- AI (mock provider by default; OpenAI-compatible and Gemini adapters): classification with evidence, summary, next-best-action, message **drafts**. Suggestions are stored separately (`ai_insights`), clearly labelled, schema-validated, fall back to rules on failure, and never change a lead without a person clicking Apply. AI cannot mark a lead Won.
- Automation Centre: workflows list, enable/disable, Run now, run history. Local runners for *Lead not contacted* and *Follow-up due* are idempotent (unique index + dedupe keys). *New lead received* runs inline on lead creation.
- Public website-enquiry webhook with API key, rate limit, honeypot, strict schema.
- Signed (HMAC) webhook for n8n; two importable n8n workflows in [`n8n/`](n8n).
- In-app notifications with unread count, mark read / all.
- Audit log for sensitive actions; RLS on every table; secrets in tables that end-users cannot read.

## Setup

Requires Node 20+, a Supabase project (or `supabase start` locally).

```bash
npm install
cp .env.example .env.local        # fill in Supabase URL, anon key, service-role key
```

1. **Apply migrations** in order: `supabase/migrations/0001_schema.sql`, `0002_rls.sql`, `0003_functions.sql`
   (`supabase db push` with the CLI, or paste into the SQL editor).
2. **Auth settings** (Supabase dashboard): for local trials, disable "Confirm email" so registration signs you straight in; in production leave it on.
3. **Run:** `npm run dev` → http://localhost:3000 → Register → create workspace.
4. **Demo data (optional):**
   ```bash
   DEMO_PASSWORD='choose-a-strong-password' npm run seed
   ```
   Creates one workspace labelled *Demo Realty (sample data)* with an owner, a manager, three agents (emails printed by the script), 36 leads, 15 properties, tasks and automation history. All names, numbers and addresses are fictional. No password is committed anywhere.
5. **Smoke test:** sign in as the manager → Overview shows non-zero KPIs → open a lead → Classify → Automation → *Lead not contacted* → Run now.

Run automation on a schedule: import `n8n/*.json` into n8n, set `BROKERFLOW_URL` and `BROKERFLOW_WEBHOOK_SECRET` (same value as `N8N_WEBHOOK_SECRET` in the app). Without n8n, use **Run now**; the CRM works fully either way.

## Commands

| | |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` | `tsc --noEmit` (strict, no `any`) |
| `npm run lint` | ESLint (`no-explicit-any` is an error) |
| `npm test` | Vitest: domain logic, AI layer, security helpers, and **database/RLS tests that apply the real migrations to an in-process Postgres (PGlite)** |
| `npm run seed` | Demo data (service role, run manually) |

## Implementation status

| Area | State |
|---|---|
| Auth, workspaces, roles, RLS, invitations, audit log | ✅ Implemented. RLS isolation verified by automated DB tests |
| Leads, detail, assignment, notes, timeline, duplicates + merge, CSV import/export | ✅ Implemented |
| Follow-ups and notifications | ✅ Implemented |
| Dashboard | ✅ Implemented (single `dashboard_stats` SQL function) |
| AI classify / summarise / next action / drafts | ✅ Implemented (mock provider verified; OpenAI/Gemini adapters written but **not exercised against live APIs**) |
| Lead scoring | ✅ Explainable rules; weights/thresholds are code constants (`lib/domain/scoring.ts`), **no settings UI yet** |
| Automation: not-contacted, follow-up-due, new-lead (inline), n8n signed webhook + 2 exports | ✅ Implemented. Workflows 4–6 (site-visit reminder, post-visit, daily summary) ❌ not built |
| Public lead webhook | ✅ Implemented (in-memory rate limiter: per instance, see limitations) |
| Properties, property matching UI, Site visits, Reports, Integrations, AI Assistant chat | ❌ Not built (sidebar shows a "Soon" page). Tables exist; matching logic exists and is unit-tested but has no UI |
| Email / WhatsApp sending, templates, delivery status | ❌ Not built. Consent gate (`canSendMessage`) is implemented and tested for when it is |
| Settings pages for lead stages/sources, notification preferences, data export/deletion, retention | ❌ Not built. Only business profile, assignment, thresholds, webhook key, audit log |
| Platform-admin console | ❌ Not built (`is_platform_admin` flag + policies exist) |
| Playwright end-to-end tests | ❌ Not written (needs a running Supabase) |
| Google Calendar | ❌ Not started |

## Known limitations

- **Never run against a live Supabase project by the author.** Types, lint, build, SQL (on PGlite) and unit tests pass; PostgREST behaviour (embedded selects, `.or()` filters) is checked by reading, not execution. Expect small fixes on first run.
- Rate limiting is in-memory per server instance. On Vercel add a shared limiter or WAF rule for `/api/webhooks/leads`.
- Invitations do not send email; the invitee must register with the invited address.
- Dashboard "site visits scheduled" counts leads at that stage because the Site Visits module is not built.
- Lead search uses `ilike`; add `pg_trgm` indexes if a workspace passes tens of thousands of leads.
- Assignment loads open-lead counts in application code; fine for thousands of leads, move to SQL beyond that.
- Run-now/automation for a manager runs under RLS, so it only sees leads that manager can see (all of them for managers/owners).
- CSV import is capped at 500 rows per file.

## Docs

Full documentation (MkDocs): `docs/` — run `pip install -r requirements-docs.txt && mkdocs serve`. Published at https://shikhar-priyadarshi-vst-au4.github.io/BrokerFlowAI/ once GitHub Pages is enabled (Settings → Pages → Source: GitHub Actions).
