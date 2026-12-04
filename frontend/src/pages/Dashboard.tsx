import { apiRequest, errorMessage } from '../lib/api'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  FileText,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Upload,
  Target,
  Loader2,
  ArrowRight,
  ArrowUpRight,
  MessageSquare,
  Compass,
  UserCheck
} from 'lucide-react'
import {
  formatFileSize,
  interpretResumeScore,
  sortIssuesByPriority
} from '../lib/resume'
import type { ResumeListItem } from '../lib/resume'
import { AlertBanner, Badge, BUTTON_PRIMARY, BUTTON_SECONDARY, Card, PageHeader } from '../components/ui/Primitives'

interface AnalysisDetail {
  overall_score: number
  source: 'gemini' | 'fallback'
  disclaimer: string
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
  existing_skills?: string[]
}

const SECTION_LABELS: Record<string, string> = {
  contact_info: 'Contact Info',
  summary: 'Summary',
  work_experience: 'Experience',
  experience: 'Experience',
  projects: 'Projects',
  skills: 'Skills',
  education: 'Education'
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
  const email = localStorage.getItem('email') || 'Candidate'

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
              disclaimer?: string
              section_scores: Record<string, number> | null
              detected_mistakes: Array<{ category: string; severity: string; message: string; suggestion: string }> | null
            }>(`/api/resumes/${newest.id}/analysis`)
            if (!active) return
            setLatestAnalysis({
              overall_score: analysis.overall_score,
              source: analysis.source === 'gemini' ? 'gemini' : 'fallback',
              disclaimer: analysis.disclaimer || '',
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
      <div className="min-h-[65vh] flex flex-col items-center justify-center gap-3 px-4">
        <Loader2 className="w-5 h-5 text-[#4338CA] animate-spin" aria-hidden="true" />
        <span className="text-sm text-[#4B4E57]">Loading your workspace…</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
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

  const displayName = profile?.full_name || localStorage.getItem('user_name') || email.split('@')[0]
  const technicalSkillsCount = Array.isArray(profile?.technical_skills) ? profile.technical_skills.length : 0
  const latestResume = resumes[0] || null
  const latestScore = typeof latestAnalysis?.overall_score === 'number' ? latestAnalysis.overall_score : null
  const scoreBand = latestScore !== null ? interpretResumeScore(latestScore) : null
  const roleFitPct = typeof careerRecs?.match_percentage === 'number' ? careerRecs.match_percentage : null

  const getNextAction = () => {
    if (!latestResume) {
      return {
        badge: 'Getting started',
        title: 'Upload your first résumé for a structured audit',
        description:
          'Submit a PDF or DOCX résumé (up to 10 MB) to get an overall score, prioritized section fixes, and concrete bullet rewrites.',
        ctaLabel: 'Upload Résumé',
        ctaTo: '/upload',
        secondaryLabel: technicalSkillsCount === 0 ? 'Add Profile Skills' : undefined,
        secondaryTo: technicalSkillsCount === 0 ? '/profile' : undefined
      }
    }
    if (latestResume.status === 'processing' || latestResume.status === 'pending' || latestResume.status === 'uploaded') {
      return {
        badge: 'In progress',
        title: `Analysis in progress for ${latestResume.original_name || latestResume.filename}`,
        description: 'Your uploaded file is awaiting completion. Check the upload view or refresh in a moment.',
        ctaLabel: 'View Upload Status',
        ctaTo: '/upload',
        secondaryLabel: 'Update Profile',
        secondaryTo: '/profile'
      }
    }
    if (latestResume.status === 'error' || latestResume.status === 'failed') {
      return {
        badge: 'Attention needed',
        title: `Processing failed for ${latestResume.original_name || latestResume.filename}`,
        description: 'Try uploading a clean PDF or DOCX copy so we can extract text and generate your diagnostic report.',
        ctaLabel: 'Upload Another Copy',
        ctaTo: '/upload',
        secondaryLabel: 'Open Career Chat',
        secondaryTo: '/chat'
      }
    }
    if (technicalSkillsCount === 0) {
      return {
        badge: 'Recommended next step',
        title: 'Add your technical skills to unlock role match scoring',
        description:
          'Your résumé audit is ready, but your Profile currently has 0 skills. Registering your skills lets CareerAI calculate accurate role matches.',
        ctaLabel: 'Add Profile Skills',
        ctaTo: '/profile',
        secondaryLabel: 'Review Résumé Report',
        secondaryTo: `/analysis/${latestResume.id}`
      }
    }
    if (latestAnalysis && latestAnalysis.issues.length > 0) {
      const topIssue = latestAnalysis.issues[0]
      return {
        badge: 'Top résumé priority',
        title: `Improve ${topIssue.category.replace(/_/g, ' ')} on your latest résumé`,
        description: topIssue.recommendation || topIssue.description,
        ctaLabel: 'Open Full Analysis',
        ctaTo: `/analysis/${latestResume.id}`,
        secondaryLabel: 'Practice in Advisor',
        secondaryTo: '/chat'
      }
    }
    return {
      badge: 'Keep momentum',
      title: `Explore skill priorities for ${careerRecs?.target_role || profile?.target_role || 'your target role'}`,
      description: 'Compare your verified skills against target roles or rehearse interview questions with CareerAI.',
      ctaLabel: 'View Role Benchmarks',
      ctaTo: '/career',
      secondaryLabel: 'Upload Updated Résumé',
      secondaryTo: '/upload'
    }
  }

  const nextAction = getNextAction()
  const sectionEntries = latestAnalysis
    ? Object.entries(latestAnalysis.section_scores).filter(([, val]) => typeof val === 'number')
    : []

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <PageHeader
        eyebrow="Workspace"
        title={`Welcome back, ${displayName}`}
        subtitle={
          <>
            Target role:{' '}
            <span className="font-medium text-[#14151A]">
              {profile?.target_role || careerRecs?.target_role || 'Not set yet'}
            </span>
          </>
        }
        actions={
          <>
            <Link to="/chat" className={BUTTON_SECONDARY}>
              <MessageSquare className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
              <span>Career Advisor</span>
            </Link>
            <Link to="/upload" className={BUTTON_PRIMARY}>
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Upload Résumé</span>
            </Link>
          </>
        }
      />

      {/* Next Useful Action Lead Card */}
      <Card className="p-5 sm:p-6 border-[#C7D2FE] bg-[#EEF2FF]/45">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <Badge tone="indigo">{nextAction.badge}</Badge>
            <h2 className="text-lg sm:text-xl font-semibold text-[#14151A]">{nextAction.title}</h2>
            <p className="text-sm text-[#4B4E57] leading-relaxed">{nextAction.description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link to={nextAction.ctaTo} className={BUTTON_PRIMARY}>
              <span>{nextAction.ctaLabel}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            {nextAction.secondaryLabel && nextAction.secondaryTo && (
              <Link to={nextAction.secondaryTo} className={BUTTON_SECONDARY}>
                <span>{nextAction.secondaryLabel}</span>
              </Link>
            )}
          </div>
        </div>
      </Card>

      {/* 4 Key Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 space-y-1.5">
          <div className="text-xs font-medium text-[#666973]">Latest Résumé Score</div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-[#14151A] tabular-data">
              {latestScore !== null ? `${latestScore}/100` : '—'}
            </span>
            {scoreBand && <Badge tone={scoreBand.tone}>{scoreBand.label}</Badge>}
          </div>
          <div className="text-xs text-[#666973]">
            {latestAnalysis
              ? latestAnalysis.source === 'gemini'
                ? 'Gemini AI assessment'
                : 'Rule-based diagnostic'
              : latestResume
                ? `Status: ${latestResume.status}`
                : 'No résumé uploaded yet'}
          </div>
        </Card>

        <Card className="p-4 space-y-1.5">
          <div className="text-xs font-medium text-[#666973]">Verified Profile Skills</div>
          <div className="text-2xl font-semibold text-[#14151A] tabular-data">{technicalSkillsCount}</div>
          <div className="text-xs text-[#666973] flex items-center justify-between gap-2">
            <span>{technicalSkillsCount === 0 ? 'Add skills for role matching' : 'Used for role match scores'}</span>
            <Link to="/profile" className="text-[#4338CA] font-medium hover:underline shrink-0">
              Edit
            </Link>
          </div>
        </Card>

        <Card className="p-4 space-y-1.5">
          <div className="text-xs font-medium text-[#666973]">Target Role Match</div>
          <div className="text-2xl font-semibold text-[#14151A] tabular-data">
            {roleFitPct !== null ? `${roleFitPct}%` : '—'}
          </div>
          <div className="text-xs text-[#666973] flex items-center justify-between gap-2">
            <span className="truncate">{careerRecs?.target_role || profile?.target_role || 'Not set'}</span>
            <Link to="/career" className="text-[#4338CA] font-medium hover:underline shrink-0">
              Explore
            </Link>
          </div>
        </Card>

        <Card className="p-4 space-y-1.5">
          <div className="text-xs font-medium text-[#666973]">Advisor Threads</div>
          <div className="text-2xl font-semibold text-[#14151A] tabular-data">{conversationCount}</div>
          <div className="text-xs text-[#666973] flex items-center justify-between gap-2">
            <span>Saved conversations</span>
            <Link to="/chat" className="text-[#4338CA] font-medium hover:underline shrink-0">
              Open
            </Link>
          </div>
        </Card>
      </div>

      {/* Workspace Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Latest Résumé & Priority Improvements */}
        <div className="lg:col-span-8 space-y-6">
          <Card className="p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E6E3DC]">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[#14151A]">Latest Résumé & Analysis</h2>
              </div>
              {latestResume && latestResume.status === 'processed' && (
                <Link
                  to={`/analysis/${latestResume.id}`}
                  className="text-xs font-semibold text-[#4338CA] hover:text-[#3730A3] inline-flex items-center gap-1"
                >
                  <span>Full Diagnostic Report</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>

            {!latestResume ? (
              <div className="py-8 text-center space-y-4">
                <div className="w-11 h-11 rounded-xl bg-[#F4F2EE] border border-[#E6E3DC] flex items-center justify-center mx-auto text-[#4338CA]">
                  <Upload className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1 max-w-md mx-auto">
                  <h3 className="text-sm font-semibold text-[#14151A]">No résumé uploaded yet</h3>
                  <p className="text-xs text-[#4B4E57] leading-relaxed">
                    Start by uploading a PDF or DOCX résumé to see your section breakdown, top improvement priorities, and rewritten bullet suggestions.
                  </p>
                </div>
                <Link to="/upload" className={BUTTON_PRIMARY}>
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>Upload Your First Résumé</span>
                </Link>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#FAF9F6] border border-[#E6E3DC]">
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-semibold text-[#14151A] truncate">
                      {latestResume.original_name || latestResume.filename}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#666973]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        {latestResume.created_at
                          ? new Date(latestResume.created_at).toLocaleDateString()
                          : 'Date unavailable'}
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

                  {latestScore !== null && (
                    <div className="px-3.5 py-2 rounded-lg bg-white border border-[#E6E3DC] shrink-0 self-start sm:self-auto">
                      <div className="text-[11px] text-[#666973]">Score</div>
                      <div className="text-lg font-semibold text-[#14151A] tabular-data">
                        {latestScore}/100
                      </div>
                    </div>
                  )}
                </div>

                {sectionEntries.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-xs font-medium text-[#666973]">Section breakdown</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {sectionEntries.map(([key, score]) => {
                        const clamped = Math.max(0, Math.min(100, Math.round(score)))
                        return (
                          <div key={key} className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E6E3DC] space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-[#14151A]">
                                {SECTION_LABELS[key] || key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                              </span>
                              <span className="font-semibold text-[#14151A] tabular-data">{clamped}%</span>
                            </div>
                            <div className="w-full h-1.5 bg-[#E6E3DC] rounded-full overflow-hidden">
                              <div className="h-full bg-[#4338CA] rounded-full" style={{ width: `${clamped}%` }} />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {latestAnalysis && latestAnalysis.issues.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#666973]">
                        Priority improvements ({latestAnalysis.issues.length})
                      </span>
                      <Link
                        to={`/analysis/${latestResume.id}`}
                        className="text-xs font-medium text-[#4338CA] hover:underline"
                      >
                        Review all fixes →
                      </Link>
                    </div>
                    <div className="space-y-2">
                      {latestAnalysis.issues.slice(0, 3).map((issue, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E6E3DC] flex items-start gap-2.5 text-xs"
                        >
                          <AlertTriangle
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              issue.severity === 'high' ? 'text-[#B91C1C]' : 'text-[#B45309]'
                            }`}
                            aria-hidden="true"
                          />
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-[#14151A] capitalize">
                                {issue.category.replace(/_/g, ' ')}
                              </span>
                              <Badge tone={issue.severity === 'high' ? 'danger' : 'warning'}>
                                {issue.severity}
                              </Badge>
                            </div>
                            <p className="text-[#4B4E57] leading-relaxed">
                              {issue.recommendation || issue.description}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>

          {resumes.length > 1 && (
            <Card className="p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between pb-3 border-b border-[#E6E3DC]">
                <h2 className="text-sm font-semibold text-[#14151A]">Recent Uploads</h2>
                <Link to="/upload" className="text-xs font-medium text-[#4338CA] hover:underline">
                  Upload new
                </Link>
              </div>
              <div className="divide-y divide-[#E6E3DC]">
                {resumes.slice(0, 4).map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-[#14151A] truncate">
                        {item.original_name || item.filename}
                      </div>
                      <div className="text-[#666973]">
                        {new Date(item.created_at).toLocaleDateString()} · {item.status}
                      </div>
                    </div>
                    {item.status === 'processed' && (
                      <Link
                        to={`/analysis/${item.id}`}
                        className="text-xs font-medium text-[#4338CA] hover:underline shrink-0"
                      >
                        Open Report
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        {/* Right: Role Match + Guided Checklist */}
        <div className="lg:col-span-4 space-y-6">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6E3DC]">
              <h2 className="text-sm font-semibold text-[#14151A] flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
                <span>Recommended Role Focus</span>
              </h2>
              <Link to="/career" className="text-xs font-medium text-[#4338CA] hover:underline">
                View all
              </Link>
            </div>

            {careerRecs ? (
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="text-sm font-semibold text-[#14151A] break-words">
                    {careerRecs.target_role || profile?.target_role || 'Software Engineer'}
                  </div>
                  <Badge tone={roleFitPct && roleFitPct > 0 ? 'indigo' : 'neutral'} className="tabular-data shrink-0">
                    {roleFitPct !== null ? `${roleFitPct}% fit` : '—'}
                  </Badge>
                </div>

                {technicalSkillsCount === 0 ? (
                  <p className="text-xs text-[#4B4E57] leading-relaxed">
                    Add your skills in Profile to calculate a personalized role match score instead of a 0% baseline.
                  </p>
                ) : careerRecs.missing_skills && careerRecs.missing_skills.length > 0 ? (
                  <div className="space-y-2">
                    <div className="text-xs text-[#666973]">Top skills to close next:</div>
                    <div className="flex flex-wrap gap-1.5">
                      {careerRecs.missing_skills.slice(0, 5).map((skill) => (
                        <Badge key={skill} tone="warning">
                          {skill}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#166534]">
                    All core skills for this track are present in your profile.
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#4B4E57]">
                Visit Roles & Skills to compare your profile against engineering benchmarks.
              </p>
            )}
          </Card>

          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#14151A] flex items-center gap-2 pb-3 border-b border-[#E6E3DC]">
              <Target className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
              <span>Workspace Checklist</span>
            </h2>

            <div className="space-y-2">
              {[
                {
                  done: Boolean(profile?.full_name && profile?.target_role && technicalSkillsCount > 0),
                  title: 'Complete profile & skills',
                  link: '/profile',
                  icon: UserCheck
                },
                {
                  done: Boolean(latestResume && latestResume.status === 'processed'),
                  title: 'Audit your latest résumé',
                  link: latestResume?.status === 'processed' ? `/analysis/${latestResume.id}` : '/upload',
                  icon: FileText
                },
                {
                  done: Boolean(careerRecs?.target_role && technicalSkillsCount > 0),
                  title: 'Review target role gaps',
                  link: '/career',
                  icon: Compass
                },
                {
                  done: conversationCount > 0,
                  title: 'Practice with Career Advisor',
                  link: '/chat',
                  icon: MessageSquare
                }
              ].map((step) => (
                <Link
                  key={step.title}
                  to={step.link}
                  className={`p-3 rounded-lg border flex items-center justify-between gap-2.5 transition-colors ${
                    step.done
                      ? 'bg-[#FAF9F6] border-[#E6E3DC] text-[#666973]'
                      : 'bg-white border-[#D6D2C9] text-[#14151A] hover:border-[#4338CA]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {step.done ? (
                      <CheckCircle2 className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                    ) : (
                      <span className="w-4 h-4 rounded-full border-2 border-[#B9B4A9] shrink-0" aria-hidden="true" />
                    )}
                    <span className={`text-xs truncate ${step.done ? 'line-through' : 'font-medium'}`}>
                      {step.title}
                    </span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#666973] shrink-0" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
