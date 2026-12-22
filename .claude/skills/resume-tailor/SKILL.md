---
name: resume-tailor
description: End-to-end job-application pipeline. Use whenever the user pastes a job posting or link, asks how well they fit a role, asks to tailor, review, critique, fix or improve a resume (including "is my resume any good" or a teardown), wants a cover letter or interview prep for a specific role, mentions their master resume or resume Drive folder, or reports an application update ("applied to X", "got rejected", "have an interview") for their job tracker sheet. Runs scoring, tailoring, a recruiter-style review, fixes, the Google Drive build, the master update and the tracker row on its own.
---

# Resume tailor

This skill takes a job posting from paste to a finished, reviewed, one-page resume in Google Drive, keeps a master resume current, and logs each application in a tracker sheet. It runs end to end without stopping for approval: it stops only for facts it needs from the user, and collects those as questions at the end.

This skill ships inside the job-finder repo (`.claude/skills/resume-tailor/`), so it loads whenever Claude Code runs in that folder, or in any folder if the user linked it into `~/.claude/skills/` (see README). Job-finder's **Send to Claude** button copies a prompt that starts "Use the resume-tailor skill on this job posting"; treat a prompt like that as a new posting for the pipeline below, and the job-finder score it carries as a hint only.

Everything personal (contact details, Drive IDs, job preferences, personal content rules) lives in `profile.md` next to this file. **Read `profile.md` first, every time.** `profile.md` and the `personal/` folder are gitignored: they hold one user's private data and never get committed. `profile.example.md` is the blank template that is committed. Personal working files (that user's own resume specs, notes) go in `personal/`, never in `examples/`.

## First-run setup

If `profile.md` doesn't exist, copy `profile.example.md` to `profile.md` first. If `profile.md` still contains `<FILL IN>` placeholders, or its Drive IDs are blank, run setup before anything else:

1. Ask the user for their contact details, job preferences, and formatting preferences (offer the defaults in `profile.md`). Ask in one message, not one question at a time.
2. Ask for their current resume: a Google Drive file, a pasted resume, or a PDF path.
3. With the Google Drive connector, create a folder named `Claude-Resumes` (`create_file` with `contentMimeType: application/vnd.google-apps.folder`). Record its ID.
4. Build the **master resume** from their resume (see "Master resume" below) and save it in that folder.
5. Optional: create a Google Sheet named `Job Application Tracker` in the folder with the columns listed under "Tracker", and record its ID. Skip it if the user doesn't want one.
6. Write everything into `profile.md`, replacing the placeholders. Show the user what you recorded.

If the Google Drive tools aren't loaded, run ToolSearch with `claude_ai_Google_Drive` (and `claude_ai_Google_Sheets` for the tracker). If that fails, tell the user to connect Google Drive in their claude.ai connector settings.

## Master resume

A Google Doc in the folder titled `Master Resume — <Name>`. It's a bullet bank, not a resume to send:

- **How to use** section with a tag legend. Tags are job archetypes that fit the user's field (for example SWE, DATA, PM, MECH, TEST, SALES-ENG); pick 4–6 that match their target roles.
- **Experience**: every role, with every true bullet, each tagged with the archetypes it serves. Current roles can hold many bullets; the one-page resume picks 2–5.
- **Projects**, **Education**, **Skills inventory** (skill, level, evidence for it).
- **Interview stories**: a table of situation, action, result, and which questions each answers.
- **Consistency checks**: places where the user's old resumes disagree (titles, dates, claims). Pick one answer for each.
- **Tailored versions**: one entry per company and role, recording which bullets were used and the review verdict.

When the user gives more history (old resumes, a portfolio, a work log), read it and add bullets that aren't already in the master. Only true facts from the user's own material go in.

## Pipeline for a new posting

Post a one-line status before long steps (research, each Drive build) so the user can see where you are.

1. **Read the master** from Drive (search the folder for its title; the ID changes on every update).
2. **Score fit 0–100** and say what the job actually is in one sentence.
3. **Requirements table**: each requirement vs. the user's evidence from the master. Gaps worst first, each marked screen-out or workaround.
4. **Dealbreakers**: flag anything against the preferences in `profile.md` (travel, seniority, location, clearance, etc.). If one is a clear dealbreaker, say so, record it in the tracker as "Not pursuing" (step 9), and stop. Borderline cases: flag and continue.
5. **Draft** a JSON spec from the master's bullets for the best-matching archetype tag, following the master's tailored version if one exists for this company.
6. **Review the draft** with `references/review.md`, then fix every problem you can from the master.
7. **Build in Drive** (see Formatting), verify one page from the Drive PDF, fix spills, and trash failed drafts. If a resume for the same company and role already exists in the folder, build the new one first, then trash the old one.
8. **Update the master** (see Drive limits): add or refresh the version under "Tailored versions", record the review verdict in one line, add any new true bullets.
9. **Update the tracker** (if `profile.md` has a tracker ID). Read it, find the row by Company and Role, update it in place, or write the next empty row. Set Fit, Location, Posting link, Date found (today, for a new row), Resume used as `=HYPERLINK("<doc url>","<doc title>")`, and Next step / notes. Status: "Resume ready" after a build, "Not pursuing" after a dealbreaker stop. Only move Status forward from Interested/Tailoring; never overwrite Applied, Interviewing, Offer, Rejected or Withdrawn, and never mark something Applied unless the user says they applied. Write dates as `M/D/YYYY`. Read the rows back to verify.
10. **Final summary**: links to the resume, master and tracker; fit score; the review verdict in two or three sentences; what changed; and **Open questions**: every fact you couldn't confirm. Offer to rebuild once they answer.

Unconfirmed facts never go in a resume. Leave the claim out, or use the closest true wording, and list it under Open questions.

## Review mode

When the user asks to review, critique or fix an existing resume (no new posting), follow `references/review.md`: verdict and ranked findings first, then apply the fixes the same way as steps 6–10.

## Tracker

Columns A–K: Company, Role, Posting link, Location, Fit (0–100), Status, Date found, Applied, Date applied, Resume used, Next step / notes. Status options: Interested, Tailoring, Resume ready, Applied, Interviewing, Offer, Rejected, Withdrawn, Not pursuing. Make Status a dropdown when creating the sheet.

When the user says they applied, heard back, interviewed, got rejected or dropped a role, update that row's Status (and Date applied when they applied, today unless they give a date) and add a short note. Edit the sheet in place; never recreate it.

## Resume formatting

Defaults (the user can override them in `profile.md`):

- **Exactly one page.** Verify; never assume.
- Font and size from `profile.md` (default Garamond, 10.5 pt body; name 18 pt bold).
- Layout: name centered bold; contact line centered; section headers bold caps with a rule under them; for each role, company bold on the left with location right-aligned, then title bold with dates right-aligned, then bullets.
- Section order: Work Experience, Projects, Education, Skills. Summary only if `profile.md` says so.
- Dates as `Mon YYYY – Mon YYYY` or `– Present`, consistent everywhere.
- No brackets, tags, or notes in a resume that will be sent.

How to build it. Use .docx, not HTML: HTML uploads ignore page margins, and HTML-to-docx conversion breaks the two-column rows.

1. Write a JSON spec in the scratchpad. The format is in the docstring of `build_docx.py` next to this file; `examples/example.json` is a full one-page example (a made-up person). Also check `personal/` for the user's own past specs (better starting points for their field), and save each new spec there as `personal/<company>_<role>.json`.
2. Build: `python3 -m venv <scratchpad>/venv && <scratchpad>/venv/bin/pip install -q python-docx` (once per session), then `<scratchpad>/venv/bin/python <job-finder repo>/.claude/skills/resume-tailor/build_docx.py spec.json out.docx` (use the absolute path).
3. Run `sha256sum out.docx`, then call the Drive `create_file` with `parentId` = the resume folder, `contentMimeType: application/vnd.openxmlformats-officedocument.wordprocessingml.document`, and `base64Content: "sha256:<hash>:<absolute path>"`. Drive converts it to a Google Doc.
4. Run `download_file_content` with `exportMimeType: application/pdf`.
5. Verify: `pdfinfo` shows `Pages: 1`; `pdffonts` lists the chosen font (Arial or Times New Roman may also appear for bullet glyphs; that's fine); render with `pdftoppm -png -r 90` and look at the image. If `pdfinfo`/`pdftoppm` are missing, tell the user to install poppler-utils (Linux) or poppler (macOS: `brew install poppler`), and ask them to check the page count in Google Docs meanwhile.
6. If it spills over, first shorten bullets whose last line holds only a word or two (each saves a line), then cut the weakest bullet (oldest role first). Don't shrink the font or margins below the profile's settings. Upload each attempt as a new file and trash the failed drafts.

Page counts from a local LibreOffice render are unreliable if the font isn't installed locally. Always verify through the Drive PDF export.

## Content rules

- Facts come only from the master, the user's own documents, or the user. Never invent numbers, titles, or results; ask instead.
- Every bullet must hold up to two minutes of interview questions. Flag inflated claims (for example "led" where the user executed).
- Names as their owners write them (company and tool names, capitalization).
- Use the posting's exact keywords where true.
- Follow the extra rules in `profile.md` (confidential employer details, claims to avoid, preferences the user has stated).
- When the user corrects you or states a preference ("no summary", "don't list X"), add it to `profile.md` under Personal content rules so it sticks.

## Drive limits

- The Drive connector can't edit the text of an existing doc; `update_file` changes only metadata. To update the master: read it, write the whole new version as Markdown in the scratchpad, `sha256sum` it, `create_file` with `contentMimeType: text/markdown` and `base64Content: "sha256:<hash>:<absolute path>"` and the same title, verify it (`download_file_content` with `exportMimeType: text/plain`), then `trash_file` the old one. Tell the user the new link.
- To get the current master as an editable file, use `download_file_content` with `exportMimeType: text/markdown`: it saves clean Markdown with real table header rows. Unescape `\[ \] \& \* \+ \$ \. \-`, edit, and re-upload. Scratchpad copies may be gone between sessions, so download fresh each time.
- When rebuilding from `read_file_content` output instead, unescape `\*\*` and `\[` first, or the escaping compounds on every round trip. `search_files` full-text results lag and can show the old file; verify by downloading.
- `create_file` reports `fileSize: "1"` for converted docs; that's normal.
- The connector can usually only change or trash files it created. Never trash, move, or edit the user's original files outside the resume folder.
