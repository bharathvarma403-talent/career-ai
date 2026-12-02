from pathlib import Path
root = Path(__file__).resolve().parents[1]
path = root / 'main.py'
s = path.read_text(encoding='utf-8')
at = s.index('@app.post("/api/skill-gaps/analyze"')
s = s[:at] + '''SKILL_ALIASES = {"js": "javascript", "ts": "typescript", "postgres": "postgresql", "k8s": "kubernetes", "amazon web services": "aws"}

def normalize_skill(value):
    key = value.strip().lower()
    return SKILL_ALIASES.get(key, key)

def role_requirements(role):
    import re
    normalize = lambda value: re.sub(r"[^a-z0-9]+", " ", value.lower()).strip()
    key = normalize(role)
    return next((skills for name, skills in ROLE_CORE_SKILLS.items() if normalize(name) == key),
                ["core fundamentals", "git", "testing", "communication"])

def skill_weight(skill, required):
    return 2 if skill in required[:4] else 1

''' + s[at:]
s = s.replace('user_skills.add(s.strip().lower())', 'user_skills.add(normalize_skill(s)) if s.strip() else None')
s = s.replace('user_skills.add(sk.name.lower())', 'user_skills.add(normalize_skill(sk.name)) if sk.name.strip() else None')
start = s.index('    # Determine role requirement')
end = s.index('    gaps = []', start)
s = s[:start] + '    required_skills = role_requirements(role)\n\n' + s[end:]
s = s.replace('any(skill in u_skill or u_skill in skill for u_skill in user_skills)', 'normalize_skill(skill) in user_skills')
s = s.replace('        else:\n            rec = existing\n\n        saved_gaps.append(rec)', '        else:\n            rec = existing\n            for field, value in gap.items():\n                setattr(rec, field, value)\n            db.commit()\n            db.refresh(rec)\n\n        saved_gaps.append(rec)')
s = s.replace('[s.strip().lower() for s in profile.technical_skills if isinstance(s, str)]', '[normalize_skill(s) for s in profile.technical_skills if isinstance(s, str) and s.strip()]')
s = s.replace('user_skills.append(sk.name.lower())', 'user_skills.append(normalize_skill(sk.name)) if sk.name.strip() else None')
start = s.index('    # Required skills for role')
end = s.index('    if not user_skills:', start)
s = s[:start] + '    required = role_requirements(target_role)\n\n' + s[end:]
s = s.replace('matched = [s for s in required if any(s in u or u in s for u in user_skills)]', 'matched = [s for s in required if normalize_skill(s) in user_skills]')
s = s.replace('    overlap_ratio = len(matched) / max(1, len(required))\n    match_percentage = round(min(95.0, max(10.0, overlap_ratio * 90.0)), 1)', '    overlap_ratio = sum(skill_weight(s, required) for s in matched) / sum(skill_weight(s, required) for s in required)\n    match_percentage = round(overlap_ratio * 100, 1)')
s = s.replace('f"you demonstrate {len(matched)} of {len(required)} primary competencies for {target_role}."', 'f"you demonstrate {len(matched)} of {len(required)} primary competencies for {target_role}. "\n        f"Must-have skills ({\', \'.join(required[:4])}) count twice; other listed requirements count once."')
s = s.replace('[m.title() for m in missing] if missing else ["Advanced System Architecture"]', '[m.title() for m in missing]')
start = s.index('        # Check if recent recommendation exists for this role')
end = s.index('        # Generate new one', start)
s = s[:start] + s[end:]
path.write_text(s, encoding='utf-8')

path = root / 'frontend/src/pages/CareerRecommendations.tsx'
s = path.read_text(encoding='utf-8').replace('useEffect, useState, useMemo', 'useEffect, useState').replace("import { apiRequest }", "import { apiRequest, errorMessage }")
start = s.index('interface RoleBenchmark')
end = s.index('export default function CareerRecommendations()', start)
s = s[:start] + "const normalizeRoleKey = (value: string) => value.trim().toLowerCase()\n\n" + s[end:]
start = s.index('  const [userProfileSkills')
end = s.index('  // 3. Handle custom search', start)
s = s[:start] + '''  const [data, setData] = useState<CareerRecData | null>(null)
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

''' + s[end:]
pos = s.index('  return (', s.index('  const handleCustomSearch'))
s = s[:pos] + '''  if (error) return <div className="p-8"><p role="alert">{error}</p><button onClick={() => setAttempt(value => value + 1)}>Retry</button></div>
  if (loading || !data) return <div className="p-8">Loading recommendations...</div>

''' + s[pos:]
path.write_text(s, encoding='utf-8')
