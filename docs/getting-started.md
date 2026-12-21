# Getting started

## Prerequisites

- Node.js 20 or newer and npm
- A Supabase project (free tier is fine). You supply the keys; nothing in the repo contains credentials.

## 1. Install

```bash
git clone https://github.com/shikhar-priyadarshi-vst-au4/BrokerFlowAI.git
cd BrokerFlowAI
npm install
cp .env.example .env.local
```

## 2. Configure environment

Edit `.env.local`:

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Public anon key (safe in browser, protected by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | **Server only.** Used by the public lead webhook, the signed automation webhook, workspace secret writes and the seed script |
| `NEXT_PUBLIC_APP_URL` | yes | Base URL of the app |
| `AI_PROVIDER` | no | `mock` (default), `openai` or `gemini` |
| `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL` | no | OpenAI-compatible provider |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | no | Gemini provider |
| `N8N_BASE_URL`, `N8N_WEBHOOK_SECRET` | no | Enables signed events to and from n8n |
| `DEMO_PASSWORD` | seed only | 12+ characters; used only by `npm run seed` |

!!! danger "Never commit secrets"
    `.env*` files are git-ignored. Keep the service-role key, webhook secret and AI keys server-side; none of them use the `NEXT_PUBLIC_` prefix.

## 3. Create the database

Run the three files in `supabase/migrations/` in order, using the Supabase SQL editor or the Supabase CLI:

1. `0001_schema.sql`: tables, indexes, triggers
2. `0002_rls.sql`: helper functions and row-level-security policies
3. `0003_functions.sql`: RPCs (`create_workspace`, `accept_my_invitations`, `dashboard_stats`, `merge_leads`)

## 4. Run

```bash
npm run dev          # http://localhost:3000
```

Register an account, then complete onboarding to create your workspace. You become its **owner**.

## 5. Optional: demo data (staging only)

```bash
DEMO_PASSWORD='choose-a-long-password' npm run seed
```

Creates a demo workspace with 1 owner, 1 manager, 3 agents, 36 leads, 15 properties, tasks and automation runs. Do not seed production.

## Useful commands

| Command | What it does |
|---|---|
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint over `src`, `tests`, `scripts` |
| `npm test` | Vitest: unit tests and DB/RLS tests on PGlite |
| `npm run build` | Production build |
