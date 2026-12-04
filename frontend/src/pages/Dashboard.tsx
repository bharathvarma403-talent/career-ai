import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Clock,
  Loader2,
  Upload
} from 'lucide-react'
import { apiRequest, errorMessage } from '../lib/api'
import {
  formatFileSize,
  interpretResumeScore,
  sortIssuesByPriority
} from '../lib/resume'
import type { ResumeListItem } from '../lib/resume'
import {
  AlertBanner,
  Badge,
  BUTTON_PRIMARY,
  BUTTON_SECONDARY,
  Card,
  PageHeader
} from '../components/ui/Primitives'

interface AnalysisDetail {
  overall_score: number
  source: 'gemini' | 'fallback'
  section_scores: Record<string, number>
  issues: Array<{
    category: string
    severity: string
    description: string
    recommendation: string
  }>
}

interface ProfileData {
  full_name?: string | null
  target_role?: string
  technical_skills?: string[] | null
}

interface CareerRecs {
  target_role?: string
  match_percentage?: number
  missing_skills?: string[]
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

function formatSectionLabel(key: string): string {
  return SECTION_LABELS[key] || key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export default function Dashboard() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [profile, setProfile] = useState<ProfileData | null>(null)
  const [resumes, setResumes] = useState<ResumeListItem[]>([])
  const [latestAnalysis, setLatestAnalysis] = useState<AnalysisDetail | null>(null)
  const [careerRecs, setCareerRecs] = useState<CareerRecs | null>(null)
  const [conversationCount, setConversationCount] = useState<number>(0)

  const token = localStorage.getItem('token')

  useEffect(() => {
    let active = true
    async function loadDashboardData() {
      if (!token) {
        setLoading(false)
        return
      }
      setLoading(true)
      setError('')
      try {
        const [profileRes, resumesRes, careersRes, conversationsRes] = await Promise.all([
          apiRequest<ProfileData & { desired_job_roles?: string[] }>('/api/profile'),
          apiRequest<ResumeListItem[]>('/api/resumes'),
          apiRequest<CareerRecs[]>('/api/career/recommendations'),
          apiRequest<Array<{ id: number }>>('/api/chat/conversations')
        ])
        if (!active) return

        setProfile({ ...profileRes, target_role: profileRes.desired_job_roles?.[0] })
        setResumes(Array.isArray(resumesRes) ? resumesRes : [])
        setConversationCount(Array.isArray(conversationsRes) ? conversationsRes.length : 0)
        setCareerRecs(careersRes?.[0] ?? null)

        const newest = resumesRes?.[0]
        if (newest && newest.status === 'processed') {
          try {
            const analysis = await apiRequest<{
              overall_score: number
              source?: 'gemini' | 'fallback'
              section_scores: Record<string, number> | null
              detected_mistakes: Array<{ category: string; severity: string; message: string; suggestion: string }> | null
            }>(`/api/resumes/${newest.id}/analysis`)
            if (!active) return
            setLatestAnalysis({
              overall_score: analysis.overall_score,
              source: analysis.source === 'gemini' ? 'gemini' : 'fallback',
              section_scores: analysis.section_scores || {},
              issues: sortIssuesByPriority(
                (analysis.detected_mistakes || []).map((issue) => ({
                  category: issue.category,
                  severity: issue.severity,
                  description: issue.message,
                  recommendation: issue.suggestion
                }))
              )
            })
          } catch {
            if (active) setLatestAnalysis(null)
          }
        } else {
          setLatestAnalysis(null)
        }
      } catch (failure) {
        if (active) setError(errorMessage(failure))
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadDashboardData()
    return () => {
      active = false
    }
  }, [token, attempt])

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center gap-2.5 px-4 text-sm text-[#6B7280]">
        <Loader2 className="w-4 h-4 text-[#4338CA] animate-spin" aria-hidden="true" />
        <span>Loading…</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <AlertBanner
          tone="error"
          title="Could not load dashboard"
          action={
            <button type="button" onClick={() => setAttempt((v) => v + 1)} className={BUTTON_SECONDARY}>
              Retry
            </button>
          }
        >
          {error}
        </AlertBanner>
      </div>
    )
  }

  const technicalSkillsCount = Array.isArray(profile?.technical_skills) ? profile.technical_skills.length : 0
  const latestResume = resumes[0] || null
  const latestScore = typeof latestAnalysis?.overall_score === 'number' ? Math.round(latestAnalysis.overall_score) : null
  const scoreBand = latestScore !== null ? interpretResumeScore(latestScore) : null
  const roleFitPct = typeof careerRecs?.match_percentage === 'number' ? careerRecs.match_percentage : null
  const targetRole = careerRecs?.target_role || profile?.target_role || null
  const sectionEntries = latestAnalysis
    ? Object.entries(latestAnalysis.section_scores).filter(([, val]) => typeof val === 'number')
    : []

  const pendingAction = (() => {
    if (!latestResume) {
      return {
        tone: 'info' as const,
        title: 'Upload a résumé to run your first analysis',
        ctaLabel: 'Upload résumé',
        ctaTo: '/upload'
      }
    }
    if (latestResume.status === 'processing' || latestResume.status === 'pending' || latestResume.status === 'uploaded') {
      return {
        tone: 'info' as const,
        title: `Processing ${latestResume.original_name || latestResume.filename}`,
        ctaLabel: 'View upload',
        ctaTo: '/upload'
      }
    }
    if (latestResume.status === 'error' || latestResume.status === 'failed') {
      return {
        tone: 'error' as const,
        title: `Could not process ${latestResume.original_name || latestResume.filename}`,
        ctaLabel: 'Try another file',
        ctaTo: '/upload'
      }
    }
    if (technicalSkillsCount === 0) {
      return {
        tone: 'warning' as const,
        title: 'Add skills in Profile to calculate role match scores',
        ctaLabel: 'Add skills',
        ctaTo: '/profile'
      }
    }
    return null
  })()

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageHeader
        title="Dashboard"
        meta={targetRole ? <span>Target role: <strong className="font-medium text-[#111318]">{targetRole}</strong></span> : undefined}
        actions={
          <Link to="/upload" className={BUTTON_PRIMARY}>
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>Upload résumé</span>
          </Link>
        }
      />

      {pendingAction && (
        <AlertBanner
          tone={pendingAction.tone}
          action={
            <Link to={pendingAction.ctaTo} className={BUTTON_SECONDARY}>
              <span>{pendingAction.ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          }
        >
          {pendingAction.title}
        </AlertBanner>
      )}

      {/* Unified Key Metrics Bar */}
      <Card className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 divide-[#E4E4E7]">
        <div className="p-4 space-y-1 sm:border-b lg:border-b-0 sm:border-r border-[#E4E4E7]">
          <div className="text-xs text-[#6B7280]">Résumé score</div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xl font-semibold text-[#111318] tabular-data">
              {latestScore !== null ? `${latestScore}/100` : '—'}
            </span>
            {scoreBand && <Badge tone={scoreBand.tone}>{scoreBand.label}</Badge>}
          </div>
        </div>

        <div className="p-4 space-y-1 sm:border-b lg:border-b-0 lg:border-r border-[#E4E4E7]">
          <div className="text-xs text-[#6B7280]">Role match</div>
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-xl font-semibold text-[#111318] tabular-data shrink-0">
              {roleFitPct !== null ? `${roleFitPct}%` : '—'}
            </span>
            {targetRole && <span className="text-xs text-[#6B7280] truncate">{targetRole}</span>}
          </div>
        </div>

        <div className="p-4 space-y-1 sm:border-r border-[#E4E4E7]">
          <div className="text-xs text-[#6B7280]">Skills</div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xl font-semibold text-[#111318] tabular-data">{technicalSkillsCount}</span>
            <Link to="/profile" className="text-xs font-medium text-[#4338CA] hover:underline">
              Edit
            </Link>
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-xs text-[#6B7280]">Advisor threads</div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xl font-semibold text-[#111318] tabular-data">{conversationCount}</span>
            <Link to="/chat" className="text-xs font-medium text-[#4338CA] hover:underline">
              Open
            </Link>
          </div>
        </div>
      </Card>

      {/* Workspace Body */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6 min-w-0">
          <Card className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E4E4E7] flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold text-[#111318]">Latest résumé</h2>
              {latestResume?.status === 'processed' && (
                <Link
                  to={`/analysis/${latestResume.id}`}
                  className="text-xs font-medium text-[#4338CA] hover:text-[#3730A3] inline-flex items-center gap-1"
                >
                  <span>Full report</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>

            {!latestResume ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm font-medium text-[#111318]">No résumés uploaded</p>
                <div>
                  <Link to="/upload" className={BUTTON_PRIMARY}>
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    <span>Upload résumé</span>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E4E4E7]">
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-semibold text-[#111318] truncate">
                      {latestResume.original_name || latestResume.filename}
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#6B7280]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        {latestResume.created_at
                          ? new Date(latestResume.created_at).toLocaleDateString()
                          : '—'}
                      </span>
                      {typeof latestResume.file_size === 'number' && (
                        <span className="tabular-data">{formatFileSize(latestResume.file_size)}</span>
                      )}
                      <Badge
                        tone={
                          latestResume.status === 'processed'
                            ? 'success'
                            : latestResume.status === 'error'
                              ? 'danger'
                              : 'indigo'
                        }
                      >
                        {latestResume.status}
                      </Badge>
                    </div>
                  </div>
                </div>

                {sectionEntries.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                    {sectionEntries.map(([key, score]) => {
                      const clamped = Math.max(0, Math.min(100, Math.round(score)))
                      return (
                        <div key={key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[#4B5563]">{formatSectionLabel(key)}</span>
                            <span className="font-medium text-[#111318] tabular-data">{clamped}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-[#EBECEF] rounded-full overflow-hidden">
                            <div className="h-full bg-[#4338CA] rounded-full" style={{ width: `${clamped}%` }} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}

                {latestAnalysis && latestAnalysis.issues.length > 0 && (
                  <div className="pt-4 border-t border-[#E4E4E7] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#111318]">
                        Top priorities ({latestAnalysis.issues.length})
                      </span>
                      <Link to={`/analysis/${latestResume.id}`} className="text-xs font-medium text-[#4338CA] hover:underline">
                        View all →
                      </Link>
                    </div>
                    <ul className="divide-y divide-[#E4E4E7]">
                      {latestAnalysis.issues.slice(0, 3).map((issue, idx) => (
                        <li key={idx} className="py-2.5 flex items-start gap-2.5 text-xs">
                          <AlertTriangle
                            className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                              issue.severity === 'high' ? 'text-[#B91C1C]' : 'text-[#A16207]'
                            }`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-[#111318] capitalize">
                                {issue.category.replace(/_/g, ' ')}
                              </span>
                              <Badge tone={issue.severity === 'high' ? 'danger' : 'warning'}>
                                {issue.severity}
                              </Badge>
                            </div>
                            <p className="text-[#4B5563] leading-relaxed">
                              {issue.recommendation || issue.description}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </Card>

          {resumes.length > 1 && (
            <Card className="overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E4E4E7] flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-[#111318]">Recent uploads</h2>
                <Link to="/upload" className="text-xs font-medium text-[#4338CA] hover:underline">
                  Upload
                </Link>
              </div>
              <ul className="divide-y divide-[#E4E4E7]">
                {resumes.slice(0, 4).map((item) => (
                  <li key={item.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-[#111318] truncate">
                        {item.original_name || item.filename}
                      </div>
                      <div className="text-[#6B7280]">
                        {new Date(item.created_at).toLocaleDateString()} · {item.status}
                      </div>
                    </div>
                    {item.status === 'processed' && (
                      <Link
                        to={`/analysis/${item.id}`}
                        className="font-medium text-[#4338CA] hover:underline shrink-0"
                      >
                        Report →
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        {/* Right: Target Role Fit */}
        <div className="lg:col-span-4 space-y-6 min-w-0">
          <Card className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E4E4E7] flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#111318]">Role match</h2>
              <Link to="/career" className="text-xs font-medium text-[#4338CA] hover:underline">
                Compare
              </Link>
            </div>

            <div className="p-5 space-y-3">
              {careerRecs ? (
                <>
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="text-sm font-semibold text-[#111318] break-words">
                      {careerRecs.target_role || profile?.target_role || 'Software Engineer'}
                    </div>
                    <Badge tone={roleFitPct && roleFitPct > 0 ? 'indigo' : 'neutral'} className="tabular-data shrink-0">
                      {roleFitPct !== null ? `${roleFitPct}%` : '—'}
                    </Badge>
                  </div>

                  {technicalSkillsCount === 0 ? (
                    <Link to="/profile" className="text-xs font-medium text-[#4338CA] hover:underline inline-block">
                      Add profile skills →
                    </Link>
                  ) : careerRecs.missing_skills && careerRecs.missing_skills.length > 0 ? (
                    <div className="space-y-2">
                      <div className="text-xs text-[#6B7280]">Missing skills</div>
                      <div className="flex flex-wrap gap-1.5">
                        {careerRecs.missing_skills.slice(0, 6).map((skill) => (
                          <Badge key={skill} tone="warning">
                            {skill}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-[#15803D]">All benchmark skills present.</p>
                  )}
                </>
              ) : (
                <Link to="/career" className="text-xs font-medium text-[#4338CA] hover:underline inline-block">
                  Explore target roles →
                </Link>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
