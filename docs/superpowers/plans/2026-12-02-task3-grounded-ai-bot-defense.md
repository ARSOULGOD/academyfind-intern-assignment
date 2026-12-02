# Task 3 — Grounded Ask AI + bot defense Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ground `/api/ask-institute` strictly in institute data (single + compare), make it production-safe, and protect `/api/*` with shared rate limits, a same-origin check and an AI budget breaker, without touching crawler access to pages.

**Architecture:**
- `src/proxy.ts` runs only on `/api/:path*`. It does the same-origin check and per-IP rate limits.
- `src/lib/upstash.ts` is a tiny `fetch` client for Upstash's `/pipeline` REST endpoint. It is shared by the proxy (rate limits) and the ask route (cache and budget).
- `src/lib/ask.ts` holds the pure facts, fallback and number-check helpers, with a Node self-check.
- The route wires these together.
- One generalised client component serves both the detail page (1 institute) and the city page (compare).

**Tech Stack:** Next.js 16.4.6 App Router, React 19, TypeScript strict, Node 24 (built-in `node:test` + type stripping), Upstash REST via `fetch`, Gemini REST via `fetch`.

**Spec:** `docs/superpowers/specs/2026-12-02-task3-grounded-ai-bot-defense-design.md`. Read it first; this plan does not repeat its reasoning.

## Global Constraints

- No new npm dependencies. No test framework: self-checks use `node --test` on a `.mjs` file. tsconfig doesn't include `.mjs`, so the Next build ignores it.
- Never touch page markup, metadata, robots, sitemap or `isRichInstitute`, except the two caller edits in Task 5.
- The missing-value text is exactly `Not verified / not available`.
- Proxy matcher: `/api/:path*` only. No User-Agent exemptions anywhere.
- Limits:
  - ask: 5 per minute per IP; institutes: 20 per minute per IP;
  - AI budget: 50 per hour and 300 per day, global;
  - cache TTL 86400 s; Upstash timeout 1000 ms; Gemini timeout 10000 ms;
  - body ≤ 2048 bytes; question 3–300 characters after trimming; slug `^[a-z0-9-]{1,80}$`; page size 10.
- Env vars:
  - `GEMINI_API_KEY`, server only. Remove every `NEXT_PUBLIC_GEMINI_API_KEY` reference.
  - Upstash: `KV_REST_API_URL` and `KV_REST_API_TOKEN`. These names are assumed; Task 7 confirms them against Vercel.
- Upstash failure: rate limit fails **open**, AI budget fails **closed**.
- Every error response is JSON `{ error: string }` with no internals and no key fragments. Success from ask is `{ answer: string }`.
- Commit on `main` locally. **Do not push** until Task 7: pushing to `personal` auto-deploys. Never push to `origin`.
- Don't commit `next-env.d.ts` changes or `AGENTS.md`.

## Review Focus

1. **A real browser POST from our page must pass the proxy.** Chrome sends `Sec-Fetch-Site: same-origin`; old Safari sends only `Origin`. Pinned by Task 2's curl checks and Task 5's browser check.
2. **Crawler User-Agents with no Sec-Fetch headers fetching pages must get a plain 200.** A wrong matcher would 403 Googlebot. Pinned by a Task 2 curl check.
3. **A compare answer that quotes a fee as "₹1,62,000" must pass the number check.** Commas and the ₹ sign must not cause a false reject. Pinned by a Task 1 self-check case.
4. **A Gemini 200 with no text or a blocked candidate must fall back, not return "".** Pinned by a Task 3 review instruction: the route treats an empty answer as failure.
5. **Same institute picked in both compare dropdowns** must send one slug, not a duplicate that gets a 400. Pinned by a Task 5 browser check.

---

### Task 1: Pure ask helpers + self-check

**Files:**
- Create: `src/lib/ask.ts`
- Test: `scripts/ask.test.mjs`

**Interfaces:**
- Consumes: `Institute` type from `src/lib/institutes.ts`, imported with **`import type` only**. Node must be able to run this file directly, so it has no runtime imports and no `@/` alias.
- Produces:
  - `export const MISSING = "Not verified / not available";`
  - `export function factsText(insts: Institute[]): string`: the full facts block given to the model. Per institute: name, city, exam, address, annual fee, batch size, rating, hostel, scholarship, founded year, description, highlights, FAQs.
    - The fee is formatted `₹${n.toLocaleString("en-IN")}`.
    - The rating is shown as `${rating} (${reviewCount} reviews)` only when `rating !== null && reviewCount > 0`.
    - Booleans are written `Yes` / `No`.
    - Every null, a zero-review rating, and empty `highlights` or `faqs` become `MISSING`.
  - `export function factsFallback(insts: Institute[]): string`: a lead line, then one line per institute with name, annual fee, batch size, hostel, scholarship and rating, using the same formatting and `MISSING`. Lines are joined with `\n`.
  - `export function onlyKnownNumbers(answer: string, facts: string): boolean`: true if every number in `answer` appears among the numbers in `facts`.

- [ ] **Step 1: Write `scripts/ask.test.mjs`** with `node:test` and `node:assert/strict`, importing from `../src/lib/ask.ts`. Fixtures are an inline rich object (Allen's values from `src/data/institutes.json`) and an inline thin object (all nullable fields null, `reviewCount: 0`, empty arrays). Tests:
  - `factsText rich`: includes `₹1,62,000`, `180`, `4.6 (1420 reviews)`, `Hostel: Yes`.
  - `factsText thin`: the fee, batch size, rating, hostel, scholarship and founded-year lines each contain `MISSING` (assert `MISSING` occurs ≥ 6 times), and contain no `null` and no `undefined`.
  - `factsFallback`: one line per institute plus the lead line (rich and thin → 3 lines); the thin line contains `MISSING`.
  - `onlyKnownNumbers`, against `factsText([rich])`:
    - `"Allen's fee is ₹1,62,000 and batch size is 180."` → true
    - `"Rating 4.6 from 1,420 reviews."` → true
    - `"The fee is about ₹1,50,000."` → false
    - `"About 1.62 lakh."` → false
    - `"Hostel fee: Not verified / not available."` → true (no numbers)

- [ ] **Step 2: Run** `node --test scripts/ask.test.mjs`. Expected: FAIL, because the module isn't found.

- [ ] **Step 3: Implement `src/lib/ask.ts`.** Number extraction for `onlyKnownNumbers`: match `/\d[\d,]*(?:\.\d+)?/g`, strip commas from each match, and compare as strings against a `Set` built the same way from `facts`.

- [ ] **Step 4: Run** `node --test scripts/ask.test.mjs`. Expected: all pass. Then run `npx tsc --noEmit`. Expected: no errors.

- [ ] **Step 5: Commit** `feat(ask): pure facts/fallback/number-check helpers with node self-check`.

---

### Task 2: Upstash client + proxy (same-origin, rate limits)

**Files:**
- Create: `src/lib/upstash.ts`, `src/proxy.ts`
- Modify: `.env.example`

**Interfaces:**
- Produces: `export async function redis(commands: (string | number)[][]): Promise<unknown[] | null>`.
  - POSTs `JSON.stringify(commands)` to `${KV_REST_API_URL}/pipeline` with `Authorization: Bearer ${KV_REST_API_TOKEN}` and `signal: AbortSignal.timeout(1000)`.
  - Returns each item's `result`.
  - Returns `null` if an env var is missing, the response is non-2xx, any item has `error`, or anything throws. It never throws.
- Produces: `src/proxy.ts`, exporting `async function proxy(req: NextRequest)` and `config = { matcher: "/api/:path*" }`.

- [ ] **Step 1: Implement `redis()`** in `src/lib/upstash.ts`, as above.

- [ ] **Step 2: Implement `proxy()`**:
  - **Same-origin.**
    - If `sec-fetch-site` is present, it must equal `same-origin`.
    - If it is absent, allow only a `POST` whose `new URL(origin).host === req.headers.get("host")`. Guard the `URL` parse with try/catch, and treat a missing or invalid origin as a failure.
    - On failure return `NextResponse.json({ error: "Forbidden" }, { status: 403 })`.
  - **Rate limit.**
    - The limit is `{ "/api/ask-institute": 5, "/api/institutes": 20 }[pathname] ?? 20`.
    - The IP is the first comma-separated entry of `x-forwarded-for`, trimmed, else `x-real-ip`, else `"unknown"`.
    - The key is `rl:${pathname}:${ip}:${Math.floor(Date.now() / 60000)}`, and the pipeline is `[["INCR", key], ["EXPIRE", key, 60]]`.
    - If the result is `null`, call `NextResponse.next()` (fail open). If the count is over the limit, return 429 `{ error: "Too many requests" }` with the header `Retry-After: 60`.
  - Otherwise call `NextResponse.next()`.

- [ ] **Step 3: Update `.env.example`.**
  - Replace the `NEXT_PUBLIC_GEMINI_API_KEY=` line with `GEMINI_API_KEY=`, with a comment saying it is server-only and must never get a `NEXT_PUBLIC_` prefix.
  - Add `KV_REST_API_URL=` and `KV_REST_API_TOKEN=`, with a comment saying they are set by the Vercel Upstash integration.
  - Keep `NEXT_PUBLIC_SITE_URL`.

- [ ] **Step 4: Build and verify.**
  - Run `npm run build`. Expected: success, with the proxy listed, and the coaching and institute routes still `●`.
  - Run `npx next start -p 3100` in the background.
  - Then run these curls (no Upstash env, so rate limits fail open):
    - `curl -s -o /dev/null -w '%{http_code}' 'localhost:3100/api/institutes?city=kota&exam=jee'` → `403`
    - same with `-H 'Sec-Fetch-Site: cross-site'` → `403`
    - same with `-H 'Sec-Fetch-Site: same-origin'` → `200`
    - `curl -s -o /dev/null -w '%{http_code}' -X POST localhost:3100/api/ask-institute -H 'Content-Type: application/json' -d '{}'` → `403`
    - same POST with `-H 'Origin: http://localhost:3100'` → not `403`; the route answers, which is any of 200/400/500 at this point
    - for each User-Agent in `Googlebot/2.1`, `GPTBot/1.0`, `ClaudeBot/1.0`, `Google-Extended`: `curl -s -o /dev/null -w '%{http_code}' -A "$UA" localhost:3100/coaching/kota/jee` and `/institute/allen-career-institute-kota` → `200`
  - Stop the server.

- [ ] **Step 5: Commit** `feat(security): proxy on /api with same-origin check and Upstash per-IP rate limits`.

---

### Task 3: Rewrite `/api/ask-institute`

**Files:**
- Modify: `src/app/api/ask-institute/route.ts` (full rewrite)

**Interfaces:**
- Consumes: `redis()` (Task 2); `MISSING`, `factsText`, `factsFallback`, `onlyKnownNumbers` (Task 1); `getInstituteBySlug`, `isRichInstitute`, `Institute` from `@/lib/institutes`.
- Produces: `POST` taking `{ slugs: string[], question: string }` and returning 200 `{ answer }`, or `{ error }` with 400/404/413.

- [ ] **Step 1: Implement `POST`.** Use the validation order and status codes exactly as in the spec ("`/api/ask-institute` (rewrite)"):
  - read the body with `await req.text()`;
  - reject with 413 if `Buffer.byteLength(raw) > 2048`;
  - then the JSON parse, then the `slugs` and `question` rules, with an unknown slug → 404 and mixed city/exam → 400.

  Then the flow:
  1. any thin institute → `factsFallback`;
  2. cache `GET` on `ask:v1:${sha256(sortedSlugs.join(",") + "|" + normalisedQuestion)}` (`node:crypto` `createHash`) → a hit returns it;
  3. no `GEMINI_API_KEY` → fallback;
  4. budget pipeline `[["INCR", h], ["EXPIRE", h, 3600], ["INCR", d], ["EXPIRE", d, 86400]]`, with `h = ai:h:${new Date().toISOString().slice(0, 13)}` and `d = ai:d:${new Date().toISOString().slice(0, 10)}`; a `null` result, or h > 50, or d > 300 → fallback;
  5. the Gemini call;
  6. an empty or whitespace answer, or `!onlyKnownNumbers(answer, facts)` → fallback;
  7. `SET key answer EX 86400` (ignore the result) → `{ answer }`.

  Wrap steps 5–7 in try/catch: on error, `console.error` the message only and return the fallback.

- [ ] **Step 2: Gemini request.**
  - POST `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent` with headers `Content-Type: application/json` and `x-goog-api-key: <key>`, and `signal: AbortSignal.timeout(10000)`.
  - Body:
    - `systemInstruction: { parts: [{ text: RULES + "\n\nFACTS:\n" + facts }] }`
    - `contents: [{ role: "user", parts: [{ text: question }] }]`
    - `generationConfig: { temperature: 0, maxOutputTokens: 300, thinkingConfig: { thinkingBudget: 0 } }`
  - Read the answer from `candidates[0].content.parts`, joining every part's `text`.
  - `RULES` are the six rules from the spec's "Rules given to the model", with `MISSING` interpolated.
  - Delete the old prompt, the `keyPrefix` and all `NEXT_PUBLIC_GEMINI_API_KEY` handling.

- [ ] **Step 3: Build and verify without keys.** Run `npm run build`, then `npx next start -p 3100`. Every curl uses `-H 'Sec-Fetch-Site: same-origin' -H 'Content-Type: application/json' -X POST localhost:3100/api/ask-institute -w ' %{http_code}'`:
  - a body of 2100 × `a` → `413`
  - `-d 'nope'` → `400`
  - `{"slugs":["a","b","c"],"question":"fees?"}` → `400`
  - `{"slugs":["allen-career-institute-kota","<a delhi/neet slug>"],"question":"fees?"}` → `400`
  - `{"slugs":["no-such"],"question":"fees?"}` → `404`
  - a question of 301 characters → `400`; `"ab"` → `400`
  - `{"slugs":["patna-horizon-jee"],"question":"fees?"}` → `200`, with a body containing `Not verified / not available`
  - `{"slugs":["allen-career-institute-kota"],"question":"fees?"}` → `200` fallback containing `₹1,62,000` (no key and no Upstash)
  - `grep -r "keyPrefix\|NEXT_PUBLIC_GEMINI" src .env.example` → no output
  - Stop the server.

- [ ] **Step 4: Commit** `feat(ask): grounded answers, validation, Upstash cache + budget breaker, facts fallback`.

---

### Task 4: Lock down `/api/institutes`

**Files:**
- Modify: `src/app/api/institutes/route.ts`

**Interfaces:**
- Consumes: `getCityExamCombos`, `getInstitutesByCityAndExam` from `@/lib/institutes`.
- Produces: `GET ?city&exam[&page]` returning `{ institutes: Pick<Institute, "slug" | "name" | "address" | "annualFeeInr" | "batchSize" | "rating" | "reviewCount">[], page: number, totalPages: number }`.

- [ ] **Step 1: Implement.**
  - `city` and `exam` must match `^[a-z-]{1,40}$`, else 400.
  - The pair must be in `getCityExamCombos()`, else 404.
  - `page` is absent (= 1) or `^[1-9]\d{0,4}$`, else 400.
  - Page size 10, `totalPages = Math.ceil(n / 10)`. Map rows to the 7 fields.

- [ ] **Step 2: Build and verify.** Run `npm run build`, then `npx next start -p 3100`, then these curls with `-H 'Sec-Fetch-Site: same-origin'`:
  - no params → `400`; `city=Kota&exam=jee` → `400`; `city=mars&exam=xyz` → `404`; `page=0` → `400`
  - `city=kota&exam=jee` → 200 with `totalPages` 1 and 5 rows; check with `| python3 -c` that every row's keys equal exactly the 7 listing fields
  - `city=kota&exam=jee&page=2` → 200, `institutes: []`
  - Stop the server.

- [ ] **Step 3: Commit** `feat(security): lock down /api/institutes (required pair, listing fields, pagination)`.

---

### Task 5: Ask box handles errors + compare on city pages

**Files:**
- Modify: `src/components/InstituteAiSummary.tsx`, `src/app/institute/[slug]/page.tsx` (the one JSX line for the component), `src/app/coaching/[city]/[exam]/page.tsx` (an import plus a block after the card grid)

**Interfaces:**
- Produces: `default function InstituteAiSummary({ institutes }: { institutes: { slug: string; name: string }[] })`.

- [ ] **Step 1: Component.**
  - **Compare mode.** It is on when `institutes.length >= 2`.
    - The heading is `Compare institutes with AI`; otherwise it stays `Ask AI about {institutes[0].name}`.
    - It shows two `<select>`s, each with a visible or `aria-label` label ("First institute" / "Second institute"), defaulting to `institutes[0].slug` and `institutes[1].slug`.
    - It sends `slugs = a === b ? [a] : [a, b]`. Single mode sends `[institutes[0].slug]`.
  - **Input:** `maxLength={300}`.
  - **The answer `div`** gets `whitespace-pre-line`, so the fallback's lines render.
  - **`handleAsk`:**
    - `res.status === 429` → `Too many questions — please wait a minute and try again.`
    - another non-OK status → `data.error` if the body is JSON, else `Something went wrong. Please try again.`
    - a JSON parse failure or rejected fetch → `Couldn't reach the server. Please try again.`
    - `setLoading(false)` stays in `finally`.
  - Everything else (styles, placeholder, button) is unchanged.

- [ ] **Step 2: Callers.**
  - Detail page: `<InstituteAiSummary institutes={[{ slug: inst.slug, name: inst.name }]} />`.
  - City page: after the grid `div`, compute `const rich = institutes.filter(isRichInstitute)`. When `rich.length >= 2`, render the component with `rich.map(({ slug, name }) => ({ slug, name }))`.

- [ ] **Step 3: Build and verify.**
  - Run `npm run build`. Expected: routes still `●`.
  - Then `npx next start -p 3100` and:
    - `curl -s localhost:3100/coaching/kota/jee | grep -c 'Compare institutes with AI'` → `1`
    - same for `/coaching/delhi/neet` → `1`; `/coaching/delhi/upsc` and `/coaching/patna/jee` → `0`
    - `curl -s localhost:3100/institute/allen-career-institute-kota | grep -c 'Ask AI about'` → `1`
  - **Browser** (claude-in-chrome or the user):
    - on Allen's page, ask "fees?" → a multi-line facts answer;
    - on `/coaching/kota/jee`, pick the same institute twice and ask → an answer, not a 400.
  - Stop the server.

- [ ] **Step 4: Commit** `feat(ui): ask box handles 429/errors, compare box on city pages`.

---

### Task 6: DECISIONS.md

**Files:**
- Modify: `DECISIONS.md`

- [ ] **Step 1: Append three sections.**
  - **`## Task 3 — Change log`.** Use the same per-file format as Task 1 (What / Why / Thought process / Why not the alternatives) for every file changed in Tasks 1–5, and include the three user-picked approaches from the spec.
  - **`## Task 3 — Honest limits`.** The six bullets from the spec's DECISIONS section.
  - **`## Task 3 — Stopping a live attack at the infra level`.** The spec's write-up: Vercel WAF, Cloudflare (Turnstile, verified bots, why a UA is not proof), Google Cloud quota caps, key restriction, budget alerts, rotation, and the ordered incident steps.

  In the Task 1 "Known risks", change the "API routes are not fixed yet (Task 3)" bullet to say they were fixed in Task 3, linking to the new section. Don't change other Task 1 text.

- [ ] **Step 2: Verify.** Run `grep -n "Task 3" DECISIONS.md`. Expected: the three headings plus the updated bullet.

- [ ] **Step 3: Commit** `docs: Task 3 decisions, limits and infra-level attack write-up`.

---

### Task 7: Live-key verification and deploy (needs the user)

**Pause and ask the user** to:
1. add Upstash for Redis from the Vercel Marketplace and report the env var names it set;
2. add `GEMINI_API_KEY` on Vercel;
3. put the Upstash and Gemini values in `.env.local`.

If the Upstash names differ from `KV_REST_API_URL` / `KV_REST_API_TOKEN`, update `src/lib/upstash.ts` and `.env.example`, and commit `fix: use Vercel Upstash env var names`.

- [ ] **Step 1: Local checks with real env.** Run `npm run build && npx next start -p 3100`. Ask curls with the same-origin header:
  - Allen, "what is the hostel fee?" → the answer contains `Not verified / not available`.
  - The same request again → the same answer, and the `ai:d:<today>` count (read with the `redis` pipeline `[["GET", d]]` via a one-off `node -e`, or the Upstash console) did not increase.
  - A compare of two Kota rich slugs with "compare fees" → an answer naming both, or the facts fallback. Note which, and note the reason if it fell back.
  - Send 6 asks in a row from one shell → the 6th is `429`.
  - If Gemini answers with a model-not-found error (the server log shows it), switch the model name to the current Flash model, note it in DECISIONS.md, and commit.

- [ ] **Step 2: Key never reaches the client.** Run `grep -rl "$GEMINI_API_KEY" .next/static` (with the value from `.env.local`) and `grep -rl GEMINI .next/static`. Expected: no output for either.

- [ ] **Step 3: Deploy.** Run `git push personal main`, then wait for Vercel. On `https://academyfind-intern-assignment.vercel.app`, repeat these checks:
  - the four crawler User-Agent page curls → 200;
  - the 403 curls;
  - one real ask;
  - the 6th-request 429;
  - the browser check of both boxes.

- [ ] **Step 4: Update CLAUDE.md.** Tick Task 3 in Progress, add anything learned (env var names, the model if it changed), and commit `docs: CLAUDE.md progress after Task 3`. Then `git push personal main`.
