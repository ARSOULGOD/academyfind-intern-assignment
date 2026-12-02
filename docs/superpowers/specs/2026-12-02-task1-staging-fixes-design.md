# Task 1 — Fix the broken staging repo: design

Status: awaiting approval · Size: small change

## Intent

Google isn't indexing the city/exam pages, AI crawlers see empty pages, and the API/LLM bill is climbing.
Fix the causes, add a rule for thin vs rich institute pages, deploy to Vercel, and document every change so the user can defend each line in the interview.

## Goals

- Crawlers can fetch and index `/coaching/*` and `/institute/*`. The raw HTML contains the content, `<title>`, canonical and JSON-LD.
- Thin institutes (name + address only) are kept out of Google's index and out of the sitemap, and get no AI.
- Normal page views cost no server compute and no LLM call.

## Non-goals (out of scope for Task 1)

- `/api/ask-institute`, `/api/institutes`, `.env.example`. Task 3 rewrites these (grounding, key handling, rate limits, lock-down). Touching them now would mean changing them twice.
- Rendering the unused `faqs`, removing the unused `lucide-react`, installing eslint. None of these were asked for.

## Anti-goals

- Changing anything that works and isn't part of the task. This includes the visual design of the cards and pages, which stays identical.
- New dependencies.
- Making a thin page say more than the data supports.

## Constraints

- Next.js 16.4.6 (App Router). `params` is a Promise. Docs are in `node_modules/next/dist/docs/`.
- No test framework. Verification is `npm run build` plus `curl` of the built site.
- Data is a static JSON file bundled with the build. It only changes on redeploy.

## Approaches considered (how the city page gets its content into the HTML)

1. **Server component reading the data directly, built at deploy time — chosen.** Zero runtime cost, and the full HTML is in the first response.
2. Server component calling our own `/api/institutes`. This adds an extra paid function call for the same data. Rejected.
3. Keep the client fetch and add server-rendered HTML as well. That means two copies of the page logic. Rejected.

## The thin-vs-rich rule (user chose option A)

`isRichInstitute(inst)` = `annualFeeInr !== null || reviewCount > 0 || description !== null`. A page is rich if it has at least one fact a student would decide on. The rule lives in one function.

| Page | Rich | Thin |
|---|---|---|
| Institute page | indexed, self-canonical, in sitemap, JSON-LD, AI box | **live** but `noindex, follow`, self-canonical, not in sitemap, no JSON-LD, no AI box |
| City/exam page | indexed and in sitemap if it lists **≥1 rich institute** | if it lists only thin institutes (patna/jee): `noindex, follow`, not in sitemap |

The rejected alternatives were B (canonicalise thin pages to the city page) and C (don't build thin pages). The reasons go in DECISIONS.md.

## Changes (file → what)

- `src/lib/site.ts` (new, 1 line): `SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://academyfind.com"`. It's the one source for absolute URLs; this fallback already exists in `sitemap.ts`.
- `src/lib/institutes.ts`: add `isRichInstitute()`.
- `src/app/layout.tsx`: remove `robots: noindex,nofollow` and the hardcoded homepage canonical. Add `metadataBase: new URL(SITE_URL)`. Title and description stay.
- `src/app/page.tsx`: add `metadata = { alternates: { canonical: "/" } }`, which moves the homepage canonical here from the layout. Nothing else changes.
- `src/app/robots.ts`: one rule, `*` allow `/` disallow `/api/`. Remove the GPTBot, ClaudeBot and Google-Extended blocks. Add `sitemap: ${SITE_URL}/sitemap.xml`.
- `src/app/sitemap.ts`: homepage, then the city pages with ≥1 rich institute, then rich institutes. Each entry is `{ url }` only:
  - `lastModified: new Date()` claimed every page changed on every fetch, which is false;
  - Google ignores `changeFrequency` and `priority`.
- `src/app/coaching/[city]/[exam]/page.tsx`: drop `"use client"` and turn it into an async server component that reads `getInstitutesByCityAndExam`.
  - Build it at deploy time: `generateStaticParams` from `getCityExamCombos()` with `dynamicParams = false`. Unknown or mixed-case combos return 404, so there are no soft-404s or duplicates.
  - `generateMetadata`: title, description, canonical `/coaching/{city}/{exam}`, and `noindex, follow` if no rich institute.
  - JSON-LD `ItemList` of the institutes (position, name, absolute URL), with `<` escaped as the Next docs advise.
  - The card JSX stays the same. The loading state is removed.
- `src/app/institute/[slug]/page.tsx`: `generateStaticParams` over all slugs with `dynamicParams = false`, so bot hits on random slugs return a static 404 and don't run a function.
  - `generateMetadata`: title, description, canonical `/institute/{slug}`, and `noindex, follow` if thin.
  - Rich only: JSON-LD `EducationalOrganization` with name, url, address, description and `aggregateRating` when rated, plus the AI box.
  - The existing `notFound()` and markup stay.
- `src/components/InstituteAiSummary.tsx`: remove the `useEffect` that called Gemini on every page load. The answer area only renders once there is a loading state or an answer.
- `DECISIONS.md` (new): the thin-page rule, then for each change above: what, why, thought process, and why not the alternatives. It also includes the scale note below and known risks.

## Scale note (for DECISIONS.md, not built)

At 15k institutes, building every page at deploy time gets slow. The upgrade would be to prebuild only rich pages and let thin pages render on first request and then be cached. That isn't needed for 12 rows.

## Verification

1. `npm run build` passes. The build output shows both dynamic routes as prerendered (SSG), not `ƒ`.
2. `curl` the built site (`next start`):
   - `/coaching/kota/jee`: contains "Allen Career Institute", its own title and canonical, no `noindex`, `application/ld+json`.
   - `/coaching/patna/jee`: `noindex`.
   - `/coaching/mars/xyz` and `/coaching/Kota/JEE`: 404.
   - `/institute/allen-career-institute-kota`: title, canonical, JSON-LD, no `noindex`.
   - `/institute/kota-apex-tutorials`: `noindex, follow`, no JSON-LD, no "Ask AI".
   - `/robots.txt`: no `/coaching/` disallow, no AI-bot blocks, has a `Sitemap:` line.
   - `/sitemap.xml`: exactly 10 URLs (1 home + 3 city pages + 6 rich institutes), no thin slugs, no patna.
   - `/`: canonical is the site root.
3. The visual check of the card markup is a git diff review: the JSX inside the cards is unchanged.

## Commits and deploy

- One commit per logical change, made during plan execution.
- `origin` is the company's repo (`Academy-web/...`). **Do not push there.** The user creates their own GitHub repo, pushes, and imports it into Vercel. Vercel env: `NEXT_PUBLIC_SITE_URL=<vercel url>`, and **no Gemini key until Task 3**, because the current route leaks a key prefix in its errors.

## Left to the builder

The exact title and description wording, and the JSX structure of the JSON-LD `<script>` placement.
