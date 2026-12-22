import { useState } from 'react'

const EMPTY = { title: '', company: '', url: '', location: '', description: '' }

// Form for postings that didn't come from a search: pasted from a career page, a
// referral, an email. Submitted jobs go through the same prescreen + Claude scoring.
export default function ManualJobInput({ onAdd, busy }) {
  const [form, setForm] = useState(EMPTY)
  const [open, setOpen] = useState(false)
  const canSubmit = form.title.trim() && form.description.trim() && !busy

  function update(patch) {
    setForm((f) => ({ ...f, ...patch }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!canSubmit) return
    const ok = await onAdd(form)
    if (ok) setForm(EMPTY)
  }

  return (
    <section className="panel">
      <h2>
        Add a job by hand
        <button type="button" className="btn-secondary" style={{ marginLeft: '0.75rem' }} onClick={() => setOpen((o) => !o)}>
          {open ? 'Hide' : 'Show'}
        </button>
      </h2>
      {open && (
        <form onSubmit={handleSubmit}>
          <div className="grid">
            <label>
              Job title *
              <input type="text" value={form.title} onChange={(e) => update({ title: e.target.value })} placeholder="Solutions Engineer" />
            </label>
            <label>
              Company
              <input type="text" value={form.company} onChange={(e) => update({ company: e.target.value })} placeholder="Acme Robotics" />
            </label>
            <label>
              Posting link
              <input type="url" value={form.url} onChange={(e) => update({ url: e.target.value })} placeholder="https://..." />
            </label>
            <label>
              Location
              <input type="text" value={form.location} onChange={(e) => update({ location: e.target.value })} placeholder="Remote, or City, ST" />
            </label>
            <label className="span-2">
              Job description *
              <textarea
                rows={10}
                value={form.description}
                onChange={(e) => update({ description: e.target.value })}
                placeholder="Paste the full posting text here."
              />
            </label>
          </div>
          <div className="row" style={{ marginTop: '0.75rem' }}>
            <button type="submit" className="primary" disabled={!canSubmit}>
              {busy ? 'Scoring…' : 'Score this job'}
            </button>
            <span className="hint">Scored against your resume and preferences, then added to the results below. Manual jobs are kept in this browser until you dismiss them.</span>
          </div>
        </form>
      )}
    </section>
  )
}
