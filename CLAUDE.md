# CLAUDE.md

AcademyFind intern take-home: a Next.js directory of coaching institutes (JEE/NEET/UPSC) by city.
The brief is in `README.md`. Decisions and the audit write-up go in `DECISIONS.md`.

## Working rules (from the user)

- The user is **100% responsible for every line** and will defend it live. Write only what a task needs. No speculative code, no new dependencies without asking.
- **Never overrule:** do not touch anything that already works and that the task does not ask to change.
- Document every change in `DECISIONS.md`: what changed, why, the thought process behind it, and why this option over the alternatives.
- Do one task at a time and verify it (build plus `curl` of the raw HTML) before starting the next one.
- Workflow for each task: brainstorming skill → design doc → writing-plans skill → subagent-driven development. Each task gets a **new chat**. Update this file (Progress + anything learned) as soon as a task is done, so the next chat starts with full context.
- Time budget: about 5 hours in total.

## Stack and commands

- Next.js **16.4.6** (App Router), React 19, TypeScript strict, Tailwind v4. Node 24.
- `npm run dev` / `npm run build` / `npm run start`. `npm run lint` won't work because eslint is not installed.
- Env: `.env.local` (copied from `.env.example`). Use `NEXT_PUBLIC_SITE_URL` for absolute URLs.
- Next 16 docs ship in `node_modules/next/dist/docs/`. Read those, not memory. Key differences from older versions:
  - `params` is a `Promise` and must be awaited.
  - `middleware.ts` is deprecated and renamed to **`proxy.ts`**. It exports `proxy()` and lives in `src/`.

## Layout

```
src/data/institutes.json        static dataset (12 rows here, ~15k in prod)
src/lib/institutes.ts           Institute type + lookup helpers (by slug, by city/exam, combos)
src/app/layout.tsx              root layout + site-wide metadata
src/app/page.tsx                home: links to every city/exam hub
src/app/coaching/[city]/[exam]  city+exam hub page
src/app/institute/[slug]        institute detail page
src/app/robots.ts, sitemap.ts   crawler files (Next metadata routes)
src/app/api/institutes          GET ?city&exam → institutes JSON
src/app/api/ask-institute       POST {slugs, question} → Groq answer
src/components/InstituteAiSummary.tsx  client "Ask AI" box on the detail page
```

## Data model

`Institute` fields: `annualFeeInr`, `batchSize`, `rating`, `hostelAvailable`, `scholarshipAvailable`, `foundedYear` and `description` can all be `null`. `highlights` and `faqs` can be empty. `reviewCount` is 0 when there are no reviews.
- **Thin** institute: only a name and address (~70% in prod). **Rich**: has fees, reviews, a description and so on.
- City/exam combos in the data: kota/jee (3 rich, 2 thin), delhi/neet (2 rich, 2 thin), delhi/upsc (1 rich, 1 thin), patna/jee (1 thin only).

## Tasks (see README for full text)

1. Audit and fix the broken staging repo (SSR, indexing, robots/sitemap, cost). Implement a thin-vs-rich page rule in code, explain it in DECISIONS.md, and deploy to Vercel.
2. Live GEO audit of academyfind.com: real ChatGPT/Claude/Gemini prompts with screenshots, robots/sitemap/JSON-LD checks, and the top 5 fixes. This is mostly manual work by the user.
3. Make `/api/ask-institute` answer only from the institute's data ("Not verified / not available" when a field is missing), with server-only keys, validation, caching and a fallback. Add anti-bot protection (rate limiting, AI budget breaker, lock down `/api/institutes`) that **never blocks Googlebot/GPTBot/ClaudeBot/Google-Extended on `/coaching/*` and `/institute/*`**. Add an infra-level DDoS write-up.
4. Loom video. Done manually by the user.

## Progress

- [x] Task 1: done and live at **https://academyfind-intern-assignment.vercel.app** (Vercel, auto-deploys on push to `main`). Spec `docs/superpowers/specs/2026-12-02-task1-staging-fixes-design.md`, plan `docs/superpowers/plans/2026-12-02-task1-staging-fixes.md`. Thin rule = option A (thin pages live but `noindex, follow`, out of sitemap, no JSON-LD, no AI). All plan checks pass on the live site. Code is in the user's own private repo `https://github.com/ARSOULGOD/academyfind-intern-assignment` (git remote `personal`; `origin` is the company repo, never push there). Vercel env: `NEXT_PUBLIC_SITE_URL=https://academyfind-intern-assignment.vercel.app` (no trailing `.` or `/`; a stray `.` once leaked into every canonical). Ask box confirmed by the user in a real browser: it shows the demo-mode message.
  - For Task 3: `/api/ask-institute` returns `keyPrefix` (first 8 chars of the key) on errors and accepts `NEXT_PUBLIC_GEMINI_API_KEY`. `/api/institutes` is open. `InstituteAiSummary.handleAsk` has no `catch`, so it must handle 429s, non-JSON bodies and a rejected fetch. If per-bot robots groups are added, each group needs its own `Disallow: /api/`, because a bot matching its own group ignores `*`.
- Learned: `next dev` rewrites `next-env.d.ts` and generates an untracked `AGENTS.md`; don't commit either.
- [ ] Task 2
- [x] Task 3: done and live (merged to `main`, pushed to `personal`). Spec `docs/superpowers/specs/2026-12-02-task3-grounded-ai-bot-defense-design.md`, plan `docs/superpowers/plans/2026-12-02-task3-grounded-ai-bot-defense.md`, write-up in DECISIONS.md (Task 3 sections). `src/proxy.ts` (only `/api/:path*`: same-origin check + Upstash per-IP limits), `src/lib/upstash.ts`, `src/lib/ask.ts` (facts, fallback, number check), rewritten ask route, locked-down `/api/institutes`, Ask box with compare mode on city pages.
  - Vercel env: `GROQ_API_KEY` (replaces `GEMINI_API_KEY`, which can be removed) plus the Upstash integration's `KV_REST_API_URL` / `KV_REST_API_TOKEN` (confirmed names). The same values are in the git-ignored `.env.local`, so local runs share the live Upstash cache and AI budget (`ai:h:*`, `ai:d:*`, `ask:v1:*`).
  - Model is Groq `openai/gpt-oss-120b` (`reasoning_effort: "low"`, `include_reasoning: false`), switched from Gemini on 2026-12-02: `gemini-2.5-flash` was retired for new keys (404) and `gemini-3.5-flash` often answered 503 or hung. gpt-oss-120b answered in under 1 s. Groq live checks after the switch are still pending.
  - Self-check: `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test scripts/ask.test.mjs`. For no-key local checks, start with `GROQ_API_KEY= KV_REST_API_URL= KV_REST_API_TOKEN= npx next start -p 3100` (Next never overrides a preset env var, even an empty one). Every API curl needs `-H 'Sec-Fetch-Site: same-origin'`.
  - Live-verified: 403s, 429 at the 6th ask a minute (spoofed `X-Forwarded-For` doesn't bypass it on Vercel), encoded paths also 429, crawler UAs 200 on pages, cached AI answer served live (these live checks ran before the Groq switch). Groq verified locally (real answers, cache, compare). Vercel needs `GROQ_API_KEY` set, or the live site serves only the facts fallback. Still to do by the user: browser check of both Ask boxes (detail page + Kota compare, same institute picked twice, 429 message), then update the "Browser checks" line in DECISIONS.md.
  - The Gemini key and Upstash token were pasted in chat on 2026-12-02: rotate both after grading, and rotate the Groq key too if it is ever pasted in chat.
- [ ] Task 4
