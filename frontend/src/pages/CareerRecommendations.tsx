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
  Sparkles,
  AlertCircle,
  ArrowRight
} from 'lucide-react'
import { apiRequest, errorMessage } from '../lib/api'

interface CareerRecData {
  target_role: string
  fit_percentage: number
  summary: string
  matched_skills: string[]
  missing_skills: string[]
  role_requirements: string[]
  next_steps: string[]
  recommended_roles?: string[]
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
  const profileLoaded = !loading
  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      try {
        const [rec, profile] = await Promise.all([
          apiRequest<{target_role: string; match_percentage: number; reason: string; existing_skills: string[]; missing_skills: string[]; learning_priorities: string[]; next_steps: string}>('/api/career/recommendations', {method: 'POST', body: JSON.stringify({target_role: selectedRole})}),
          apiRequest<{technical_skills: string[] | null}>('/api/profile')
        ])
        if (typeof rec.match_percentage !== 'number') throw new Error('Invalid recommendation. Please retry.')
        if (active) setData({target_role: rec.target_role, fit_percentage: rec.match_percentage,
          summary: rec.reason, matched_skills: rec.existing_skills, missing_skills: rec.missing_skills,
          role_requirements: [...rec.existing_skills, ...rec.missing_skills],
          next_steps: [...rec.learning_priorities, rec.next_steps], profile_skills_count: profile.technical_skills?.length || 0})
      } catch (failure) { if (active) setError(errorMessage(failure)) }
      finally { if (active) setLoading(false) }
    }
    void load()
    return () => { active = false }
  }, [selectedRole, attempt])

  // 3. Handle custom search with sanitization and length bounds (CA-002, CA-007)
  const handleCustomSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = customRoleInput.trim()
    if (trimmed) {
      // Clamped to 80 chars max to prevent layout disruption (CA-007)
      const sanitized = trimmed.slice(0, 80)
      setSelectedRole(sanitized)
      setCustomRoleInput('')
    }
  }

  if (error) return <div className="p-8"><p role="alert">{error}</p><button onClick={() => setAttempt(value => value + 1)}>Retry</button></div>
  if (loading || !data) return <div className="p-8">Loading recommendations...</div>

  return (
    <div className="relative min-h-[calc(100vh-56px)] bg-[#090A0D] overflow-hidden">
      {/* Ambient background glow & grid */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-10%,rgba(59,130,246,0.08),transparent)] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(#1A1D27_1px,transparent_1px)] [background-size:28px_28px] opacity-35 pointer-events-none" />

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#202227] gap-3">
          <div>
            <h1 className="text-xl font-bold text-white">Skill Gaps & Roles</h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              Personalized benchmark matching calculated from your verified profile skills.
            </p>
          </div>

          <Link
            to="/chat"
            className="px-3.5 py-1.5 rounded-md text-xs font-semibold text-zinc-950 bg-white hover:bg-zinc-200 transition flex items-center gap-1.5 self-start sm:self-auto focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Practice Interview</span>
          </Link>
        </div>

        {/* Empty Profile Banner (CA-001) */}
        {profileLoaded && data.profile_skills_count === 0 && (
          <div
            role="status"
            aria-live="polite"
            className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in"
          >
            <div className="flex items-start sm:items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                <strong>0 Profile Skills Detected:</strong> Career AI is currently displaying benchmark requirements with a 0% match. Add your technical skills in Profile to calculate your personal role match.
              </span>
            </div>
            <Link
              to="/profile"
              className="px-3 py-1.5 rounded-md bg-amber-500 text-zinc-950 font-semibold hover:bg-amber-400 transition flex items-center gap-1 shrink-0 self-start sm:self-auto text-xs"
            >
              <span>Add Skills in Profile</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {/* Role Selector & Search (CA-002, CA-007) */}
        <div className="surface-panel p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Role Preset Tabs */}
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Target Role Presets">
              {PRESET_ROLES.map((role) => {
                const isActive = normalizeRoleKey(selectedRole) === normalizeRoleKey(role)
                return (
                  <button
                    key={role}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setSelectedRole(role)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      isActive
                        ? 'bg-white text-zinc-950 font-semibold shadow-sm'
                        : 'bg-[#0E0F12] text-zinc-400 hover:text-white border border-[#202227]'
                    }`}
                  >
                    {role}
                  </button>
                )
              })}
            </div>

            {/* Custom Role Search Input (CA-002, CA-007) */}
            <form onSubmit={handleCustomSearch} className="flex gap-1.5 shrink-0">
              <div className="relative flex-1 sm:w-60">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none" />
                <input
                  type="text"
                  maxLength={80}
                  aria-label="Target role title"
                  value={customRoleInput}
                  onChange={(e) => setCustomRoleInput(e.target.value)}
                  placeholder="Search any role..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-md bg-[#0E0F12] border border-[#262830] text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-400 focus-visible:ring-1 focus-visible:ring-blue-500 transition"
                />
              </div>
              <button
                type="submit"
                aria-label="Search target role"
                className="px-3.5 py-1.5 rounded-md text-xs font-medium bg-[#16181E] hover:bg-[#1E2028] border border-[#262830] text-zinc-200 transition focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                Search
              </button>
            </form>
          </div>
        </div>

        {loading ? (
          <div className="min-h-[40vh] flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-5 h-5 text-zinc-400 animate-spin" />
            <span className="text-xs text-zinc-400 font-mono">Comparing skills...</span>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Main Fit Card (Protected against 264-character overflow: CA-007) */}
            <div className="surface-panel p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 overflow-hidden">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[11px] font-mono text-zinc-400 flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-blue-400 shrink-0" />
                  <span className="uppercase tracking-wider">Target Role Benchmark</span>
                </div>
                {/* Unbroken long text wrapping (CA-007) */}
                <h2 className="text-lg font-bold text-white break-words break-all sm:break-words line-clamp-2 leading-tight">
                  {data.target_role}
                </h2>
                <p className="text-xs text-zinc-400 leading-relaxed max-w-2xl">
                  {data.summary}
                </p>
              </div>

              {/* Match Gauge */}
              <div className="p-3.5 rounded-xl bg-[#0E0F12] border border-[#202227] text-center shrink-0 self-start sm:self-auto min-w-[130px]">
                <span className="text-[10px] font-mono text-zinc-400 block uppercase tracking-wider">
                  Profile Fit
                </span>
                <span className="text-2xl font-bold text-white font-mono tabular-data">
                  {data.fit_percentage}%
                </span>
                <span className="text-[10px] text-zinc-500 block font-mono mt-0.5">
                  {data.profile_skills_count === 0
                    ? '0 skills registered'
                    : `${data.matched_skills.length}/${data.role_requirements.length} matched`}
                </span>
              </div>
            </div>

            {/* Have vs Missing Skills (CA-001) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Skills You Have */}
              <div className="surface-panel p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Skills You Have ({data.matched_skills.length})</span>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-500">
                    {data.profile_skills_count} total in profile
                  </span>
                </div>

                {data.matched_skills.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {data.matched_skills.map((skill) => (
                      <span
                        key={skill}
                        className="px-2.5 py-1 rounded bg-[#0E0F12] border border-emerald-500/25 text-emerald-300 text-xs font-mono"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 rounded bg-[#0E0F12] border border-[#202227] text-xs text-zinc-500 space-y-1">
                    <p>No matching skills found in your profile for this track.</p>
                    <Link to="/profile" className="text-blue-400 hover:underline inline-block pt-1">
                      + Add skills to your profile →
                    </Link>
                  </div>
                )}
              </div>

              {/* Skills to Acquire */}
              <div className="surface-panel p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                    <Target className="w-3.5 h-3.5" />
                    <span>Skills to Acquire ({data.missing_skills.length})</span>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-500">
                    Priority gap list
                  </span>
                </div>

                {data.missing_skills.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {data.missing_skills.map((skill) => (
                      <span
                        key={skill}
                        className="px-2.5 py-1 rounded bg-[#0E0F12] border border-amber-500/25 text-amber-300 text-xs font-mono"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-emerald-400 p-3 rounded bg-[#0E0F12] border border-[#202227]">
                    You meet all core requirements for this track!
                  </p>
                )}
              </div>
            </div>

            {/* Next Steps */}
            {data.next_steps && data.next_steps.length > 0 && (
              <div className="surface-panel p-5 space-y-3">
                <div className="text-xs font-semibold text-white flex items-center gap-2">
                  <TrendingUp className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Recommended Action Plan</span>
                </div>

                <div className="space-y-2 text-xs">
                  {data.next_steps.map((step, idx) => (
                    <div key={idx} className="p-2.5 rounded bg-[#0E0F12] border border-[#202227] flex items-start gap-2.5">
                      <span className="font-mono text-zinc-500 font-bold">{idx + 1}.</span>
                      <span className="text-zinc-200">{step}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Related Roles */}
            {data.recommended_roles && data.recommended_roles.length > 0 && (
              <div className="surface-panel p-4 space-y-2">
                <div className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider">
                  Similar Roles In This Family
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {data.recommended_roles.map((altRole) => (
                    <button
                      key={altRole}
                      type="button"
                      onClick={() => setSelectedRole(altRole)}
                      className="px-2.5 py-1 rounded bg-[#0E0F12] hover:bg-[#16181E] text-xs text-zinc-300 hover:text-white border border-[#202227] transition flex items-center gap-1 focus-visible:ring-1 focus-visible:ring-blue-500"
                    >
                      <span>{altRole}</span>
                      <ChevronRight className="w-3 h-3 text-zinc-500" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
