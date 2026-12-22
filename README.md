# Job Finder

A browser-only React app that searches job listings, scores each one against **your** resume + preferences with Claude, and ranks them by fit. 

## What it does

1. You paste/upload your resume and write a short preferences block (location, dealbreakers, target companies).
2. It pulls jobs from **Adzuna** and/or **LinkedIn** (via Apify).
3. Each job is scored **0-100** by **Claude Haiku 4.5** with reasoning, matched skills, gaps, and dealbreakers.
4. Results rank by fit. You can mark jobs applied, dismiss ones you're not interested in, and generate tailored resume bullets for strong matches.
5. Found a posting somewhere else? **Add it by hand** (title, company, link, description) and it's scored the same way.
6. **Send to Claude** copies a ready-made prompt for the [resume-tailor](#claude-handoff-resume-tailor-skill) skill, which builds a tailored one-page resume in Google Drive and updates your application tracker.

## Features

- **Two job sources**: Adzuna (instant API) and LinkedIn (via Apify scraper). Use either or both.
- **Multiple searches at once**: put one keyword query per line; each is searched separately and the results are merged and deduped.
- **Manual jobs**: paste in postings from anywhere (career pages, referrals, email). They go through the same pre-filter and scoring, stay in your list across searches, and can be dismissed like any other job.
- **Send to Claude**: one click copies a prompt with the full posting and its fit score, ready to paste into Claude Code for the resume-tailor skill.
- **Smart scoring**: Claude scores each job against your resume + preferences.
- **Pre-filter**: dealbreakers (senior/staff, academic, sales) are caught by regex before spending tokens. Customizable in `src/api/prescreen.js`.
- **Parallel scoring**: jobs scored 5 at a time 
- **Caching**: scores are cached, so re-running a search is free for jobs already seen.
- **Remote handling**: Local / Remote-only / Local + Remote modes.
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

### 2. Anthropic (required)

- Get a key at https://console.anthropic.com/settings/keys
- Uses Claude Haiku 4.5 — a typical search costs a few cents

### 3. Apify (optional, for LinkedIn jobs)

- Sign up at https://apify.com (free tier: $5/month platform credit)
- Get a **Personal API token**: Settings → Integrations → Personal API tokens
- Uses the `curius_coder/linkedin-jobs-scraper` Actor at ~$1 per 1,000 results (≈ $0.025 per 25-job search)

### Fill in `.env.local`

```bash
VITE_ADZUNA_APP_ID=your-adzuna-app-id
VITE_ADZUNA_APP_KEY=your-adzuna-app-key
VITE_ANTHROPIC_API_KEY=your-anthropic-key
VITE_APIFY_TOKEN=your-apify-token   # optional, only for LinkedIn
```


## Saving your preferences

Two ways your preferences persist:

1. **Automatic (per-browser):** anything you type in the Preferences box is saved to your browser's localStorage and reloads next time.
2. **Durable file (recommended):** copy `public/preferences.example.txt` to `public/preferences.local.txt` and put your real preferences there. The app loads it on startup, and it's gitignored so it stays private. Click **"Reload from file"** in the app to re-pull after editing. This survives cache clears and is easy to back up or move between machines.

## Usage

1. **Resume**: upload your resume PDF (parsed in-browser) or paste the text.
2. **Preferences**: edit the box (or your `preferences.local.txt`) with your location, experience level, dealbreakers, and target companies. This drives the scoring — the more specific, the better.
3. **Filters**: set keywords, location, distance, result count, max age, work type (local/remote/both), and which source(s) to search.
4. **Search & score**. Results rank by fit. Mark applied, dismiss, or tailor your resume per job.
5. **Add a job by hand** (optional): open the "Add a job by hand" panel, fill in the job title and description (company, link and location are optional), and click **Score this job**. It joins the ranked list.
6. **Send to Claude**: click it on any job card, then paste into Claude Code. See below.

## Claude handoff (resume-tailor skill)

Job Finder finds and ranks jobs. Building the actual resume happens in a Claude session running the **resume-tailor** skill, which uses Claude's Google Drive and Google Sheets connectors to:

1. score your fit against your full master resume,
2. build a tailored one-page resume as a Google Doc,
3. review it like a recruiter and fix problems,
4. update your master resume, and
5. add or update the job in your application tracker sheet.

**How to use it:**

1. Click **Send to Claude** on a job card. A prompt is copied to your clipboard with the role, company, link, location, the full description, and Job Finder's quick score and gaps.
2. Paste it into a Claude Code session (started in the job-finder folder for Option A, or anywhere for Option B; see Setup) and press enter. Claude asks before writing to your Drive.
3. Claude replies with links to the new resume and the updated tracker.

You can also paste the prompt into [claude.ai](https://claude.ai/new) if you've uploaded the skill there, though building the .docx resume needs Python and works most reliably in Claude Code.

**Setup (once):**

- The skill ships with this repo in `.claude/skills/resume-tailor/`. Pick one way to run it:
  - **Option A: from the job-finder folder (nothing to install).** Start Claude Code in this folder (`cd job-finder && claude`) and the skill loads automatically. Paste Send to Claude prompts there.
  - **Option B: from any folder.** Link the skill into your personal skills folder once, so it loads in every Claude Code session, wherever you start it:

    ```bash
    mkdir -p ~/.claude/skills
    ln -s "$(pwd)/.claude/skills/resume-tailor" ~/.claude/skills/resume-tailor   # run from the job-finder folder
    ```

    It's a link, not a copy: `git pull` updates it, and both options share the same settings file. On Windows (no `ln -s`), copy the folder to `%USERPROFILE%\.claude\skills\resume-tailor` instead, and re-copy after updates. To undo, delete the link: `rm ~/.claude/skills/resume-tailor`.
- On first use the skill asks for your details, creates a `Claude-Resumes` folder in your Drive with a master resume, and saves your settings to `.claude/skills/resume-tailor/profile.md`. That file and the skill's `personal/` folder are gitignored, so your contact details and resume specs never get committed.
- Connect **Google Drive** (and **Google Sheets** for the tracker) in claude.ai → Settings → Connectors. Claude Code uses the same connectors when you're signed in with your Claude account.

**Notes:**

- Adzuna returns only a snippet of each description. The prompt tells Claude to open the posting link for the full text, so keep links on Adzuna jobs.
- Job Finder never touches your Google account. All Drive and Sheets access goes through Claude's connectors, inside a session you can see and approve.
- Application status lives in your tracker sheet. "Mark applied" in Job Finder is local to this browser; tell Claude "I applied to X" to update the tracker.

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
- **Claude handoff prompt**: `src/api/handoff.js` → `buildClaudePrompt`

## Tech

React + Vite, `@anthropic-ai/sdk` (browser mode), `pdfjs-dist` for in-browser PDF parsing. No backend — everything runs client-side and talks to the APIs directly.
