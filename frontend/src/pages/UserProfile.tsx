import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  User,
  Briefcase,
  Layers,
  Save,
  Plus,
  X,
  Loader2,
  Compass
} from 'lucide-react'
import { apiRequest, errorMessage } from '../lib/api'
import SignInMethods from '../components/SignInMethods'
import { profileForm, profilePayload } from '../lib/profile'
import type { ProfileForm as ProfileState, ProfileResponse } from '../lib/profile'
import {
  AlertBanner,
  Badge,
  BUTTON_PRIMARY,
  BUTTON_SECONDARY,
  Card,
  INPUT_FIELD,
  PageHeader
} from '../components/ui/Primitives'

const COMMON_SKILLS = [
  'Python',
  'FastAPI',
  'TypeScript',
  'React',
  'PostgreSQL',
  'Docker',
  'AWS',
  'GraphQL',
  'Kubernetes',
  'System Design'
]

export default function UserProfile() {
  const [profile, setProfile] = useState<ProfileState>({
    full_name: '',
    target_role: 'Full Stack Engineer',
    experience_level: 'Mid-Level',
    education_degree: "Bachelor's Degree",
    education_field: 'Computer Science',
    technical_skills: [],
    soft_skills: [],
    work_experience: ''
  })

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [newSkill, setNewSkill] = useState('')
  const [newSoftSkill, setNewSoftSkill] = useState('')
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)

  const token = localStorage.getItem('token')
  const account = localStorage.getItem('user_id') || (token ? 'signed-in' : null)

  useEffect(() => {
    let active = true
    async function loadProfile() {
      if (!account) {
        setLoading(false)
        return
      }
      try {
        const data = await apiRequest<ProfileResponse>('/api/profile')
        if (active) setProfile(profileForm(data))
      } catch (failure) {
        if (active) setStatusMessage({ type: 'error', text: errorMessage(failure) })
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadProfile()
    return () => {
      active = false
    }
  }, [account])

  const handleChange = (field: keyof ProfileState, value: string | string[]) => {
    setProfile((prev) => ({ ...prev, [field]: value }))
    setHasUnsavedChanges(true)
    setStatusMessage(null)
  }

  const handleAddSkill = (skillToAdd?: string) => {
    const skill = (skillToAdd || newSkill).trim()
    if (!skill) return
    const exists = profile.technical_skills.some((s) => s.toLowerCase() === skill.toLowerCase())
    if (!exists) {
      setProfile((prev) => ({
        ...prev,
        technical_skills: [...prev.technical_skills, skill]
      }))
      setHasUnsavedChanges(true)
    }
    if (!skillToAdd) setNewSkill('')
  }

  const handleRemoveSkill = (skillToRemove: string) => {
    setProfile((prev) => ({
      ...prev,
      technical_skills: prev.technical_skills.filter((s) => s !== skillToRemove)
    }))
    setHasUnsavedChanges(true)
  }

  const handleAddSoftSkill = () => {
    const skill = newSoftSkill.trim()
    if (!skill) return
    const exists = profile.soft_skills.some((s) => s.toLowerCase() === skill.toLowerCase())
    if (!exists) {
      setProfile((prev) => ({
        ...prev,
        soft_skills: [...prev.soft_skills, skill]
      }))
      setHasUnsavedChanges(true)
    }
    setNewSoftSkill('')
  }

  const handleRemoveSoftSkill = (skillToRemove: string) => {
    setProfile((prev) => ({
      ...prev,
      soft_skills: prev.soft_skills.filter((s) => s !== skillToRemove)
    }))
    setHasUnsavedChanges(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setStatusMessage(null)

    try {
      if (!token) throw new Error('Please sign in before saving.')
      const saved = await apiRequest<ProfileResponse>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify(profilePayload(profile))
      })
      const confirmed = profileForm(saved)
      setProfile(confirmed)
      localStorage.setItem(`career_ai_profile:${localStorage.getItem('user_id')}`, JSON.stringify(confirmed))
      setHasUnsavedChanges(false)
      setStatusMessage({
        type: 'success',
        text: 'Profile saved. Career match scores will use your updated skills.'
      })
    } catch (failure) {
      setStatusMessage({ type: 'error', text: errorMessage(failure) })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 px-4">
        <Loader2 className="w-5 h-5 text-[#4338CA] animate-spin" aria-hidden="true" />
        <span className="text-sm text-[#4B4E57]">Loading your profile…</span>
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <PageHeader
        eyebrow="Candidate Dossier"
        title={
          <span className="inline-flex flex-wrap items-center gap-2.5">
            <span>Profile & Skills</span>
            {hasUnsavedChanges && <Badge tone="warning">Unsaved changes</Badge>}
          </span>
        }
        subtitle="Your target role and verified skills drive role match percentages and advisor context."
        actions={
          <>
            <Link to="/career" className={BUTTON_SECONDARY}>
              <Compass className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
              <span>Check Role Fit</span>
            </Link>
            <button type="submit" form="profile-form" disabled={saving} className={BUTTON_PRIMARY}>
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Saving…</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" aria-hidden="true" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </>
        }
      />

      {statusMessage && (
        <AlertBanner
          tone={statusMessage.type}
          action={
            statusMessage.type === 'success' ? (
              <Link to="/career" className={BUTTON_SECONDARY}>
                View Role Match →
              </Link>
            ) : undefined
          }
        >
          {statusMessage.text}
        </AlertBanner>
      )}

      <form id="profile-form" onSubmit={handleSubmit} className="space-y-6">
        {/* General Info */}
        <Card className="p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-[#E6E3DC]">
            <User className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#14151A]">Personal & Target Role</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="profile-full-name" className="block text-xs font-medium text-[#14151A]">
                Full Name
              </label>
              <input
                id="profile-full-name"
                type="text"
                value={profile.full_name}
                onChange={(e) => handleChange('full_name', e.target.value)}
                placeholder="Jane Doe"
                className={INPUT_FIELD}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-target-role" className="block text-xs font-medium text-[#14151A]">
                Target Role
              </label>
              <input
                id="profile-target-role"
                type="text"
                value={profile.target_role}
                onChange={(e) => handleChange('target_role', e.target.value)}
                placeholder="e.g. Senior Full-Stack Engineer"
                className={INPUT_FIELD}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-experience-level" className="block text-xs font-medium text-[#14151A]">
                Experience Level
              </label>
              <select
                id="profile-experience-level"
                value={profile.experience_level}
                onChange={(e) => handleChange('experience_level', e.target.value)}
                className={INPUT_FIELD}
              >
                <option value="Junior">Junior (0–2 years)</option>
                <option value="Mid-Level">Mid-Level (3–5 years)</option>
                <option value="Senior">Senior (5–8 years)</option>
                <option value="Lead / Principal">Lead / Principal (8+ years)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-education-degree" className="block text-xs font-medium text-[#14151A]">
                Education Level
              </label>
              <select
                id="profile-education-degree"
                value={profile.education_degree}
                onChange={(e) => handleChange('education_degree', e.target.value)}
                className={INPUT_FIELD}
              >
                <option value="Bachelor's Degree">Bachelor's Degree</option>
                <option value="Master's Degree">Master's Degree</option>
                <option value="Doctorate / PhD">Doctorate / PhD</option>
                <option value="Bootcamp / Self-Taught">Bootcamp / Self-Taught</option>
              </select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="profile-education-field" className="block text-xs font-medium text-[#14151A]">
                Field of Study / Specialization
              </label>
              <input
                id="profile-education-field"
                type="text"
                value={profile.education_field}
                onChange={(e) => handleChange('education_field', e.target.value)}
                placeholder="e.g. Computer Science, Data Systems"
                className={INPUT_FIELD}
              />
            </div>
          </div>
        </Card>

        {/* Technical Skills */}
        <Card className="p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E6E3DC]">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#14151A]">
                Technical Skills ({profile.technical_skills.length})
              </h2>
            </div>
            <span className="text-xs text-[#666973]">Matched against target roles</span>
          </div>

          <div className="flex gap-2">
            <input
              id="profile-new-skill"
              type="text"
              aria-label="Add technical skill"
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleAddSkill()
                }
              }}
              placeholder="Type a skill (e.g. Docker, PyTorch) and press Add…"
              className={`${INPUT_FIELD} flex-1`}
            />
            <button type="button" onClick={() => handleAddSkill()} className={BUTTON_SECONDARY}>
              <Plus className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>

          {profile.technical_skills.length === 0 ? (
            <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E6E3DC] text-xs text-[#4B4E57]">
              No technical skills added yet. Enter your verified skills above or select from common skills below.
            </div>
          ) : (
            <div className="flex flex-wrap gap-2" role="list" aria-label="Technical skills list">
              {profile.technical_skills.map((skill) => (
                <span
                  key={skill}
                  role="listitem"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF2FF] text-[#312E81] border border-[#C7D2FE] text-xs font-medium"
                >
                  <span>{skill}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveSkill(skill)}
                    className="text-[#4338CA] hover:text-[#991B1B] rounded-full p-0.5 transition-colors"
                    aria-label={`Remove ${skill}`}
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-[#E6E3DC] space-y-2">
            <div className="text-xs text-[#666973]">Quick add suggestions:</div>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_SKILLS.filter(
                (s) => !profile.technical_skills.some((existing) => existing.toLowerCase() === s.toLowerCase())
              ).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => handleAddSkill(s)}
                  aria-label={`Add suggestion: ${s}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF9F6] hover:bg-[#ECE9E2] text-xs text-[#4B4E57] hover:text-[#14151A] border border-[#E6E3DC] transition-colors"
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                  <span>{s}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Optional Soft Skills */}
          <div className="pt-4 border-t border-[#E6E3DC] space-y-3">
            <label htmlFor="profile-new-soft-skill" className="block text-xs font-semibold text-[#14151A]">
              Communication & Leadership Skills (optional)
            </label>
            <div className="flex gap-2">
              <input
                id="profile-new-soft-skill"
                type="text"
                value={newSoftSkill}
                onChange={(e) => setNewSoftSkill(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddSoftSkill()
                  }
                }}
                placeholder="e.g. Technical Writing, Cross-team Mentoring…"
                className={`${INPUT_FIELD} flex-1`}
              />
              <button type="button" onClick={handleAddSoftSkill} className={BUTTON_SECONDARY}>
                <Plus className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
                <span>Add</span>
              </button>
            </div>
            {profile.soft_skills.length > 0 && (
              <div className="flex flex-wrap gap-2" role="list" aria-label="Soft skills list">
                {profile.soft_skills.map((skill) => (
                  <span
                    key={skill}
                    role="listitem"
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F2EE] text-[#14151A] border border-[#E6E3DC] text-xs font-medium"
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSoftSkill(skill)}
                      className="text-[#666973] hover:text-[#991B1B] rounded-full p-0.5 transition-colors"
                      aria-label={`Remove ${skill}`}
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </Card>

        {/* Work Experience Summary */}
        <Card className="p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2 pb-3 border-b border-[#E6E3DC]">
            <Briefcase className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#14151A]">
              <label htmlFor="profile-work-experience">Experience Summary</label>
            </h2>
          </div>

          <textarea
            id="profile-work-experience"
            rows={4}
            value={profile.work_experience}
            onChange={(e) => handleChange('work_experience', e.target.value)}
            placeholder="Summarize your recent roles, architecture work, and measurable outcomes…"
            className={`${INPUT_FIELD} resize-y leading-relaxed`}
          />
        </Card>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className={BUTTON_PRIMARY}>
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Saving…</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>Save Profile</span>
              </>
            )}
          </button>
        </div>
      </form>
      {account && <SignInMethods key={account} />}
    </div>
  )
}
