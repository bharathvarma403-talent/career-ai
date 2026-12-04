import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  FileText,
  Compass,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  Upload,
  ShieldCheck
} from 'lucide-react'
import { Badge, BUTTON_PRIMARY, BUTTON_SECONDARY, Card } from '../components/ui/Primitives'

type PreviewTab = 'audit' | 'roles' | 'advisor'

export default function LandingPage() {
  const token = localStorage.getItem('token')
  const [activeTab, setActiveTab] = useState<PreviewTab>('audit')

  return (
    <div className="bg-[#FAF9F6] text-[#14151A]">
      {/* Hero */}
      <section className="border-b border-[#E6E3DC]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 sm:pt-16 sm:pb-20">
          <div className="max-w-3xl space-y-6">
            <Badge tone="indigo">Personal career workspace</Badge>

            <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-[#14151A] leading-[1.12]">
              Sharper résumé edits, honest role matching, and focused interview prep.
            </h1>

            <p className="text-base sm:text-lg text-[#4B4E57] leading-relaxed max-w-2xl">
              Upload your PDF or DOCX résumé to see section-by-section diagnostics, compare verified skills against target roles, and practice answers grounded in your actual background.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to={token ? '/upload' : '/register'} className={BUTTON_PRIMARY}>
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>{token ? 'Upload Résumé' : 'Get Started'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>

              <Link to={token ? '/dashboard' : '/login'} className={BUTTON_SECONDARY}>
                <span>{token ? 'Open Dashboard' : 'Sign In'}</span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-[#666973]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#4338CA]" aria-hidden="true" />
                Private résumé storage
              </span>
              <span>PDF & DOCX up to 10 MB</span>
              <span>Labels AI vs rule-based findings clearly</span>
            </div>
          </div>

          {/* Product Workspace Preview */}
          <div className="mt-12">
            <Card className="overflow-hidden">
              <div className="px-4 sm:px-6 py-3.5 bg-[#F4F2EE] border-b border-[#E6E3DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-[#4B4E57]">
                  <span className="font-semibold text-[#14151A]">Sample workspace preview</span>
                  <span className="text-[#666973]">· Illustrative output</span>
                </div>

                <div
                  role="tablist"
                  aria-label="Workspace preview views"
                  className="inline-flex flex-wrap gap-1 bg-white p-1 rounded-lg border border-[#E6E3DC] self-start sm:self-auto"
                >
                  {[
                    { id: 'audit' as const, label: 'Résumé Audit' },
                    { id: 'roles' as const, label: 'Role Fit & Gaps' },
                    { id: 'advisor' as const, label: 'Career Advisor' },
                  ].map((tab) => {
                    const selected = activeTab === tab.id
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setActiveTab(tab.id)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                          selected
                            ? 'bg-[#EEF2FF] text-[#3730A3] border border-[#C7D2FE]'
                            : 'text-[#4B4E57] hover:text-[#14151A] border border-transparent'
                        }`}
                      >
                        {tab.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="p-5 sm:p-7 bg-white">
                {activeTab === 'audit' && (
                  <div className="space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E6E3DC]">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#14151A]">
                            resume_backend_2026.pdf
                          </span>
                          <Badge tone="indigo">Gemini AI assessment</Badge>
                        </div>
                        <p className="text-xs text-[#666973]">
                          Scores are indicative assessments based on document structure and quantified outcomes.
                        </p>
                      </div>
                      <div className="px-3.5 py-2 rounded-lg bg-[#FAF9F6] border border-[#E6E3DC] text-left sm:text-right shrink-0">
                        <div className="text-[11px] text-[#666973]">Overall score</div>
                        <div className="text-xl font-semibold text-[#14151A] tabular-data">78 / 100</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2]/60 space-y-2">
                        <div className="flex items-center justify-between text-xs font-medium text-[#991B1B]">
                          <span>Original bullet</span>
                          <span className="inline-flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                            High priority
                          </span>
                        </div>
                        <p className="text-xs font-mono text-[#7F1D1D] leading-relaxed">
                          "Worked on backend APIs and helped improve database performance."
                        </p>
                        <p className="text-xs text-[#991B1B]/90">
                          Missing specific technology stack and measurable latency or throughput outcome.
                        </p>
                      </div>

                      <div className="p-4 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/60 space-y-2">
                        <div className="flex items-center justify-between text-xs font-medium text-[#166534]">
                          <span>Suggested rewrite</span>
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Impact ready
                          </span>
                        </div>
                        <p className="text-xs font-mono text-[#14532D] leading-relaxed">
                          "Redesigned 6 FastAPI endpoints and indexed PostgreSQL queries, cutting p95 latency by 34%."
                        </p>
                        <p className="text-xs text-[#166534]/90">
                          Replace only with numbers that reflect your actual work.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'roles' && (
                  <div className="space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E6E3DC]">
                      <div>
                        <div className="text-sm font-semibold text-[#14151A]">
                          Target role: Senior Full-Stack Engineer
                        </div>
                        <p className="text-xs text-[#666973] mt-0.5">
                          Match percentage is computed strictly from skills saved in your Profile.
                        </p>
                      </div>
                      <Badge tone="indigo" className="tabular-data self-start sm:self-auto">
                        67% profile fit
                      </Badge>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E6E3DC] space-y-2.5">
                        <div className="text-xs font-semibold text-[#166534]">Verified in profile</div>
                        <div className="flex flex-wrap gap-1.5">
                          {['React', 'TypeScript', 'Python', 'FastAPI', 'PostgreSQL'].map((skill) => (
                            <Badge key={skill} tone="success">
                              {skill}
                            </Badge>
                          ))}
                        </div>
                      </div>

                      <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E6E3DC] space-y-2.5">
                        <div className="text-xs font-semibold text-[#92400E]">Missing competencies</div>
                        <div className="flex flex-wrap gap-1.5">
                          {['Docker', 'Microservices', 'CI/CD'].map((skill) => (
                            <Badge key={skill} tone="warning">
                              {skill}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'advisor' && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl bg-[#EEF2FF] border border-[#C7D2FE] max-w-xl ml-auto">
                      <div className="text-[11px] font-medium text-[#3730A3] mb-1">You</div>
                      <p className="text-sm text-[#14151A]">
                        Which missing skill should I build first before applying for full-stack roles?
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E6E3DC] max-w-2xl space-y-2">
                      <div className="text-[11px] font-medium text-[#4B4E57]">CareerAI Advisor</div>
                      <p className="text-sm text-[#14151A] leading-relaxed">
                        Start with Docker and a basic CI/CD pipeline around your existing FastAPI + PostgreSQL project. Both appear in the Senior Full-Stack benchmark and directly complement your Python and React experience.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* Journey Section */}
      <section className="border-b border-[#E6E3DC] bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="max-w-xl space-y-2 mb-10">
            <h2 className="text-2xl font-semibold text-[#14151A]">
              How your workspace fits together
            </h2>
            <p className="text-sm text-[#4B4E57]">
              Three focused steps that stay connected as you update your résumé and skills.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: '01',
                icon: FileText,
                title: 'Upload your résumé',
                description:
                  'Submit a PDF or DOCX up to 10 MB. Get an overall score, section breakdown, prioritized fixes, and bullet rewrites with clear source labeling.'
              },
              {
                step: '02',
                icon: Compass,
                title: 'Benchmark target roles',
                description:
                  'Register your verified skills in Profile to compute explainable match scores and a prioritized skill-gap plan—never guessed or inflated.'
              },
              {
                step: '03',
                icon: MessageSquare,
                title: 'Refine with the advisor',
                description:
                  'Continue in Career Chat with your uploaded résumé score, saved skill gaps, and target role already in context.'
              }
            ].map((item) => (
              <Card key={item.step} variant="subtle" className="p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-lg bg-white border border-[#E6E3DC] flex items-center justify-center text-[#4338CA]">
                    <item.icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <span className="text-xs font-medium text-[#666973] tabular-data">{item.step}</span>
                </div>
                <h3 className="text-base font-semibold text-[#14151A]">{item.title}</h3>
                <p className="text-sm text-[#4B4E57] leading-relaxed">{item.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-semibold text-[#14151A]">
            Ready to review your résumé?
          </h2>
          <p className="text-sm sm:text-base text-[#4B4E57] max-w-lg mx-auto">
            Create an account with Google or email to run your first audit and track role readiness in one place.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <Link to={token ? '/upload' : '/register'} className={BUTTON_PRIMARY}>
              <span>{token ? 'Upload Résumé' : 'Create Free Account'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            {!token && (
              <Link to="/login" className={BUTTON_SECONDARY}>
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
