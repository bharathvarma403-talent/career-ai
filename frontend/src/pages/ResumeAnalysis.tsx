import { useEffect, useState } from 'react'
import { apiRequest, errorMessage } from '../lib/api'
import { useParams, Link } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  MessageSquare,
  Upload,
  Loader2,
  Copy,
  Check,
  ArrowLeft,
  Download
} from 'lucide-react'
import { interpretResumeScore, sortIssuesByPriority } from '../lib/resume'
import type { ResumeListItem } from '../lib/resume'
import { AlertBanner, Badge, BUTTON_PRIMARY, BUTTON_SECONDARY, Card } from '../components/ui/Primitives'

interface Issue {
  category: string
  severity: 'high' | 'medium' | 'low' | string
  description: string
  recommendation: string
}

interface SectionAssessmentItem {
  present?: boolean
  completeness?: string
  feedback?: string
}

interface AnalysisData {
  source: 'gemini' | 'fallback'
  disclaimer: string
  id?: number
  resume_id: number
  overall_score: number
  created_at?: string
  section_scores: Record<string, number>
  section_assessment?: Record<string, SectionAssessmentItem>
  bullet_rewrites?: Array<{ original: string; rewritten: string }>
  issues?: Issue[]
  strengths?: string
  weaknesses?: string
  suggestions?: string
}

const SECTION_LABELS: Record<string, string> = {
  contact_info: 'Contact Info',
  summary: 'Professional Summary',
  work_experience: 'Work Experience',
  experience: 'Work Experience',
  projects: 'Projects',
  skills: 'Skills',
  education: 'Education'
}

export default function ResumeAnalysis() {
  const { resumeId } = useParams<{ resumeId: string }>()
  const [analysis, setAnalysis] = useState<AnalysisData | null>(null)
  const [resumeMeta, setResumeMeta] = useState<ResumeListItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [severityFilter, setSeverityFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all')
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  const token = localStorage.getItem('token')

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      try {
        const [data, resumes] = await Promise.all([
          apiRequest<{
            id: number
            overall_score: number
            source: 'gemini' | 'fallback'
            disclaimer: string
            created_at?: string
            section_scores: Record<string, number> | null
            section_assessment: Record<string, { completeness?: string; feedback?: string }> | null
            improved_bullets: Array<{ original: string; rewritten: string }> | null
            detected_mistakes: Array<{ category: string; severity: string; message: string; suggestion: string }> | null
            strengths: string | null
            weaknesses: string | null
            suggestions: string | null
          }>(`/api/resumes/${resumeId}/analysis`),
          apiRequest<ResumeListItem[]>('/api/resumes?limit=50&offset=0').catch(() => [])
        ])

        if (!data || typeof data.overall_score !== 'number' || !['gemini', 'fallback'].includes(data.source)) {
          throw new Error('The server returned an invalid analysis. Please retry.')
        }

        if (!active) return
        const matchedResume = Array.isArray(resumes)
          ? resumes.find((item) => String(item.id) === String(resumeId)) || null
          : null
        setResumeMeta(matchedResume)

        const normalizedIssues = sortIssuesByPriority(
          (data.detected_mistakes || []).map((issue) => ({
            category: issue.category,
            severity: issue.severity,
            description: issue.message,
            recommendation: issue.suggestion
          }))
        )

        setAnalysis({
          id: data.id,
          resume_id: Number(resumeId),
          overall_score: data.overall_score,
          source: data.source,
          disclaimer: data.disclaimer,
          created_at: data.created_at,
          section_scores: data.section_scores || {},
          section_assessment: Object.fromEntries(
            Object.entries(data.section_assessment || {}).map(([name, section]) => [
              name,
              {
                present: section.completeness !== 'missing',
                completeness: section.completeness,
                feedback: section.feedback
              }
            ])
          ),
          bullet_rewrites: data.improved_bullets || [],
          issues: normalizedIssues,
          strengths: data.strengths || undefined,
          weaknesses: data.weaknesses || undefined,
          suggestions: data.suggestions || undefined
        })
      } catch (failure) {
        if (active) {
          setAnalysis(null)
          setError(errorMessage(failure))
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [resumeId, token, attempt])

  const copyToClipboard = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedIndex(index)
      window.setTimeout(() => setCopiedIndex(null), 2000)
    } catch {
      // Clipboard blocked in restricted browser contexts.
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
        throw new Error(`Could not download the original file (${response.status}).`)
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
      <div className="min-h-[65vh] flex flex-col items-center justify-center gap-3 px-4">
        <Loader2 className="w-5 h-5 text-[#4338CA] animate-spin" aria-hidden="true" />
        <span className="text-sm text-[#4B4E57]">Loading résumé diagnostic report…</span>
      </div>
    )
  }

  if (error || !analysis) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-4">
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
        <div className="flex flex-wrap gap-2">
          <Link to="/upload" className={BUTTON_PRIMARY}>
            Upload New Résumé
          </Link>
          <Link to="/dashboard" className={BUTTON_SECONDARY}>
            Back to Dashboard
          </Link>
        </div>
      </div>
    )
  }

  const score = Math.round(analysis.overall_score)
  const scoreBand = interpretResumeScore(score)
  const issuesList = analysis.issues || []
  const priorityTopIssues = issuesList.slice(0, 3)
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
  const fileNameLabel = resumeMeta?.original_name || resumeMeta?.filename || `Audit #${resumeId || '1'}`

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6E3DC]">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#666973]">
            <Link to="/dashboard" className="hover:text-[#14151A] inline-flex items-center gap-1">
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Dashboard</span>
            </Link>
            <span>/</span>
            <span className="truncate">{fileNameLabel}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-[28px] font-semibold text-[#14151A] tracking-tight">
              Résumé Diagnostic
            </h1>
            {analysis.source === 'gemini' ? (
              <Badge tone="indigo">Gemini AI assessment</Badge>
            ) : (
              <Badge tone="warning">Rule-based analysis</Badge>
            )}
          </div>
          <p className="text-sm text-[#4B4E57] truncate">
            Document: <span className="font-medium text-[#14151A]">{fileNameLabel}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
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
            <span>Download File</span>
          </button>
          <Link to="/chat" className={BUTTON_SECONDARY}>
            <MessageSquare className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
            <span>Discuss in Advisor</span>
          </Link>
          <Link to="/upload" className={BUTTON_PRIMARY}>
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>Upload New</span>
          </Link>
        </div>
      </div>

      {downloadError && <AlertBanner tone="error">{downloadError}</AlertBanner>}

      {/* Explicit Provenance / Method Callout */}
      <AlertBanner
        tone={analysis.source === 'gemini' ? 'info' : 'warning'}
        title={
          analysis.source === 'gemini'
            ? 'Analyzed with Gemini AI'
            : 'Analyzed with deterministic rule-based checks'
        }
      >
        {analysis.disclaimer}
      </AlertBanner>

      {/* Score Overview & Section Breakdown */}
      <Card className="p-5 sm:p-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-4 p-5 rounded-xl bg-[#FAF9F6] border border-[#E6E3DC] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#666973]">Overall Score</span>
              <Badge tone={scoreBand.tone}>{scoreBand.label}</Badge>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-4xl font-semibold text-[#14151A] tabular-data">{score}</span>
              <span className="text-sm text-[#666973] tabular-data">/ 100</span>
            </div>
            <p className="text-xs text-[#4B4E57] leading-relaxed">{scoreBand.summary}</p>
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {sectionScoreEntries.length > 0 ? (
              sectionScoreEntries.map(([key, value]) => {
                const pct = Math.max(0, Math.min(100, Math.round(value)))
                return (
                  <div key={key} className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E6E3DC] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#14151A]">
                        {SECTION_LABELS[key] || key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                      </span>
                      <span className="font-semibold text-[#14151A] tabular-data">{pct}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-[#E6E3DC] rounded-full overflow-hidden">
                      <div className="h-full bg-[#4338CA] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })
            ) : (
              <p className="text-xs text-[#666973]">Detailed section scores were not returned for this résumé.</p>
            )}
          </div>
        </div>

        {analysis.section_assessment && Object.keys(analysis.section_assessment).length > 0 && (
          <div className="pt-4 border-t border-[#E6E3DC] space-y-2.5">
            <div className="text-xs font-medium text-[#666973]">Section completeness</div>
            <div className="flex flex-wrap gap-2">
              {Object.entries(analysis.section_assessment).map(([key, secData]) => {
                const formattedName =
                  SECTION_LABELS[key] || key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
                const present = secData.present !== false
                return (
                  <Badge key={key} tone={present ? 'success' : 'danger'}>
                    {present ? (
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {formattedName}
                      {secData.completeness ? ` (${secData.completeness})` : ''}
                    </span>
                  </Badge>
                )
              })}
            </div>
          </div>
        )}
      </Card>

      {/* Most Important Improvements First */}
      {priorityTopIssues.length > 0 && (
        <section aria-labelledby="priority-improvements-heading" className="space-y-3">
          <div>
            <h2 id="priority-improvements-heading" className="text-base font-semibold text-[#14151A]">
              Top Improvements to Make First
            </h2>
            <p className="text-xs text-[#4B4E57]">
              Ordered from highest to lowest impact so you can fix the biggest blockers immediately.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {priorityTopIssues.map((issue, idx) => (
              <Card key={idx} className="p-4 space-y-2.5 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#14151A] capitalize">
                      {idx + 1}. {issue.category.replace(/_/g, ' ')}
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
                  <p className="text-xs text-[#4B4E57] leading-relaxed">{issue.description}</p>
                </div>
                {issue.recommendation && (
                  <div className="pt-2.5 border-t border-[#E6E3DC] text-xs font-medium text-[#14151A]">
                    Fix: {issue.recommendation}
                  </div>
                )}
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Bullet Rewrites */}
      {rewrites.length > 0 && (
        <section aria-labelledby="bullet-rewrites-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 id="bullet-rewrites-heading" className="text-base font-semibold text-[#14151A]">
                Suggested Bullet Rewrites
              </h2>
              <p className="text-xs text-[#4B4E57]">
                Edit suggested numbers or tools so every claim stays faithful to your actual work.
              </p>
            </div>
            <span className="text-xs text-[#666973] tabular-data">{rewrites.length} suggestions</span>
          </div>

          <div className="space-y-4">
            {rewrites.map((rw, idx) => (
              <Card key={idx} className="p-4 sm:p-5 space-y-3">
                {rw.original && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-medium uppercase tracking-wide text-[#991B1B]">
                      Original
                    </div>
                    <div className="p-3 rounded-lg border border-[#FECACA] diff-del text-xs font-mono leading-relaxed">
                      {rw.original}
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium uppercase tracking-wide text-[#166534]">
                      Suggested Rewrite
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyToClipboard(rw.rewritten, idx)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-[#D6D2C9] hover:bg-[#F4F2EE] text-xs font-medium text-[#14151A] transition-colors"
                    >
                      {copiedIndex === idx ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#166534]" aria-hidden="true" />
                          <span className="text-[#166534]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#666973]" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="p-3 rounded-lg border border-[#BBF7D0] diff-add text-xs font-mono leading-relaxed">
                    {rw.rewritten}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Detailed Strengths, Weaknesses, Suggestions */}
      {(analysis.strengths || analysis.weaknesses || analysis.suggestions) && (
        <section aria-labelledby="section-notes-heading" className="space-y-3">
          <h2 id="section-notes-heading" className="text-base font-semibold text-[#14151A]">
            Detailed Evaluation Notes
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {analysis.strengths && (
              <Card className="p-4 space-y-2">
                <div className="text-xs font-semibold text-[#166534]">Strengths</div>
                <p className="text-xs text-[#4B4E57] leading-relaxed whitespace-pre-line">{analysis.strengths}</p>
              </Card>
            )}
            {analysis.weaknesses && (
              <Card className="p-4 space-y-2">
                <div className="text-xs font-semibold text-[#92400E]">Areas to Tighten</div>
                <p className="text-xs text-[#4B4E57] leading-relaxed whitespace-pre-line">{analysis.weaknesses}</p>
              </Card>
            )}
            {analysis.suggestions && (
              <Card className="p-4 space-y-2">
                <div className="text-xs font-semibold text-[#4338CA]">Recommended Next Edits</div>
                <p className="text-xs text-[#4B4E57] leading-relaxed whitespace-pre-line">{analysis.suggestions}</p>
              </Card>
            )}
          </div>
        </section>
      )}

      {/* Full Filterable Diagnostic Issues */}
      {issuesList.length > 0 && (
        <section aria-labelledby="all-issues-heading" className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 id="all-issues-heading" className="text-base font-semibold text-[#14151A]">
              All Diagnostic Findings
            </h2>
            <div
              role="tablist"
              aria-label="Filter findings by severity"
              className="inline-flex flex-wrap gap-1 bg-[#F4F2EE] p-1 rounded-lg border border-[#E6E3DC] self-start sm:self-auto"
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
                    className={`px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                      selected
                        ? 'bg-white text-[#14151A] border border-[#D6D2C9]'
                        : 'text-[#4B4E57] hover:text-[#14151A] border border-transparent'
                    }`}
                  >
                    {lvl} ({severityCounts[lvl]})
                  </button>
                )
              })}
            </div>
          </div>

          {filteredIssues.length === 0 ? (
            <Card variant="subtle" className="p-5 text-xs text-[#666973]">
              No {severityFilter}-severity findings in this report.
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredIssues.map((issue, idx) => (
                <Card key={idx} className="p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#14151A] capitalize">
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
                  <p className="text-[#4B4E57] leading-relaxed">{issue.description}</p>
                  {issue.recommendation && (
                    <p className="text-[#14151A] font-medium pt-2 border-t border-[#E6E3DC]">
                      Recommendation: {issue.recommendation}
                    </p>
                  )}
                </Card>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
