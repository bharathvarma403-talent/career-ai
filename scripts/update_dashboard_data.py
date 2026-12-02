from pathlib import Path
import re
path = Path(__file__).resolve().parents[1] / 'frontend/src/pages/Dashboard.tsx'
s = path.read_text(encoding='utf-8')
s = "import { apiRequest, errorMessage } from '../lib/api'\n" + s
s = s.replace('useState<any | null>(null)', "useState<{overall_score: number; detected_mistakes?: Array<{category: string; severity: string; message: string}>} | null>(null)")
s = s.replace("  const [loading, setLoading] = useState(true)", "  const [loading, setLoading] = useState(true)\n  const [error, setError] = useState('')\n  const [attempt, setAttempt] = useState(0)")
start = s.index('      const headers =')
end = s.index('      } finally {', start)
s = s[:start] + '''      try {
        setError('')
        const [profile, resumes, careers, conversations] = await Promise.all([
          apiRequest<ProfileData & {desired_job_roles?: string[]}>('/api/profile'),
          apiRequest<ResumeItem[]>('/api/resumes'),
          apiRequest<Array<CareerRecs & {match_percentage?: number}>>('/api/career/recommendations'),
          apiRequest<Array<{id: number}>>('/api/chat/conversations')
        ])
        setProfile({...profile, target_role: profile.desired_job_roles?.[0]})
        setResumes(resumes)
        setConversationCount(conversations.length)
        setCareerRecs(careers[0] ? {...careers[0], fit_percentage: careers[0].match_percentage} : null)
        if (resumes[0]?.status === 'processed') {
          setLatestAnalysis(await apiRequest(`/api/resumes/${resumes[0].id}/analysis`))
        }
      } catch (failure) {
        setError(errorMessage(failure))
''' + s[end:]
s = s.replace('  }, [token])', '  }, [token, attempt])')
s = s.replace('  const technicalSkillsCount', '  if (error) return <div className="p-8"><p role="alert">{error}</p><button onClick={() => setAttempt(value => value + 1)}>Retry</button></div>\n\n  const technicalSkillsCount')
s = re.sub(r'<Link\s+to="/analysis/1".*?</Link>', '', s, flags=re.S)
path.write_text(s, encoding='utf-8')
