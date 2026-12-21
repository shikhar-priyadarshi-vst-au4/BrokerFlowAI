# Overview and ER diagram

```
Browser ──▶ Next.js (RSC pages + route handlers) ──▶ Supabase Postgres (RLS)
                │                                        ▲
                ├─ requirePageContext / requireApiContext │ user-scoped client (anon key + user JWT)
                ├─ services/*  (business logic)           │
                ├─ domain/*    (pure, unit-tested)        │
                ├─ ai/*        (provider adapters + rules fallback)
                └─ service-role client ONLY for: public lead webhook, signed automation webhook,
                   workspace secret writes (after owner check), scripts/seed.ts
n8n (optional) ──HMAC-signed POST──▶ /api/automations/webhook ; BrokerFlow ──signed events──▶ n8n
```

## Layers

| Layer | Path | Rule |
|---|---|---|
| Pages / components | `src/app`, `src/components` | Server components fetch; client components only for interaction. No business rules. |
| API | `src/app/api/**` | Thin: authenticate → validate (Zod) → call service → `{data}` / `{error:{code,message,details}}`. |
| Services | `src/lib/services` | Orchestrate DB access. Take a `Ctx` (identity, role, workspace) resolved on the server. |
| Domain | `src/lib/domain` | Pure functions: phone/email normalisation, duplicates, assignment, scoring, permissions, consent, matching, CSV, automation eligibility. |
| AI | `src/lib/ai` | `AiProvider` interface; `MockProvider`, OpenAI-compatible, Gemini. `AiService` validates output with Zod and falls back to rules. |
| Database | `supabase/migrations` | Schema, RLS, RPCs. |

## Tenancy and authorisation

* The workspace is **derived from the caller's membership row on the server**; no endpoint trusts a workspace id from the browser. Queries also filter `workspace_id` explicitly (defence in depth).
* RLS: `is_workspace_member / workspace_role / is_manager_or_owner` (SECURITY DEFINER helpers avoid recursion). Managers/owners see all leads; agents only leads assigned to them; child tables (notes, activities, tasks, insights…) inherit visibility through an `EXISTS` on `leads`.
* Agents cannot hand a lead to someone else even by calling the API directly (`WITH CHECK` on `leads`).
* `workspace_secrets` and `integration_secrets` have RLS enabled and **no policies**: only the service role can touch them.
* Role matrix lives in `domain/permissions.ts` and mirrors RLS.

## Key flows

* **Create lead**: validate → normalise phone/email → duplicate query → (409 with matches unless user confirms) → assignment engine → insert → activity + assignment rows + notification → optional signed event to n8n (`after()`).
* **Public enquiry**: rate limit → body cap → key check (SHA-256, constant time) → strict schema + honeypot → same core, but a duplicate becomes a *repeat-enquiry activity* on the existing lead and returns a generic 202.
* **Lead not contacted**: select open, never-contacted leads older than threshold → skip those with an open `lead_not_contacted:<id>` task (unique partial index guarantees one) → create task, flag lead, notify agent (dedupe key), escalate to managers after 2× threshold.
* **Follow-up due**: open tasks with `due_at <= now` and `due_notified_at is null` → notify once (dedupe key) → stamp.
* **AI**: build `LeadContext` (only fields from the DB) → provider → Zod-validate → store in `ai_insights` (input snapshot, provider, model, source) → a human applies or dismisses.

## Entity relationship diagram

```mermaid
erDiagram
  workspaces ||--o{ workspace_members : has
  user_profiles ||--o{ workspace_members : "is member"
  workspaces ||--o{ workspace_invitations : issues
  workspaces ||--|| workspace_secrets : "hashed intake key"
  workspaces ||--o{ lead_sources : defines
  workspaces ||--o{ leads : owns
  lead_sources ||--o{ leads : "came from"
  user_profiles ||--o{ leads : "assigned to"
  leads ||--o{ lead_activities : timeline
  leads ||--o{ lead_notes : has
  leads ||--o{ lead_assignments : "assignment history"
  leads ||--o{ follow_up_tasks : has
  leads ||--o{ site_visits : has
  leads ||--o{ communication_messages : has
  leads ||--o{ communication_consents : "consent log"
  leads ||--o{ ai_insights : "AI suggestions"
  leads }o--o{ lead_tags : "via lead_tag_assignments"
  leads }o--o{ properties : "via lead_properties"
  properties ||--o{ site_visits : "visited at"
  workspaces ||--o{ automation_workflows : configures
  automation_workflows ||--o{ automation_runs : "by key"
  automation_events ||--o{ automation_runs : triggers
  workspaces ||--o{ integration_connections : has
  integration_connections ||--|| integration_secrets : "credentials"
  workspaces ||--o{ notifications : sends
  workspaces ||--o{ audit_logs : records
```

* Money is `numeric(14,2)`; all timestamps are `timestamptz` (UTC) and are formatted in the workspace time zone at display time.
* `leads.phone_normalized` (E.164, default +91) and `email_normalized` back duplicate detection; they are not unique constraints because a user may knowingly create a duplicate.
* Leads are archived (`archived_at`) rather than deleted; merges set `merged_into_id`.

## Decisions

* **Single workspace per user (MVP):** simplifies context resolution; schema supports many.
* **No ORM / generated types:** hand-written row types + Zod at boundaries; PostgREST via supabase-js. Generate Supabase types later if desired.
* **SQL for dashboard** so numbers are computed once, under RLS, in one round trip.
* **UI primitives are shadcn-style** (hand-written, Tailwind) rather than generated by the shadcn CLI; swap in the CLI components freely.
* **Service-role use is minimal and listed** in `lib/supabase/admin.ts`.
