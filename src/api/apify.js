const APIFY_TOKEN = import.meta.env.VITE_APIFY_TOKEN
const ACTOR_ID = 'curious_coder~linkedin-jobs-scraper'
const BASE = 'https://api.apify.com/v2'

// Builds a LinkedIn jobs search URL. When `remote` is true, ignores distance/location
// and searches nationwide for remote roles (so remote jobs with a far-away HQ still surface).
function buildLinkedInUrl({ what, where, distance, maxDaysOld, remote }) {
  const params = new URLSearchParams()
  if (what) params.set('keywords', what)
  if (remote) {
    params.set('location', 'United States')
    params.set('f_WT', '2') // workplace type: remote
  } else {
    if (where) params.set('location', where)
    if (distance) params.set('distance', String(distance))
  }
  // f_TPR (time posted range) — LinkedIn expects seconds, prefixed with "r"
  if (maxDaysOld) params.set('f_TPR', `r${maxDaysOld * 24 * 60 * 60}`)
  return `https://www.linkedin.com/jobs/search/?${params.toString()}`
}

export async function searchJobs({
  what,
  where,
  distance = 25,
  resultsPerPage = 25,
  maxDaysOld = 14,
  remoteMode = 'local',
}) {
  if (!APIFY_TOKEN) {
    throw new Error('Apify token missing. Set VITE_APIFY_TOKEN in .env.local.')
  }

  // Actor accepts multiple search URLs in one run, so "both" = local + remote in a single call.
  const urls = []
  if (remoteMode === 'local' || remoteMode === 'both') {
    urls.push(buildLinkedInUrl({ what, where, distance, maxDaysOld, remote: false }))
  }
  if (remoteMode === 'remote' || remoteMode === 'both') {
    urls.push(buildLinkedInUrl({ what, where, distance, maxDaysOld, remote: true }))
  }

  const input = {
    urls,
    scrapeCompany: true,
    count: resultsPerPage,
  }

  // Run-sync-get-dataset-items blocks until the run completes and returns items.
  // Default timeout is 5 minutes which is plenty for ~25-50 results.
  const url = `${BASE}/acts/${ACTOR_ID}/run-sync-get-dataset-items?token=${APIFY_TOKEN}`
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })

  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`Apify ${res.status}: ${body.slice(0, 200)}`)
  }

  const items = await res.json()
  return (Array.isArray(items) ? items : []).map(normalize).filter((j) => j.id && j.title)
}

function normalize(item) {
  // The Actor returns fields like: jobUrl, jobTitle, companyName, companyUrl, location,
  // postedAt, description, salary, applicants, etc. Field names vary slightly between
  // Actor versions; we tolerate both common shapes.
  const id = item.id || item.jobId || item.jobUrl || item.link || ''
  const title = item.title || item.jobTitle || ''
  const company = item.companyName || item.company || item.company?.name || 'Unknown'
  const location = item.location || item.jobLocation || ''
  const description = item.description || item.jobDescription || ''
  const link = item.jobUrl || item.link || item.url || ''
  const posted = item.postedAt || item.publishedAt || item.created || ''
  const workplace = (item.workplaceType || item.workType || '').toLowerCase()
  const isRemote = workplace.includes('remote') || /\bremote\b/i.test(`${title} ${location}`)

  return {
    id: String(id).slice(0, 200),
    title,
    company,
    location,
    description,
    url: link,
    salary_min: item.salaryMin || item.salary_min || null,
    salary_max: item.salaryMax || item.salary_max || null,
    created: posted,
    category: item.category || '',
    contract_time: item.contractTime || item.employmentType || '',
    source: 'linkedin',
    isRemote,
  }
}
