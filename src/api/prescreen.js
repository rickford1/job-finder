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
  /\b(?:10|12|15)\+?\s*years?\s+(?:of\s+)?(?:experience|exp)\b/i,
]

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
