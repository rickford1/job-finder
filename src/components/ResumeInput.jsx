import { useState } from 'react'
import * as pdfjsLib from 'pdfjs-dist'
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc

export default function ResumeInput({ value, onChange }) {
  const [loading, setLoading] = useState(false)
  const [filename, setFilename] = useState('')

  async function handleFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setLoading(true)
    setFilename(file.name)
    try {
      const buffer = await file.arrayBuffer()
      const pdf = await pdfjsLib.getDocument({ data: buffer }).promise
      const pageTexts = []
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i)
        const content = await page.getTextContent()
        pageTexts.push(content.items.map((it) => it.str).join(' '))
      }
      onChange(pageTexts.join('\n\n'))
    } catch (err) {
      alert(`PDF parse failed: ${err.message}\n\nPaste your resume text manually instead.`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="panel">
      <h2>Resume</h2>
      <div className="row">
        <label className="file-button">
          {loading ? 'Parsing…' : 'Upload PDF'}
          <input type="file" accept="application/pdf" onChange={handleFile} hidden />
        </label>
        {filename && <span className="hint">{filename}</span>}
      </div>
      <textarea
        rows={12}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Or paste resume / skills text here. The PDF upload will populate this; you can edit before scoring."
      />
      <div className="hint">{value.length} chars</div>
    </section>
  )
}
