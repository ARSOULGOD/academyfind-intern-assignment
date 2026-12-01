# AcademyFind — Intern Take-Home Challenge

**Timeframe:** 48–72 hours (expected effort: ~4–5 hours)  
**AI Policy:** You are encouraged to use Claude Code, Cursor, ChatGPT, or any AI tool. We care about your **debugging, engineering judgment, SEO/AI visibility thinking, and ownership**—not typing speed. However, you are **100% responsible for every line you ship** and will defend it live.

---

## Setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

---

## Task 1: Fix the Broken Staging Repo (Web + Cloud + Indexing)
The previous developer left. Our staging site loads in Chrome, but Google isn’t indexing our city/exam pages, AI bots see empty content, and our API/cloud bill is spiking. **We will not list the bugs**—your job is to audit the repo, find what’s broken, fix it, and deploy it live to **Vercel**.

**Business Constraint (Read Carefully):**  
We have 15,000 institutes in our dataset, but ~70% only have a name and address (no fees, no reviews, no faculty/course details—see the thin entries in `src/data/institutes.json`). Our Vercel, database, and LLM budgets are tight.  
**Your call:** Decide how `sitemap.xml`, `robots.txt`, indexing (`noindex`/canonical), and AI generation should handle thin vs. rich institute pages—**implement your rule in code** and explain why in `DECISIONS.md`.

---

## Task 2: Live AI Visibility (GEO) Audit on `academyfind.com` (With Proof)
Do **not** write generic SEO theory. Run real checks and include **screenshots** in `DECISIONS.md` (or a linked folder):
1. **Test 3 Real Student Prompts** on **ChatGPT, Claude, and Gemini** (e.g., *"Best JEE coaching in Kota with fees"*, *"Top NEET coaching in Delhi under 1.5L"*, *"Compare Allen vs Resonance for JEE"*).
   - Attach screenshots of the answers + citations.
   - Explain *specifically* why competitors (Shiksha, Justdial, Collegedunia, Reddit, etc.) got cited over `academyfind.com`.
2. **Inspect `academyfind.com` Directly:**
   - Check our live `robots.txt`, `sitemap.xml`, View Page Source / `curl` output, and Schema/JSON-LD.
   - List the **Top 5 highest-impact fixes** we should ship in the next 30 days to rank higher on Google **and** get recommended by AI assistants.

---

## Task 3: Grounded "Ask AI" Endpoint & Bot-Attack Defense
1. **Grounded AI (`/api/ask-institute`):**
   Fix/upgrade `/api/ask-institute` so students can ask questions about an institute (or compare two institutes on a city page):
   - **Zero Hallucinations:** It must answer **strictly** from the institute data provided. If fees, hostel, or batch size are missing, it must explicitly say *"Not verified / not available"* instead of guessing.
   - **Production-Safe:** Server-only keys, strict input/length validation, response caching, and graceful fallback if the AI API fails.
2. **Stop Bot Attacks & Scraping (Without Hurting SEO/GEO):**
   Bots are hammering `/api/ask-institute` (draining LLM credits) and scraping `/api/institutes` for our entire dataset.
   - **In Code:** Add real protection to your API routes (e.g., per-IP rate limiting, request/payload limits, suspicious-bot/origin checks, pagination/field-filtering or locking down `/api/institutes`, and a daily/hourly AI budget circuit-breaker).
   - **Crucial Rule:** Your anti-bot protection must **never block `Googlebot`, `GPTBot`, `ClaudeBot`, or `Google-Extended`** from crawling `/coaching/*` and `/institute/*`.
   - **In `DECISIONS.md`:** Explain how you would stop a live bot/DDoS/scraping attack on `academyfind.com` at the infra level (Vercel WAF / Cloudflare Turnstile / GCP API quota caps).

---

## Task 4: Mandatory 3-Minute "Live Terminal" Loom (No Slides, No Script)
Record a **3–4 minute** screen + voice video (Loom / Google Drive) doing **these 3 things live on camera**:
1. **Prove Crawlability:** Run `curl -s <your-vercel-url>/coaching/kota/jee` (or open **View Page Source** + **DevTools Network**) to prove that SSR HTML, `<title>`/canonical metadata, and JSON-LD are actually in the raw server response.
2. **Explain One Fix & One Risk:** Open one file you fixed, explain *why* you wrote it that way, and name **one thing that could still break in production** on `academyfind.com`.
3. **Walk Through One Live AI Screenshot:** Show one ChatGPT/Gemini screenshot from Task 2 and explain your #1 action to beat the competitor it cited.

---

## Submission Checklist
Reply with:
1. **GitHub Repo Link** (clean commits + `DECISIONS.md` covering your thin-page rule, cloud/cost protections, and `academyfind.com` GEO audit with screenshots).
2. **Live Vercel URL**.
3. **3–4 Minute Loom Link** (submissions without the live-terminal Loom won't be reviewed).
