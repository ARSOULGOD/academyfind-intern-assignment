# Task 1 — Staging Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `/coaching/*` and `/institute/*` crawlable and indexable with server-rendered HTML, metadata and JSON-LD. Apply the thin-vs-rich rule. Stop LLM calls on page load.

**Architecture:** The city page becomes a server component, like the institute page already is. Both read the bundled JSON directly and are prebuilt at deploy time (`generateStaticParams` + `dynamicParams = false`). One `isRichInstitute()` function drives `noindex`, the sitemap, JSON-LD and AI-box visibility.

**Tech Stack:** Next.js 16.4.6 App Router, React 19, TypeScript strict, Tailwind v4.

**Spec:** `docs/superpowers/specs/2026-12-02-task1-staging-fixes-design.md`. Read it before starting any task.

## Global Constraints

- Next 16: `params` is a `Promise` and must be awaited. Check APIs in `node_modules/next/dist/docs/`, not from memory.
- **No new dependencies.** **Do not modify any file your task does not list.** In particular, never touch `src/app/api/**` or `.env.example`.
- Existing JSX markup and Tailwind classes stay byte-identical unless the task says otherwise.
- `SITE_URL` = `process.env.NEXT_PUBLIC_SITE_URL` with trailing slashes stripped, falling back to `"https://academyfind.com"`.
- Rich rule, verbatim: `annualFeeInr !== null || reviewCount > 0 || description !== null`.
- JSON-LD is rendered as `<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />`. This is the Next docs pattern and escapes `<` against XSS.
- No test framework exists. **The test is: build, serve, curl.** Procedure ("Build & serve"):
  ```bash
  npm run build 2>&1 | tail -15
  (npx next start -p 3123 >/dev/null 2>&1 &); for i in $(seq 1 30); do curl -s -o /dev/null localhost:3123 && break; sleep 0.5; done
  # ...task's curl checks...
  fuser -k 3123/tcp
  ```
- Each task appends its own entries to `DECISIONS.md` under `## Task 1 — Change log`, one `### <file>` per changed file, with exactly four bullets: **What**, **Why**, **Thought process**, **Why not the alternatives**. Keep it plain, factual and short (≤ 6 lines per entry). Take the facts from the spec and don't claim anything you didn't verify.
- Commit only your task's files. Never push. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. `NEXT_PUBLIC_SITE_URL` set with a trailing slash on Vercel (`https://x.vercel.app/`). URLs must not contain `//institute`. Task 1 tests this.
2. Rich institute JSON-LD with a missing optional field. It must not emit `null` values (omit the key instead). Task 3 tests this on a rich page; the thin path emits no JSON-LD at all.
3. Mixed-case or unknown city URLs (`/coaching/Kota/JEE`, `/coaching/mars/xyz`) must return 404, not a 200 empty page. Task 2 tests this.
4. The Ask box on a rich page must still work after the auto-call is removed: typing a question and clicking Ask shows an answer (the "Demo mode" text without a key). Task 3 checks this in the browser (dev server).
5. The canonical must never point to another page. Each page's canonical equals its own path. Tasks 1–3 each check their page.

---

### Pre-step (controller, before Task 1)

- [ ] Create the branch `git checkout -b task1-staging-fixes`.
- [ ] Commit `CLAUDE.md`, the spec and this plan: `docs: add CLAUDE.md and Task 1 design + plan`.

### Task 1: Site-wide indexing signals (layout, home, robots, sitemap, rich rule)

**Files:**
- Create: `src/lib/site.ts`, `DECISIONS.md`
- Modify: `src/lib/institutes.ts` (append), `src/app/layout.tsx:5-15`, `src/app/page.tsx` (add metadata export only), `src/app/robots.ts`, `src/app/sitemap.ts`

**Interfaces:**
- Produces: `export const SITE_URL: string` in `src/lib/site.ts`. `export function isRichInstitute(inst: Institute): boolean` in `src/lib/institutes.ts`.

- [ ] **Step 1: Failing check.** Run Build & serve, then:
  ```bash
  curl -s localhost:3123/robots.txt
  curl -s localhost:3123/sitemap.xml | grep -o '<loc>[^<]*' | sed 's/<loc>//'
  curl -s localhost:3123/ | grep -o '<meta name="robots"[^>]*>\|<link rel="canonical"[^>]*>'
  ```
  Expected now (FAIL): robots has `Disallow: /coaching/` and GPTBot/ClaudeBot/Google-Extended blocks; the sitemap has 12 institute URLs including `kota-apex-tutorials`; the home page has `noindex, nofollow`.
- [ ] **Step 2: Implement.**
  - `site.ts`: the `SITE_URL` const per Global Constraints. It is a single line.
  - `isRichInstitute`: the rich rule verbatim.
  - `layout.tsx`: remove `robots` and `alternates`, and add `metadataBase: new URL(SITE_URL)`. Keep `title`, `description` and all JSX.
  - `page.tsx`: add `export const metadata: Metadata = { alternates: { canonical: "/" } }`. Nothing else changes.
  - `robots.ts`: one rule `{ userAgent: "*", allow: "/", disallow: "/api/" }` plus `sitemap: \`${SITE_URL}/sitemap.xml\``.
  - `sitemap.ts`: entries are `{ url }` only, in this order:
    1. `${SITE_URL}/`;
    2. each `getCityExamCombos()` entry whose `getInstitutesByCityAndExam(city, exam).some(isRichInstitute)`, as `${SITE_URL}/coaching/${city}/${exam}`;
    3. each `ALL_INSTITUTES.filter(isRichInstitute)` entry, as `${SITE_URL}/institute/${slug}`.
- [ ] **Step 3: Passing check.** Build & serve, and run the same curls. Expected:
  - robots is exactly `User-Agent: *` / `Allow: /` / `Disallow: /api/` / `Sitemap: https://academyfind.com/sitemap.xml`;
  - the sitemap has exactly these 10 URLs: `/`, `/coaching/kota/jee`, `/coaching/delhi/neet`, `/coaching/delhi/upsc`, `/institute/allen-career-institute-kota`, `/institute/resonance-edeventures-kota`, `/institute/motion-education-kota`, `/institute/aakash-institute-south-ex-delhi`, `/institute/pw-vidyapeeth-janakpuri-delhi`, `/institute/vajiram-and-ravi-delhi`, all prefixed `https://academyfind.com`;
  - home has no robots meta and its canonical is `https://academyfind.com` (with or without a trailing `/`).
- [ ] **Step 4: Trailing-slash check (Review Focus 1).** Run `NEXT_PUBLIC_SITE_URL=https://example.com/ npm run build`, serve, then `curl -s localhost:3123/sitemap.xml | grep -c '//institute\|//coaching'`. Expected: `0`. Then run a plain `npm run build` again so later tasks start from the default.
- [ ] **Step 5: DECISIONS.md.** Create it with:
  - `# DECISIONS`;
  - `## Task 1 — Thin vs rich page rule`: the rule, the table from the spec, why A was chosen over B (canonical to the city page) and C (don't build thin pages), and the 15k-scale note from the spec;
  - `## Task 1 — Change log`, with entries for the 6 files in this task.
- [ ] **Step 6: Commit** `fix(seo): remove site-wide noindex, open robots to crawlers and AI bots, sitemap only indexable pages`.

### Task 2: Server-render the city/exam page

**Files:**
- Modify: `src/app/coaching/[city]/[exam]/page.tsx` (full rewrite of the logic; card JSX unchanged), `DECISIONS.md` (append)

**Interfaces:**
- Consumes: `SITE_URL`, `isRichInstitute`, and the existing `getCityExamCombos`, `getInstitutesByCityAndExam`.

- [ ] **Step 1: Failing check.** Build & serve, then:
  ```bash
  curl -s localhost:3123/coaching/kota/jee | grep -c 'Allen Career Institute'
  curl -s localhost:3123/coaching/kota/jee | grep -o '<title>[^<]*</title>\|<meta name="robots"[^>]*>\|<link rel="canonical"[^>]*>\|application/ld+json'
  for p in mars/xyz Kota/JEE; do curl -s -o /dev/null -w "$p %{http_code}\n" localhost:3123/coaching/$p; done
  ```
  Expected now (FAIL): `0`, the generic title with no robots meta (after Task 1) and no ld+json, and `200` for both bad URLs.
- [ ] **Step 2: Implement.**
  - Remove `"use client"`, `useState`, `useEffect`, `useParams` and the loading branch.
  - Add `export const dynamicParams = false` and `export function generateStaticParams()` returning `getCityExamCombos()`.
  - `export async function generateMetadata({ params }): Promise<Metadata>`:
    - title `Best ${EXAM} Coaching in ${City} | AcademyFind`;
    - description `Compare ${n} ${EXAM} coaching institutes in ${City}: annual fees, batch sizes, hostel availability and student ratings.`;
    - `alternates.canonical` `/coaching/${city}/${exam}`;
    - `robots: { index: false, follow: true }` only when `!institutes.some(isRichInstitute)`.
    - Here `EXAM = exam.toUpperCase()` and `City` = city with its first letter uppercased, both inline.
  - The default export becomes `async`. It awaits `params`, reads `getInstitutesByCityAndExam`, and renders the existing JSX unchanged.
  - Add the JSON-LD script inside the outer `div`: `ItemList` with `name: \`Best ${EXAM} coaching in ${City}\`` and `itemListElement` of `{ "@type": "ListItem", position: i + 1, name, url: \`${SITE_URL}/institute/${slug}\` }` for every institute on the page.
- [ ] **Step 3: Passing check.** Same curls, plus `curl -s localhost:3123/coaching/patna/jee | grep -o '<meta name="robots"[^>]*>'`. Expected:
  - `1` or more matches for Allen;
  - title `Best JEE Coaching in Kota | AcademyFind`;
  - canonical `https://academyfind.com/coaching/kota/jee`;
  - no robots meta on kota;
  - `application/ld+json` present;
  - `mars/xyz 404` and `Kota/JEE 404`;
  - patna gives `noindex, follow`.
  - The build output lists `/coaching/[city]/[exam]` as prerendered (`●`), not `ƒ`.
- [ ] **Step 4: Markup check.** Run `git diff -U0 'src/app/coaching/[city]/[exam]/page.tsx'`. The card `<Link>…</Link>` block and the header `<h1>`/`<p>` must show no changes beyond indentation.
- [ ] **Step 5: DECISIONS.md.** Add an entry for this file, covering why server component over calling `/api/institutes` or keeping client fetch, and why `dynamicParams = false`.
- [ ] **Step 6: Commit** `fix(seo): server-render city/exam pages with metadata, JSON-LD and 404 for unknown combos`.

### Task 3: Institute page metadata, JSON-LD, thin rule, and stop auto AI calls

**Files:**
- Modify: `src/app/institute/[slug]/page.tsx`, `src/components/InstituteAiSummary.tsx`, `DECISIONS.md` (append)

**Interfaces:**
- Consumes: `SITE_URL`, `isRichInstitute`, and the existing `getInstituteBySlug`, `ALL_INSTITUTES`.

- [ ] **Step 1: Failing check.** Build & serve, then:
  ```bash
  for s in allen-career-institute-kota kota-apex-tutorials; do echo "== $s"; curl -s localhost:3123/institute/$s | grep -o '<title>[^<]*</title>\|<meta name="robots"[^>]*>\|<link rel="canonical"[^>]*>\|application/ld+json\|Ask AI about'; done
  grep -n 'useEffect' src/components/InstituteAiSummary.tsx
  ```
  Expected now (FAIL): the generic title, no canonical and no ld+json on Allen; no noindex on apex and `Ask AI about` present; `useEffect` found.
- [ ] **Step 2: Implement the page.**
  - Add `export const dynamicParams = false` and `generateStaticParams()` returning `ALL_INSTITUTES.map(({ slug }) => ({ slug }))`.
  - `generateMetadata`:
    - return `{}` if the slug isn't found;
    - title `${name} — ${EXAM} Coaching in ${City} | AcademyFind`;
    - description `inst.description ?? \`${name}, ${EXAM} coaching institute at ${address}.\``;
    - canonical `/institute/${slug}`;
    - `robots: { index: false, follow: true }` when not rich.
  - In the body, rich only:
    - a JSON-LD `EducationalOrganization` with `name`, `url` (`${SITE_URL}/institute/${slug}`), `description` (omit if null), `address` (`{ "@type": "PostalAddress", streetAddress: address, addressLocality: City, addressCountry: "IN" }`), and `aggregateRating` (`{ "@type": "AggregateRating", ratingValue: rating, reviewCount }`) only when `rating !== null && reviewCount > 0`;
    - `<InstituteAiSummary>` rendered only when rich.
  - All other existing JSX stays unchanged.
- [ ] **Step 3: Implement the component.** In `InstituteAiSummary.tsx`:
  - delete the `useEffect` block and the `useEffect` import;
  - wrap the answer `<div>` in `{(loading || answer) && (...)}`;
  - change nothing else.
- [ ] **Step 4: Passing check.** Same curls, plus `curl -s localhost:3123/institute/allen-career-institute-kota | grep -o '<script type="application/ld+json">[^<]*' | grep -c null` and `curl -s -o /dev/null -w '%{http_code}\n' localhost:3123/institute/no-such-slug`. Expected:
  - Allen:
    - title `Allen Career Institute — JEE Coaching in Kota | AcademyFind`;
    - canonical `https://academyfind.com/institute/allen-career-institute-kota`;
    - ld+json present and `Ask AI about` present;
    - no robots meta;
    - null count `0`.
  - Apex: `noindex, follow`, no ld+json, no `Ask AI about`.
  - `no-such-slug` → `404`.
  - `grep useEffect` finds nothing.
  - The build lists `/institute/[slug]` as `●`.
- [ ] **Step 5: Browser check (Review Focus 4).** Run `npm run dev`, open `/institute/allen-career-institute-kota`, and confirm that no request to `/api/ask-institute` fires on load (DevTools Network). Type "What is the fee?" and click Ask. The answer area appears with the demo-mode text. If no browser tool is available, report this step as skipped so the controller runs it.
- [ ] **Step 6: DECISIONS.md.** Add entries for both files. Cover why the auto-call was the cost leak, why no AI on thin pages (nothing to ground on, so the budget is spent on hallucination), and why JSON-LD only on rich pages.
- [ ] **Step 7: Commit** `fix(seo,cost): institute metadata + JSON-LD, noindex thin pages, stop LLM call on every page view`.

### Task 4 (controller): Final verification, risks, CLAUDE.md, deploy

- [ ] Rerun every passing check from Tasks 1–3 on one fresh build. Paste the output into the conversation.
- [ ] Append `## Task 1 — Known risks` to `DECISIONS.md`:
  - `NEXT_PUBLIC_SITE_URL` must be set on Vercel, or canonicals point to academyfind.com;
  - a real staging site should be `noindex`, and this one is open only because the brief asks to prove crawlability;
  - `/api/ask-institute` is ungrounded and leaks a key prefix, and `/api/institutes` is open (both fixed in Task 3), so no Gemini key is deployed until then;
  - prebuilding all pages at 15k.

  Commit.
- [ ] Merge the branch into `main` (superpowers:finishing-a-development-branch).
- [ ] Deploy with the user:
  1. they create their own GitHub repo and push `main` (not `Academy-web`);
  2. they import it in Vercel and set the env `NEXT_PUBLIC_SITE_URL=<vercel url>` (no Gemini key);
  3. we redeploy and `curl -s <vercel-url>/coaching/kota/jee` to confirm the canonical uses the Vercel URL.
- [ ] Update `CLAUDE.md`: mark Task 1 done, add the live URL, and note what Task 3 must pick up. Commit.
