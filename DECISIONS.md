# DECISIONS

## Task 1 — Thin vs rich page rule

Rule (one function, `isRichInstitute` in `src/lib/institutes.ts`):
`annualFeeInr !== null || reviewCount > 0 || description !== null`.
A page is rich if it has at least one fact a student would decide on.

| Page | Rich | Thin |
|---|---|---|
| Institute page | indexed, self-canonical, in sitemap, JSON-LD, AI box | live but `noindex, follow`, self-canonical, not in sitemap, no JSON-LD, no AI box |
| City/exam page | indexed and in sitemap if it lists at least 1 rich institute | if it lists only thin institutes (patna/jee): `noindex, follow`, not in sitemap |

Chosen: A (thin pages stay live but are noindexed). Rejected:
- B, canonical to the city page: a canonical says "these pages are duplicates", which is false here. Google may also ignore it.
- C, don't build thin pages: users following a link get a 404, and the listing on the city page would point at nothing.

Robots.txt: there is no rule for thin pages. A `Disallow` stops Google crawling the page, so it never sees the `noindex` and can still index the bare URL from links. Thin slugs also can't be told apart by path.

Scale note (not built): at 15k institutes, building every page at deploy time gets slow. The upgrade would be to prebuild only rich pages and let thin pages render on first request and then be cached. Not needed for 12 rows.

## Task 1 — Change log

### src/lib/site.ts (new)
- **What:** exports `SITE_URL` from `NEXT_PUBLIC_SITE_URL`, trailing slashes stripped, fallback `https://academyfind.com`.
- **Why:** one source for absolute URLs. The fallback existed only in `sitemap.ts`.
- **Thought process:** a trailing slash on the Vercel env var would produce `//institute/...`. Verified: with `NEXT_PUBLIC_SITE_URL=https://example.com/` the sitemap has 0 double-slash URLs.
- **Why not the alternatives:** inline `process.env` in each file duplicates the fallback and the slash bug.

### src/lib/institutes.ts
- **What:** added `isRichInstitute()`.
- **Why:** the rich rule drives sitemap, noindex, JSON-LD and AI box, so it must live in one place.
- **Thought process:** rule taken verbatim from the spec.
- **Why not the alternatives:** repeating the condition per file lets the pages and the sitemap drift apart.

### src/app/layout.tsx
- **What:** removed `robots: noindex,nofollow` and the hardcoded homepage canonical; added `metadataBase`.
- **Why:** the site-wide noindex kept every page out of Google. Every page inherited the homepage canonical `https://academyfind.com/` from the layout, alongside `noindex, nofollow` (verified on the base build).
- **Thought process:** `metadataBase` lets pages use relative canonicals. Title, description and JSX are unchanged.
- **Why not the alternatives:** keeping the canonical in the layout would keep pointing every page at the homepage.

### src/app/page.tsx
- **What:** added `metadata` with `alternates.canonical: "/"`.
- **Why:** the homepage canonical moves here from the layout. Verified: rendered as `https://academyfind.com`, and no robots meta is present.
- **Thought process:** metadata export only; nothing else in the file changed.
- **Why not the alternatives:** keeping the canonical in the layout: every page without its own canonical inherited it (verified on the base build), including the 404 page.

### src/app/robots.ts
- **What:** one rule, `*` allow `/` disallow `/api/`, plus a `Sitemap:` line. Removed the `/coaching/` disallow and the GPTBot, ClaudeBot and Google-Extended blocks.
- **Why:** the disallows hid the pages we want indexed and cited, and the brief requires GPTBot, ClaudeBot and Google-Extended are not blocked on `/coaching/*` and `/institute/*`. Blocking them kept the site out of OpenAI and Anthropic crawls and opted it out of Gemini use.
- **Thought process:** `/api/` is not content, so it stays blocked. Verified with curl.
- **Why not the alternatives:** per-bot allow rules are redundant with `*`.

### src/app/sitemap.ts
- **What:** lists the homepage, the city pages with at least 1 rich institute, then rich institutes. Entries are `{ url }` only.
- **Why:** the old one listed all 12 institutes, including thin ones. Verified: now exactly 10 URLs.
- **Thought process:** `lastModified: new Date()` claimed every page changed on every deploy (the sitemap is cached at build), and Google ignores `changeFrequency` and `priority`.
- **Why not the alternatives:** listing thin pages invites crawling pages we noindex.

### src/app/coaching/[city]/[exam]/page.tsx
- **What:** now an async server component that reads the dataset directly, with `generateStaticParams`, `dynamicParams = false`, `generateMetadata` and an `ItemList` JSON-LD script. Card and header markup unchanged; the loading state is gone.
- **Why:** the client fetch left the HTML with only "Loading coaching institutes…" for crawlers (verified on the base build). Verified: build lists the 4 combos as `●` (was `ƒ`), Allen appears in the raw HTML, and `mars/xyz` and `Kota/JEE` return 404 (were 200).
- **Thought process:** the title, description and canonical are set per page; `noindex, follow` and a neutral description (count, exam, city only, no promise of fees or ratings) apply only when no institute on the page is rich (patna/jee). Kota shows no robots meta.
- **Why not the alternatives:** calling `/api/institutes` from the server adds a pointless hop and an HTTP dependency at build; keeping the client fetch stays invisible to crawlers. `dynamicParams = true` would render any URL as a 200 empty page.

### src/app/institute/[slug]/page.tsx
- **What:** added `generateStaticParams`, `dynamicParams = false` and `generateMetadata` (title, description, relative canonical, `noindex, follow` on thin pages). Rich pages also get an `EducationalOrganization` JSON-LD script and the AI box; thin pages get neither.
- **Why:** the page had the generic site title, no structured data, and the layout-inherited canonical `https://academyfind.com/` plus `noindex, nofollow` (verified on the base build). Verified: build lists the slugs as `●` (was `ƒ`), Allen's title/canonical are per page, Apex has `noindex, follow`, `no-such-slug` returns 404.
- **Thought process:** JSON-LD omits `description` when null and adds `aggregateRating` only with a rating and at least 1 review, so it holds no `null` (verified: 0). Thin pages have nothing to ground an AI answer on, so the budget would go on guesses.
- **Why not the alternatives:** JSON-LD on thin pages: the page is `noindex`, so search engines won't use its structured data, and it would add nothing the visible HTML doesn't say. `dynamicParams = true`: an unknown slug would render on demand instead of getting the prebuilt 404.

### src/components/InstituteAiSummary.tsx
- **What:** removed the `useEffect` that POSTed to `/api/ask-institute` on mount; the answer box now renders only while loading or when there is an answer.
- **Why:** that effect called the LLM on every page view: every human view (and any headless scraper ignoring robots.txt) triggered a paid call, so cost scaled with traffic, not use. Verified: `grep useEffect` finds nothing.
- **Thought process:** the AI call now only happens when a user submits the form. Without the auto-call the box would be empty, so it is hidden until needed. The rest of the component is unchanged.
- **Why not the alternatives:** caching the auto-call still spends the first call per page and per instance; a lazy fetch on scroll still spends a call per human view without a question being asked.

## Task 1 — Known risks

- **`NEXT_PUBLIC_SITE_URL` must be set on Vercel.** It needs `https://` (a bare domain makes `new URL()` fail the build) and is baked in at build time, so changing it needs a redeploy. Without it every canonical, sitemap URL and JSON-LD `url` points at `https://academyfind.com`, not the deployed site.
- **This staging site is indexable on purpose.** A real staging site should be `noindex` so it never competes with production. It is open here only because the brief asks to prove crawlability.
- **The API routes are not fixed yet (Task 3).** `/api/ask-institute` answers without grounding in the institute's data and returns the first 8 characters of the key (`keyPrefix`) in its error response; it also accepts the key as `NEXT_PUBLIC_GEMINI_API_KEY`, and Next inlines any `NEXT_PUBLIC_` value into client code that references it, so a key must never live under that name. `/api/institutes` is open to anyone. So no Gemini key is deployed until Task 3.
- **Prebuilding every page does not scale to 15k.** See the scale note above.
