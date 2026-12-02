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
src/app/api/ask-institute       POST {slug, question} → Gemini answer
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

- [ ] Task 1: design approved (`docs/superpowers/specs/2026-12-02-task1-staging-fixes-design.md`), plan approved (`docs/superpowers/plans/2026-12-02-task1-staging-fixes.md`). Thin rule = option A (thin pages live but `noindex, follow`, out of sitemap, no AI). Execution pending on branch `task1-staging-fixes`; SDD ledger at `.superpowers/sdd/2026-12-02-task1-staging-fixes/progress.md`.
- [ ] Task 2
- [ ] Task 3
- [ ] Task 4
