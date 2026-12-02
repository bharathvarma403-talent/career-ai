from pathlib import Path
root = Path(__file__).resolve().parents[1]
path = root / 'frontend/src/pages/UserProfile.tsx'
s = path.read_text(encoding='utf-8')
start = s.index('interface ProfileState {')
end = s.index('const COMMON_SKILLS', start)
s = s[:start] + "import { profileForm, profilePayload } from '../lib/profile'\nimport type { ProfileForm as ProfileState, ProfileResponse } from '../lib/profile'\n\n" + s[end:]
start = s.index('      // 1. Check local cached profile')
end = s.index('      if (!token)', start)
s = s[:start] + s[end:]
start = s.index("        const data = await apiRequest<any>")
end = s.index('      } finally {', start)
s = s[:start] + '''        const data = await apiRequest<ProfileResponse>('/api/profile')
        setProfile(profileForm(data))
      } catch (failure) {
        setStatusMessage({type: 'error', text: errorMessage(failure)})
''' + s[end:]
s = s.replace('value: any', 'value: string | string[]')
s = s.replace("        await apiRequest('/api/profile', {", "        const saved = await apiRequest<ProfileResponse>('/api/profile', {")
s = s.replace('body: JSON.stringify(profile)', 'body: JSON.stringify(profilePayload(profile))')
s = s.replace("        })\n      }\n\n      setHasUnsavedChanges(false)", "        })\n        const confirmed = profileForm(saved)\n        setProfile(confirmed)\n        localStorage.setItem(`career_ai_profile:${localStorage.getItem('user_id')}`, JSON.stringify(confirmed))\n      } else { throw new Error('Please sign in before saving.') }\n\n      setHasUnsavedChanges(false)")
path.write_text(s, encoding='utf-8')

path = root / 'main.py'
s = path.read_text(encoding='utf-8')
start = s.index('    field_map = {')
end = s.index('    db.commit()', start)
s = s[:start] + '''    for field, value in profile_data.model_dump(exclude_unset=True).items():
        setattr(profile, field, value)
    if "technical_skills" in profile_data.model_fields_set:
        db.query(SkillGap).filter(SkillGap.profile_id == profile.id).delete()
        db.query(CareerRecommendation).filter(CareerRecommendation.profile_id == profile.id).delete()

''' + s[end:]
path.write_text(s, encoding='utf-8')
