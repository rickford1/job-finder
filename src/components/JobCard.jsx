import { useState } from 'react'
import { daysAgo, getCachedTailor, cacheTailor, inputsHash } from '../api/storage.js'
import { tailorResume } from '../api/claude.js'
import { buildClaudePrompt, copyText } from '../api/handoff.js'

const VERDICT_COLOR = {
  apply_now: '#1a7f37',
  apply_this_week: '#2da44e',
  maybe: '#bf8700',
  skip: '#6e7781',
  dealbreaker: '#cf222e',
}

function appliedLabel(iso) {
  const d = daysAgo(iso)
  if (d === null) return ''
  if (d === 0) return 'Applied today'
  if (d === 1) return 'Applied yesterday'
  return `Applied ${d}d ago`
}

function cachedLabel(iso) {
  const d = daysAgo(iso)
  if (d === null) return ''
  if (d === 0) return 'scored today'
  if (d === 1) return 'scored 1d ago'
  return `scored ${d}d ago`
}

export default function JobCard({ job, appliedAt, onToggleApplied, onDismiss, resumeText, preferencesText }) {
  const color = VERDICT_COLOR[job.verdict] || '#6e7781'
  const isApplied = Boolean(appliedAt)
  const canTailor = job.score >= 75 && resumeText && preferencesText
  const [tailor, setTailor] = useState(null)
  const [tailorState, setTailorState] = useState('idle') // idle | loading | ready | error
  const [tailorError, setTailorError] = useState('')
  const [handoff, setHandoff] = useState('idle') // idle | copied | failed
  const [promptText, setPromptText] = useState('')

  // Copy a ready-made prompt for the resume-tailor skill. The user pastes it into
  // Claude Code (or claude.ai), which builds the resume and updates the tracker.
  async function handleSendToClaude() {
    const text = buildClaudePrompt(job)
    setPromptText(text)
    setHandoff((await copyText(text)) ? 'copied' : 'failed')
  }

  async function handleTailor() {
    setTailorState('loading')
    setTailorError('')
    try {
      const hash = await inputsHash(resumeText, preferencesText)
      const cached = getCachedTailor(hash, job.id)
      if (cached) {
        setTailor(cached)
        setTailorState('ready')
        return
      }
      const result = await tailorResume({ resumeText, preferencesText, job })
      cacheTailor(hash, job.id, result)
      setTailor(result)
      setTailorState('ready')
    } catch (err) {
      console.error('Tailor failed:', err)
      setTailorError(err.message)
      setTailorState('error')
    }
  }

  return (
    <article className={`job-card${isApplied ? ' applied' : ''}`}>
      <header>
        <div className="job-meta">
          <div className="job-title">
            {job.url ? <a href={job.url} target="_blank" rel="noreferrer">{job.title}</a> : job.title}
          </div>
          <div className="job-sub">
            {job.company} · {job.location}
            {job.isRemote && <span className="badge badge-remote"> · Remote</span>}
            {job.source && <span className="badge badge-cached"> · {job.source}</span>}
            {job.fromCache && <span className="badge badge-cached"> · {cachedLabel(job.cachedAt)}</span>}
            {job.prescreened && <span className="badge badge-cached"> · pre-filtered</span>}
            {isApplied && <span className="badge badge-applied"> · {appliedLabel(appliedAt)}</span>}
          </div>
        </div>
        <div className="job-score" style={{ borderColor: color, color }}>
          <div className="score-num">{job.score}</div>
          <div className="score-verdict">{job.verdict.replace(/_/g, ' ')}</div>
        </div>
      </header>

      <p className="reasoning">{job.reasoning}</p>

      {job.dealbreakers?.length > 0 && (
        <div className="tag-row dealbreakers">
          <strong>Dealbreakers:</strong>{' '}
          {job.dealbreakers.map((d, i) => <span key={i} className="tag tag-red">{d}</span>)}
        </div>
      )}

      {job.matched_skills?.length > 0 && (
        <div className="tag-row">
          <strong>Match:</strong>{' '}
          {job.matched_skills.map((s, i) => <span key={i} className="tag tag-green">{s}</span>)}
        </div>
      )}

      {job.gaps?.length > 0 && (
        <div className="tag-row">
          <strong>Gaps:</strong>{' '}
          {job.gaps.map((g, i) => <span key={i} className="tag tag-amber">{g}</span>)}
        </div>
      )}

      <div className="card-actions">
        <button
          type="button"
          className="btn-secondary"
          onClick={() => onToggleApplied(job.id)}
        >
          {isApplied ? 'Unmark applied' : 'Mark applied'}
        </button>
        {onDismiss && (
          <button
            type="button"
            className="btn-secondary"
            onClick={() => onDismiss(job)}
            title="Hide this job and don't show it in future searches"
          >
            Not interested
          </button>
        )}
        {canTailor && tailorState === 'idle' && (
          <button type="button" className="btn-secondary" onClick={handleTailor}>
            Tailor resume for this job
          </button>
        )}
        {tailorState === 'loading' && <span className="hint">Tailoring…</span>}
        {tailorState === 'error' && <span className="hint" style={{ color: '#cf222e' }}>Tailor failed: {tailorError}</span>}
        <button
          type="button"
          className="btn-secondary"
          onClick={handleSendToClaude}
          title="Copy a prompt for the resume-tailor skill, then paste it into Claude Code or claude.ai"
        >
          {handoff === 'copied' ? 'Copied ✓' : 'Send to Claude'}
        </button>
      </div>

      {handoff === 'copied' && (
        <div className="hint handoff-note">
          Prompt copied. Paste it into a Claude Code session (or{' '}
          <a href="https://claude.ai/new" target="_blank" rel="noreferrer">claude.ai</a>, if the skill is installed there) to build the resume and update your tracker.
        </div>
      )}
      {handoff === 'failed' && (
        <div className="handoff-note">
          <div className="hint">Couldn't copy automatically. Select the text below and copy it:</div>
          <textarea rows={8} readOnly value={promptText} onFocus={(e) => e.target.select()} />
        </div>
      )}

      {tailor && tailorState === 'ready' && (
        <div className="tailor-output">
          <h4>Resume tailoring suggestions</h4>
          {tailor.summary_emphasis && (
            <p><strong>Lead with:</strong> {tailor.summary_emphasis}</p>
          )}
          {tailor.keywords_to_add?.length > 0 && (
            <div className="tag-row">
              <strong>Add to skills:</strong>{' '}
              {tailor.keywords_to_add.map((k, i) => <span key={i} className="tag tag-green">{k}</span>)}
            </div>
          )}
          {tailor.bullet_suggestions?.length > 0 && (
            <div className="tailor-bullets">
              <strong>Bullet rewordings:</strong>
              <ul>
                {tailor.bullet_suggestions.map((b, i) => (
                  <li key={i}>
                    <em>{b.original_topic}:</em> {b.suggestion}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <details>
        <summary>Posting description</summary>
        <div className="job-desc" dangerouslySetInnerHTML={{ __html: job.description }} />
      </details>
    </article>
  )
}
