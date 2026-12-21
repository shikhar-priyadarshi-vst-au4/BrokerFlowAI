# AI layer

`src/lib/ai/*` is provider-independent. The app never depends on one vendor, and AI never acts on its own.

## Components

| File | Role |
|---|---|
| `types.ts` | `AiProvider` interface, `LeadContext`, Zod output schemas (`classificationSchema`, `summarySchema`, `actionSchema`, `draftSchema`), `DRAFT_PURPOSES` |
| `providers.ts` | `MockProvider` (deterministic, default), `OpenAiCompatibleProvider` (any OpenAI-style endpoint via `OPENAI_BASE_URL`), `GeminiProvider` |
| `heuristics.ts` | Deterministic rule-based classification, summary, next actions and drafts, built on the scoring module |
| `service.ts` | `AiService`: calls the provider, validates with Zod, and falls back to rules on any error or invalid output |

## Features

| Feature | Endpoint | Output |
|---|---|---|
| Lead classification | `POST /api/ai/classify-lead` | temperature, score, reasons, missing information |
| Lead summary | `POST /api/ai/summarise-lead` | short summary (max 1500 chars) |
| Next best action | `POST /api/ai/recommend-action` | 1 to 5 actions |
| Draft message | `POST /api/ai/draft-message` | subject and body for a chosen purpose and channel. **Never sent** |

## Safety properties

- **Validated**: model output is parsed as JSON (tolerating code fences) and checked with Zod. Anything invalid triggers the rule-based fallback.
- **Labelled**: each stored insight records `source` (`model`, `rules` or `fallback`), provider and model.
- **Auditable**: the exact input snapshot is saved in `ai_insights.input`.
- **Human in the loop**: insights are suggestions. A person must **apply** (for a classification this sets the lead's temperature) or **dismiss** them via `PATCH /api/ai/insights/{id}`.
- **No invention**: drafts and summaries use only fields in the context; the tests assert prices are not made up.
- **Minimal data**: the context contains requirement fields, source, status, counts and the last 10 notes (500 chars each). **No phone number or email** is sent to a provider.

## Switching provider

Set `AI_PROVIDER=openai` with `OPENAI_API_KEY` (optionally `OPENAI_BASE_URL` and `OPENAI_MODEL`), or `AI_PROVIDER=gemini` with `GEMINI_API_KEY`. With no key, or on any failure, behaviour falls back to rules.

!!! note
    The OpenAI and Gemini adapters have not been exercised against live APIs.
