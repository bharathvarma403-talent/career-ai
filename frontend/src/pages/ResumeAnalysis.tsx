import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Loader2,
  MessageSquare,
  Download,
  Upload,
  ArrowLeft,
  ChevronDown
} from 'lucide-react'
import { apiRequest, errorMessage } from '../lib/api'
import {
  interpretResumeScore,
  sortIssuesByPriority
} from '../lib/resume'
import type { ResumeListItem } from '../lib/resume'
import {
  AlertBanner,
  Badge,
  BUTTON_PRIMARY,
  BUTTON_SECONDARY,
  Card
} from '../components/ui/Primitives'

interface Issue {
  category: string
  severity: string
  description: string
  recommendation: string
}

interface BulletRewrite {
  original: string
  rewritten: string
  reason?: string
}

interface AnalysisData {
  id: number
  resume_id: number
  overall_score: number
  source: 'gemini' | 'fallback'
  disclaimer: string
  strengths: string
  weaknesses: string
  suggestions: string
  issues: Issue[]
  bullet_rewrites: BulletRewrite[]
  section_scores: Record<string, number>
  section_assessment?: Record<string, { present?: boolean; completeness?: string; score?: number }>
}

const SECTION_LABELS: Record<string, string> = {
  contact_info: 'Contact info',
  summary: 'Summary',
  work_experience: 'Experience',
  experience: 'Experience',
  projects: 'Projects',
  skills: 'Skills',
  education: 'Education',
  certifications: 'Certifications',
  achievements: 'Achievements'
}

export default function ResumeAnalysis() {
  const { resumeId } = useParams<{ resumeId: string }>()
  const [analysis, setAnalysis] = useState<AnalysisData | null>(null)
  const [resumeMeta, setResumeMeta] = useState<ResumeListItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [severityFilter, setSeverityFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all')

  const token = localStorage.getItem('token')

  useEffect(() => {
    let active = true
    async function load() {
      if (!resumeId) {
        setError('Missing résumé ID.')
        setLoading(false)
        return
      }
      setLoading(true)
      setError('')
      try {
        const [data, resumesRes] = await Promise.all([
          apiRequest<{
            id: number
            resume_id: number
            overall_score: number
            source?: 'gemini' | 'fallback'
            disclaimer?: string
            strengths: string | null
            weaknesses: string | null
            suggestions: string | null
            detected_mistakes: Array<{ category: string; severity: string; message: string; suggestion: string }> | null
            section_scores: Record<string, number> | null
            section_assessment?: Record<string, { present?: boolean; completeness?: string; score?: number }> | null
            bullet_rewrites: Array<{ original: string; improved: string; reason?: string }> | null
          }>(`/api/resumes/${resumeId}/analysis`),
          apiRequest<ResumeListItem[]>('/api/resumes?limit=50&offset=0').catch(() => [])
        ])
        if (!active) return

        const matchedMeta = Array.isArray(resumesRes)
          ? resumesRes.find((item) => String(item.id) === String(resumeId)) || null
          : null
        setResumeMeta(matchedMeta)

        const sortedIssues = sortIssuesByPriority(
          (data.detected_mistakes || []).map((issue) => ({
            category: issue.category,
            severity: issue.severity,
            description: issue.message,
            recommendation: issue.suggestion
          }))
        )

        setAnalysis({
          id: data.id,
          resume_id: data.resume_id,
          overall_score: data.overall_score,
          source: data.source === 'gemini' ? 'gemini' : 'fallback',
          disclaimer:
            data.disclaimer ||
            (data.source === 'gemini'
              ? 'Analyzed with Gemini.'
              : 'Rule-based evaluation.'),
          strengths: data.strengths || '',
          weaknesses: data.weaknesses || '',
          suggestions: data.suggestions || '',
          issues: sortedIssues,
          bullet_rewrites: (data.bullet_rewrites || []).map((rewrite) => ({
            original: rewrite.original,
            rewritten: rewrite.improved,
            reason: rewrite.reason
          })),
          section_scores: data.section_scores || {},
          section_assessment: data.section_assessment || undefined
        })
      } catch (failure) {
        if (active) setError(errorMessage(failure))
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [resumeId, token, attempt])

  const copyToClipboard = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedIndex(idx)
      window.setTimeout(() => setCopiedIndex(null), 1800)
    } catch {
      // Clipboard blocked in restricted contexts.
    }
  }

  const handleDownloadOriginal = async () => {
    if (!resumeId || !token || downloading) return
    setDownloading(true)
    setDownloadError(null)
    try {
      const response = await fetch(`/api/resumes/${resumeId}/download`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      if (!response.ok) {
        throw new Error(`Could not download file (${response.status}).`)
      }
      const blob = await response.blob()
      const objectUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = resumeMeta?.original_name || resumeMeta?.filename || `resume-${resumeId}`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(objectUrl)
    } catch (failure) {
      setDownloadError(errorMessage(failure))
    } finally {
      setDownloading(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center gap-2.5 px-4 text-sm text-[#6B7280]">
        <Loader2 className="w-4 h-4 text-[#4338CA] animate-spin" aria-hidden="true" />
        <span>Loading report…</span>
      </div>
    )
  }

  if (error || !analysis) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-4">
        <AlertBanner
          tone="error"
          title="Analysis unavailable"
          action={
            <button type="button" onClick={() => setAttempt((v) => v + 1)} className={BUTTON_SECONDARY}>
              Retry
            </button>
          }
        >
          {error || 'Analysis unavailable.'}
        </AlertBanner>
        <Link to="/upload" className={BUTTON_PRIMARY}>
          Upload résumé
        </Link>
      </div>
    )
  }

  const score = Math.round(analysis.overall_score)
  const scoreBand = interpretResumeScore(score)
  const issuesList = analysis.issues || []
  const filteredIssues = issuesList.filter((issue) => {
    if (severityFilter === 'all') return true
    return issue.severity?.toLowerCase() === severityFilter
  })
  const severityCounts = {
    all: issuesList.length,
    high: issuesList.filter((i) => i.severity?.toLowerCase() === 'high').length,
    medium: issuesList.filter((i) => i.severity?.toLowerCase() === 'medium').length,
    low: issuesList.filter((i) => i.severity?.toLowerCase() === 'low').length
  }
  const rewrites = analysis.bullet_rewrites || []
  const sectionScoreEntries = Object.entries(analysis.section_scores).filter(([, val]) => typeof val === 'number')
  const fileNameLabel = resumeMeta?.original_name || resumeMeta?.filename || `Résumé #${resumeId || '1'}`

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="space-y-3 pb-4 border-b border-[#E4E4E7]">
        <Link to="/dashboard" className="text-xs text-[#6B7280] hover:text-[#111318] inline-flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Dashboard</span>
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <h1 className="text-2xl sm:text-[26px] font-semibold text-[#111318] tracking-tight break-all">
              {fileNameLabel}
            </h1>
            <Badge tone={analysis.source === 'gemini' ? 'indigo' : 'neutral'}>
              {analysis.source === 'gemini' ? 'Gemini' : 'Standard checks'}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadOriginal}
              disabled={downloading}
              className={BUTTON_SECONDARY}
            >
              {downloading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Download</span>
            </button>
            <Link to="/chat" className={BUTTON_SECONDARY}>
              <MessageSquare className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
              <span>Discuss</span>
            </Link>
            <Link to="/upload" className={BUTTON_PRIMARY}>
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Upload new</span>
            </Link>
          </div>
        </div>
      </div>

      {downloadError && <AlertBanner tone="error">{downloadError}</AlertBanner>}

      {analysis.source !== 'gemini' && analysis.disclaimer && (
        <AlertBanner tone="warning">
          {/api key/i.test(analysis.disclaimer)
            ? 'Analyzed using standard rule-based checks.'
            : analysis.disclaimer}
        </AlertBanner>
      )}

      {/* Score & Section Breakdown */}
      <Card className="p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 lg:pr-6 lg:border-r border-[#E4E4E7] space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#6B7280]">Overall score</span>
              <Badge tone={scoreBand.tone}>{scoreBand.label}</Badge>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-4xl font-semibold text-[#111318] tabular-data">{score}</span>
              <span className="text-sm text-[#6B7280] tabular-data">/ 100</span>
            </div>
            <p className="text-xs text-[#4B5563] leading-relaxed">{scoreBand.summary}</p>
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
            {sectionScoreEntries.length > 0 ? (
              sectionScoreEntries.map(([key, value]) => {
                const pct = Math.max(0, Math.min(100, Math.round(value)))
                return (
                  <div key={key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#4B5563]">
                        {SECTION_LABELS[key] || key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                      </span>
                      <span className="font-medium text-[#111318] tabular-data">{pct}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-[#EBECEF] rounded-full overflow-hidden">
                      <div className="h-full bg-[#4338CA] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })
            ) : (
              <p className="text-xs text-[#6B7280]">No section breakdown available.</p>
            )}
          </div>
        </div>

        {analysis.section_assessment && Object.keys(analysis.section_assessment).length > 0 && (
          <div className="pt-4 border-t border-[#E4E4E7] flex flex-wrap gap-1.5">
            {Object.entries(analysis.section_assessment).map(([key, secData]) => {
              const formattedName =
                SECTION_LABELS[key] || key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
              const status = (secData.completeness || (secData.present === false ? 'missing' : 'complete')).toLowerCase()
              const tone = status === 'missing' ? 'danger' : status === 'partial' ? 'warning' : 'success'
              return (
                <Badge key={key} tone={tone}>
                  {status === 'missing' ? (
                    <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                  )}
                  <span>
                    {formattedName}
                    {secData.completeness ? ` · ${secData.completeness}` : ''}
                  </span>
                </Badge>
              )
            })}
          </div>
        )}
      </Card>

      {/* Improvements (single prioritized, filterable list) */}
      {issuesList.length > 0 && (
        <section aria-labelledby="findings-heading" className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 id="findings-heading" className="text-base font-semibold text-[#111318]">
              Improvements ({issuesList.length})
            </h2>
            <div
              role="tablist"
              aria-label="Filter improvements by severity"
              className="inline-flex flex-wrap gap-1 bg-[#F4F4F5] p-1 rounded-lg border border-[#E4E4E7] self-start sm:self-auto"
            >
              {(['all', 'high', 'medium', 'low'] as const).map((lvl) => {
                const selected = severityFilter === lvl
                return (
                  <button
                    key={lvl}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setSeverityFilter(lvl)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                      selected
                        ? 'bg-white text-[#111318] border border-[#D4D4D8]'
                        : 'text-[#4B5563] hover:text-[#111318] border border-transparent'
                    }`}
                  >
                    {lvl} ({severityCounts[lvl]})
                  </button>
                )
              })}
            </div>
          </div>

          {filteredIssues.length === 0 ? (
            <Card className="p-5 text-xs text-[#6B7280]">No {severityFilter} severity issues.</Card>
          ) : (
            <Card className="divide-y divide-[#E4E4E7]">
              {filteredIssues.map((issue, idx) => (
                <div key={idx} className="p-4 space-y-1.5 text-[13px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#111318] capitalize">
                      {issue.category.replace(/_/g, ' ')}
                    </span>
                    <Badge
                      tone={
                        issue.severity === 'high'
                          ? 'danger'
                          : issue.severity === 'medium'
                            ? 'warning'
                            : 'neutral'
                      }
                    >
                      {issue.severity}
                    </Badge>
                  </div>
                  <p className="text-[#4B5563] leading-relaxed">{issue.description}</p>
                  {issue.recommendation && (
                    <p className="text-[#111318] font-medium text-xs pt-1">{issue.recommendation}</p>
                  )}
                </div>
              ))}
            </Card>
          )}
        </section>
      )}

      {/* Bullet Rewrites */}
      {rewrites.length > 0 && (
        <section aria-labelledby="rewrites-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 id="rewrites-heading" className="text-base font-semibold text-[#111318]">
              Bullet rewrites ({rewrites.length})
            </h2>
          </div>

          <Card className="divide-y divide-[#E4E4E7]">
            {rewrites.map((rw, idx) => (
              <div key={idx} className="p-4 sm:p-5 space-y-3">
                {rw.original && (
                  <div className="p-3 rounded-md diff-del text-xs font-mono leading-relaxed">
                    {rw.original}
                  </div>
                )}

                <div className="space-y-2">
                  <div className="p-3 rounded-md diff-add text-xs font-mono leading-relaxed">
                    {rw.rewritten}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => void copyToClipboard(rw.rewritten, idx)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-[#D4D4D8] hover:bg-[#F4F4F5] text-xs font-medium text-[#111318] transition-colors"
                    >
                      {copiedIndex === idx ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                          <span className="text-[#15803D]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#6B7280]" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </Card>
        </section>
      )}

      {/* Detailed Evaluation Notes — progressive disclosure */}
      {(analysis.strengths || analysis.weaknesses || analysis.suggestions) && (
        <details className="workspace-card overflow-hidden">
          <summary className="px-5 py-3.5 cursor-pointer flex items-center justify-between text-sm font-semibold text-[#111318] list-none hover:bg-[#F4F4F5]/60 transition-colors">
            <span>Detailed notes</span>
            <ChevronDown className="w-4 h-4 text-[#6B7280]" aria-hidden="true" />
          </summary>
          <div className="border-t border-[#E4E4E7] divide-y md:divide-y-0 md:divide-x divide-[#E4E4E7] grid grid-cols-1 md:grid-cols-3">
            {analysis.strengths && (
              <div className="p-4 sm:p-5 space-y-1.5">
                <div className="text-xs font-semibold text-[#15803D]">Strengths</div>
                <p className="text-xs text-[#4B5563] leading-relaxed whitespace-pre-line">{analysis.strengths}</p>
              </div>
            )}
            {analysis.weaknesses && (
              <div className="p-4 sm:p-5 space-y-1.5">
                <div className="text-xs font-semibold text-[#A16207]">Weaknesses</div>
                <p className="text-xs text-[#4B5563] leading-relaxed whitespace-pre-line">{analysis.weaknesses}</p>
              </div>
            )}
            {analysis.suggestions && (
              <div className="p-4 sm:p-5 space-y-1.5">
                <div className="text-xs font-semibold text-[#4338CA]">Suggestions</div>
                <p className="text-xs text-[#4B5563] leading-relaxed whitespace-pre-line">{analysis.suggestions}</p>
              </div>
            )}
          </div>
        </details>
      )}
    </div>
  )
}
