"""One-time exact migration of the report view to backend analysis data."""
from pathlib import Path

path = Path(__file__).resolve().parents[1] / "frontend/src/pages/ResumeAnalysis.tsx"
value = path.read_text(encoding="utf-8")
start = value.index("const SAMPLE_ANALYSIS:")
end = value.index("export default function ResumeAnalysis()")
value = value[:start] + value[end:]
value = value.replace("import { useEffect, useState } from 'react'", "import { useEffect, useState } from 'react'\nimport { apiRequest, errorMessage } from '../lib/api'")
value = value.replace("  id?: number", "  source: 'gemini' | 'fallback'\n  disclaimer: string\n  id?: number")
value = value.replace("  const [isDemo, setIsDemo] = useState(false)", "  const [error, setError] = useState('')\n  const [attempt, setAttempt] = useState(0)")
start = value.index("  useEffect(() => {")
end = value.index("  const copyToClipboard", start)
value = value[:start] + '''  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      try {
        const data = await apiRequest<{
          id: number; overall_score: number; source: 'gemini' | 'fallback'; disclaimer: string
          section_scores: Record<string, number> | null
          section_assessment: Record<string, { completeness: string }> | null
          improved_bullets: Array<{ original: string; rewritten: string }> | null
          detected_mistakes: Array<{ category: string; severity: string; message: string; suggestion: string }> | null
          strengths: string | null
        }>(`/api/resumes/${resumeId}/analysis`)
        if (!data || typeof data.overall_score !== 'number' || !['gemini', 'fallback'].includes(data.source)) {
          throw new Error('The server returned an invalid analysis. Please retry.')
        }
        if (active) setAnalysis({
          id: data.id, resume_id: Number(resumeId), overall_score: data.overall_score,
          source: data.source, disclaimer: data.disclaimer,
          formatting_score: data.section_scores?.contact_info,
          impact_score: data.section_scores?.projects,
          experience_score: data.section_scores?.work_experience,
          skills_score: data.section_scores?.skills,
          section_assessment: Object.fromEntries(Object.entries(data.section_assessment || {}).map(([name, section]) => [name, { present: section.completeness !== 'missing' }])),
          bullet_rewrites: data.improved_bullets || [],
          issues: (data.detected_mistakes || []).map(issue => ({ category: issue.category, severity: issue.severity, description: issue.message, recommendation: issue.suggestion })),
          strengths: data.strengths ? [data.strengths] : []
        })
      } catch (failure) {
        if (active) { setAnalysis(null); setError(errorMessage(failure)) }
      } finally { if (active) setLoading(false) }
    }
    void load()
    return () => { active = false }
  }, [resumeId, token, attempt])

''' + value[end:]
value = value.replace("  const currentAnalysis = analysis || SAMPLE_ANALYSIS\n  const score = currentAnalysis.overall_score || 78", "  if (error || !analysis) return <div className=\"max-w-3xl mx-auto p-8\"><p role=\"alert\">{error || 'Analysis unavailable.'}</p><button onClick={() => setAttempt(value => value + 1)}>Retry</button></div>\n\n  const currentAnalysis = analysis\n  const score = currentAnalysis.overall_score")
value = value.replace("  const rewrites = currentAnalysis.bullet_rewrites && currentAnalysis.bullet_rewrites.length > 0\n    ? currentAnalysis.bullet_rewrites\n    : SAMPLE_ANALYSIS.bullet_rewrites!", "  const rewrites = currentAnalysis.bullet_rewrites || []")
value = value.replace("{isDemo && (", "{currentAnalysis.source === 'fallback' && (")
value = value.replace("Sample Audit", "Rule-based assessment")
value = value.replace("{localStorage.getItem('last_uploaded_filename') || 'Software_Engineering_Resume.pdf'}", "{'Uploaded resume'}")
value = value.replace("{/* Score Overview */}", "<p className=\"text-xs text-zinc-400\">{currentAnalysis.disclaimer}</p>\n        {/* Score Overview */}")
for number in (85, 70, 80, 75):
    value = value.replace(f"?? {number}", "?? 0")
assert "SAMPLE_ANALYSIS" not in value and "isDemo" not in value
path.write_text(value, encoding="utf-8")
