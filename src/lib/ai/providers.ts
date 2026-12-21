import type { AiProvider, ProviderRequest } from "./types";
import { ruleActions, ruleClassification, ruleDraft, ruleSummary } from "./heuristics";

/** Deterministic local provider so the app is fully usable without credentials. */
export class MockProvider implements AiProvider {
  readonly name = "mock";
  readonly model = "rules-v1";
  async generate({ task }: ProviderRequest): Promise<string> {
    switch (task.kind) {
      case "classification":
        return JSON.stringify(ruleClassification(task.lead));
      case "summary":
        return JSON.stringify({ summary: ruleSummary(task.lead) });
      case "next_action":
        return JSON.stringify({ actions: ruleActions(task.lead) });
      case "draft_message":
        return JSON.stringify(ruleDraft(task.lead, task.purpose, task.channel, task.agentName, task.businessName));
    }
  }
}

async function postJson(url: string, init: { headers: Record<string, string>; body: unknown }): Promise<unknown> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...init.headers },
    body: JSON.stringify(init.body),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`AI provider responded ${res.status}`);
  return res.json();
}

/** Any OpenAI-compatible chat-completions endpoint. */
export class OpenAiCompatibleProvider implements AiProvider {
  readonly name = "openai";
  constructor(
    private readonly apiKey: string,
    readonly model: string,
    private readonly baseUrl: string,
  ) {}
  async generate({ system, user }: ProviderRequest): Promise<string> {
    const json = (await postJson(`${this.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      headers: { authorization: `Bearer ${this.apiKey}` },
      body: {
        model: this.model,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      },
    })) as { choices?: { message?: { content?: string } }[] };
    const content = json.choices?.[0]?.message?.content;
    if (!content) throw new Error("Empty response from AI provider");
    return content;
  }
}

export class GeminiProvider implements AiProvider {
  readonly name = "gemini";
  constructor(
    private readonly apiKey: string,
    readonly model: string,
  ) {}
  async generate({ system, user }: ProviderRequest): Promise<string> {
    const json = (await postJson(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`,
      {
        headers: { "x-goog-api-key": this.apiKey },
        body: {
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
        },
      },
    )) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error("Empty response from AI provider");
    return text;
  }
}

export function createProvider(name: string, env: Record<string, string | undefined> = process.env): AiProvider {
  if (name === "openai" && env.OPENAI_API_KEY) {
    return new OpenAiCompatibleProvider(env.OPENAI_API_KEY, env.OPENAI_MODEL ?? "gpt-4o-mini", env.OPENAI_BASE_URL ?? "https://api.openai.com/v1");
  }
  if (name === "gemini" && env.GEMINI_API_KEY) {
    return new GeminiProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL ?? "gemini-1.5-flash");
  }
  return new MockProvider();
}
