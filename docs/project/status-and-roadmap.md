# Status and roadmap

## Verification performed

| Check | Result |
|---|---|
| TypeScript strict (`npm run typecheck`) | Pass |
| ESLint | Pass |
| `next build` | Pass |
| Vitest: 75 tests (13 DB/RLS on PGlite, plus unit tests) | Pass |
| Live Supabase run | **Not performed** |
| Live OpenAI / Gemini calls | **Not performed** |

## Implemented

Auth, workspaces, roles, invitations, RLS · leads (CRUD, filters, assignment, notes, timeline, duplicates and merge, CSV import/export) · follow-ups and notifications · dashboard · AI classify/summarise/next-action/draft · explainable lead scoring · automation (not-contacted, follow-up-due, new-lead inline) with n8n signed webhook and two workflow exports · public lead webhook · audit log.

## Not built

| Item | Notes |
|---|---|
| Properties UI, property matching UI | Tables and tested matching logic exist |
| Site Visits module | Table exists. Dashboard counts leads at that stage as a proxy |
| Reports, Integrations, AI Assistant chat | Placeholder pages |
| Email / WhatsApp sending, templates, delivery status | Consent gate is implemented and tested |
| Automation workflows 4 to 6 | Site-visit reminder, post-visit follow-up, daily summary |
| Settings for lead stages, sources, notification preferences; scoring weights UI | Constants in code |
| Data export / deletion, retention | |
| Platform-admin console | Flag and policies exist |
| Playwright end-to-end tests | Needs a running Supabase |
| Google Calendar | Not started |

## Known limitations

- In-memory rate limiter is per server instance. Add a shared limiter or WAF rule for `/api/webhooks/leads` on serverless hosts.
- Invitations do not send email; invitees must register with the invited address.
- Lead search uses `ilike`; add `pg_trgm` indexes beyond tens of thousands of leads per workspace.
- Assignment counts open leads in application code; move to SQL at larger scale.
- CSV import is capped at 500 rows per file.
- Integration credentials table exists but encryption and use are not implemented.

## Suggested next steps

1. Connect a real Supabase project, run the migrations and fix any first-run PostgREST issues.
2. Add Playwright journeys in CI using `supabase start`.
3. Build Properties and Site Visits, then wire reminders and reports.
4. Add an email provider for invitations and outbound messages behind the consent gate.
5. Add shared rate limiting and MFA before taking real customer data.
