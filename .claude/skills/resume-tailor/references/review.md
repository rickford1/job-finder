# Review pass

Used in two places: step 6 of the posting pipeline (reviewing your own draft) and review mode (the user asks for a review of an existing resume). The point is a recruiter's eye: what would cost the user this screen, ranked, with a concrete fix for each.

Why a separate pass matters: drafting copies whatever is in the master, including its mistakes and anything the user's content rules forbid. Review the draft as if someone else wrote it.

## Inputs

- The draft (spec JSON or the Drive PDF export) and the posting.
- For layout: render the Drive PDF export (`pdftoppm -png -r 80`) and look at it. Text alone misses one-word orphan lines, crowding and a spill to page two.
- Today's date, from the environment.

## Checklist, in order of how much each costs in a screen

1. **Posting fit.** Are the posting's minimum requirements visible, in its exact words, where true? A missing minimum requirement is the most expensive problem; say whether it's a screen-out or has a workaround (for example "AutoCAD or similar CAD" → "CAD (SolidWorks)").
2. **First six seconds.** Recruiters skim for only seconds on a first pass (TheLadders eye-tracking study, 2018; dated). Does the top of the page say "this person does this job"?
3. **Content rules** (SKILL.md and `profile.md`): confidential details, inflated verbs ("led" where they executed), anything that won't survive two minutes of questions.
4. **Facts and dates.** "Present" on ended roles, overlapping or impossible ranges, inconsistent date formats, durations that no longer add up as of today.
5. **Bullets.** Duties versus results. Employers want skills shown with examples, not listed (NACE, 2026). Prefer method + tool + scale + result; never invent the result.
6. **Spelling and styling.** Company and tool names as their owners write them, consistent dashes, tense and date format; no brackets.
7. **Buried strengths.** Better bullets for this archetype sitting unused in the master; strong facts placed too low.
8. **Layout.** One page; no one- or two-word last lines; no crowding. Use leftover space for the next-best bullet.

## Tone

Blunt. Lead with the verdict, then problems worst first. Mark each point **[Evidence]** (with source) or **[Judgment]**. Credit only specific strengths worth keeping. Every criticism comes with the fix or the rewritten line.

## Research

- **Pipeline (step 6):** the posting is the main evidence. If the archetype is new to the user, open one or two similar current postings (company career pages, Greenhouse, Lever, Workable) to see which skills recur.
- **Review mode, or a "full" review:** also use at least three field-specific sources (real postings, a professional society or university career center in the field) plus recruiter or employer surveys. Open each page you cite, note its date, and say when a source is old or sources disagree. Search on field, role and skills, never on the user's name, contact details or employer.

## Output

- In the pipeline: fix every problem you can from the master, then report the verdict and the changes in the final summary. Anything that needs an unconfirmed fact goes in "Open questions"; don't stop the pipeline for it.
- In review mode: give the verdict and ranked findings, apply the fixes (rebuild the resume, update the master), then list open questions.
