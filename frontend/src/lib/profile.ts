export interface ProfileForm {
  full_name: string
  target_role: string
  experience_level: string
  education_degree: string
  education_field: string
  technical_skills: string[]
  soft_skills: string[]
  work_experience: string
}

export interface ProfileResponse {
  full_name: string | null
  desired_job_roles: string[] | null
  degree: string | null
  specialization: string | null
  technical_skills: string[] | null
  soft_skills: string[] | null
  work_experience: Array<{description?: string; experience_level?: string}> | null
}

export function profilePayload(form: ProfileForm) {
  return {full_name: form.full_name, desired_job_roles: form.target_role ? [form.target_role] : [],
    degree: form.education_degree, specialization: form.education_field,
    technical_skills: form.technical_skills, soft_skills: form.soft_skills,
    work_experience: [{description: form.work_experience, experience_level: form.experience_level}]}
}

export function profileForm(data: ProfileResponse): ProfileForm {
  return {full_name: data.full_name || '', target_role: data.desired_job_roles?.[0] || '',
    experience_level: data.work_experience?.[0]?.experience_level || 'Mid-Level',
    education_degree: data.degree || "Bachelor's Degree", education_field: data.specialization || '',
    technical_skills: data.technical_skills || [], soft_skills: data.soft_skills || [],
    work_experience: (data.work_experience || []).map(entry => entry.description || '').join('\n')}
}
