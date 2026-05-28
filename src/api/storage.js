const SCORE_PREFIX = 'jobfinder:score:'
const APPLIED_PREFIX = 'jobfinder:applied:'
const TAILOR_PREFIX = 'jobfinder:tailor:'

function tailorKey(hash, jobId) {
  return `${TAILOR_PREFIX}${hash}:${jobId}`
}

export function getCachedTailor(hash, jobId) {
  const raw = localStorage.getItem(tailorKey(hash, jobId))
  if (!raw) return null
  try { return JSON.parse(raw) } catch { return null }
}

export function cacheTailor(hash, jobId, result) {
  try {
    localStorage.setItem(tailorKey(hash, jobId), JSON.stringify({ ...result, cachedAt: new Date().toISOString() }))
  } catch (err) {
    console.warn('Tailor cache write failed:', err)
  }
}
const PREFS_KEY = 'jobfinder:preferences'
const FILTERS_KEY = 'jobfinder:filters'

export function loadPreferences(fallback) {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    return raw != null ? raw : fallback
  } catch {
    return fallback
  }
}

export function savePreferences(text) {
  try {
    localStorage.setItem(PREFS_KEY, text)
  } catch (err) {
    console.warn('Preferences save failed:', err)
  }
}

export function loadFilters(fallback) {
  try {
    const raw = localStorage.getItem(FILTERS_KEY)
    if (!raw) return fallback
    return { ...fallback, ...JSON.parse(raw) }
  } catch {
    return fallback
  }
}

export function saveFilters(filters) {
  try {
    localStorage.setItem(FILTERS_KEY, JSON.stringify(filters))
  } catch (err) {
    console.warn('Filters save failed:', err)
  }
}

// Hash resume+preferences so cached scores invalidate when either changes.
export async function inputsHash(resumeText, preferencesText) {
  const data = new TextEncoder().encode(`${resumeText}|${preferencesText}`)
  const buf = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(buf))
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function scoreKey(hash, jobId) {
  return `${SCORE_PREFIX}${hash}:${jobId}`
}

export function getCachedScore(hash, jobId) {
  const raw = localStorage.getItem(scoreKey(hash, jobId))
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function cacheScore(hash, jobId, scoreResult) {
  const payload = { ...scoreResult, cachedAt: new Date().toISOString() }
  try {
    localStorage.setItem(scoreKey(hash, jobId), JSON.stringify(payload))
  } catch (err) {
    console.warn('Score cache write failed:', err)
  }
}

export function loadAppliedMap() {
  const map = {}
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key?.startsWith(APPLIED_PREFIX)) {
      map[key.slice(APPLIED_PREFIX.length)] = localStorage.getItem(key)
    }
  }
  return map
}

const DISMISSED_PREFIX = 'jobfinder:dismissed:'

// Dismissed jobs are keyed by a stable signature (title+company) so they stay hidden
// even if the same job comes back from a different source with a different ID.
export function jobSignature(job) {
  return `${(job.title || '').toLowerCase().trim()}|${(job.company || '').toLowerCase().trim()}`
}

export function loadDismissedSet() {
  const set = new Set()
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key?.startsWith(DISMISSED_PREFIX)) {
      set.add(key.slice(DISMISSED_PREFIX.length))
    }
  }
  return set
}

export function markDismissed(signature) {
  localStorage.setItem(DISMISSED_PREFIX + signature, new Date().toISOString())
}

export function unmarkDismissed(signature) {
  localStorage.removeItem(DISMISSED_PREFIX + signature)
}

export function markApplied(jobId) {
  const ts = new Date().toISOString()
  localStorage.setItem(APPLIED_PREFIX + jobId, ts)
  return ts
}

export function unmarkApplied(jobId) {
  localStorage.removeItem(APPLIED_PREFIX + jobId)
}

export function daysAgo(iso) {
  if (!iso) return null
  const ms = Date.now() - new Date(iso).getTime()
  return Math.floor(ms / 86400000)
}
