# Job Finder

A browser-only React app that searches job listings, scores each one against **your** resume + preferences with Claude, and ranks them by fit. Runs entirely on your machine — your resume and API keys never leave your browser except to call the APIs directly.

## What it does

1. You paste/upload your resume and write a short preferences block (location, dealbreakers, target companies).
2. It pulls jobs from **Adzuna** and/or **LinkedIn** (via Apify).
3. Each job is scored **0-100** by **Claude Haiku 4.5** with reasoning, matched skills, gaps, and dealbreakers.
4. Results rank by fit. You can mark jobs applied, dismiss ones you're not interested in, and generate tailored resume bullets for strong matches.

## Features

- **Two job sources**: Adzuna (instant API) and LinkedIn (via Apify scraper). Use either or both.
- **Smart scoring**: Claude scores each job against your resume + preferences.
- **Pre-filter**: obvious dealbreakers (clearance-required, senior/staff, academic, sales) are caught by regex before spending tokens. Customizable in `src/api/prescreen.js`.
- **Parallel scoring**: jobs scored 5 at a time — fast.
- **Caching**: scores are cached, so re-running a search is free for jobs already seen.
- **Remote handling**: Local / Remote-only / Local + Remote modes. Remote searches go nationwide so remote jobs with a far-away HQ still surface.
- **Applied tracking**: mark jobs applied; they persist across sessions.
- **Not interested**: dismiss jobs so they don't reappear in future searches.
- **Resume tailoring**: for jobs scored 75+, generate JD-specific bullet rewordings and keyword suggestions.
- **Persistent settings**: your preferences and filters save automatically.

## Setup

### Prerequisites

- **Node.js 18+** (Node 20 or 22 recommended; Vite 5 won't run on older versions)
- API keys (see below)

### Install

```bash
git clone <this-repo-url>
cd job-finder
npm install
cp .env.local.example .env.local
# edit .env.local with your keys (see below)
npm run dev
```

Open the URL it prints (usually http://localhost:5173).

## API keys

You need at minimum Adzuna + Anthropic. Apify is optional (for LinkedIn).

### 1. Adzuna (required, free)

- Sign up at https://developer.adzuna.com
- Create an app, copy the **App ID** and **App Key**
- Free tier: 250 calls/day

### 2. Anthropic (required, ~cheap)

- Get a key at https://console.anthropic.com/settings/keys
- Uses Claude Haiku 4.5 — a typical search costs a few cents

### 3. Apify (optional, for LinkedIn jobs)

- Sign up at https://apify.com (free tier: $5/month platform credit)
- Get a **Personal API token**: Settings → Integrations → Personal API tokens
- Uses the `curius_coder/linkedin-jobs-scraper` Actor at ~$1 per 1,000 results (≈ $0.025 per 25-job search)

### Fill in `.env.local`

```
VITE_ADZUNA_APP_ID=your_adzuna_app_id
VITE_ADZUNA_APP_KEY=your_adzuna_app_key
VITE_ANTHROPIC_API_KEY=your_anthropic_key
VITE_APIFY_TOKEN=your_apify_token   # optional, only for LinkedIn source
```

> **Security note:** keys ship in client JS at build time and `.env.local` is gitignored. This is a personal/local tool — **don't deploy it publicly**, since that would expose your keys.

## Saving your preferences

Two ways your preferences persist:

1. **Automatic (per-browser):** anything you type in the Preferences box is saved to your browser's localStorage and reloads next time.
2. **Durable file (recommended):** copy `public/preferences.example.txt` to `public/preferences.local.txt` and put your real preferences there. The app loads it on startup, and it's gitignored so it stays private. Click **"Reload from file"** in the app to re-pull after editing. This survives cache clears and is easy to back up or move between machines.

## Usage

1. **Resume**: upload your resume PDF (parsed in-browser) or paste the text.
2. **Preferences**: edit the box (or your `preferences.local.txt`) with your location, experience level, dealbreakers, and target companies. This drives the scoring — the more specific, the better.
3. **Filters**: set keywords, location, distance, result count, max age, work type (local/remote/both), and which source(s) to search.
4. **Search & score**. Results rank by fit. Mark applied, dismiss, or tailor your resume per job.

## Cost

Rough per-search cost at 25 jobs:
- **Claude scoring**: ~$0.04-0.08 (cheaper with caching/pre-filter)
- **Apify LinkedIn**: ~$0.025 (skip if using Adzuna only)
- **Adzuna**: free

Active daily use lands around $5-15/month total.

## Customizing

- **Scoring rubric**: `src/api/claude.js` → `SCORING_SYSTEM`
- **Pre-filter rules**: `src/api/prescreen.js` → edit/delete `RULES` to match your search
- **LinkedIn Actor**: `src/api/apify.js` → `ACTOR_ID` (swap for a different Apify scraper if you prefer)

## Tech

React + Vite, `@anthropic-ai/sdk` (browser mode), `pdfjs-dist` for in-browser PDF parsing. No backend — everything runs client-side and talks to the APIs directly.
