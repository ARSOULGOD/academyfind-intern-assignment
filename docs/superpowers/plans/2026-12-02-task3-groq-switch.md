# Task 3 follow-up: Groq switch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Gemini call in `/api/ask-institute` with Groq (`openai/gpt-oss-120b`) and update the docs. Nothing else about the route changes.

**Architecture:** One fetch block swapped for Groq's OpenAI-compatible chat-completions endpoint using plain `fetch`. The env var is renamed. DECISIONS.md and CLAUDE.md are updated.

**Tech Stack:** Next.js 16.4.6, TypeScript, Groq REST API.

**Spec:** `docs/superpowers/specs/2026-12-02-task3-groq-switch-design.md`

## Global Constraints

- No new dependencies and no SDK.
- Request values exactly:
  - model `openai/gpt-oss-120b`, `temperature: 0`, `max_completion_tokens: 300`, `reasoning_effort: "low"`, `include_reasoning: false`;
  - timeout 10000 ms;
  - header `Authorization: Bearer <GROQ_API_KEY>`;
  - endpoint `https://api.groq.com/openai/v1/chat/completions`.
- Success needs a 200, `choices[0].finish_reason === "stop"`, and non-empty `choices[0].message.content` that passes `onlyKnownNumbers`. Anything else gives the facts fallback.
- `GROQ_API_KEY` is server-only; no `GEMINI` reference may remain in `src/` or `.env.example`.
- Server logs never contain the key or the prompt.
- Don't change validation, cache, budget, the number check, the fallback, the proxy or the UI.
- Work on branch `task3-groq` and don't push.
- Don't commit `tsconfig.tsbuildinfo`, `next-env.d.ts` or `AGENTS.md`.

## Review Focus

1. **Groq returns 200 with `content: null` or a missing `choices`.** This must give the fallback, not a 500 and not an empty answer.
2. **A 429 from Groq's own rate limit.** This must give the fallback, and the 429 must never be passed through to the client.
3. **The DECISIONS.md infra write-up must not name a Groq console feature that doesn't exist.** Keep it to "per-model rate limits" and "spend limit on a paid plan".

---

### Task 1: Swap provider and update docs

**Files:**
- Modify: `src/app/api/ask-institute/route.ts` (the Gemini fetch block and the key read)
- Modify: `.env.example`, `DECISIONS.md` (Task 3 sections only), `CLAUDE.md` (Task 3 progress bullet)

- [ ] **Step 1: Route.**
  - Read `process.env.GROQ_API_KEY` instead of `GEMINI_API_KEY`.
  - Replace the Gemini request and response handling with the Groq call in the Global Constraints.
  - The system message is `RULES + "\n\nFACTS:\n" + facts`, and the user message is the question only.
  - Throw inside the existing try on a non-OK status or `finish_reason !== "stop"`. The answer is `choices[0].message.content`, and empty or missing means failure.
  - Keep the `console.error` to the message only (e.g. `Groq HTTP <status>`).

- [ ] **Step 2: `.env.example`.**
  - `GEMINI_API_KEY=` becomes `GROQ_API_KEY=`, with the same server-only comment.

- [ ] **Step 3: DECISIONS.md, Task 3 sections.** Follow the spec's DECISIONS bullet.
  - Add a short provider entry: Gemini 2.5 Flash returned 404 for new keys; 3.5 Flash gave 503 "high demand" or hung past 20 s on 2026-12-02; Groq measured the same day as in the spec's table.
  - Record the three approaches, with A picked by the user, and the model choice.
  - Replace the Gemini mechanics (`x-goog-api-key`, `thinkingBudget`, the 3.5-flash-lite note, the Gemini 3 temperature note) with the Groq equivalents. Hidden reasoning (`include_reasoning: false`) at `reasoning_effort: "low"` used about 25 tokens of the 300 cap; the `finish_reason` check covers truncation.
  - Update every "Verified" or "Live-verified" claim that named Gemini. Leave any claim not yet re-verified with Groq as pending; the controller re-verifies after this task.
  - Rewrite the provider-cap part of the infra section as in the spec.
  - Leave the Gemini-capacity honest limit as history, and replace its upgrade path with the switch.

- [ ] **Step 4: CLAUDE.md.** In the Task 3 bullet, the model line becomes Groq `openai/gpt-oss-120b` (with why), the env line becomes `GROQ_API_KEY`, and the rotate note includes the Groq key.

- [ ] **Step 5: Verify.**
  - Run `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test scripts/ask.test.mjs` → pass.
  - Run `npx tsc --noEmit` → clean.
  - Run `npm run build` → success, with pages `●`.
  - Run `grep -rn "GEMINI\|gemini\|goog" src .env.example` → no output.
  - Do not start a server or call any API; the controller does the live checks.

- [ ] **Step 6: Commit** `feat(ask): switch AI provider to Groq gpt-oss-120b` (the code and both docs can be one commit or two).
