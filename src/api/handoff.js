// Helpers for jobs the user adds by hand and for handing a job to a Claude session
// (Claude Code or claude.ai) running the resume-tailor skill.

const MANUAL_JOBS_KEY = 'jobfinder:manualJobs'

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// Short, stable id from the job's identifying fields, so re-adding the same posting
// hits the score cache instead of paying to score it again.
function hashId(text) {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

// Turn the "Add job" form into the same job shape the Adzuna/Apify clients return,
// so it flows through the same prescreen + Claude scoring path.
export function normalizeManualJob({ title, company, url, location, description }) {
  const t = title.trim()
  const c = (company || '').trim() || 'Unknown'
  const loc = (location || '').trim()
  const desc = description.trim()
  return {
    id: `manual-${hashId(`${t}|${c}|${desc}`)}`,
    title: t,
    company: c,
    location: loc,
    // JobCard renders descriptions as HTML; escape pasted text and keep its line breaks.
    description: escapeHtml(desc).replace(/\n/g, '<br>'),
    url: (url || '').trim(),
    source: 'manual',
    isRemote: /\bremote\b/i.test(`${t} ${loc} ${desc}`),
  }
}

export function loadManualJobs() {
  try {
    return JSON.parse(localStorage.getItem(MANUAL_JOBS_KEY) || '[]')
  } catch {
    return []
  }
}

export function saveManualJobs(jobs) {
  localStorage.setItem(MANUAL_JOBS_KEY, JSON.stringify(jobs))
}

// Job descriptions arrive as HTML (scraped) or escaped text (manual); give Claude plain text.
export function htmlToText(html) {
  const withBreaks = String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|div|h\d)>/gi, '\n')
  const doc = new DOMParser().parseFromString(withBreaks, 'text/html')
  return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim()
}

// The text the user pastes into Claude. It names the skill, carries everything the
// skill's pipeline needs, and passes along job-finder's quick score as a head start.
export function buildClaudePrompt(job) {
  const lines = [
    'Use the resume-tailor skill on this job posting: score my fit, build a tailored one-page resume in Google Drive, update my master resume, and add it to my job tracker.',
    '',
    `Role: ${job.title}`,
    `Company: ${job.company}`,
  ]
  if (job.location) lines.push(`Location: ${job.location}${job.isRemote ? ' (remote mentioned)' : ''}`)
  if (job.url) lines.push(`Posting link: ${job.url}`)
  lines.push(`Source: ${job.source === 'manual' ? 'added by hand' : job.source || 'unknown'}`)

  if (typeof job.score === 'number' && !job.error) {
    lines.push('', `job-finder quick score (Claude Haiku, against my pasted resume): ${job.score}/100, ${String(job.verdict || '').replace(/_/g, ' ')}`)
    if (job.matched_skills?.length) lines.push(`Matched: ${job.matched_skills.join(', ')}`)
    if (job.gaps?.length) lines.push(`Gaps: ${job.gaps.join(', ')}`)
    if (job.dealbreakers?.length) lines.push(`Possible dealbreakers: ${job.dealbreakers.join('; ')}`)
    lines.push('Treat this score as a hint; do your own scoring against the master resume.')
  }

  lines.push('', 'Job description:', htmlToText(job.description) || '(none provided)')
  if (job.source === 'adzuna' && job.url) {
    lines.push('', 'Note: Adzuna only returns a snippet of the description. Open the posting link to read the full job before tailoring.')
  }
  return lines.join('\n')
}

// Clipboard write with a fallback for browsers or contexts that block the async API.
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  }
}
