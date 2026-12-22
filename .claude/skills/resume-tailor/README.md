# resume-tailor (Claude Code skill)

Paste a job posting into Claude Code and this skill scores how well you fit it, builds a tailored one-page resume as a Google Doc, reviews it like a recruiter would, keeps a master list of all your resume bullets up to date, and logs the application in a tracker sheet.

## What you need

- **Claude Code** (CLI, desktop app, or VS Code extension).
- **Google Drive connector** connected in claude.ai (Settings → Connectors). Add **Google Sheets** too if you want the application tracker.
- **Python 3** (any recent version). The skill installs python-docx into a temporary environment on its own.
- **poppler** for the one-page check: `sudo apt install poppler-utils` on Linux, `brew install poppler` on macOS. Without it the skill still works, but you'll need to check the page count yourself.

## Install

It ships with the job-finder repo. Two ways to run it:

- **Option A:** run `claude` from the job-finder folder and the skill loads automatically.
- **Option B:** to use it from any folder, link it into your personal skills once (from the job-finder folder): `ln -s "$(pwd)/.claude/skills/resume-tailor" ~/.claude/skills/resume-tailor`. It's a link, so `git pull` keeps it current and both options share one `profile.md`. On Windows, copy the folder to `%USERPROFILE%\.claude\skills\resume-tailor` instead.

## First use

Paste a job posting or say "set up my resume skill". Claude will notice `profile.md` isn't filled in and ask for your contact details, job preferences, and current resume. It then creates a `Claude-Resumes` folder in your Drive with a master resume (and, if you want it, a tracker sheet), and saves your settings in `profile.md`.

After that, just paste postings. You can also say "review my resume", or "I applied to Acme today" to update the tracker.

## Files

- `SKILL.md`: the workflow Claude follows.
- `profile.example.md`: blank settings template (committed). Claude copies it to `profile.md` on first use.
- `profile.md` and `personal/`: your own settings and resume specs. Both are gitignored, so they never get committed.
- `build_docx.py`: builds the formatted .docx that Drive converts to a Google Doc.
- `references/review.md`: the recruiter-style review checklist.
- `examples/example.json`: a sample resume spec for a made-up person.

Default formatting is one page in Garamond 10.5 pt; change it in `profile.md`.
