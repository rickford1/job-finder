// Cheap regex pre-filter that catches obvious dealbreakers before Claude scoring,
// saving tokens and time. Each rule returns null (no hit) or a pre-score object if it triggers.
//
// These defaults are tuned for an early-career candidate avoiding clearance-required,
// senior/staff, academic, and sales roles. CUSTOMIZE THESE for your own search: edit the
// patterns and RULES below, or delete rules you don't want. When in doubt, delete a rule
// and let Claude score the job instead.

const ACTIVE_CLEARANCE_PATTERNS = [
  /\b(?:active|current)\s+(?:top\s+secret|ts\/sci|ts|secret)\s+clearance\b/i,
  /\bmust\s+(?:have|hold|possess)\s+(?:an?\s+)?(?:active|current)\s+(?:security\s+)?clearance\b/i,
  /\brequires?\s+an?\s+active\s+(?:dod\s+)?(?:security\s+)?clearance\b/i,
  /\bactive\s+(?:dod\s+)?(?:security\s+)?clearance\s+(?:is\s+)?required\b/i,
  /\bclearance\s+\(active,?\s+(?:not\s+)?eligible\)/i,
]

const STAFF_SENIOR_PATTERNS = [
  /\b(?:staff|principal|chief|director\s+of|head\s+of|vp\s+of)\s+(?:software|robotics|systems|hardware|engineering|mechanical|electrical)\s+engineer\b/i,
  /\b(?:senior|sr\.?)\s+(?:staff|principal)\s+engineer\b/i,
]

// Early-career IC search: titles that signal senior, lead, or management level.
// Matched against the job TITLE only (see prescreenJob), never the description, so
// a stray "senior" in the body text doesn't wrongly kill an otherwise junior role.
const SENIOR_TITLE_PATTERNS = [
  /\b(?:senior|sr\.?|principal|lead|distinguished)\b/i,
  // "Staff Engineer" is senior, but FFRDC "Associate Staff" (MIT LL, JHU APL) is an
  // entry-level title, so don't flag "staff" when it's preceded by "associate".
  /(?<!associate\s)\bstaff\b/i,
  /\b(?:manager|mgr\.?|director|head|chief|vp|vice\s+president)\b/i,
]

// Early-career candidate: flag any posting demanding MORE years than this.
// Bump it up if you want to see more senior stretch-roles, down to be stricter.
const MAX_YEARS_EXPERIENCE = 4

// Scan a posting for a required years-of-experience floor. Matches phrasings like
// "5+ years", "5-7 years", "minimum of 6 years", "at least 5 years of experience".
// Only counts a number if "experience"/"exp" appears shortly after it, so "5 years
// ago" or "5 year warranty" don't trip it. Returns the highest floor found, or 0.
function requiredYears(text) {
  const re = /(\d{1,2})\s*(?:\+|to|-|–|—)?\s*(?:\d{1,2})?\s*years?\b/gi
  let max = 0
  let m
  while ((m = re.exec(text)) !== null) {
    const tail = text.slice(m.index, m.index + 60).toLowerCase()
    if (/exp|experience/.test(tail)) {
      const n = parseInt(m[1], 10)
      if (!Number.isNaN(n) && n > max) max = n
    }
  }
  return max
}

const FACULTY_PATTERNS = [
  /\b(?:assistant|associate|full)\s+professor\b/i,
  /\bfaculty\s+(?:position|appointment|opening)\b/i,
  /\b(?:tenure|tenure-track)\b/i,
  /\bph\.?d\.?\s+(?:required|preferred)\b/i,
]

const SALES_BD_PATTERNS = [
  /\b(?:business\s+development|sales\s+engineer|account\s+executive|sales\s+representative)\b/i,
  /\b(?:associate\s+)?director,?\s+business\s+development\b/i,
]

const RULES = [
  {
    name: 'active_clearance_required',
    patterns: ACTIVE_CLEARANCE_PATTERNS,
    dealbreaker: 'Active security clearance required (pre-filtered).',
    score: 25,
    verdict: 'dealbreaker',
  },
  {
    name: 'staff_principal_seniority',
    patterns: STAFF_SENIOR_PATTERNS,
    dealbreaker: 'Senior/Staff/Principal+ level role (pre-filtered by seniority rule).',
    score: 20,
    verdict: 'dealbreaker',
  },
  {
    name: 'academic_faculty_role',
    patterns: FACULTY_PATTERNS,
    dealbreaker: 'Academic/faculty role (pre-filtered).',
    score: 15,
    verdict: 'dealbreaker',
  },
  {
    name: 'sales_bd_role',
    patterns: SALES_BD_PATTERNS,
    dealbreaker: 'Sales/business development role (pre-filtered).',
    score: 15,
    verdict: 'dealbreaker',
  },
]

// Run all rules on a job. Returns a pre-score object if any rule triggers, else null.
export function prescreenJob(job) {
  const haystack = `${job.title || ''}\n${job.description || ''}`

  // Years-of-experience cap: needs numeric comparison, so it runs before the regex rules.
  const years = requiredYears(haystack)
  if (years > MAX_YEARS_EXPERIENCE) {
    const msg = `Requires ~${years}+ years of experience (over the ${MAX_YEARS_EXPERIENCE}-year cap for an early-career search).`
    return {
      score: 20,
      verdict: 'dealbreaker',
      reasoning: `Pre-filtered without calling Claude. ${msg}`,
      matched_skills: [],
      gaps: [`${years}+ years experience required`],
      dealbreakers: [msg],
      usage: {},
      prescreened: true,
    }
  }

  // Seniority by title: early-career IC search, so drop postings whose TITLE signals
  // senior/lead/management level. Title only (not description) to avoid false hits.
  const title = job.title || ''
  for (const re of SENIOR_TITLE_PATTERNS) {
    if (re.test(title)) {
      const msg = `Title signals senior/lead/management level ("${title.trim()}"); early-career IC search.`
      return {
        score: 20,
        verdict: 'dealbreaker',
        reasoning: `Pre-filtered without calling Claude. ${msg}`,
        matched_skills: [],
        gaps: [],
        dealbreakers: [msg],
        usage: {},
        prescreened: true,
      }
    }
  }

  for (const rule of RULES) {
    for (const re of rule.patterns) {
      if (re.test(haystack)) {
        return {
          score: rule.score,
          verdict: rule.verdict,
          reasoning: `Pre-filtered without calling Claude. Triggered rule "${rule.name}": ${rule.dealbreaker}`,
          matched_skills: [],
          gaps: [],
          dealbreakers: [rule.dealbreaker],
          usage: {},
          prescreened: true,
        }
      }
    }
  }
  return null
}
