import { useEffect, useState } from 'react'
import ResumeInput from './components/ResumeInput.jsx'
import FilterPanel from './components/FilterPanel.jsx'
import JobList from './components/JobList.jsx'
import ManualJobInput from './components/ManualJobInput.jsx'
import { normalizeManualJob, loadManualJobs, saveManualJobs } from './api/handoff.js'
import { searchJobs as searchAdzuna } from './api/adzuna.js'
import { searchJobs as searchApify } from './api/apify.js'
import { scoreJobs } from './api/claude.js'
import {
  loadAppliedMap,
  markApplied,
  unmarkApplied,
  loadPreferences,
  savePreferences,
  loadFilters,
  saveFilters,
  loadDismissedSet,
  markDismissed,
  jobSignature,
} from './api/storage.js'

const DEFAULT_PREFERENCES = `- Based in [your city/state]. Open to [remote/hybrid/onsite].
- [N] years of experience. Looking for [type of roles].
- Strongest skills / differentiators: [e.g. languages, frameworks, domains].
- AVOID: [hard dealbreakers, e.g. roles requiring an already-active clearance, certain industries].
- TARGET companies (optional): [list any dream employers].
- [Any other context the scorer should weight: visa status, salary floor, must-haves].`

const DEFAULT_FILTERS = {
  // One query per line. Each is searched separately and the results merged, so a
  // multi-disciplinary candidate isn't squeezed into a single keyword. Edit freely.
  what: `robotics engineer
mechatronics engineer
autonomy engineer
embedded systems engineer
controls engineer
forward deployed engineer`,
  where: '',
  distance: 25,
  resultsPerPage: 25,
  maxDaysOld: 14,
  remoteMode: 'local',
  source: 'adzuna',
  tokenBudget: 200000,
}

// Apify runs cost money per query (each is a separate Actor run). Send all of the
// user's keyword lines to LinkedIn, capped at this ceiling as a runaway-cost guard.
const APIFY_MAX_QUERIES = 12

// Split the keyword box into individual queries. One per line, or comma-separated.
function parseQueries(what) {
  return String(what || '')
    .split(/[\n,]+/)
    .map((q) => q.trim())
    .filter(Boolean)
}

// Fetch the user's gitignored preferences file. Returns trimmed text, or null if
// missing. Guards against Vite's dev-server SPA fallback returning index.html.
async function loadPreferencesFile() {
  try {
    const res = await fetch('/preferences.local.txt', { cache: 'no-store' })
    if (!res.ok) return null
    const text = await res.text()
    if (!text || /<!doctype html|<html/i.test(text)) return null
    return text.trim()
  } catch {
    return null
  }
}

function dedupeJobs(jobs) {
  // Dedupe by (title + company) lowercased, since job IDs differ across sources.
  const seen = new Set()
  return jobs.filter((j) => {
    const key = `${(j.title || '').toLowerCase().trim()}|${(j.company || '').toLowerCase().trim()}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export default function App() {
  const [resumeText, setResumeText] = useState('')
  const [preferences, setPreferences] = useState(() => loadPreferences(DEFAULT_PREFERENCES))
  const [filters, setFilters] = useState(() => loadFilters(DEFAULT_FILTERS))
  const [jobs, setJobs] = useState([])
  const [searching, setSearching] = useState(false)
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState('')
  const [appliedMap, setAppliedMap] = useState({})
  const [dismissed, setDismissed] = useState(() => new Set())
  // Jobs added by hand live apart from search results, so a new search doesn't wipe them.
  const [manualJobs, setManualJobs] = useState(() => loadManualJobs())
  const [addingManual, setAddingManual] = useState(false)

  useEffect(() => {
    saveManualJobs(manualJobs)
  }, [manualJobs])

  useEffect(() => {
    setAppliedMap(loadAppliedMap())
    setDismissed(loadDismissedSet())
  }, [])

  // Load preferences from preferences.local.txt (gitignored) on first run,
  // unless the user has already edited preferences in this browser (localStorage wins).
  useEffect(() => {
    const stored = localStorage.getItem('jobfinder:preferences')
    if (stored != null) return
    loadPreferencesFile().then((text) => {
      if (text) setPreferences(text)
    })
  }, [])

  async function reloadPreferencesFromFile() {
    const text = await loadPreferencesFile()
    if (text) {
      setPreferences(text)
    } else {
      setError('No preferences.local.txt found in /public. Create one to save durable preferences.')
    }
  }

  function dismissJob(job) {
    const sig = jobSignature(job)
    markDismissed(sig)
    setDismissed((prev) => new Set(prev).add(sig))
    setJobs((prev) => prev.filter((j) => jobSignature(j) !== sig))
    setManualJobs((prev) => prev.filter((j) => jobSignature(j) !== sig))
  }

  // Score a hand-entered posting through the same prescreen + Claude path as search
  // results. Returns true on success so the form can clear itself.
  async function handleAddManual(form) {
    if (!resumeText.trim()) {
      setError('Add a resume first (upload PDF or paste text).')
      return false
    }
    setError('')
    setAddingManual(true)
    try {
      const job = normalizeManualJob(form)
      const { scored } = await scoreJobs({
        resumeText,
        preferencesText: preferences,
        jobs: [job],
        tokenBudget: filters.tokenBudget,
      })
      if (!scored.length) throw new Error('Scoring returned no result.')
      // A re-added posting replaces its old entry (same id) instead of duplicating it.
      setManualJobs((prev) => [scored[0], ...prev.filter((j) => j.id !== job.id)])
      return true
    } catch (err) {
      console.error('[manual] error:', err)
      setError(`[manual] ${err.name || 'Error'}: ${err.message}`)
      return false
    } finally {
      setAddingManual(false)
    }
  }

  useEffect(() => {
    savePreferences(preferences)
  }, [preferences])

  useEffect(() => {
    saveFilters(filters)
  }, [filters])

  function toggleApplied(jobId) {
    setAppliedMap((prev) => {
      const next = { ...prev }
      if (next[jobId]) {
        delete next[jobId]
        unmarkApplied(jobId)
      } else {
        next[jobId] = markApplied(jobId)
      }
      return next
    })
  }

  async function handleSearch() {
    if (!resumeText.trim()) {
      setError('Add a resume first (upload PDF or paste text).')
      return
    }
    setError('')
    setSearching(true)
    setJobs([])
    setProgress(null)
    const source = filters.source || 'adzuna'
    let stage = source

    // Run one search per query line, in parallel, and flatten the successful ones.
    // A single failed query (e.g. a typo'd keyword) doesn't sink the whole search.
    const queries = parseQueries(filters.what)
    async function runQueries(searchFn, queryList) {
      const settled = await Promise.allSettled(
        queryList.map((what) => searchFn({ ...filters, what }))
      )
      return settled.filter((s) => s.status === 'fulfilled').flatMap((s) => s.value)
    }
    const fetchAdzunaAll = () => runQueries(searchAdzuna, queries)
    const fetchApifyAll = () => runQueries(searchApify, queries.slice(0, APIFY_MAX_QUERIES))

    try {
      if (!queries.length) {
        setError('Add at least one search keyword (one query per line).')
        return
      }
      let raw = []
      if (source === 'adzuna') {
        raw = await fetchAdzunaAll()
      } else if (source === 'apify') {
        raw = await fetchApifyAll()
      } else if (source === 'both') {
        const [adz, lkd] = await Promise.allSettled([fetchAdzunaAll(), fetchApifyAll()])
        if (adz.status === 'fulfilled') raw = raw.concat(adz.value)
        if (lkd.status === 'fulfilled') raw = raw.concat(lkd.value)
        if (adz.status === 'rejected' && lkd.status === 'rejected') {
          throw new Error(`Both sources failed. Adzuna: ${adz.reason?.message}. Apify: ${lkd.reason?.message}`)
        }
      }
      // Multiple queries overlap, so always dedupe (not just for the "both" case).
      raw = dedupeJobs(raw)
      if (!raw.length) {
        setError(`No jobs returned from ${source}. Try broader keywords or larger distance.`)
        return
      }
      // Drop jobs the user already dismissed before spending tokens scoring them.
      raw = raw.filter((j) => !dismissed.has(jobSignature(j)))
      if (!raw.length) {
        setError('All results were previously marked "not interested." Try different keywords.')
        return
      }
      stage = 'claude'
      setProgress({ done: 0, total: raw.length, tokensUsed: 0, dollarsSpent: 0, cacheHits: 0 })
      const { scored, tokensUsed, dollarsSpent, halted, scoredCount, cacheHits } = await scoreJobs({
        resumeText,
        preferencesText: preferences,
        jobs: raw,
        tokenBudget: filters.tokenBudget,
        onProgress: setProgress,
      })
      setJobs(scored)
      if (halted) {
        setError(`Budget hit at ${tokensUsed.toLocaleString()} tokens ($${dollarsSpent.toFixed(3)}). Scored ${scoredCount} of ${raw.length} jobs (${cacheHits} from cache).`)
      }
    } catch (err) {
      console.error(`[${stage}] error:`, err)
      setError(`[${stage}] ${err.name || 'Error'}: ${err.message}`)
    } finally {
      setSearching(false)
      setProgress(null)
    }
  }

  // Manual jobs and search results share one ranked list.
  const searchIds = new Set(jobs.map((j) => j.id))
  const allJobs = [...manualJobs.filter((j) => !searchIds.has(j.id)), ...jobs].sort(
    (a, b) => (b.score ?? 0) - (a.score ?? 0)
  )

  return (
    <div className="app">
      <header className="app-header">
        <h1>Job Finder</h1>
        <p className="hint">Adzuna + LinkedIn (Apify) search → Claude Haiku 4.5 scoring against your resume.</p>
      </header>

      <ResumeInput value={resumeText} onChange={setResumeText} />

      <section className="panel">
        <h2>
          Preferences
          <button type="button" className="btn-secondary" style={{ marginLeft: '0.75rem' }} onClick={reloadPreferencesFromFile}>
            Reload from file
          </button>
        </h2>
        <textarea
          rows={6}
          value={preferences}
          onChange={(e) => setPreferences(e.target.value)}
        />
        <div className="hint">Free-form notes Claude uses alongside the resume. Saved in this browser automatically. For a durable, portable copy, edit <code>public/preferences.local.txt</code> and click "Reload from file".</div>
      </section>

      <FilterPanel filters={filters} onChange={setFilters} onSearch={handleSearch} searching={searching} />

      <ManualJobInput onAdd={handleAddManual} busy={addingManual} />

      {error && <div className="error">{error}</div>}

      <JobList
        jobs={allJobs}
        progress={progress}
        appliedMap={appliedMap}
        onToggleApplied={toggleApplied}
        onDismiss={dismissJob}
        resumeText={resumeText}
        preferencesText={preferences}
      />
    </div>
  )
}
