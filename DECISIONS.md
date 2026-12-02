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
- **The API routes were fixed in Task 3.** They answered without grounding, returned `keyPrefix`, accepted the key as `NEXT_PUBLIC_GEMINI_API_KEY` and left `/api/institutes` open. See [Task 3 — Change log](#task-3--change-log). The key is set on Vercel and goes live with the Task 3 deploy, after the real-key checks pass locally; see Task 3 — Honest limits.
- **Prebuilding every page does not scale to 15k.** See the scale note above.

## Task 2 — Live GEO audit of academyfind.com (run on 2026-12-02)

### 2.1 Student prompts: results

Setup:
- ChatGPT: temporary chat, default model, Think off.
- Gemini: temporary chat, Auto.
- Claude: Opus 5.5 (High), incognito (no history or memory).

All screenshots are in [`docs/task2_screenshots/`](docs/task2_screenshots/). For Claude, "searched" means the domain appeared in its "Searched the web" results. "Cited" means it appeared as a citation chip in the answer.

| # | Assistant | Prompt | academyfind.com cited? | Domains cited | Fees quoted (amount + source) | Screenshots |
|---|---|---|---|---|---|---|
| 1 | ChatGPT | Best JEE coaching in Kota with fees | No. It is not among the 12 visible sources; a further 7 were collapsed and not captured. | askiitians.com, resonance.ac.in (official), collegedunia.com ×4, sahipadho.com, collegeadmi.com, Allen's official fee PDF (`allenwebsite-general.s3…amazonaws.com`) | ALLEN ₹1.6–2 L/yr · Resonance ₹2.65–2.70 L for 2 yrs (official fee structure) · Motion ₹1.2–1.7 L/yr · Vibrant ~₹1.47 L for 2 yrs · PW Vidyapeeth ~₹1.74 L for 2 yrs. Everything except Resonance is labelled "third-party listings, verify directly". | [answer](docs/task2_screenshots/chatgpt-1-answer.png) · [sources](docs/task2_screenshots/chatgpt-1-sources.png) · [sources 2](docs/task2_screenshots/chatgpt-1-sources-2.png) |
| 2 | ChatGPT | Top NEET coaching in Delhi under 1.5L | No | collegedunia.com ×6, geeksforgeeks.org, medicine.careers360.com, sahipadho.com, coachingcompare.in, topcoachings.in, onlinecoaching4u.in, blog.oureducation.in, plus 1 domain hidden by a tooltip | YVS Institute ₹80K–1.2 L/yr · PMT Academy ₹1.25 L · Horizon Academy ₹63K/yr · Topper's Academy ₹60K–1.5 L · Aakash ~₹1.36 L · ALLEN "depends on scholarship/course". Labelled "indicative fees based on 2026 listings". | [answer](docs/task2_screenshots/chatgpt-2-answer.png) · [sources](docs/task2_screenshots/chatgpt-2-sources.png) · [2](docs/task2_screenshots/chatgpt-2-sources-2.png) · [3](docs/task2_screenshots/chatgpt-2-sources-3.png) |
| 3 | ChatGPT | Compare Allen vs Resonance for JEE | No | Almost all first-party: allen.in, dlp.allen.ac.in, Allen S3 PDFs, resonance.ac.in, dlpd.resonance.ac.in, jeemain.resonance.ac.in, resonanceelearning.in. The only third-party source is sahipadho.com. | None in the captured part. The comparison is qualitative (study material, faculty, test series, "centre-dependent"). | [answer](docs/task2_screenshots/chatgpt-3-answer.png) · [sources](docs/task2_screenshots/chatgpt-3-sources.png) · [2](docs/task2_screenshots/chatgpt-3-sources-2.png) · [3](docs/task2_screenshots/chatgpt-3-sources-3.png) · [4](docs/task2_screenshots/chatgpt-3-sources-4.png) · [5](docs/task2_screenshots/chatgpt-3-sources-5.png) |
| 4 | Gemini | Best JEE coaching in Kota with fees | No | collegedunia.com, askiitians.com, digigofly.com ×4 | Range ₹60K–1.8 L/yr (Collegedunia) · ALLEN ₹1.3–1.8 L · Motion ₹1.35–1.55 L · Resonance ₹1.45–1.55 L · hostel ₹8–18K/month · residential bundles ₹2.1–4 L/yr | [answer](docs/task2_screenshots/gemini-1-answer.png) · [sources](docs/task2_screenshots/gemini-1-sources.png) · [2](docs/task2_screenshots/gemini-1-sources-2.png) |
| 5 | Gemini | Top NEET coaching in Delhi under 1.5L | No | geeksforgeeks.org ×3, jeeneetard.in ×2, medicine.careers360.com, sikhleit.in ×2, delhicoachingcenters.mystrikingly.com | PW Vidyapeeth ₹65K–1.1 L (1-yr/dropper) · VMC Medical ₹1–1.4 L · "before scholarship discounts of 20–70%" (JEENEETard) | [answer](docs/task2_screenshots/gemini-2-answer.png) · [sources](docs/task2_screenshots/gemini-2-sources.png) · [2](docs/task2_screenshots/gemini-2-sources-2.png) · [3](docs/task2_screenshots/gemini-2-sources-3.png) |
| 6 | Gemini | Compare Allen vs Resonance for JEE | No | kotapoint.in ("Allen vs Resonance Coaching Institute Kota – 2025 In-Depth Analysis"), findmyinstitute.com ×4 ("Allen vs Resonance vs Motion: Which is Best for IIT JEE in 2026?") | None. It says "verify current fees and scholarship slabs directly". | [answer](docs/task2_screenshots/gemini-3-answer.png) · [sources](docs/task2_screenshots/gemini-3-sources.png) · [2](docs/task2_screenshots/gemini-3-sources-2.png) |
| 7 | Claude | Best JEE coaching in Kota with fees | No. It is also absent from the ~40 search results shown. | Cited: academycheck.com, resonance.ac.in (official fee page, read directly), motion.ac.in. Searched: collegedunia, careers360, allen.in, vedantu, asianetnews and others. | Allen ₹1.78 L (Enthusiast, Target 2027) · Resonance ₹1.1→1.5 L (rises month by month; official) · Motion ₹1.35–1.55 L · Bansal ₹1.35–1.54 L · Vibrant ₹1.47–1.55 L · Career Point ₹1.1–1.26 L · Unacademy ₹1.25–1.4 L · PW ₹57.8–69.6K. Everything except Allen and Resonance comes from "a list Motion publishes itself". | [answer](docs/task2_screenshots/claude-1-answer.png) · [search](docs/task2_screenshots/claude-1-search.png) · [2](docs/task2_screenshots/claude-1-search-2.png) |
| 8 | Claude | Top NEET coaching in Delhi under 1.5L | No. It is also absent from the ~60 search results shown. | Cited: careers360.com, collegedunia.com (more chips continue below the screenshot). Searched: pw.live, allen.in, aakash.ac.in, geeksforgeeks.org and news sites. | Aakash ₹1.36–1.42 L · Vidyamandir from ₹1.2 L · Prerna ₹1.30 L (1-yr) / ₹1.06 L (dropper) · YVS ~₹1.06 L · PW dropper ~₹40K · Allen ₹1.37–3.3 L. Labelled "from fee-aggregator sites, ballpark". | [answer](docs/task2_screenshots/claude-2-answer.png) · [search](docs/task2_screenshots/claude-2-search.png) · [2](docs/task2_screenshots/claude-2-search-2.png) · [3](docs/task2_screenshots/claude-2-search-3.png) |
| 9 | Claude | Compare Allen vs Resonance for JEE | No. It is also absent from the ~100 search results shown. | Cited: news.allen.in ("Kota Coaching +4"). Searched: careers360 Q&A forum threads ("Which is better allen vs resonance", with view counts), resonance.ac.in, jeeadv.ac.in and news sites. | Allen ~₹1.78 L for 1 yr · Resonance ~₹1.5 L for 1 yr, ₹2.7–3 L for 2 yrs | [answer](docs/task2_screenshots/claude-3-answer.png) · [search](docs/task2_screenshots/claude-3-search.png) · [2](docs/task2_screenshots/claude-3-search-2.png) · [3](docs/task2_screenshots/claude-3-search-3.png) · [4](docs/task2_screenshots/claude-3-search-4.png) · [5](docs/task2_screenshots/claude-3-search-5.png) |

**Result:** academyfind.com was cited in 0 of 9 answers. It also did not appear in any of the ~200 search results Claude retrieved, so the problem starts at retrieval, not ranking.

### 2.2 Why competitors were cited

This section draws on two sources:
- the Step 1 screenshots;
- a follow-up look at the three most-cited competitor pages, done with Claude's web search on 2026-12-02.

Each claim from that follow-up is marked:
- ✅ reproduced, either with `curl` (see 2.3) or in a Step 1 screenshot;
- ❌ contradicted by `curl`;
- ⚠️ not verified.

| Check | Careers360 (Q&A thread) | AcademyCheck (blog) | Collegedunia (listicle) | AcademyFind (verified in 2.3) |
|---|---|---|---|---|
| Content in served HTML | Yes, full answer | Yes, article and tables | Blocks bots, but its full text was already in the search index | Yes on `/jee-coaching/kota`: institute names are in the HTML |
| Fees as text or table | No Allen/Resonance fees on that page | HTML table plus a bolded "key answer" | Tables with exact figures | **None:** 0 "₹" on the city page; "Estimated Fees: On Request" on the institute page |
| Schema | Not checked | Article meta (author, published time) | Not checked | **Not in the served HTML.** It sits only in the client-component payload (2.3). |
| Freshness | 2020 answers inside 2026 exam banners | Published 4 Oct 2026, "checked on 1 Oct 2026" | "2026" labels, 2025 results | "2026" only in the title template; the sitemap stamps every city URL with today's date |
| Trust signals | View counts, named answerers, badges | Named author with bio, cited sources, FAQs | Google rating counts | Templated sentence: "is a top-rated choice, known for its academic dedication. With an average rating of 5 stars from 1 student reviews" |

**What each winner did right:**
- **Careers360 won on exact query match, not quality.**
  - The thread title asks which is better, Allen or Resonance.
  - One quotable 2020 answer got used: Allen has the most enrolments; Resonance has a good average result.
  - Lesson: a page that answers the exact question beats a better page answering a nearby one.
  - ✅ Claude's searches returned these threads ([claude-3-search](docs/task2_screenshots/claude-3-search.png)).
- **AcademyCheck is the template to copy.**
  - Near the top, a bolded key answer: ₹1,78,000 for Allen's Target 2027 Main + Advanced Enthusiast course, ₹90,000 for Main-only Enthusiast and ₹94,000 for Main-only Leader, hostel extra.
  - It says "checked on 1 October 2026", cites the official JEE Advanced press release and a newspaper, and ends with FAQs.
  - ✅ The same three figures appear in Claude's answer, citing academycheck ([claude-1-answer](docs/task2_screenshots/claude-1-answer.png)).
  - ⚠️ The page reportedly carries `noindex, follow` yet still got cited, which would mean an AI retrieval index is not the same as Google's index. Not verified.
- **Collegedunia won with one specific number:** Resonance had 2,064 qualifying selections in JEE Advanced 2025, 520 of them from Kota. ✅ The same figure appears in [claude-3-answer](docs/task2_screenshots/claude-3-answer.png).

**Patterns across the nine Step 1 answers:**
1. **Fee numbers come from two places:** official fee pages and PDFs (Resonance's fee page, Allen's S3 PDFs), or HTML fee tables. Gemini's source snippets quote table rows directly (DigigoFly, Collegedunia).
2. **Cited titles repeat the query, plus a year and "Fees":** "Best JEE Coaching in Kota 2027", "[Updated 2026]", "(2026 Fees & Ranks)".
3. **Comparison prompts go to pages named after both brands:**
   - **findmyinstitute.com, a direct competitor, was cited 4 times by Gemini**;
   - kotapoint.in and sahipadho.com also have such pages;
   - Claude used careers360's student Q&A threads.
4. **Domain authority is not the gate.** A free Strikingly site, sikhleit.in, jeeneetard.in and digigofly.com were all cited.
5. **Budget prompts ("under 1.5L") are answered with small institutes that have a fee number** (YVS, PMT, Horizon, Prerna).

**Why academyfind.com was not cited:**
1. **No page answers the exact question.**
   - There is no "Allen vs Resonance" page. Compare pages do exist: the footer lists "Allen Kallu Sarai vs Allen Janakpuri", and `llms.txt` links `/compare`.
   - Allen and Resonance profiles also exist: 11 Allen campuses and Resonance Kalu Sarai in the first institute sitemap alone. ❌ This corrects the follow-up's "no Allen or Resonance profile".
   - So the gap is answer-shaped content, not missing listings.
2. **There are no facts to quote.** Fees show as "On Request", and the city page has no fee figure at all. ✅
3. **The copy is templated imported data.** ✅
   - The rating sentence above is boilerplate.
   - 5,911 of the 6,000 URLs in the first institute sitemap contain `ChIJ`, the Google Places ID prefix, so this is imported Maps data and adds nothing a model can't get from Google.
   - ⚠️ The follow-up also reported a "Prashant Jain House" page listed under JEE but described as Dance Classes. Not verified.
4. **Crawler access is partly broken.** ✅ Cloudflare returns 403 to GPTBot and ClaudeBot on every page, even though `robots.txt` explicitly allows them (2.3).
   - ❌ The broader claim that institute and city pages refuse bots was not reproduced: Googlebot, Bingbot, OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User and PerplexityBot all got 200.
   - ❌ The homepage serves the Next.js site. The old Wix copy ("Welcome to AcademyFind family", "top of page") was not found, so the follow-up's fetcher probably saw a stale cached copy.
5. **There's no real freshness signal.** "2026" appears only in a title template, and the sitemap dates are generation dates (2.3).

**The gap in one line:** the winners had a page that answered the exact question with a specific, dated, sourced number. academyfind.com has listing pages with no numbers.

**Caveat:** this is one snapshot. AI answers vary by run, account, region and index, so re-run the same prompts after any fix before drawing firm conclusions.

### 2.3 academyfind.com inspection (`curl`, 2026-12-02, 11:10–11:20 UTC)

| Check | What the raw response shows | Verdict |
|---|---|---|
| Headers on `/` | `200`, `server: cloudflare`, `x-powered-by: Next.js`, `x-robots-tag: index, follow…`, `cache-control: private, no-cache, no-store`, `cf-cache-status: DYNAMIC` | Indexable, but **nothing is cached at the edge**, so every crawler hit renders at the origin. TTFB was 0.45–0.6 s, `/jee-coaching/delhi` took **26.6 s**, and 2 of the 33 requests in the bot test didn't finish within 25 s. |
| `robots.txt` | `*` allows `/` and blocks `/api/`, `/search`, `/*?q=`, `/*?sort=` and others. A separate group explicitly **allows** GPTBot, ChatGPT-User, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended, Applebot-Extended, cohere-ai and CCBot. A `Sitemap:` line is present. | Good intent. Minor: the AI-bot group repeats only some of the `*` disallows. A bot that matches its own group ignores `*`, so these bots may crawl `/search` and the `?sort=` / `?q=` filter URLs. |
| Crawler access (same URL per user agent: `/`, `/jee-coaching/kota`, an institute page) | `curl`, Chrome, Googlebot, Bingbot, OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot → **200**. **GPTBot and ClaudeBot → 403 on all three pages** (Cloudflare "Attention Required!" page). | **Contradicts `robots.txt`**: a user-agent rule at Cloudflare blocks the two training crawlers. These were spoofed user agents from a non-crawler IP, but the other bot user agents passed, so the block is by name. Confirmed in the Cloudflare dashboard on 2026-12-02. |
| `sitemap.xml` | Index of 32 sitemaps: static (58 URLs), category × city (3,428), blogs, and 29 institute sitemaps (6,000 URLs in `/0`, 4,255 in `/28`, so up to ~172k institute URLs) | **Every static and city URL has `lastmod` = today (2026-12-02)**, which is a generation date, not a content change. Institute dates are mostly `2026-09-25`, an import date. The homepage itself claims "300+ Institutes Listed". |
| `llms.txt` | Exists and asks AI models to cite AcademyFind. Its 5 category links use the order `/{city}/{category}` (e.g. `/delhi/jee-coaching`). | **Every one of those links is a soft 404.** `/delhi/jee-coaching` returns `200` with "No Institutes Found", `index, follow`, a self-canonical, and the swapped title "Best **Delhi in Jee** Coaching 2026". The working order is `/{category}/{city}` (`/jee-coaching/delhi`). |
| City page `/jee-coaching/kota` | `200`, title "Best Jee Coaching in Kota 2026 \| Fees, Reviews & Admissions \| AcademyFind", `index, follow`, self-canonical. Institute names are in the HTML (Allen ×8, Resonance ×4, Motion ×3, Vibrant ×4). | Content is server-rendered, **but there are 0 fee figures** (no "₹" anywhere), despite "Fees" in the title. "Jee" is not "JEE". |
| Wrong-order city URL `/kota/jee-coaching` | `200`, "No Institutes Found", `index, follow`, self-canonical, title "Best Kota in Jee Coaching 2026", `ItemList` schema with an empty `itemListElement` | An indexable soft 404, and every city × category pair has one. |
| Institute page (Entropy Classes, Noida) | `200`, `index, follow`, self-canonical, "Estimated Fees: On Request", templated rating sentence | Nothing quotable for a fee question. |
| JSON-LD (city and institute pages) | **0 real `<script type="application/ld+json">` tags in the HTML.** Five schema blocks (ItemList, BreadcrumbList, FAQPage, WebPage, CollectionPage) exist only as props inside the React Server Components payload, passed to a client component (`$L2e`). | The schema only reaches the page after JavaScript runs, which matches how `next/script` inserts tags. Googlebot renders JavaScript; most AI crawlers read raw HTML only, so for them **the site has no schema**. Staging Task 1 renders JSON-LD as a plain server `<script>` tag for this reason. |

To reproduce:

```bash
curl -sI https://academyfind.com
curl -s https://academyfind.com/robots.txt
curl -s https://academyfind.com/sitemap.xml
curl -s https://academyfind.com/llms.txt
for ua in Googlebot GPTBot ClaudeBot OAI-SearchBot Claude-SearchBot PerplexityBot; do
  echo -n "$ua: "; curl -s -o /dev/null -w "%{http_code}\n" -A "Mozilla/5.0 (compatible; $ua/1.0)" https://academyfind.com/jee-coaching/kota
done
URL=https://academyfind.com/jee-coaching/kota
curl -s $URL | grep -o '<title>[^<]*</title>\|<meta name="robots"[^>]*>\|<link rel="canonical"[^>]*>'
curl -s $URL | grep -c '<script[^>]*application/ld+json'   # 0 = no schema in the served HTML
curl -s $URL | grep -o '₹' | wc -l                          # 0 = no fee figures
curl -s https://academyfind.com/delhi/jee-coaching | grep -c 'No Institutes Found'   # ≥1 = soft 404 linked from llms.txt
```

### 2.4 Top 5 fixes for the next 30 days

Every fix points back to evidence in 2.1–2.3. They are ranked by impact on both goals: ranking on Google and getting cited by AI assistants. Effort breaks ties.

| # | Fix | Evidence | Helps Google how | Helps AI how | Effort |
|---|---|---|---|---|---|
| 1 | **Publish verified fees in the server HTML.** Show a min–max range per course, a "checked on" date and the source (official fee page or PDF). Where no fee is verified, say "Not verified", not "On Request". Start with Kota JEE and Delhi NEET. | 0 "₹" on `/jee-coaching/kota`; "Estimated Fees: On Request" on institute pages (2.3). All 9 prompts asked about fees, and every cited source had a number (2.1, 2.2 pattern 1). | The titles promise "Fees"; now the page delivers them and can match "… with fees" searches. | Gives assistants a number to quote. Budget prompts went to small institutes *because* they had one (2.2 pattern 5). | Data: medium (manual collection). Code: low. |
| 2 | **Build server-rendered pages for the exact prompts**, modelled on AcademyCheck: a bolded key answer near the top, a fee table, a "checked on" date, cited sources, FAQs and verified student quotes. The first three: "Allen vs Resonance Kota 2027", "Best JEE coaching in Kota with fees 2026–27" and "NEET coaching in Delhi under ₹1.5 lakh". | Gemini cited findmyinstitute.com 4 times for its "Allen vs Resonance vs Motion" page (2.1 row 6). Careers360 won on title match alone; Claude reused AcademyCheck's figures verbatim (2.2). | Exact-match pages for high-intent searches. | This is the page shape all three assistants cited. | Medium (content). |
| 3 | **Fix the soft 404s and the title template.** 301 `/{city}/{category}` → `/{category}/{city}`. Fix the 5 links in `llms.txt`. Return 404 (or `noindex, follow`) for listings with no institutes. Change "Jee" to "JEE". | `/delhi/jee-coaching` returns 200 with "No Institutes Found", `index, follow` and the title "Best Delhi in Jee Coaching 2026" (2.3). | Google stops indexing an empty duplicate of every city × category pair. | AI crawlers that follow `llms.txt` stop landing on empty pages. | **Low** (hours). |
| 4 | **Render JSON-LD as plain server `<script type="application/ld+json">` tags**, not through a client component. Add `EducationalOrganization` on institute pages, with `aggregateRating` where reviews exist. | 0 real `ld+json` tags in the served HTML; the 5 schema blocks exist only in the RSC payload (2.3). | Rich-result eligibility no longer depends on Google rendering the JavaScript. | Crawlers that read raw HTML see the structured facts. | **Low.** Staging Task 1 already does this. |
| 5 | **Make crawler access consistent and cheap.** Decide on GPTBot and ClaudeBot: allow them at Cloudflare or remove them from `robots.txt`, so the two agree. Repeat the `*` disallows in the AI-bot group. Cache HTML at the edge (`s-maxage` plus a Cloudflare cache rule). Set `lastmod` from real content changes. | GPTBot and ClaudeBot get 403 although `robots.txt` allows them. Pages are `no-store` and `DYNAMIC`, one took 26.6 s, and every city URL's `lastmod` is today (2.3). | Faster, more reliable crawling of ~170k URLs, and `lastmod` dates Google can trust. | Training crawlers can put AcademyFind into the models' own knowledge, and search bots get fast responses. | **Low** (config). The block is confirmed in the Cloudflare dashboard (2.3). |

**Why this order:**
- Fixes 1 and 2 address why academyfind.com wasn't cited: it has nothing to quote and no page that matches the question (2.2, "the gap in one line"). Fixes 3–5 alone would only make it easier to crawl pages that still give an assistant nothing to cite.
- Fix 1 comes before fix 2 because the answer pages are built on the verified fee data.
- Fixes 3–5 are cheap. They remove walls and wasted crawls on the way to that content. Fixes 3 and 4 can ship in the first week, because they mirror what staging Task 1 already did (404 for unknown routes, JSON-LD as a server tag).

**Considered and left out:**
- **Noindexing thin imported institute pages** (the Task 1 rule at production scale; 5,911 of 6,000 URLs in one sitemap are imported Places data, 2.2). This is the next step after these five. It needs a staged rollout, because deindexing most of ~170k URLs at once is risky to do blind.
- **Rewriting the templated rating sentence.** It is folded into fix 1: once real facts exist, the copy can state them.
- **Expanding `llms.txt`.** Nothing in 2.1 shows any assistant used it, so fixing its broken links (fix 3) is enough for now.

**How to check it worked:** after shipping, re-run the 9 prompts from 2.1 in the same setup and the "To reproduce" block in 2.3. The `curl` checks should show:
- at least 1 `ld+json` tag and at least 1 "₹" on `/jee-coaching/kota`;
- 404 or a 301 on `/delhi/jee-coaching`;
- for GPTBot and ClaudeBot, a status that matches `robots.txt`.

On the Google side, the soft-404 count in Search Console should fall. On the AI side, success means academyfind.com appears in the sources for at least one prompt. Allow for the run-to-run variance noted in 2.2.

## Task 3 — Change log

Three choices were made by the owner from options I laid out:
- **Where the counters live: Upstash Redis over plain `fetch` (owner picked B).** Rejected: A, in-memory per instance, because each Vercel instance counts alone and resets on cold start, so "300 AI calls a day" would not be a real cap. C, Vercel WAF rate rules only, because the brief wants protection in code; the WAF goes in the infra section as the outer layer. Cost of B: a free account and up to 4 short Upstash calls per ask (proxy, cache read, budget, cache write) and 1 per `/api/institutes` request, no npm package.
- **Scope of Ask AI: single plus compare (owner picked it).** The API takes 1 or 2 slugs and city pages get a compare box. Rejected: single only, because the brief names comparing two institutes.
- **`/api/institutes`: keep it, locked down (owner picked it).** Rejected: delete it. Nothing in the site calls it since Task 1, so deleting is the strongest lock, but keeping it shows the protections the brief lists.

### src/lib/upstash.ts (new)
- **What:** `redis(commands)` POSTs a list of commands to Upstash's `/pipeline` endpoint with the token as a bearer header, 1 s timeout. Returns the results, or `null` on missing env, timeout, non-2xx, a command error or a network error. It never throws.
- **Why:** rate limits, the cache and the AI budget must be shared across Vercel instances.
- **Thought process:** one function, and each caller decides what `null` means: the rate limit fails open, the AI budget fails closed, the cache treats it as a miss.
- **Why not the alternatives:** an Upstash npm package is a new dependency for about 20 lines. In-memory counters are not shared.

### src/proxy.ts (new)
- **What:** runs only on `/api/:path*`. First a same-origin check, then a per-IP fixed-window rate limit.
  - Same-origin: if `Sec-Fetch-Site` is present it must be `same-origin`. If it is missing, only a POST whose `Origin` host equals `Host` passes. Otherwise 403 JSON.
  - Rate limit: key is route, IP and current minute; `INCR` plus a 60 s `EXPIRE`. Limits are 5 per minute for `/api/ask-institute` and 20 for `/api/institutes` (20 is also the default for any other `/api` path). Over the limit gives 429 JSON with `Retry-After: 60`. IP is the first entry of `x-forwarded-for`, else `x-real-ip`, else `unknown`. The path is percent-decoded once before the limit lookup and the key: in Next 16.4.6 `req.nextUrl.pathname` stays encoded, so `/api/ask%2Dinstitute` would otherwise reach the ask route under the default limit of 20 in its own bucket.
  - If Upstash is unavailable the request goes through (fail open).
- **Why:** this stops naive scrapers and other sites calling our AI, and caps per-IP use.
- **Thought process:** Safari before 16.4 sends no `Sec-Fetch-*` but does send `Origin` on POST, so those students can still ask. Plain curl sends neither and gets 403. Failing open on a limiter outage keeps the site up; the AI budget still fails closed, so spend stays capped.
- **Why not the alternatives:** a User-Agent allow or block list is spoofable in both directions. A UA exemption for crawlers would let any scraper claim to be Googlebot. In-route limits would repeat the code per route.
- **Verified:** build lists `Proxy (Middleware)`; with no keys, GET `/api/institutes` with no headers is 403, `Sec-Fetch-Site: cross-site` is 403, `same-origin` passes the proxy; POST `/api/ask-institute` with no Origin is 403 and with a matching Origin passes the proxy (not 403), and the route then answers itself (400 for an empty body); `/coaching/kota/jee` and `/institute/allen-career-institute-kota` return 200 for Googlebot, GPTBot, and ClaudeBot User-Agents (Google-Extended has no User-Agent, see the crawler section). The 6th ask within a minute returned 429 with `Retry-After: 60`.

### src/lib/ask.ts (new)
- **What:** `MISSING` (`Not verified / not available`), `factsText` (the facts given to the model), `factsFallback` (deterministic plain-text answer) and `onlyKnownNumbers` (the number check).
- **Why:** the answer must come only from our data, and a missing field must say so instead of being guessed.
- **Thought process:** every missing value (a `null`, a rating with 0 reviews, empty highlights or FAQs) is written literally as the `MISSING` text, so the model sees the gap and is told to repeat it. Booleans become Yes/No; fees use Indian grouping. The number check takes every digit run in the answer (commas removed, decimals kept) and requires it to be in the facts. It lives in `src/lib` as a plain module so a `node` self-check can import it.
- **Why not the alternatives:** trusting the prompt alone: the worst failure is an invented fee, so there is a code check as well. Putting this in the route file would make it impossible to test without a framework.
- **Verified:** `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test scripts/ask.test.mjs`: 4 tests, 4 pass (rich facts, thin facts with exactly 9 missing values, fallback text, number check). `npx tsc --noEmit` clean.

### scripts/ask.test.mjs (new)
- **What:** 4 `node:test` checks for `ask.ts`, no framework.
- **Why:** the number check and the facts builder are the safety logic; they get a repeatable check.
- **Thought process:** `package.json` has no `"type"`, so Node prints a harmless `MODULE_TYPELESS_PACKAGE_JSON` warning; the command above silences it. I did not change `package.json` for this. tsconfig does not include `.mjs`, so the Next build ignores the file.
- **Why not the alternatives:** Jest or Vitest are new dependencies.

### src/app/api/ask-institute/route.ts (rewritten)
- **What:** request is now `POST { slugs, question }`. Order:
  1. Body read as text, over 2048 bytes gives 413 (`Content-Length` is not trusted). Bad or non-object JSON, 1 to 2 distinct slugs matching `^[a-z0-9-]{1,80}$`, question 3 to 300 characters after trimming: otherwise 400. Unknown slug is 404. Two slugs must share city and exam.
  2. If any institute is thin, return the facts fallback. No AI, no cache.
  3. Cache lookup in Upstash, key `ask:v1:` plus sha256 of the sorted slugs, `|`, and the lowercased, whitespace-collapsed question. A hit costs no budget and no AI call.
  4. No `GROQ_API_KEY`: facts fallback.
  5. Budget breaker: `INCR` an hourly and a daily global counter. Over 50 per hour, over 300 per day, or Upstash unavailable: facts fallback (fail closed). The counter goes up before the call, so failed attempts count.
  6. Groq call: `POST https://api.groq.com/openai/v1/chat/completions` with model `openai/gpt-oss-120b` (see Thought process), key in the `Authorization: Bearer` header, rules and facts in the system message, only the question in the user message, `temperature: 0`, `max_completion_tokens: 300`, `reasoning_effort: "low"`, `include_reasoning: false`, 10 s timeout.
  7. Empty answer, `finish_reason` other than `stop` (a cut-off answer is never shown or cached), an answer with a number not in the facts (digits of any script are matched, so an invented fee in Devanagari digits falls back too), or any Groq error, timeout or non-2xx: facts fallback. The error message is logged on the server only.
  8. Success: cache for 86400 s (a failed cache write is ignored) and return `{ answer }`.
  - Every response is `{ answer }` or `{ error }`. `keyPrefix` and `NEXT_PUBLIC_GEMINI_API_KEY` are gone from the code. The provider was switched from Gemini to Groq later the same day (see Thought process).
- **Why:** the old route called the AI with no data, trusted the client, leaked the first 8 characters of the key and could be hit without limit.
- **Thought process:** Provider: the route first used Gemini. On 2026-12-02 `gemini-2.5-flash` returned 404 for new keys (shut down 2026-12-01), and `gemini-3.5-flash` often returned 503 "high demand" or hung past 20 s, so most asks got the facts fallback. I measured Groq the same day on the same grounded Allen prompt (two calls per model): `openai/gpt-oss-120b` 0.6 to 0.9 s with `finish_reason: stop` and about 53 completion tokens of which 25 were reasoning; `openai/gpt-oss-20b` about 0.8 to 1.1 s; `qwen/qwen3.8-27b` about 0.4 to 0.6 s. All three were correct and grounded, and all three answered "Not verified / not available" for the hostel fee. Approaches: A, replace Gemini with Groq (chosen by me); B, Groq first with Gemini as a backup before the facts; C, keep Gemini and raise the timeout. Model: `openai/gpt-oss-120b`, because it is larger than the 20b and, to our knowledge, a production model on Groq (Qwen models there have tended to be preview). `reasoning_effort: "low"` with `include_reasoning: false` because hidden reasoning counts against `max_completion_tokens`; it used about 25 of the 300 tokens. The `finish_reason` check turns any truncation into the fallback. I keep `temperature: 0` for deterministic lookups. The rules tell the model not to compute differences, write "x/5" or number lists, so correct answers are less likely to trip the number check. The fallback returns 200 `{ answer }`, so the UI needs no special case. Fallbacks are not cached.
- **Why not the alternatives:** B means two keys, two request formats and more code to defend, for a backup that was itself unreliable. C does not fix the 503s: students would wait longer for the same fallback. The key in the URL would end up in logs, so it goes in a header. Putting the question in the system prompt makes injection easier. Caching fallbacks would keep serving the weaker answer after the AI recovers. Failing open on the budget would let an Upstash outage remove the spend cap.
- **Verified (no keys, `GEMINI_API_KEY= KV_REST_API_URL= KV_REST_API_TOKEN= npx next start`, run before the Groq switch; those checks never reach the provider call):** 2100-character body gives 413; bad JSON, 3 slugs, mixed city/exam, a 301-character question and a 2-character question give 400; unknown slug gives 404; a thin slug (`patna-horizon-jee`) gives 200 with the fallback and the missing-value text; Allen gives 200 with the fallback containing `₹1,62,000`. `grep` for `keyPrefix` and `NEXT_PUBLIC_GEMINI` in `src` and `.env.example`: no match. Earlier live checks with Gemini and real keys (local `next start`): a compare of Allen and Resonance returned a grounded AI answer; asking it again with the slugs reversed and different case returned the cached answer and the daily budget counter did not move; a Hindi question asking for Devanagari digits came back in Hindi with the plain `₹1,62,000`; after the 5th ask in a minute, `/api/ask%2Dinstitute` and `/api%2Fask-institute` also got 429; the fallback was served whenever Gemini timed out or answered 503.
- **Verified with Groq (local `next start`, real Groq key and Upstash, 2026-12-02):** `node --test scripts/ask.test.mjs`, `tsc` and the build pass. Allen "what is the hostel fee?" returned the AI answer "Not verified / not available" in about 1 s; the same question with different case returned from cache in 0.08 s and the daily budget counter did not move; a Motion vs Resonance compare ("which has a smaller batch, do both offer hostels?") answered with batch 110 for Motion, no hostel for Motion and a hostel for Resonance, all matching the data; a Hindi question was answered from the facts (batch size 180); no `ask-institute:` error lines in the server log; neither the key nor `GROQ` is in `.next/static`. Answers cached under `ask:v1:` while Gemini was in use can still be served for up to 24 h; they passed the same checks, so this is harmless.

### src/app/api/institutes/route.ts
- **What:** `city` and `exam` are required, lowercase letters and hyphens, and must be a pair in `getCityExamCombos()` (400 for malformed, 404 for an unknown pair). `page` is optional, an integer from 1 (400 otherwise), fixed page size 10. Each row has only `slug, name, address, annualFeeInr, batchSize, rating, reviewCount`. Response is `{ institutes, page, totalPages }`. A page past the end returns an empty list.
- **Why:** it had no limit, no origin check and returned full records (description, highlights, FAQs), so a scraper could pull the whole dataset by looping over the few city/exam pairs.
- **Thought process:** the fields are the ones the city page card shows, so the API gives nothing the HTML does not. Format checks run before the lookup.
- **Why not the alternatives:** deleting it was the owner's rejected option. Returning full records leaks descriptions and FAQs that the listing does not need.
- **Verified:** no params 400; `Kota`/`jee` 400; `mars`/`xyz` 404; `page=0` 400; `kota/jee` 200 with 5 rows, exactly those 7 keys, `totalPages` 1; `page=2` gives an empty list.

### src/components/InstituteAiSummary.tsx
- **What:** takes `institutes: { slug, name }[]`. One institute: the old box. Two or more: "Compare institutes with AI" with two labelled `<select>`s, defaulting to the first two; choosing the same one twice sends one slug. Input has `maxLength={300}`. `handleAsk` shows a friendly message on 429, the JSON `error` on other failures, and a generic message on a non-JSON body or a rejected fetch; `loading` is always reset in `finally`. Answer text uses `whitespace-pre-line` so the fallback's lines show.
- **Why:** the old handler had no `catch`: a rejected fetch or a non-JSON body (for example a platform error page) threw an unhandled rejection and the box showed nothing.
- **Thought process:** placeholder, styles and layout are unchanged. Slugs are deduplicated because the API rejects duplicates.
- **Why not the alternatives:** a separate compare component would duplicate the form and error handling.
- **Verified:** `tsc` clean and build passes. Browser-checked on the live site in Chrome (2026-12-02, Groq): Allen's box answered "is there a hostel and what does it cost?" with the partnered hostels and that the cost is not in the facts; the Kota compare box answered Allen vs Motion with Motion cheaper (₹1,35,000) and smaller (110 vs 180); changing a dropdown cleared the old answer; picking Allen in both dropdowns answered normally ("The batch size is 180."), not a 400; the 6th ask in a minute returned 429 and the box showed "Too many questions — please wait a minute and try again." Screenshots: [Allen answer](docs/screenshots/task3/1-allen-ask-hostel.jpg), [compare](docs/screenshots/task3/2-kota-compare-allen-vs-motion.jpg), [dropdown clears answer](docs/screenshots/task3/3-dropdown-change-clears-answer.jpg), [same institute twice](docs/screenshots/task3/4-same-institute-twice.jpg), [429 message](docs/screenshots/task3/5-rate-limit-429-message.png).

### src/app/institute/[slug]/page.tsx and src/app/coaching/[city]/[exam]/page.tsx
- **What:** the detail page passes `institutes={[{ slug, name }]}`. The city page renders the compare box under the card grid when at least 2 institutes are rich.
- **Why:** the component's props changed; the brief names comparing on a city page.
- **Thought process:** only rich institutes are offered, since a thin one gets no AI. Pages stay statically generated. Nothing else in either file changed.
- **Why not the alternatives:** offering thin institutes would give a compare box that can only return the fallback.
- **Verified:** build still lists all routes as `●` and the API routes as `ƒ`. curl: the compare box appears on kota/jee and delhi/neet, and not on delhi/upsc or patna/jee; the Allen page shows "Ask AI about".

### .env.example
- **What:** `GROQ_API_KEY` (server only, comment says never use `NEXT_PUBLIC_`), `KV_REST_API_URL`, `KV_REST_API_TOKEN`. `NEXT_PUBLIC_GEMINI_API_KEY` removed.
- **Why:** the key must never be inlined into client code.
- **Thought process:** the Vercel Upstash integration sets `KV_REST_API_URL` and `KV_REST_API_TOKEN` (confirmed in Vercel).
- **Why not the alternatives:** inventing our own names means copying values by hand and risking a mismatch.

## Task 3 — Honest limits

- **Same-origin check is spoofable.** `Sec-Fetch-Site` and `Origin` can be set by any non-browser client. The check stops lazy scrapers and other sites calling our AI. It does not stop a determined attacker.
- **A per-IP limit is beaten by many IPs.** That is why the global AI budget (50 per hour, 300 per day) exists: spend is capped no matter how many IPs are used. When the budget is hit, everyone gets the facts fallback until the window passes. One IP is enough to exhaust the daily cap: 5 asks per minute x 60 = 300 per hour, which is the whole daily cap, so AI goes off for everyone until UTC midnight. That is why the infra layer matters. Over-budget requests still increment the daily counter, so a flood after the hourly cap soon exhausts the daily cap and AI stays off until the end of the UTC day. Windows are the UTC clock hour and the UTC day.
- **HTML pages stay scrapable by design.** We serve `/coaching/*` and `/institute/*` to crawlers on purpose, so no API change can stop page scraping. That is for the infra layer below.
- **A cached answer can be up to 24 hours stale.** The data only changes on redeploy, so the exposure is a cached answer outliving a data change until it expires.
- **The number check can reject a correct answer.** "1.62 lakh" is not the same number as `₹1,62,000`, so it falls back. The check also rejects ordinals and list numbers ("1.", "2nd") that are not in the data. Both fail safe, to the facts fallback.
- **The model can still word things loosely.** The number check and the literal `Not verified / not available` values limit the damage. They do not make a wrong sentence impossible.
- **Rate limit and budget depend on Upstash.** If it is down, per-IP limits stop working (fail open) and AI calls stop (fail closed). The site keeps answering with the facts fallback.
- **The self-check needs a flag to be quiet.** It is run with `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test scripts/ask.test.mjs`. `package.json` was deliberately not changed.
- **Provider capacity is outside our control.** History: while testing on 2026-12-02, `gemini-3.5-flash` often returned 503 "high demand" or hung, so students got the verified facts, not an AI answer. That is why the provider was switched to Groq. If Groq is slow or rate limited, the same fallback applies. Upgrade path: a paid Groq plan, or a second provider as a fallback before the facts (approach B).

### Why crawlers cannot be blocked by this work

Googlebot, GPTBot, ClaudeBot and Google-Extended keep access to `/coaching/*` and `/institute/*` by construction, not by an exemption:
- The proxy matcher is `/api/:path*` only, so the proxy never runs for a page request.
- There are no User-Agent exemptions on `/api`. A scraper can claim to be Googlebot, so identity by UA would be a hole.
- `robots.txt` already has `Disallow: /api/`, so well-behaved crawlers do not call the API.
- The pages are server-rendered at build time (static, `●`) and make no API calls while rendering. The Ask box only calls on submit.
- Google-Extended is a robots.txt control token, not an HTTP User-Agent (Google documents no separate UA string), so a curl with that name proves nothing. Its access comes from the `*` group in `robots.txt`, which allows `/` and only disallows `/api/`.
- Verified with the Googlebot, GPTBot and ClaudeBot User-Agents on one city page and one institute page: 200.

## Task 3 — Stopping a live attack at the infra level

This is a plan, not a record of anything configured. The code above is the inner layer; during a live bot, DDoS or scraping attack, these are the steps in order. Code cannot stop traffic that is still reaching our servers, so the edge has to.

1. **Check what is being hit.** Vercel dashboard, Observability and Firewall traffic: which paths, which IPs or ASNs, which countries. If it is `/api/ask-institute`, spend is capped by the budget breaker; if it is pages, only the edge can help.
2. **Turn on Attack Mode** (Vercel Firewall, "Enable Attack Mode"; it expires on its own after 1, 6 or 24 hours). Every visitor gets a challenge, which stops most scripted traffic immediately. Verified search crawlers are let through by Vercel. Use it as a stopgap, since it adds friction for real users.
3. **Block the source.** Add a WAF custom rule on the IP, ASN or country driving the attack, action Deny. Rules apply within seconds and need no deploy.
4. **Tighten rate limiting at the edge.** Add a Vercel WAF rate-limit rule on `/api/*` per IP, lower than the in-code limit, so abusive requests never reach a function. Leave `/coaching/*` and `/institute/*` out of the rule, or give them a much higher threshold, so crawlers are not caught.
5. **Turn on the Bot Protection managed ruleset** in Challenge mode. Vercel excludes verified bots (Googlebot, GPTBot and ClaudeBot are in its directory) automatically. Keep the separate AI bots ruleset on Allow: on Deny it blocks GPTBot and ClaudeBot.
6. **Lower the AI budget constants** (50 per hour, 300 per day) in `route.ts` and redeploy, if the AI bill is the worry. Because the counters are global, this works whatever the number of IPs.
7. **Check crawler access.** Use Search Console URL Inspection, Test live URL (fetched from Google's own IPs), and the Firewall view of verified-bot traffic. A `curl` with a Googlebot User-Agent comes from our IP, so it only shows what a spoofed UA sees. A challenge that blocks crawlers costs us indexing.
8. **Afterwards.** Review the logs, keep the rules that worked, remove Attack Mode, and note the attack in the incident record.

**Edge choice and Cloudflare:** use one edge. Vercel advises against a reverse proxy in front of it, and Vercel Bot Protection does not work behind one. If the domain must sit behind Cloudflare, use Cloudflare's bot tools instead of Vercel Bot Protection (Vercel reads the client IP from `CF-Connecting-IP`; verified, Vercel's Verified Proxy Lite lists it as a built-in header).
- **Turnstile** on the Ask form (works without the domain being on Cloudflare). The widget gives a token, and the API route must verify it server side with Cloudflare's siteverify endpoint. A token that is only checked in the browser proves nothing. This is not built; it needs a Cloudflare account and a client widget.
- **WAF rate-limiting rules** on `/api/*`, same idea as the Vercel rule.
- **Bot Fight Mode** excludes verified bots by default and has no setting for it. "Allow verified bots" exists only in **Super Bot Fight Mode** (Pro plan and up). Cloudflare's "Block AI bots" overrides allowing verified bots, so it must stay off or GPTBot and ClaudeBot get blocked.
- **Why a "Googlebot" User-Agent is not proof:** anyone can send that header. A real Googlebot is verified by reverse DNS (the IP resolves to `googlebot.com` or `google.com` and forward-resolves back to the same IP) or by the CDN's verified-bot list, which does that check for us. Rules must never trust the UA string alone, in either direction.
- Behind Cloudflare, Vercel sees Cloudflare's IPs, so check that the per-IP limit in `proxy.ts` still reads the real client IP (`x-forwarded-for`) before relying on it.

**The LLM provider's own limits (Groq):**
- **Rate limits:** Groq applies per-model request and token limits at the organization level, which cap the load independently of our code. Together with `max_completion_tokens` and the bounded input it bounds spend.
- **Spend limit:** on a paid plan, set a monthly spend limit and usage alerts in the Groq console so a spike is noticed. I have not checked the exact options on our plan.
- **Keep the key server-only** (Vercel env, never `NEXT_PUBLIC_`). An IP restriction would not fit Vercel's changing IPs anyway, so server-only storage is the control.
- **Rotate the key** if it leaks: create a new key in the Groq console, update `GROQ_API_KEY` on Vercel, redeploy, then delete the old one.
- If a Gemini key is ever used again: Google Cloud per-API quota caps (a per-minute and a per-day request quota on the Generative Language API) and a billing budget with alerts.
