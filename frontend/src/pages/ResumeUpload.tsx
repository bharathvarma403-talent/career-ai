import { useEffect, useRef, useState } from 'react'
import { apiRequest, errorMessage } from '../lib/api'
import { Link, useNavigate } from 'react-router-dom'
import {
  Upload,
  FileText,
  X,
  ArrowRight,
  Loader2,
  FolderOpen,
  RefreshCw,
  Clock
} from 'lucide-react'
import {
  describeUploadStage,
  formatFileSize,
  validateResumeFile
} from '../lib/resume'
import type { ResumeListItem, UploadResponse } from '../lib/resume'
import {
  AlertBanner,
  Badge,
  BUTTON_PRIMARY,
  BUTTON_SECONDARY,
  Card,
  PageHeader
} from '../components/ui/Primitives'

type ActivePhase =
  | { kind: 'idle' }
  | { kind: 'uploading' }
  | { kind: 'tracking'; resumeId: number; filename: string; status: string; stage?: string | null; statusDetail?: string | null }
  | { kind: 'failed'; resumeId?: number; headline: string; detail: string }

export default function ResumeUpload() {
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const submittingRef = useRef(false)

  const [file, setFile] = useState<File | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [phase, setPhase] = useState<ActivePhase>({ kind: 'idle' })
  const [error, setError] = useState<string | null>(null)
  const [recentResumes, setRecentResumes] = useState<ResumeListItem[]>([])

  useEffect(() => {
    let active = true
    async function loadRecent() {
      try {
        const list = await apiRequest<ResumeListItem[]>('/api/resumes?limit=5&offset=0')
        if (active && Array.isArray(list)) setRecentResumes(list)
      } catch {
        // Recent list is supplemental; keep upload available.
      }
    }
    void loadRecent()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (phase.kind !== 'tracking') return
    let active = true
    const targetId = phase.resumeId

    const checkStatus = async () => {
      try {
        const list = await apiRequest<ResumeListItem[]>('/api/resumes?limit=20&offset=0')
        if (!active || !Array.isArray(list)) return
        setRecentResumes(list.slice(0, 5))
        const match = list.find((item) => item.id === targetId)
        if (!match) return
        const info = describeUploadStage(match.status, match.stage, match.error_detail || match.status_detail)
        if (info.kind === 'processed') {
          navigate(`/analysis/${match.id}`)
        } else if (info.kind === 'error') {
          setPhase({
            kind: 'failed',
            resumeId: match.id,
            headline: info.headline,
            detail: info.detail
          })
        } else {
          setPhase({
            kind: 'tracking',
            resumeId: match.id,
            filename: match.original_name || match.filename,
            status: match.status,
            stage: match.stage,
            statusDetail: match.status_detail
          })
        }
      } catch {
        // Transient poll error; user also has manual refresh & retry controls.
      }
    }

    const timer = window.setInterval(() => {
      void checkStatus()
    }, 2500)

    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [phase, navigate])

  const handleSelectFile = (selectedFile: File | null | undefined) => {
    if (submittingRef.current || phase.kind === 'uploading') return
    setError(null)
    if (phase.kind === 'failed') setPhase({ kind: 'idle' })
    const validationError = validateResumeFile(selectedFile)
    if (validationError) {
      setFile(null)
      setError(validationError)
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }
    if (selectedFile) setFile(selectedFile)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    if (phase.kind !== 'uploading') setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    if (submittingRef.current || phase.kind === 'uploading') return
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleSelectFile(e.dataTransfer.files[0])
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleSelectFile(e.target.files[0])
    }
  }

  const handleClearFile = () => {
    if (submittingRef.current || phase.kind === 'uploading') return
    setFile(null)
    setError(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submittingRef.current || phase.kind === 'uploading' || phase.kind === 'tracking') return

    const validationError = validateResumeFile(file)
    if (validationError || !file) {
      setError(validationError || 'Select a PDF or DOCX file.')
      return
    }

    submittingRef.current = true
    setError(null)
    setPhase({ kind: 'uploading' })

    const formData = new FormData()
    formData.append('file', file)

    try {
      const data = await apiRequest<UploadResponse>('/api/resumes/upload', {
        method: 'POST',
        body: formData
      })

      if (!data || !Number.isInteger(data.id)) {
        throw new Error('Invalid upload response. Please retry.')
      }

      const stageInfo = describeUploadStage(data.status, data.stage, data.error_detail || data.status_detail)

      if (stageInfo.kind === 'processed') {
        navigate(`/analysis/${data.id}`)
        return
      }

      if (stageInfo.kind === 'error') {
        setPhase({
          kind: 'failed',
          resumeId: data.id,
          headline: stageInfo.headline,
          detail: stageInfo.detail
        })
        return
      }

      setPhase({
        kind: 'tracking',
        resumeId: data.id,
        filename: data.original_name || data.filename || file.name,
        status: data.status,
        stage: data.stage,
        statusDetail: data.status_detail
      })
    } catch (failure) {
      setError(errorMessage(failure))
      setPhase({ kind: 'idle' })
    } finally {
      submittingRef.current = false
    }
  }

  const handleManualStatusRefresh = async () => {
    if (phase.kind !== 'tracking') return
    try {
      const list = await apiRequest<ResumeListItem[]>('/api/resumes?limit=20&offset=0')
      const match = list.find((item) => item.id === phase.resumeId)
      if (!match) return
      const info = describeUploadStage(match.status, match.stage, match.error_detail || match.status_detail)
      if (info.kind === 'processed') {
        navigate(`/analysis/${match.id}`)
      } else if (info.kind === 'error') {
        setPhase({ kind: 'failed', resumeId: match.id, headline: info.headline, detail: info.detail })
      } else {
        setPhase({
          kind: 'tracking',
          resumeId: match.id,
          filename: match.original_name || match.filename,
          status: match.status,
          stage: match.stage,
          statusDetail: match.status_detail
        })
      }
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  const isBusy = phase.kind === 'uploading' || phase.kind === 'tracking'
  const trackingInfo =
    phase.kind === 'tracking'
      ? describeUploadStage(phase.status, phase.stage, phase.statusDetail)
      : null

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageHeader title="Upload résumé" />

      {error && (
        <AlertBanner tone="error">{error}</AlertBanner>
      )}

      {phase.kind === 'failed' && (
        <AlertBanner
          tone="error"
          title={phase.headline}
          action={
            <button type="button" onClick={() => setPhase({ kind: 'idle' })} className={BUTTON_SECONDARY}>
              Choose another file
            </button>
          }
        >
          {phase.detail}
        </AlertBanner>
      )}

      <Card className="p-5 sm:p-6 space-y-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            ref={fileInputRef}
            id="resume-file-input"
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={handleFileChange}
            className="sr-only"
            disabled={isBusy}
          />

          {!file ? (
            <div
              role="button"
              tabIndex={0}
              aria-label="Choose or drop a résumé file (PDF or DOCX up to 10 MB)"
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => !isBusy && fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !isBusy) {
                  e.preventDefault()
                  fileInputRef.current?.click()
                }
              }}
              className={`border border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors flex flex-col items-center justify-center gap-3 ${
                isDragging
                  ? 'border-[#4338CA] bg-[#EEF2FF]/60'
                  : 'border-[#D4D4D8] bg-[#FAFAFA] hover:border-[#4338CA] hover:bg-[#F4F4F5]'
              }`}
            >
              <Upload className="w-5 h-5 text-[#4338CA]" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-[#111318]">Drop a file here, or browse</p>
                <p className="text-xs text-[#6B7280]">PDF or DOCX, max 10 MB</p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  fileInputRef.current?.click()
                }}
                className={BUTTON_SECONDARY}
              >
                <FolderOpen className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
                <span>Browse files</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-3.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-4 h-4 text-[#4338CA] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#111318] break-all">{file.name}</div>
                    <div className="text-xs text-[#6B7280] tabular-data">{formatFileSize(file.size)}</div>
                  </div>
                </div>

                {!isBusy && (
                  <button
                    type="button"
                    onClick={handleClearFile}
                    className="p-1.5 rounded-md text-[#6B7280] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors shrink-0"
                    aria-label="Remove file"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              {phase.kind === 'uploading' && (
                <div role="status" aria-live="polite" className="p-3.5 rounded-lg border border-[#C7D2FE] bg-[#EEF2FF]/50 flex items-center gap-2.5 text-xs text-[#111318]">
                  <Loader2 className="w-4 h-4 text-[#4338CA] animate-spin shrink-0" aria-hidden="true" />
                  <span>Uploading and analyzing…</span>
                </div>
              )}

              {phase.kind === 'tracking' && trackingInfo && (
                <div
                  role="status"
                  aria-live="polite"
                  className="p-3.5 rounded-lg border border-[#C7D2FE] bg-[#EEF2FF]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-start gap-2.5">
                    <Loader2 className="w-4 h-4 text-[#4338CA] animate-spin shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 font-medium text-[#111318]">
                        <span>{trackingInfo.headline}</span>
                        <Badge tone="indigo">{phase.status}</Badge>
                      </div>
                      <p className="text-[#4B5563]">{trackingInfo.detail}</p>
                    </div>
                  </div>
                  <button type="button" onClick={handleManualStatusRefresh} className={BUTTON_SECONDARY}>
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Refresh</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {file && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {!isBusy ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={BUTTON_SECONDARY}
                >
                  Replace file
                </button>
              ) : <span />}

              <button type="submit" disabled={isBusy} className={BUTTON_PRIMARY}>
                {phase.kind === 'uploading' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Uploading…</span>
                  </>
                ) : phase.kind === 'tracking' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Processing…</span>
                  </>
                ) : (
                  <>
                    <span>Analyze résumé</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          )}
        </form>
      </Card>

      {recentResumes.length > 0 && (
        <Card className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E4E4E7]">
            <h2 className="text-[15px] font-semibold text-[#111318]">Recent uploads</h2>
          </div>
          <ul className="divide-y divide-[#E4E4E7]">
            {recentResumes.map((item) => (
              <li key={item.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="min-w-0 space-y-0.5">
                  <div className="font-medium text-[#111318] truncate">
                    {item.original_name || item.filename}
                  </div>
                  <div className="flex items-center gap-2 text-[#6B7280]">
                    <Clock className="w-3 h-3" aria-hidden="true" />
                    <span>{new Date(item.created_at).toLocaleDateString()}</span>
                    {typeof item.file_size === 'number' && (
                      <>
                        <span>·</span>
                        <span className="tabular-data">{formatFileSize(item.file_size)}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <Badge
                    tone={
                      item.status === 'processed'
                        ? 'success'
                        : item.status === 'error'
                          ? 'danger'
                          : 'indigo'
                    }
                  >
                    {item.status}
                  </Badge>
                  {item.status === 'processed' && (
                    <Link to={`/analysis/${item.id}`} className="font-medium text-[#4338CA] hover:underline">
                      Report →
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
