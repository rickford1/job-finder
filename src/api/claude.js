import Anthropic from '@anthropic-ai/sdk'
import { cacheScore, getCachedScore, inputsHash } from './storage.js'
import { prescreenJob } from './prescreen.js'

const MODEL = 'claude-haiku-4-5'

function getClient() {
  const apiKey = import.meta.env.VITE_ANTHROPIC_API_KEY
  if (!apiKey) {
    throw new Error('Anthropic API key missing. Set VITE_ANTHROPIC_API_KEY in .env.local.')
  }
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true })
}

const SCORING_SYSTEM = `You are a technical recruiter screening job postings for one specific candidate.

You score each job 0-100 on fit against the candidate's resume and stated preferences (both provided below).

Scoring rubric:
- 90-100: Strong match. Skills, seniority, and location align with the resume and preferences. Worth applying same day.
- 75-89: Good match with minor gaps. Apply this week.
- 60-74: Marginal. Some skills transferable but a stretch or weak fit on a key axis.
- 40-59: Poor match. Significant skill or seniority gap.
- 0-39: Wrong role, wrong domain, or a hard dealbreaker the candidate stated.

Apply the candidate's stated dealbreakers from the <preferences> block as hard caps (anything they list under "AVOID"). Weight positively the skills, domains, and locations emphasized in their resume and preferences. Account for seniority: penalize roles whose required years of experience far exceed what the resume shows.

Return ONLY the structured JSON. No prose outside the schema.`

const TAILOR_SYSTEM = `You are a resume coach for a junior robotics engineer applying to a specific job.

You help them tailor their existing resume to match this job's keywords and emphasis WITHOUT inventing experience they don't have.

Rules:
- Suggest bullet rewordings that surface keywords from the job description, only if the rewording is supported by what's already in the resume.
- Suggest keywords to add to the skills line ONLY if the candidate actually has the experience (judge from the resume).
- Suggest one summary-line emphasis the candidate could use in a cover letter or LinkedIn message.
- Be specific: reference actual resume bullets, not generic advice.
- Do not fabricate skills, tools, or experience the candidate doesn't have.

Return ONLY structured JSON matching the schema.`

const TAILOR_SCHEMA = {
  type: 'object',
  properties: {
    summary_emphasis: {
      type: 'string',
      description: 'One sentence the candidate could use at the top of a cover letter or LinkedIn message to lead with their strongest fit for this role.',
    },
    keywords_to_add: {
      type: 'array',
      items: { type: 'string' },
      description: 'JD-specific keywords the candidate actually has experience with but that may not appear in their resume skills line. Empty if none.',
    },
    bullet_suggestions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          original_topic: { type: 'string', description: 'Which resume bullet or experience this is rewording.' },
          suggestion: { type: 'string', description: 'The reworded bullet, surfacing JD keywords.' },
        },
        required: ['original_topic', 'suggestion'],
        additionalProperties: false,
      },
      description: 'Up to 3 reworded bullets that match JD language without inventing experience.',
    },
  },
  required: ['summary_emphasis', 'keywords_to_add', 'bullet_suggestions'],
  additionalProperties: false,
}

export async function tailorResume({ resumeText, preferencesText, job }) {
  const client = getClient()
  const systemBlocks = [
    { type: 'text', text: TAILOR_SYSTEM },
    {
      type: 'text',
      text: `<resume>\n${resumeText}\n</resume>\n\n<preferences>\n${preferencesText}\n</preferences>`,
      cache_control: { type: 'ephemeral' },
    },
  ]
  const jobBlock = `<job>
<title>${job.title}</title>
<company>${job.company}</company>
<description>
${job.description}
</description>
</job>

Tailor the resume for this job.`

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 1024,
    system: systemBlocks,
    messages: [{ role: 'user', content: jobBlock }],
    output_config: {
      format: {
        type: 'json_schema',
        schema: TAILOR_SCHEMA,
      },
    },
  })

  const textBlock = response.content.find((b) => b.type === 'text')
  if (!textBlock) throw new Error('No text response from Claude')
  return { ...JSON.parse(textBlock.text), usage: response.usage }
}

const SCORING_SCHEMA = {
  type: 'object',
  properties: {
    score: { type: 'integer', description: 'Fit score from 0 to 100 inclusive.' },
    verdict: {
      type: 'string',
      enum: ['apply_now', 'apply_this_week', 'maybe', 'skip', 'dealbreaker'],
    },
    reasoning: {
      type: 'string',
      description: 'Two to four sentences. Why this score. Reference specific resume strengths and posting requirements.',
    },
    matched_skills: {
      type: 'array',
      items: { type: 'string' },
      description: 'Skills from the resume that match the posting.',
    },
    gaps: {
      type: 'array',
      items: { type: 'string' },
      description: 'Skills or requirements in the posting that the candidate lacks.',
    },
    dealbreakers: {
      type: 'array',
      items: { type: 'string' },
      description: 'Hard blockers (clearance, location, seniority). Empty if none.',
    },
  },
  required: ['score', 'verdict', 'reasoning', 'matched_skills', 'gaps', 'dealbreakers'],
  additionalProperties: false,
}

export async function scoreJob({ resumeText, preferencesText, job }) {
  const client = getClient()

  const systemBlocks = [
    { type: 'text', text: SCORING_SYSTEM },
    {
      type: 'text',
      text: `<resume>\n${resumeText}\n</resume>\n\n<preferences>\n${preferencesText}\n</preferences>`,
      cache_control: { type: 'ephemeral' },
    },
  ]

  const jobBlock = `<job>
<title>${job.title}</title>
<company>${job.company}</company>
<location>${job.location}</location>
<category>${job.category}</category>
<contract>${job.contract_time}</contract>
<salary>${job.salary_min ?? '?'} - ${job.salary_max ?? '?'}</salary>
<description>
${job.description}
</description>
</job>

Score this job.`

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 1024,
    system: systemBlocks,
    messages: [{ role: 'user', content: jobBlock }],
    output_config: {
      format: {
        type: 'json_schema',
        schema: SCORING_SCHEMA,
      },
    },
  })

  const textBlock = response.content.find((b) => b.type === 'text')
  if (!textBlock) throw new Error('No text response from Claude')

  const parsed = JSON.parse(textBlock.text)
  return {
    ...parsed,
    usage: response.usage,
  }
}

// Haiku 4.5 pricing per token (USD)
const PRICING = {
  input: 1.0 / 1_000_000,
  output: 5.0 / 1_000_000,
  cache_write: 1.25 / 1_000_000,
  cache_read: 0.1 / 1_000_000,
}

function billableTokens(usage) {
  return (
    (usage.input_tokens || 0) +
    (usage.output_tokens || 0) +
    (usage.cache_creation_input_tokens || 0) +
    (usage.cache_read_input_tokens || 0)
  )
}

function dollarsForUsage(usage) {
  return (
    (usage.input_tokens || 0) * PRICING.input +
    (usage.output_tokens || 0) * PRICING.output +
    (usage.cache_creation_input_tokens || 0) * PRICING.cache_write +
    (usage.cache_read_input_tokens || 0) * PRICING.cache_read
  )
}

const SCORING_CONCURRENCY = 5

export async function scoreJobs({ resumeText, preferencesText, jobs, tokenBudget = Infinity, onProgress }) {
  const hash = await inputsHash(resumeText, preferencesText)
  const scored = new Array(jobs.length)
  let done = 0
  let tokensUsed = 0
  let dollarsSpent = 0
  let cacheHits = 0
  let halted = false

  // First pass: pull cache hits + pre-filter obvious dealbreakers.
  // Pre-filtered jobs are also cached so we don't re-filter them on future searches.
  let prescreenHits = 0
  const uncached = []
  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i]
    const cached = getCachedScore(hash, job.id)
    if (cached) {
      cacheHits++
      scored[i] = { ...job, ...cached, error: null, fromCache: true }
      done++
      continue
    }
    const prescore = prescreenJob(job)
    if (prescore) {
      prescreenHits++
      const enriched = { ...prescore, error: null, fromCache: false }
      cacheScore(hash, job.id, enriched)
      scored[i] = { ...job, ...enriched }
      done++
      continue
    }
    uncached.push({ index: i, job })
  }
  onProgress?.({ done, total: jobs.length, tokensUsed, dollarsSpent, cacheHits, prescreenHits })

  // Second pass: score uncached jobs in concurrent batches.
  // Budget check is conservative: we check before launching each batch, not mid-batch.
  for (let i = 0; i < uncached.length; i += SCORING_CONCURRENCY) {
    if (tokensUsed >= tokenBudget) {
      halted = true
      break
    }
    const batch = uncached.slice(i, i + SCORING_CONCURRENCY)
    const results = await Promise.all(
      batch.map(async ({ index, job }) => {
        try {
          const result = await scoreJob({ resumeText, preferencesText, job })
          const enriched = { ...result, error: null, fromCache: false }
          cacheScore(hash, job.id, enriched)
          return { index, job, enriched, usage: result.usage, err: null }
        } catch (err) {
          return { index, job, enriched: null, usage: {}, err }
        }
      })
    )
    for (const { index, job, enriched, usage, err } of results) {
      if (err) {
        scored[index] = {
          ...job,
          score: 0,
          verdict: 'skip',
          reasoning: `Scoring failed: ${err.message}`,
          matched_skills: [],
          gaps: [],
          dealbreakers: [],
          error: err.message,
          usage: {},
          fromCache: false,
        }
      } else {
        tokensUsed += billableTokens(usage)
        dollarsSpent += dollarsForUsage(usage)
        scored[index] = { ...job, ...enriched }
      }
      done++
    }
    onProgress?.({ done, total: jobs.length, tokensUsed, dollarsSpent, cacheHits, prescreenHits })
  }

  // Filter out any holes from the halted state.
  const final = scored.filter(Boolean)
  return {
    scored: final.sort((a, b) => b.score - a.score),
    tokensUsed,
    dollarsSpent,
    cacheHits,
    prescreenHits,
    halted,
    scoredCount: final.length,
  }
}
