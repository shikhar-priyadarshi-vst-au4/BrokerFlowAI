# BrokerFlow AI

BrokerFlow AI is a multi-tenant lead management and follow-up automation platform for real-estate brokers (built with Gurugram and Faridabad brokerages in mind). It captures enquiries from many sources, assigns them to agents, tracks follow-ups, scores and summarises leads with AI, and runs automations so no enquiry goes cold.

!!! warning "Honest status"
    This is a **Phase 1 MVP**. Types, lint, production build, the SQL migrations (on an in-process Postgres) and 75 automated tests pass. It has **not been run against a live Supabase project**, and the OpenAI/Gemini adapters have **never been called live**. See [Status and roadmap](project/status-and-roadmap.md) for exactly what is and isn't built.

![BrokerFlow AI Overview dashboard](assets/dashboard.png)
*The Overview dashboard, rendered from the real components with fictional sample data.*

## What it does today

| Area | Capability |
|---|---|
| Tenancy | Workspaces, owner / manager / agent roles, invitations, Postgres row-level security |
| Leads | Create, list with filters, detail with timeline, notes, assignment, duplicate detection and merge, CSV import and export |
| Follow-ups | Tasks with due dates, overdue detection, in-app notifications |
| Dashboard | KPIs, funnel, leads over time, sources, agent performance, computed in one SQL function |
| AI | Classify, summarise, recommend next action, draft messages. Mock, OpenAI-compatible and Gemini providers, with rule-based fallback |
| Automation | "Lead not contacted" and "Follow-up due" workflows, signed n8n webhook, two n8n workflow exports |
| Intake | Public website-form endpoint with API key, rate limit and honeypot |

## Tech stack

Next.js 15 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 3 · Supabase (Postgres, Auth, RLS) · Zod · react-hook-form · Recharts · Vitest + PGlite · n8n (optional).

## How these docs are organised

- **[Getting started](getting-started.md)**: run it locally in a few minutes.
- **Architecture**: layers, multi-tenancy and the main request flows.
- **Database**: every table and function.
- **Backend**: domain rules, services, the AI layer and automation.
- **API**: every endpoint.
- **Frontend**: pages and components.
- **Operations**: deployment, testing, privacy and security.
- **Project**: status, limitations and roadmap.
