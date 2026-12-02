# Task 3 follow-up: switch the Ask AI provider from Gemini to Groq (design)

Status: approved (user picked option A, model `openai/gpt-oss-120b`) · Size: small change

## Intent

On 2026-12-02 Gemini was unreliable for us:
- `gemini-2.5-flash` returns 404 for new keys.
- `gemini-3.5-flash` often returned 503 "high demand" or hung past 20 s.

So most asks got the facts fallback instead of an AI answer.

Groq, measured the same day on the same grounded Allen prompt (two calls per model):

| Model | Time | Result |
|---|---|---|
| `openai/gpt-oss-120b` | 0.6–0.9 s | `finish_reason: stop`, about 53 completion tokens of which 25 reasoning |
| `openai/gpt-oss-20b` | about 0.8–1.1 s | correct, grounded |
| `qwen/qwen3.8-27b` | about 0.4–0.6 s | correct, grounded |

All three answered "Not verified / not available" for the hostel fee, and nothing else on the key looked suitable (`allam-2-7b` and voice models). The brief's `.env.example` already named Groq as an allowed provider.

## Approaches (user picked A)

- **A. Replace Gemini with Groq (chosen):**
  - one provider and one key;
  - the smallest diff, which swaps one fetch block;
  - everything else (validation, cache, budget, number check, `finish_reason` check, fallback) is unchanged.
- **B. Groq first, Gemini as a backup before the facts:** more resilient, but two keys, two request formats and more code to defend, for a backup that was itself unreliable.
- **C. Keep Gemini, raise the timeout:** doesn't fix the 503s; students wait longer for the same fallback.

## Model

`openai/gpt-oss-120b`, with `reasoning_effort: "low"` and `include_reasoning: false`. User's pick: it is larger than 20b and, to our knowledge, a production model on Groq (Qwen models there have tended to be preview).

Its hidden reasoning used about 25 tokens, inside `max_completion_tokens: 300`. The `finish_reason` check still turns any truncation into the fallback.

## Design (what changes)

- **`src/app/api/ask-institute/route.ts`:** the Gemini call becomes
  - `POST https://api.groq.com/openai/v1/chat/completions`
  - headers `Authorization: Bearer <GROQ_API_KEY>` and `Content-Type: application/json`, with a 10 s timeout as before
  - body:
    - `model: "openai/gpt-oss-120b"`
    - `messages: [{ role: "system", content: RULES + "\n\nFACTS:\n" + facts }, { role: "user", content: question }]`
    - `temperature: 0`, `max_completion_tokens: 300`, `reasoning_effort: "low"`, `include_reasoning: false`
  - Failure = a non-OK status or `choices[0].finish_reason !== "stop"`. The answer is `choices[0].message.content`, and empty means failure.
  - Everything else in the route is unchanged.
- **Env:** `GROQ_API_KEY` (server-only) replaces `GEMINI_API_KEY` in the route and `.env.example`. On Vercel the user adds `GROQ_API_KEY` and removes `GEMINI_API_KEY`.
- **DECISIONS.md (Task 3 sections):**
  - record the switch with today's evidence;
  - keep the Gemini history short (why it was dropped);
  - replace Gemini-specific mechanics (`x-goog-api-key`, `thinkingBudget`, Gemini 3 temperature note) with the Groq equivalents;
  - in the infra write-up, the provider-side cap becomes "the LLM provider's own limits": Groq's per-model rate limits and, on a paid plan, a spend limit; for a Gemini key, Google Cloud per-API quota caps. Name nothing that isn't a real setting.
- **CLAUDE.md:** progress notes updated.

## Non-goals

No other behaviour change, no new dependencies, no SDK. The OpenAI-compatible endpoint is called with plain `fetch`.

## Verification

- Self-check and `tsc` pass; the build passes, with pages still `●`.
- **Local, with the real Groq key and Upstash:**
  - Allen "What is the hostel fee?" → an AI answer (not the fallback) containing `Not verified / not available`;
  - the same question again → cached (the daily budget counter is unchanged);
  - a Kota compare works;
  - the server log has no `ask-institute:` lines;
  - `.next/static` doesn't contain the key or `GROQ`.
- **Live**, after the user swaps the Vercel env and the push deploys: one real AI answer, plus the earlier 403/429/crawler checks.
