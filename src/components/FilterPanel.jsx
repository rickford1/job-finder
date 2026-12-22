export default function FilterPanel({ filters, onChange, onSearch, searching }) {
  function update(patch) {
    onChange({ ...filters, ...patch })
  }
  return (
    <section className="panel">
      <h2>Search filters</h2>
      <div className="grid">
        <label className="span-2">
          Keywords <span className="muted">(one query per line — each is searched separately, results merged)</span>
          <textarea
            rows={5}
            value={filters.what}
            onChange={(e) => update({ what: e.target.value })}
            placeholder={'robotics engineer\nmechatronics engineer\nembedded systems engineer'}
          />
        </label>
        <label>
          Location
          <input
            type="text"
            value={filters.where}
            onChange={(e) => update({ where: e.target.value })}
            placeholder="City, State"
          />
        </label>
        <label>
          Distance (mi)
          <input
            type="number"
            min={0}
            max={200}
            value={filters.distance}
            onChange={(e) => update({ distance: Number(e.target.value) })}
          />
        </label>
        <label>
          Results
          <input
            type="number"
            min={5}
            max={50}
            value={filters.resultsPerPage}
            onChange={(e) => update({ resultsPerPage: Number(e.target.value) })}
          />
        </label>
        <label>
          Max age (days)
          <input
            type="number"
            min={1}
            max={60}
            value={filters.maxDaysOld}
            onChange={(e) => update({ maxDaysOld: Number(e.target.value) })}
          />
        </label>
        <label>
          Work type
          <select
            value={filters.remoteMode || 'local'}
            onChange={(e) => update({ remoteMode: e.target.value })}
          >
            <option value="local">Local only</option>
            <option value="remote">Remote only (nationwide)</option>
            <option value="both">Local + remote</option>
          </select>
        </label>
        <label>
          Source
          <select
            value={filters.source || 'adzuna'}
            onChange={(e) => update({ source: e.target.value })}
          >
            <option value="adzuna">Adzuna</option>
            <option value="apify">LinkedIn (Apify)</option>
            <option value="both">Both</option>
          </select>
        </label>
        <label>
          Token budget
          <input
            type="number"
            min={10000}
            max={2000000}
            step={10000}
            value={filters.tokenBudget}
            onChange={(e) => update({ tokenBudget: Number(e.target.value) })}
          />
        </label>
      </div>
      <div className="hint">
        Budget caps total Claude tokens (input + output + cached) for this search. 200k ≈ $0.10–$0.50 with Haiku 4.5. Scoring stops early if hit.
      </div>
      <button onClick={onSearch} disabled={searching} className="primary">
        {searching ? 'Searching + scoring…' : 'Search & score'}
      </button>
    </section>
  )
}
