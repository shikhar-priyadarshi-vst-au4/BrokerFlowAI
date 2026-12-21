# API

All responses: success `{ "data": ... }`, failure `{ "error": { "code", "message", "details?" } }`. Auth is the Supabase session cookie unless stated.
Statuses: 400 validation, 401 unauthenticated, 403 forbidden, 404 not found, 409 conflict/duplicate, 413 too large, 429 rate limited.

| Method & path | Purpose | Who |
|---|---|---|
| POST `/api/workspaces` | Create workspace (RPC) | any signed-in user without a workspace |
| GET/PATCH `/api/workspaces/current` | Read / update settings | member / owner |
| GET/POST/DELETE `/api/workspaces/invitations` | List / invite / revoke (`?id=`) | manager+ / owner |
| GET/PATCH `/api/workspaces/members` | List / update role, availability, coverage | member / owner |
| POST `/api/workspaces/intake-key` | New website-form API key (shown once) | owner |
| GET `/api/leads` | List. Query: `q,status,temperature,source,agent(uuid\|none),location,from,to,sort,dir,page,pageSize` | member (agents: own leads) |
| POST `/api/leads` | Create. 409 `DUPLICATE_LEAD` with `details.matches`; resend with `allow_duplicate:true` | member |
| GET/PATCH/DELETE `/api/leads/{id}` | Detail / update / archive | member / member / owner |
| POST `/api/leads/{id}/assign` | `{agent_id\|null, reason?}` | manager+ |
| POST `/api/leads/bulk-assign` | `{lead_ids[], agent_id}` | manager+ |
| POST `/api/leads/{id}/notes` | `{body}` | member |
| POST `/api/leads/{id}/activities` | Log call/whatsapp/email/meeting | member |
| POST `/api/leads/{id}/merge` | `{secondary_id}` merges into `{id}` | manager+ |
| POST `/api/leads/import` | CSV (multipart `file` or raw text/csv), ≤500 rows, ≤2 MB | manager+ |
| GET `/api/leads/export` | CSV, same filters as list, formula-injection safe | manager+ |
| GET/POST `/api/tasks` | `?view=mine\|today\|upcoming\|overdue\|completed\|team` / create | member |
| PATCH `/api/tasks/{id}` · POST `/api/tasks/{id}/complete` | update / complete | assignee or manager+ |
| POST `/api/ai/classify-lead` · `summarise-lead` · `recommend-action` | `{lead_id}` → stored suggestion | member with lead access |
| POST `/api/ai/draft-message` | `{lead_id, purpose, channel}`. Draft only; nothing is sent | member |
| PATCH `/api/ai/insights/{id}` | `{action: apply\|dismiss}` (apply on a classification sets lead temperature) | member |
| GET `/api/automations` · `/api/automations/runs` | list | member |
| POST `/api/automations/{id}/toggle` · `/run` | enable/disable; run now (scheduled workflows) | manager+ |
| POST `/api/automations/webhook` | `{workflow, workspace_id?}` signed trigger | **HMAC only** |
| GET/POST `/api/notifications` | list + unread count / `{all:true}` or `{ids[]}` | self |
| POST `/api/webhooks/leads` | Website enquiry | **API key only** |

## Signed webhook (n8n → BrokerFlow)

Headers `x-brokerflow-timestamp` (unix seconds) and `x-brokerflow-signature` = hex `HMAC_SHA256(N8N_WEBHOOK_SECRET, "<timestamp>.<raw body>")`. Requests more than 5 minutes old are rejected.

## Public enquiry

Headers `x-workspace-id`, `x-api-key`. Body (unknown fields rejected): `name*, mobile*, email, message, property_type, transaction_type, preferred_location, budget_min, budget_max, bedrooms, campaign_name, whatsapp_consent, email_consent` and honeypot `website` (must be empty). Returns `202 {"data":{"received":true}}`. Consent flags must reflect an actual opt-in on your form.

Not implemented from the original route list: `/api/properties*`, `/api/site-visits*`, `/api/ai/assistant`, `/api/integrations*`.
