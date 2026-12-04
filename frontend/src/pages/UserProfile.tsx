import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Save, Plus, X, Loader2 } from 'lucide-react'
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
      setStatusMessage(null)
    }
    if (!skillToAdd) setNewSkill('')
  }

  const handleRemoveSkill = (skillToRemove: string) => {
    setProfile((prev) => ({
      ...prev,
      technical_skills: prev.technical_skills.filter((s) => s !== skillToRemove)
    }))
    setHasUnsavedChanges(true)
    setStatusMessage(null)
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
      setStatusMessage(null)
    }
    setNewSoftSkill('')
  }

  const handleRemoveSoftSkill = (skillToRemove: string) => {
    setProfile((prev) => ({
      ...prev,
      soft_skills: prev.soft_skills.filter((s) => s !== skillToRemove)
    }))
    setHasUnsavedChanges(true)
    setStatusMessage(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setStatusMessage(null)

    try {
      const updated = await apiRequest<ProfileResponse>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify(profilePayload(profile))
      })
      const mapped = profileForm(updated)
      setProfile(mapped)
      const userId = localStorage.getItem('user_id')
      if (userId) {
        localStorage.setItem(`career_ai_profile:${userId}`, JSON.stringify(mapped))
      }
      if (profile.full_name.trim()) {
        localStorage.setItem('user_name', profile.full_name.trim())
      } else {
        localStorage.removeItem('user_name')
      }
      setHasUnsavedChanges(false)
      setStatusMessage({ type: 'success', text: 'Profile saved.' })
    } catch (failure) {
      setStatusMessage({ type: 'error', text: errorMessage(failure) })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center gap-2.5 px-4 text-sm text-[#6B7280]">
        <Loader2 className="w-4 h-4 text-[#4338CA] animate-spin" aria-hidden="true" />
        <span>Loading…</span>
      </div>
    )
  }

  const suggestedSkills = COMMON_SKILLS.filter(
    (s) => !profile.technical_skills.some((existing) => existing.toLowerCase() === s.toLowerCase())
  )

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageHeader
        title="Profile"
        meta={hasUnsavedChanges ? <Badge tone="warning">Unsaved changes</Badge> : undefined}
        actions={
          <Link to="/career" className={BUTTON_SECONDARY}>
            Role match
          </Link>
        }
      />

      {statusMessage && (
        <AlertBanner
          tone={statusMessage.type}
          action={
            statusMessage.type === 'success' ? (
              <Link to="/career" className={BUTTON_SECONDARY}>
                View role match →
              </Link>
            ) : undefined
          }
        >
          {statusMessage.text}
        </AlertBanner>
      )}

      <form id="profile-form" onSubmit={handleSubmit} className="space-y-6">
        {/* Personal & Role Info */}
        <Card className="p-5 sm:p-6 space-y-4">
          <h2 className="text-[15px] font-semibold text-[#111318] pb-3 border-b border-[#E4E4E7]">
            Personal details
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="profile-full-name" className="block text-xs font-medium text-[#111318]">
                Full name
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
              <label htmlFor="profile-target-role" className="block text-xs font-medium text-[#111318]">
                Target role
              </label>
              <input
                id="profile-target-role"
                type="text"
                value={profile.target_role}
                onChange={(e) => handleChange('target_role', e.target.value)}
                placeholder="Senior Full-Stack Engineer"
                className={INPUT_FIELD}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-experience-level" className="block text-xs font-medium text-[#111318]">
                Experience level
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
              <label htmlFor="profile-education-degree" className="block text-xs font-medium text-[#111318]">
                Education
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
              <label htmlFor="profile-education-field" className="block text-xs font-medium text-[#111318]">
                Field of study
              </label>
              <input
                id="profile-education-field"
                type="text"
                value={profile.education_field}
                onChange={(e) => handleChange('education_field', e.target.value)}
                placeholder="Computer Science"
                className={INPUT_FIELD}
              />
            </div>
          </div>
        </Card>

        {/* Skills */}
        <Card className="p-5 sm:p-6 space-y-5">
          <h2 className="text-[15px] font-semibold text-[#111318] pb-3 border-b border-[#E4E4E7]">
            Skills ({profile.technical_skills.length})
          </h2>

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
              placeholder="Add technical skill…"
              className={`${INPUT_FIELD} flex-1`}
            />
            <button type="button" onClick={() => handleAddSkill()} className={BUTTON_SECONDARY}>
              <Plus className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>

          {profile.technical_skills.length > 0 && (
            <div className="flex flex-wrap gap-1.5" role="list" aria-label="Technical skills">
              {profile.technical_skills.map((skill) => (
                <span
                  key={skill}
                  role="listitem"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#EEF2FF] text-[#312E81] border border-[#C7D2FE] text-xs font-medium"
                >
                  <span>{skill}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveSkill(skill)}
                    className="text-[#4338CA] hover:text-[#B91C1C] rounded-sm p-0.5 transition-colors"
                    aria-label={`Remove ${skill}`}
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {suggestedSkills.length > 0 && (
            <div className="pt-2 space-y-1.5">
              <div className="text-xs text-[#6B7280]">Suggested</div>
              <div className="flex flex-wrap gap-1.5">
                {suggestedSkills.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handleAddSkill(s)}
                    aria-label={`Add ${s}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FAFAFA] hover:bg-[#F4F4F5] text-xs text-[#4B5563] hover:text-[#111318] border border-[#E4E4E7] transition-colors"
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" />
                    <span>{s}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[#E4E4E7] space-y-3">
            <label htmlFor="profile-new-soft-skill" className="block text-xs font-medium text-[#111318]">
              Soft skills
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
                placeholder="Technical writing, mentoring…"
                className={`${INPUT_FIELD} flex-1`}
              />
              <button type="button" onClick={handleAddSoftSkill} className={BUTTON_SECONDARY}>
                <Plus className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
                <span>Add</span>
              </button>
            </div>
            {profile.soft_skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5" role="list" aria-label="Soft skills">
                {profile.soft_skills.map((skill) => (
                  <span
                    key={skill}
                    role="listitem"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#F4F4F5] text-[#111318] border border-[#E4E4E7] text-xs font-medium"
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSoftSkill(skill)}
                      className="text-[#6B7280] hover:text-[#B91C1C] rounded-sm p-0.5 transition-colors"
                      aria-label={`Remove ${skill}`}
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </Card>

        {/* Experience Summary */}
        <Card className="p-5 sm:p-6 space-y-3">
          <label htmlFor="profile-work-experience" className="block text-[15px] font-semibold text-[#111318]">
            Experience summary
          </label>
          <textarea
            id="profile-work-experience"
            rows={4}
            value={profile.work_experience}
            onChange={(e) => handleChange('work_experience', e.target.value)}
            placeholder="Summarize recent roles and outcomes…"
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
                <span>Save changes</span>
              </>
            )}
          </button>
        </div>
      </form>

      {account && <SignInMethods key={account} />}
    </div>
  )
}
