# Privacy and security

## Data stored
Customer name, mobile, email, alternate number, property requirements and budget, notes and activity, consent status/timestamps, assigned agent, AI suggestions (including the lead snapshot sent to the model). Staff: name, email, role. Audit log of administrative actions.

## Where data goes
| Destination | What | When |
|---|---|---|
| Supabase (Postgres/Auth) | Everything above | Always |
| AI provider (OpenAI-compatible / Gemini) | Lead requirement fields, source, status, last 10 notes (≤500 chars each), counts. **No phone number or email.** | Only if `AI_PROVIDER` is not `mock` and a key is set |
| n8n | Event name, workspace id, lead id. **No customer PII** | Only if `N8N_BASE_URL` and secret are set |
| Email / WhatsApp providers | Not implemented yet | n/a |

Notes can contain anything an agent types; tell agents not to put sensitive identifiers in notes if you enable an external AI provider.

## Controls implemented
RLS on all tables · server-side membership resolution · agents see own leads only · secrets tables unreadable by users · audit log append-only for users · HMAC webhook with replay window · hashed API key with constant-time compare · rate limit, size cap, strict schema and honeypot on the public endpoint · Zod validation everywhere · CSV formula-injection neutralised · safe error responses (internal errors never leak) · security headers · service role confined to listed call sites · AI output schema-validated, labelled, stored apart from confirmed data, human-in-the-loop for outbound messages · consent gate default-deny.

## Not yet implemented
CSRF tokens (mitigated by SameSite cookies and JSON-only mutations, but verify for your deployment) · data export/deletion workflows and retention policies · email/WhatsApp opt-out handling UI · encryption of integration credentials (table exists, unused) · MFA (enable in Supabase) · persistent rate limiting.

## Operating advice
Rotate the service-role key if ever exposed. Keep `SUPABASE_SERVICE_ROLE_KEY`, `N8N_WEBHOOK_SECRET`, AI keys server-side only (none use `NEXT_PUBLIC_`). Enable email confirmation in production. Indian users: consent under the DPDP Act 2023 and WhatsApp Business policy apply to outreach; this software records consent but does not give legal advice.
