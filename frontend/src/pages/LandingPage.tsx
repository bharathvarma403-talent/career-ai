import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, AlertTriangle, Upload } from 'lucide-react'
import { Badge, BUTTON_PRIMARY, BUTTON_SECONDARY, Card } from '../components/ui/Primitives'

type PreviewTab = 'audit' | 'roles' | 'advisor'

export default function LandingPage() {
  const token = localStorage.getItem('token')
  const [activeTab, setActiveTab] = useState<PreviewTab>('audit')

  return (
    <div className="bg-[#FAFAFA] text-[#111318]">
      <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-10 pb-12 sm:pt-14 sm:pb-16 space-y-10">
        <div className="max-w-2xl space-y-4">
          <h1 className="text-[28px] sm:text-[38px] font-semibold tracking-tight text-[#111318] leading-[1.14]">
            Sharper résumé feedback and focused career planning.
          </h1>

          <p className="text-[15px] text-[#4B5563] leading-relaxed">
            Audit résumé structure by section, compare your skills against target roles, and prepare answers grounded in your background.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Link to={token ? '/upload' : '/register'} className={BUTTON_PRIMARY}>
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>{token ? 'Upload résumé' : 'Get started'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>

            <Link to={token ? '/dashboard' : '/login'} className={BUTTON_SECONDARY}>
              <span>{token ? 'Dashboard' : 'Sign in'}</span>
            </Link>
          </div>
        </div>

        {/* Interactive Product Preview */}
        <Card className="overflow-hidden">
          <div className="px-4 sm:px-5 py-2.5 bg-[#F4F4F5] border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#6B7280]">Preview</span>
            <div role="tablist" aria-label="Product preview" className="inline-flex gap-1">
              {[
                { id: 'audit' as const, label: 'Résumé analysis' },
                { id: 'roles' as const, label: 'Role match' },
                { id: 'advisor' as const, label: 'Advisor' },
              ].map((tab) => {
                const selected = activeTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                      selected
                        ? 'bg-white text-[#111318] border border-[#D4D4D8]'
                        : 'text-[#4B5563] hover:text-[#111318] border border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="p-4 sm:p-6 bg-white">
            {activeTab === 'audit' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E4E4E7]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#111318]">resume_backend_2026.pdf</span>
                    <Badge tone="indigo">Gemini</Badge>
                  </div>
                  <div className="text-sm font-semibold text-[#111318] tabular-data">78 / 100</div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="p-3.5 rounded-lg diff-del space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[#B91C1C]">
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Original</span>
                    </div>
                    <p className="text-xs font-mono leading-relaxed">
                      "Worked on backend APIs and helped improve database performance."
                    </p>
                  </div>

                  <div className="p-3.5 rounded-lg diff-add space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Suggested rewrite</span>
                    </div>
                    <p className="text-xs font-mono leading-relaxed">
                      "Redesigned 6 FastAPI endpoints and indexed PostgreSQL queries, cutting p95 latency by 34%."
                    </p>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'roles' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E4E4E7]">
                  <span className="text-sm font-semibold text-[#111318]">Senior Full-Stack Engineer</span>
                  <Badge tone="indigo" className="tabular-data">67% fit</Badge>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-[#4B5563]">Matched skills</div>
                    <div className="flex flex-wrap gap-1.5">
                      {['React', 'TypeScript', 'Python', 'FastAPI', 'PostgreSQL'].map((skill) => (
                        <Badge key={skill} tone="success">{skill}</Badge>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-[#4B5563]">Missing</div>
                    <div className="flex flex-wrap gap-1.5">
                      {['Docker', 'Microservices', 'CI/CD'].map((skill) => (
                        <Badge key={skill} tone="warning">{skill}</Badge>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'advisor' && (
              <div className="space-y-3">
                <div className="px-3.5 py-2.5 rounded-lg bg-[#EEF2FF] border border-[#C7D2FE] max-w-xl ml-auto text-[13px] text-[#111318]">
                  Which missing skill should I prioritize before applying for full-stack roles?
                </div>
                <div className="px-3.5 py-2.5 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] max-w-2xl text-[13px] text-[#111318] leading-relaxed">
                  Start with Docker and a CI pipeline around your existing FastAPI + PostgreSQL service. Both match senior full-stack requirements and pair directly with your current stack.
                </div>
              </div>
            )}
          </div>
        </Card>

        {/* Core Capabilities — concise 3-column strip without repetitive borders */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 border-t border-[#E4E4E7]">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[#111318]">Section diagnostics</h2>
            <p className="text-[13px] text-[#4B5563] leading-relaxed">
              Upload a PDF or DOCX for section scores, priority fixes, and bullet rewrites.
            </p>
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[#111318]">Skill benchmarks</h2>
            <p className="text-[13px] text-[#4B5563] leading-relaxed">
              Compare your saved profile skills against target role requirements.
            </p>
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[#111318]">Interview preparation</h2>
            <p className="text-[13px] text-[#4B5563] leading-relaxed">
              Ask follow-up questions with your résumé analysis and target role in context.
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
