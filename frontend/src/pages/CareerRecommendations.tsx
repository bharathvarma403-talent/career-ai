import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Search,
  MessageSquare,
  ChevronRight,
  Loader2,
  ArrowRight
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
          throw new Error('Invalid role match response. Please retry.')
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
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageHeader
        title="Roles & skill gaps"
        actions={
          <>
            <Link to="/profile" className={BUTTON_SECONDARY}>
              Edit skills
            </Link>
            <Link to="/chat" className={BUTTON_PRIMARY}>
              <MessageSquare className="w-4 h-4" aria-hidden="true" />
              <span>Interview prep</span>
            </Link>
          </>
        }
      />

      {/* Role Filter & Search */}
      <Card className="p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Role benchmarks">
          {PRESET_ROLES.map((role) => {
            const isActive = normalizeRoleKey(selectedRole) === normalizeRoleKey(role)
            return (
              <button
                key={role}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedRole(role)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-[#4338CA] text-white'
                    : 'bg-[#FAFAFA] text-[#4B5563] hover:text-[#111318] hover:bg-[#F4F4F5] border border-[#E4E4E7]'
                }`}
              >
                {role}
              </button>
            )
          })}
        </div>

        <form onSubmit={handleCustomSearch} className="flex gap-2 shrink-0 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-56 min-w-0">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280] pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              maxLength={80}
              aria-label="Custom role title"
              value={customRoleInput}
              onChange={(e) => setCustomRoleInput(e.target.value)}
              placeholder="Custom role…"
              className={`${INPUT_FIELD} pl-8 py-1.5 text-xs`}
            />
          </div>
          <button type="submit" className={BUTTON_SECONDARY}>
            Check
          </button>
        </form>
      </Card>

      {error && (
        <AlertBanner
          tone="error"
          title="Could not load role match"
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
        <Card className="p-8 flex items-center justify-center gap-2.5 text-sm text-[#6B7280]">
          <Loader2 className="w-4 h-4 text-[#4338CA] animate-spin" aria-hidden="true" />
          <span>Evaluating {selectedRole}…</span>
        </Card>
      )}

      {!error && !loading && data && (
        <div className="space-y-6">
          {data.profile_skills_count === 0 && (
            <AlertBanner
              tone="warning"
              action={
                <Link to="/profile" className={BUTTON_PRIMARY}>
                  <span>Add skills</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              }
            >
              Add skills in Profile to calculate a role match percentage.
            </AlertBanner>
          )}

          {/* Role Match Summary */}
          <Card className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5 overflow-hidden">
            <div className="min-w-0 flex-1 space-y-1.5">
              <h2 className="text-lg font-semibold text-[#111318] break-words">
                {data.target_role}
              </h2>
              <p className="text-[13px] text-[#4B5563] leading-relaxed max-w-2xl">
                {data.summary}
              </p>
            </div>

            <div className="sm:pl-6 sm:border-l border-[#E4E4E7] shrink-0 space-y-0.5">
              <div className="text-xs text-[#6B7280]">Fit</div>
              <div className="text-3xl font-semibold text-[#111318] tabular-data">{data.fit_percentage}%</div>
              <div className="text-xs text-[#6B7280] tabular-data">
                {data.matched_skills.length}/{data.role_requirements.length} skills
              </div>
            </div>
          </Card>

          {/* Matched vs Missing Skills — unified split card */}
          <Card className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E4E4E7]">
            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#111318]">
                  Matched ({data.matched_skills.length})
                </h3>
                <span className="text-xs text-[#6B7280] tabular-data">
                  {data.profile_skills_count} in profile
                </span>
              </div>

              {data.matched_skills.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {data.matched_skills.map((skill) => (
                    <Badge key={skill} tone="success">{skill}</Badge>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#6B7280]">
                  No overlapping skills yet.{' '}
                  <Link to="/profile" className="text-[#4338CA] font-medium hover:underline">
                    Update profile
                  </Link>
                </p>
              )}
            </div>

            <div className="p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#111318]">
                Missing ({data.missing_skills.length})
              </h3>

              {data.missing_skills.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {data.missing_skills.map((skill) => (
                    <Badge key={skill} tone="warning">{skill}</Badge>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#15803D]">All listed skills covered.</p>
              )}
            </div>
          </Card>

          {/* Learning Plan & Projects */}
          {(data.learning_priorities.length > 0 || data.project_suggestions.length > 0 || data.next_step) && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {(data.learning_priorities.length > 0 || data.next_step) && (
                <Card className="lg:col-span-7 overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#E4E4E7]">
                    <h3 className="text-sm font-semibold text-[#111318]">Learning priorities</h3>
                  </div>
                  <ol className="divide-y divide-[#E4E4E7] text-[13px]">
                    {data.learning_priorities.map((step, idx) => (
                      <li key={idx} className="px-5 py-3 flex items-start gap-2.5">
                        <span className="font-medium text-[#4338CA] tabular-data shrink-0">{idx + 1}.</span>
                        <span className="text-[#111318] leading-relaxed">{step}</span>
                      </li>
                    ))}
                    {data.next_step && (
                      <li className="px-5 py-3 bg-[#EEF2FF]/50 text-[#312E81] leading-relaxed">
                        <strong>Next:</strong> {data.next_step}
                      </li>
                    )}
                  </ol>
                </Card>
              )}

              {data.project_suggestions.length > 0 && (
                <Card className="lg:col-span-5 overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#E4E4E7]">
                    <h3 className="text-sm font-semibold text-[#111318]">Project ideas</h3>
                  </div>
                  <ul className="divide-y divide-[#E4E4E7] text-[13px]">
                    {data.project_suggestions.map((proj, idx) => (
                      <li key={idx} className="px-5 py-3 flex items-start gap-2">
                        <ChevronRight className="w-3.5 h-3.5 text-[#4338CA] shrink-0 mt-1" aria-hidden="true" />
                        <span className="text-[#111318] leading-relaxed">{proj}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
