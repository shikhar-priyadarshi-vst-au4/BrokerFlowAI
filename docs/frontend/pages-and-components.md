# Pages and components

The UI uses the Next.js App Router. **Server components** fetch data through services; **client components** are used only for interaction (forms, filters, charts). Business rules never live in components.

## Route map

| Route | File | Purpose |
|---|---|---|
| `/login`, `/register` | `(auth)/` | Email and password auth (Supabase) |
| `/onboarding` | `(auth)/onboarding` | Create workspace (calls `create_workspace`) |
| `/overview` | `(app)/overview` | KPI cards, funnel, leads over time, sources, agent table, follow-ups due. Filters: period, agent, source |
| `/leads` | `(app)/leads` | Searchable, filterable, sortable, paginated table with bulk assign, import and export |
| `/leads/new` | | Create form with duplicate warning |
| `/leads/import` | | CSV upload, preview and result |
| `/leads/[id]` | | Detail: requirement, timeline, notes, follow-ups, consent, assignment history, AI panel, merge |
| `/leads/[id]/edit` | | Edit form |
| `/follow-ups` | `(app)/follow-ups` | Tabs: mine, today, upcoming, overdue, completed (and team for managers) |
| `/team` | `(app)/team` | Members, roles, availability, coverage areas, invitations (owner) |
| `/automation` | `(app)/automation` | Workflow cards, enable/disable, Run now, run history |
| `/settings` | `(app)/settings` | Business profile, assignment strategy, uncontacted threshold, website-form key, audit log |
| `/properties`, `/site-visits`, `/ai-assistant`, `/reports`, `/integrations` | | "Coming soon" placeholders (tagged **Soon** in the sidebar) |

`src/middleware.ts` refreshes the Supabase session and redirects unauthenticated users to `/login`.

## Component library

| Folder | Components | Notes |
|---|---|---|
| `ui/primitives.tsx` | Button, Input, Select, Textarea, Card, Badge, Dialog, Tabs, PageHeader, EmptyState... | Hand-written, shadcn-style, Tailwind-based, keyboard accessible |
| `shell/` | `app-shell`, `app-sidebar`, `notification-bell`, `user-menu` | Responsive navigation, unread count, sign-out |
| `dashboard/` | `metric-card`, `charts` (`HorizontalBars`, `LeadsOverTime`), `filters` | Recharts. Thin bars with rounded ends, tooltips, and a "View as table" toggle for accessibility |
| `leads/` | `lead-form`, `lead-filters`, `leads-table`, `lead-actions`, `csv-import` | react-hook-form with Zod resolver |
| `tasks/` | `task-list`, `task-form` | Complete, reschedule, create |
| `team/` | `team-controls` | Invite, role, availability |
| `automation/` | `workflow-controls` | Toggle and run now |
| `settings/` | `settings-forms` | Profile, assignment, key regeneration (shown once) |
| `ai/` | `insight-panel` | Generate, apply, dismiss; shows provider, source and confidence |
| `common/` | `badges`, `auth-forms`, `onboarding-form`, `planned` | Status, temperature and priority badges; placeholder page |

## Conventions

- Forms validate on the client with the same Zod schemas the API uses.
- All dates render in the **workspace time zone**.
- Empty, loading (`loading.tsx`) and error (`error.tsx`) states exist for the app shell.
- Tailwind `brand` colour tokens are defined in `tailwind.config.ts`.
