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
