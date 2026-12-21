# Deployment

1. **Supabase**: create a project; run the three migrations; Auth → enable email confirmation, set Site URL / redirect URLs to your Vercel domain; consider MFA and a custom SMTP.
2. **Vercel**: import the repo; set env vars from `.env.example` (`SUPABASE_SERVICE_ROLE_KEY`, `N8N_WEBHOOK_SECRET`, AI keys as *server* variables; `NEXT_PUBLIC_*` for the URL and anon key; `NEXT_PUBLIC_APP_URL` = your domain).
3. **Seed** (optional, staging only): run `npm run seed` from a trusted machine with the staging keys. Do not seed production.
4. **n8n** (optional): import `n8n/*.json`, set `BROKERFLOW_URL` and `BROKERFLOW_WEBHOOK_SECRET`, activate. n8n needs no database credentials.
5. **Public form abuse**: add a shared rate limit/WAF rule on `/api/webhooks/leads` (the built-in limiter is per instance).
6. **Backups/retention**: enable Supabase PITR; define retention before storing real customer data.
