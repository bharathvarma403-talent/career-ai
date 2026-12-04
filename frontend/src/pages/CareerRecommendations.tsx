import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Target,
  CheckCircle2,
  Search,
  MessageSquare,
  TrendingUp,
  ChevronRight,
  Loader2,
  ArrowRight,
  Compass,
  FolderGit2
} from 'lucide-react'
import { apiRequest, errorMessage } from '../lib/api'
import {
  AlertBanner,
  Badge,
  BUTTON_PRIMARY,
  BUTTON_SECONDARY,
  Card,
  INPUT_FIELD,
  PageHeader
} from '../components/ui/Primitives'

interface CareerRecData {
  target_role: string
  fit_percentage: number
  summary: string
  matched_skills: string[]
  missing_skills: string[]
  role_requirements: string[]
  learning_priorities: string[]
  project_suggestions: string[]
  next_step: string
  profile_skills_count: number
}

const PRESET_ROLES = [
  'AI / Machine Learning Engineer',
  'Senior Full-Stack Engineer',
  'Cloud Solutions Architect',
  'DevOps & Platform Engineer',
  'Frontend Specialist',
  'Data Engineer'
]

const normalizeRoleKey = (value: string) => value.trim().toLowerCase()

export default function CareerRecommendations() {
  const [selectedRole, setSelectedRole] = useState<string>('AI / Machine Learning Engineer')
  const [customRoleInput, setCustomRoleInput] = useState<string>('')
  const [data, setData] = useState<CareerRecData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      try {
        const [rec, profile] = await Promise.all([
          apiRequest<{
            target_role: string
            match_percentage: number
            reason: string
            existing_skills: string[]
            missing_skills: string[]
            learning_priorities: string[]
            project_suggestions?: string[]
            next_steps: string
          }>('/api/career/recommendations', {
            method: 'POST',
            body: JSON.stringify({ target_role: selectedRole })
          }),
          apiRequest<{ technical_skills: string[] | null }>('/api/profile')
        ])

        if (typeof rec.match_percentage !== 'number') {
          throw new Error('The server returned an invalid role match payload. Please retry.')
        }

        if (active) {
          setData({
            target_role: rec.target_role,
            fit_percentage: rec.match_percentage,
            summary: rec.reason,
            matched_skills: rec.existing_skills || [],
            missing_skills: rec.missing_skills || [],
            role_requirements: [...(rec.existing_skills || []), ...(rec.missing_skills || [])],
            learning_priorities: rec.learning_priorities || [],
            project_suggestions: rec.project_suggestions || [],
            next_step: rec.next_steps || '',
            profile_skills_count: profile.technical_skills?.length || 0
          })
        }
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
  }, [selectedRole, attempt])

  const handleCustomSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = customRoleInput.trim()
    if (trimmed) {
      setSelectedRole(trimmed.slice(0, 80))
      setCustomRoleInput('')
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <PageHeader
        eyebrow="Role Benchmarking"
        title="Roles & Skill Gaps"
        subtitle="Compare the skills registered in your Profile against target engineering tracks."
        actions={
          <>
            <Link to="/profile" className={BUTTON_SECONDARY}>
              Edit Profile Skills
            </Link>
            <Link to="/chat" className={BUTTON_PRIMARY}>
              <MessageSquare className="w-4 h-4" aria-hidden="true" />
              <span>Practice Interview</span>
            </Link>
          </>
        }
      />

      {/* Preset Tabs & Custom Search */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Target role presets">
            {PRESET_ROLES.map((role) => {
              const isActive = normalizeRoleKey(selectedRole) === normalizeRoleKey(role)
              return (
                <button
                  key={role}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setSelectedRole(role)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-[#4338CA] text-white border border-[#4338CA]'
                      : 'bg-[#FAF9F6] text-[#4B4E57] hover:text-[#14151A] hover:bg-[#F4F2EE] border border-[#E6E3DC]'
                  }`}
                >
                  {role}
                </button>
              )
            })}
          </div>

          <form onSubmit={handleCustomSearch} className="flex gap-2 shrink-0 w-full lg:w-auto">
            <div className="relative flex-1 lg:w-64 min-w-0">
              <Search
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#666973] pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                maxLength={80}
                aria-label="Search any target role title"
                value={customRoleInput}
                onChange={(e) => setCustomRoleInput(e.target.value)}
                placeholder="Search any role title…"
                className={`${INPUT_FIELD} pl-9 py-2 text-xs`}
              />
            </div>
            <button type="submit" className={BUTTON_SECONDARY}>
              Check Fit
            </button>
          </form>
        </div>
      </Card>

      {error && (
        <AlertBanner
          tone="error"
          title="Could not load role recommendations"
          action={
            <button type="button" onClick={() => setAttempt((v) => v + 1)} className={BUTTON_SECONDARY}>
              Retry
            </button>
          }
        >
          {error}
        </AlertBanner>
      )}

      {!error && loading && (
        <Card className="p-10 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-5 h-5 text-[#4338CA] animate-spin" aria-hidden="true" />
          <span className="text-sm text-[#4B4E57]">Comparing your profile against {selectedRole}…</span>
        </Card>
      )}

      {!error && !loading && data && (
        <div className="space-y-6">
          {data.profile_skills_count === 0 && (
            <AlertBanner
              tone="warning"
              title="No skills registered in your Profile yet"
              action={
                <Link to="/profile" className={BUTTON_PRIMARY}>
                  <span>Add Skills</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              }
            >
              CareerAI shows 0% match because your profile currently lists 0 technical skills. Add the skills you actually use in Profile to compute your personal benchmark.
            </AlertBanner>
          )}

          {/* Role Match Summary */}
          <Card className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5 overflow-hidden">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4338CA]">
                <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Target Role Benchmark</span>
              </div>
              <h2 className="text-xl font-semibold text-[#14151A] break-words leading-snug">
                {data.target_role}
              </h2>
              <p className="text-sm text-[#4B4E57] leading-relaxed max-w-2xl">
                {data.summary}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E6E3DC] shrink-0 self-start sm:self-auto min-w-[155px] space-y-1">
              <div className="text-xs text-[#666973]">Profile fit</div>
              <div className="text-3xl font-semibold text-[#14151A] tabular-data">{data.fit_percentage}%</div>
              <div className="text-xs text-[#666973] tabular-data">
                {data.profile_skills_count === 0
                  ? '0 skills saved'
                  : `${data.matched_skills.length} of ${data.role_requirements.length} competencies`}
              </div>
            </div>
          </Card>

          {/* Verified vs Missing Skills */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E6E3DC]">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#166534]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Skills You Have ({data.matched_skills.length})</span>
                </div>
                <span className="text-xs text-[#666973] tabular-data">
                  {data.profile_skills_count} in profile
                </span>
              </div>

              {data.matched_skills.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {data.matched_skills.map((skill) => (
                    <Badge key={skill} tone="success">
                      {skill}
                    </Badge>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E6E3DC] text-xs text-[#4B4E57] space-y-2">
                  <p>None of your saved profile skills currently overlap with this track's core list.</p>
                  <Link to="/profile" className="text-[#4338CA] font-semibold hover:underline inline-block">
                    Update profile skills →
                  </Link>
                </div>
              )}
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E6E3DC]">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#92400E]">
                  <Target className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Skills to Develop ({data.missing_skills.length})</span>
                </div>
                <span className="text-xs text-[#666973]">Priority order</span>
              </div>

              {data.missing_skills.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {data.missing_skills.map((skill) => (
                    <Badge key={skill} tone="warning">
                      {skill}
                    </Badge>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534]">
                  Your profile already covers every benchmark skill listed for this role.
                </div>
              )}
            </Card>
          </div>

          {/* Learning Priorities & Project Ideas */}
          {(data.learning_priorities.length > 0 || data.project_suggestions.length > 0 || data.next_step) && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <Card className="lg:col-span-7 p-5 space-y-3">
                <h3 className="text-sm font-semibold text-[#14151A] flex items-center gap-2 pb-3 border-b border-[#E6E3DC]">
                  <TrendingUp className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
                  <span>Recommended Learning Sequence</span>
                </h3>
                <ol className="space-y-2.5 text-xs">
                  {data.learning_priorities.map((step, idx) => (
                    <li
                      key={idx}
                      className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E6E3DC] flex items-start gap-2.5"
                    >
                      <span className="font-semibold text-[#4338CA] tabular-data shrink-0">{idx + 1}.</span>
                      <span className="text-[#14151A] leading-relaxed">{step}</span>
                    </li>
                  ))}
                  {data.next_step && (
                    <li className="p-3 rounded-lg bg-[#EEF2FF]/60 border border-[#C7D2FE] text-[#312E81] leading-relaxed">
                      <strong>Next milestone:</strong> {data.next_step}
                    </li>
                  )}
                </ol>
              </Card>

              <Card className="lg:col-span-5 p-5 space-y-3">
                <h3 className="text-sm font-semibold text-[#14151A] flex items-center gap-2 pb-3 border-b border-[#E6E3DC]">
                  <FolderGit2 className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
                  <span>Suggested Portfolio Projects</span>
                </h3>
                {data.project_suggestions.length > 0 ? (
                  <ul className="space-y-2.5 text-xs text-[#4B4E57]">
                    {data.project_suggestions.map((proj, idx) => (
                      <li key={idx} className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E6E3DC] flex items-start gap-2">
                        <ChevronRight className="w-3.5 h-3.5 text-[#4338CA] shrink-0 mt-0.5" aria-hidden="true" />
                        <span className="leading-relaxed text-[#14151A]">{proj}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#666973]">
                    Ask Career Advisor to design a targeted portfolio build around your missing skills.
                  </p>
                )}
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
