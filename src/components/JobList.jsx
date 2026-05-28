import JobCard from './JobCard.jsx'

export default function JobList({ jobs, progress, appliedMap = {}, onToggleApplied, onDismiss, resumeText, preferencesText }) {
  if (progress && progress.done < progress.total) {
    return (
      <section className="panel">
        <h2>Scoring jobs…</h2>
        <progress value={progress.done} max={progress.total} />
        <div className="hint">
          {progress.done} / {progress.total} · {progress.tokensUsed?.toLocaleString() || 0} tokens · ${progress.dollarsSpent?.toFixed(3) || '0.000'} · {progress.cacheHits || 0} cached
          {progress.prescreenHits > 0 && ` · ${progress.prescreenHits} pre-filtered`}
        </div>
      </section>
    )
  }
  if (!jobs?.length) return null
  const cached = jobs.filter((j) => j.fromCache).length
  const prescreened = jobs.filter((j) => j.prescreened).length
  return (
    <section className="panel">
      <h2>
        Ranked results ({jobs.length})
        {cached > 0 && <span className="hint"> · {cached} from cache</span>}
        {prescreened > 0 && <span className="hint"> · {prescreened} pre-filtered</span>}
      </h2>
      <div className="job-list">
        {jobs.map((j) => (
          <JobCard
            key={j.id}
            job={j}
            appliedAt={appliedMap[j.id] || null}
            onToggleApplied={onToggleApplied}
            onDismiss={onDismiss}
            resumeText={resumeText}
            preferencesText={preferencesText}
          />
        ))}
      </div>
    </section>
  )
}
