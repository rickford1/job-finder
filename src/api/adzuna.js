const APP_ID = import.meta.env.VITE_ADZUNA_APP_ID
const APP_KEY = import.meta.env.VITE_ADZUNA_APP_KEY
const BASE = 'https://api.adzuna.com/v1/api/jobs'

export async function searchJobs({
  country = 'us',
  what,
  where,
  distance = 25,
  resultsPerPage = 25,
  page = 1,
  maxDaysOld = 14,
  remoteMode = 'local',
}) {
  if (!APP_ID || !APP_KEY) {
    throw new Error('Adzuna credentials missing. Set VITE_ADZUNA_APP_ID and VITE_ADZUNA_APP_KEY in .env.local.')
  }

  const params = new URLSearchParams({
    app_id: APP_ID,
    app_key: APP_KEY,
    results_per_page: String(resultsPerPage),
    max_days_old: String(maxDaysOld),
  })
  if (what) params.set('what', what)
  // Adzuna has no real remote filter. For remote-only, search "remote" nationwide
  // (drop the location + distance restriction so far-HQ remote roles aren't excluded).
  if (remoteMode === 'remote') {
    params.set('what_phrase', 'remote')
  } else {
    if (where) params.set('where', where)
    if (distance) params.set('distance', String(distance))
  }

  const url = `${BASE}/${country}/search/${page}?${params.toString()}`
  const res = await fetch(url)
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`Adzuna ${res.status}: ${body.slice(0, 200)}`)
  }
  const data = await res.json()
  return (data.results || []).map(normalize)
}

function normalize(j) {
  const title = j.title || ''
  const location = j.location?.display_name || ''
  const description = j.description || ''
  return {
    id: String(j.id),
    title,
    company: j.company?.display_name || 'Unknown',
    location,
    description,
    url: j.redirect_url,
    salary_min: j.salary_min,
    salary_max: j.salary_max,
    created: j.created,
    category: j.category?.label || '',
    contract_time: j.contract_time || '',
    source: 'adzuna',
    isRemote: /\bremote\b/i.test(`${title} ${location} ${description}`),
  }
}
