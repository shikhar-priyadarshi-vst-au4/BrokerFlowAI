# Domain logic

`src/lib/domain/*` is pure TypeScript with no database or network access, which makes it fast to unit-test and safe to reuse.

| Module | Responsibility |
|---|---|
| `constants.ts` | Enumerations (statuses, roles, strategies...) and `CLOSED_STATUSES` (`won`, `lost`) |
| `phone.ts` | `normalizePhone(raw, "91")` returns an E.164-style string (`+91...`), handling `+91`, `0091`, a leading `0` and 10-digit numbers, and returns `null` for numbers that cannot be valid (Indian mobiles must start with 6 to 9); `normalizeEmail` lower-cases and trims |
| `duplicates.ts` | `findDuplicates` compares mobile, alternate mobile and email against existing normalised keys and returns the match reason |
| `assignment.ts` | `chooseAgent(strategy, lead, agents)` |
| `scoring.ts` | `scoreLead(input, weights, thresholds)` |
| `consent.ts` | `canSendMessage` |
| `permissions.ts` | `can(role, action)` matrix |
| `automation.ts` | Eligibility, stable task keys, task classification |
| `matching.ts` | `matchProperties(lead, properties)`: scored property suggestions (no UI yet) |
| `csv.ts` | RFC-style CSV parsing, safe CSV writing, import column mapping |

## Assignment strategies

Unavailable agents are **never** chosen automatically.

| Strategy | Behaviour |
|---|---|
| `manual` | Leaves the lead unassigned |
| `round_robin` | Least recently assigned available agent |
| `location` | Available agents covering the lead's preferred location, fewest open leads first; falls back to round-robin |
| `property_type` | Same, by property type |
| `availability` | Available agent with the fewest open leads |

Every decision returns `{ agentId, strategyUsed, reason }`, which is stored in `lead_assignments` so assignments are explainable.

## Lead scoring

A transparent, rule-based score from 0 to 100. Default weights add to 100 and are code constants (`DEFAULT_WEIGHTS`); there is no settings UI yet.

| Factor | Weight | Based on |
|---|---|---|
| Stated intent | 25 | Location, property type, BHK, site visit present (fraction of 4) |
| Timeline | 25 | immediate 100%, within 1 month 90%, 3 months 65%, 6 months 35%, later 10%, unknown 0% |
| Budget clarity | 20 | Tight range 100%, wide range 75%, one bound 50%, none 0% |
| Engagement | 20 | Interaction count (cap 5) and recency of last activity |
| Follow-up hygiene | 10 | Overdue 0%, scheduled 100%, none 40% |

Temperature: **hot** at 70 or more, **warm** at 40 or more, otherwise **cold**. The result includes each factor's evidence string and a `missingInformation` list, so the UI can say *why*.

## Consent gate

`canSendMessage` is **default-deny**. A message is allowed only if the channel is enabled for the workspace, the lead has not opted out, consent for that channel is `granted`, and, when the workspace requires review (`outbound_requires_review`), a person has approved the message. Each refusal returns a human-readable reason. It is implemented and tested for when sending is built.

## Permission matrix

| Action | owner | manager | agent |
|---|:-:|:-:|:-:|
| Create lead | ✅ | ✅ | ✅ |
| View all leads | ✅ | ✅ | ❌ (own only) |
| Assign / bulk assign / merge | ✅ | ✅ | ❌ |
| Import / export CSV | ✅ | ✅ | ❌ |
| Delete (archive) lead | ✅ | ❌ | ❌ |
| View team tasks, audit log | ✅ | ✅ | ❌ |
| Manage automations, run now | ✅ | ✅ | ❌ |
| Invite and manage team, workspace settings | ✅ | ❌ | ❌ |
