import { useEffect, useState } from 'react'
import ResumeInput from './components/ResumeInput.jsx'
import FilterPanel from './components/FilterPanel.jsx'
import JobList from './components/JobList.jsx'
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
  what: 'software engineer',
  where: '',
  distance: 25,
  resultsPerPage: 25,
  maxDaysOld: 14,
  remoteMode: 'local',
  source: 'adzuna',
  tokenBudget: 200000,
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
    try {
      let raw = []
      if (source === 'adzuna') {
        raw = await searchAdzuna(filters)
      } else if (source === 'apify') {
        raw = await searchApify(filters)
      } else if (source === 'both') {
        const [adz, lkd] = await Promise.allSettled([searchAdzuna(filters), searchApify(filters)])
        if (adz.status === 'fulfilled') raw = raw.concat(adz.value)
        if (lkd.status === 'fulfilled') raw = raw.concat(lkd.value)
        if (adz.status === 'rejected' && lkd.status === 'rejected') {
          throw new Error(`Both sources failed. Adzuna: ${adz.reason?.message}. Apify: ${lkd.reason?.message}`)
        }
        raw = dedupeJobs(raw)
      }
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

      {error && <div className="error">{error}</div>}

      <JobList
        jobs={jobs}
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
