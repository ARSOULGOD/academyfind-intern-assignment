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
src/lib/institutes.ts           Institute type + lookup helpers (by slug, by city/exam, combos) + isRichInstitute
src/lib/ask.ts                  facts text, facts fallback, number check (pure; self-check scripts/ask.test.mjs)
src/lib/upstash.ts              redis(commands) via Upstash REST /pipeline; null on any failure, never throws
src/proxy.ts                    /api/* only: same-origin check (403) + per-IP rate limit (429)
src/app/layout.tsx              root layout + site-wide metadata
src/app/page.tsx                home: links to every city/exam hub
src/app/coaching/[city]/[exam]  city+exam hub page
src/app/institute/[slug]        institute detail page
src/app/robots.ts, sitemap.ts   crawler files (Next metadata routes)
src/app/api/institutes          GET ?city&exam[&page] → listing fields only, 10 per page
src/app/api/ask-institute       POST {slugs (1–2), question} → grounded Groq answer or facts fallback; cache + budget
src/components/InstituteAiSummary.tsx  client "Ask AI" box: detail page (1 institute) and city-page compare (2+ rich)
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
  - If per-bot robots groups are ever added, each group needs its own `Disallow: /api/`, because a bot matching its own group ignores `*`.
- Learned: `next dev` rewrites `next-env.d.ts` and generates an untracked `AGENTS.md`; don't commit either.
- Learned (Task 3):
  - Stop a local server by the PID listening on its port (`ss -ltnp | grep :3100`). `pkill -f "next start"` also matches and kills the calling shell.
  - `tsc --noEmit` leaves an untracked `tsconfig.tsbuildinfo`; delete it, don't commit it.
  - Browser checks work through the Claude in Chrome extension once it is connected. Its screenshots land in `/tmp/claude-chrome-screenshots-*`; copy the ones worth keeping into `docs/screenshots/<task>/` and link them from DECISIONS.md. Task 2's screenshots ended up in `docs/task2_screenshots/`.
  - Polling the live ask endpoint: stay under 5 asks a minute, or our own rate limit answers 429.
- [x] Task 2: written up in DECISIONS.md:
  - 2.1: 9 prompt results (academyfind.com cited 0 of 9);
  - 2.2: why competitors were cited;
  - 2.3: `curl` inspection plus a reproduce block;
  - 2.4: top 5 fixes.

  Screenshots are in `docs/task2_screenshots/` (36 PNGs), not `docs/screenshots/task2/`. This task had no code changes and no spec or plan, because it was manual.
  - Key findings:
    - GPTBot and ClaudeBot get a Cloudflare 403 although `robots.txt` allows them. Confirmed in the Cloudflare dashboard on 2026-12-02.
    - The 5 `/{city}/{category}` links in `llms.txt` are indexable soft 404s.
    - Pages show 0 "₹" (fees appear as "On Request").
    - JSON-LD is only in the RSC payload, not in the served HTML.
    - Every page is `no-store` and nothing is cached at the edge.
  - Optional extras not done: a View Source screenshot, Google's Rich Results Test, and a `site:academyfind.com` count.
- [x] Task 3: done, live and browser-checked. Specs/plans: `docs/superpowers/specs/2026-12-02-task3-grounded-ai-bot-defense-design.md` + `...-task3-groq-switch-design.md`, plans of the same names in `docs/superpowers/plans/`. Write-up in DECISIONS.md (Task 3 sections). Code: `src/proxy.ts` (only `/api/:path*`: same-origin check + Upstash per-IP limits), `src/lib/upstash.ts`, `src/lib/ask.ts` (facts, fallback, number check), rewritten ask route, locked-down `/api/institutes`, Ask box with compare mode on city pages.
  - AI provider: Groq `openai/gpt-oss-120b` (`reasoning_effort: "low"`, `include_reasoning: false`), answers in under 1 s and tersely (e.g. "No."; the user is fine with that). Switched from Gemini on 2026-12-02: `gemini-2.5-flash` is retired for new keys (404) and `gemini-3.5-flash` often answered 503 or hung.
  - Vercel env: `GROQ_API_KEY` (set and working live) plus the Upstash integration's `KV_REST_API_URL` / `KV_REST_API_TOKEN`. `GEMINI_API_KEY` is unused; delete it on Vercel if still there. The same values are in the git-ignored `.env.local`, so local runs share the live Upstash cache and AI budget (`ai:h:*`, `ai:d:*`, `ask:v1:*`).
  - Self-check: `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test scripts/ask.test.mjs`. For no-key local checks, start with `GROQ_API_KEY= KV_REST_API_URL= KV_REST_API_TOKEN= npx next start -p 3100` (Next never overrides a preset env var, even an empty one). Every API curl needs `-H 'Sec-Fetch-Site: same-origin'`.
  - Live-verified: 403s; 429 at the 6th ask a minute (a spoofed `X-Forwarded-For` doesn't bypass it on Vercel); encoded paths also 429; crawler UAs 200 on pages; real Groq answer live. Browser checks passed in Chrome on 2026-12-02: both Ask boxes, same institute twice, answer cleared on dropdown change, friendly 429 message. Screenshots in `docs/screenshots/task3/`, linked from DECISIONS.md.
  - Open item: the Gemini key, Upstash token and Groq key were all pasted in chat on 2026-12-02. Rotate all three after grading (Upstash: Reset Credentials, then update Vercel).
- [ ] Task 4
  - For the Loom's "walk through one live AI screenshot", use `docs/task2_screenshots/gemini-3-sources.png`: Gemini cites findmyinstitute.com 4 times for its Allen vs Resonance page. The action to beat it is fix 2 in 2.4, an exact-match comparison page with verified fees.
