export const MAX_RESUME_BYTES = 10 * 1024 * 1024
export const SUPPORTED_RESUME_EXTENSIONS = ['.pdf', '.docx'] as const

export interface UploadResponse {
  id: number
  filename?: string
  original_name?: string
  file_type?: string
  file_size?: number | null
  status: string
  stage?: string | null
  status_detail?: string | null
  error_detail?: string | null
  created_at?: string
}

export interface ResumeListItem {
  id: number
  filename: string
  original_name?: string
  file_type?: string
  file_size?: number | null
  status: string
  stage?: string | null
  status_detail?: string | null
  error_detail?: string | null
  created_at: string
}

export function validateResumeFile(file: { name: string; size: number } | null | undefined): string | null {
  if (!file) return 'Please choose a PDF or DOCX résumé file to upload.'
  const lower = file.name.toLowerCase()
  const hasSupportedExtension = SUPPORTED_RESUME_EXTENSIONS.some((ext) => lower.endsWith(ext))
  if (!hasSupportedExtension) {
    return 'Unsupported format. Please select a PDF (.pdf) or Word (.docx) file.'
  }
  if (file.size <= 0) {
    return 'The selected file is empty (0 bytes). Please choose a non-empty résumé.'
  }
  if (file.size > MAX_RESUME_BYTES) {
    return 'This file exceeds the 10 MB limit. Export a smaller PDF or DOCX copy and try again.'
  }
  return null
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export interface ScoreBand {
  label: string
  tone: 'success' | 'indigo' | 'warning' | 'danger'
  summary: string
}

export function interpretResumeScore(score: number): ScoreBand {
  if (score >= 85) {
    return {
      label: 'Strong alignment',
      tone: 'success',
      summary: 'Well-structured sections with measurable outcomes ready for applications.'
    }
  }
  if (score >= 70) {
    return {
      label: 'Solid foundation',
      tone: 'indigo',
      summary: 'Core structure is clear; sharpening bullet impact metrics can lift this further.'
    }
  }
  if (score >= 50) {
    return {
      label: 'Needs targeted edits',
      tone: 'warning',
      summary: 'Several sections or impact signals are thin and worth tightening before applying.'
    }
  }
  return {
    label: 'Needs major revision',
    tone: 'danger',
    summary: 'Critical parsing or structural gaps detected; address the top issues below first.'
  }
}

export function priorityRank(severity: string | undefined): number {
  const normalized = (severity || '').trim().toLowerCase()
  if (normalized === 'high') return 0
  if (normalized === 'medium') return 1
  if (normalized === 'low') return 2
  return 3
}

export function sortIssuesByPriority<T extends { severity?: string }>(issues: T[]): T[] {
  return [...issues].sort((a, b) => priorityRank(a.severity) - priorityRank(b.severity))
}

export function describeUploadStage(status: string, stage?: string | null, statusDetail?: string | null): {
  kind: 'uploading' | 'processing' | 'processed' | 'error'
  headline: string
  detail: string
} {
  const normalized = (status || '').trim().toLowerCase()
  if (normalized === 'processed' || normalized === 'completed') {
    return {
      kind: 'processed',
      headline: 'Analysis complete',
      detail: statusDetail || 'Your diagnostic report is ready to review.'
    }
  }
  if (normalized === 'error' || normalized === 'failed') {
    return {
      kind: 'error',
      headline: 'Processing failed',
      detail: statusDetail || 'The server could not finish analyzing this file. You can fix or re-upload it below.'
    }
  }
  if (normalized === 'uploaded' || stage === 'uploaded') {
    return {
      kind: 'processing',
      headline: 'File uploaded — queued for analysis',
      detail: statusDetail || 'Your résumé was received safely. Waiting for analysis to begin.'
    }
  }
  if (normalized === 'pending' || normalized === 'processing' || normalized === 'analyzing') {
    return {
      kind: 'processing',
      headline: stage === 'extracting' ? 'Extracting text and sections' : 'Analyzing résumé content',
      detail: statusDetail || 'The server is evaluating document structure and experience bullets.'
    }
  }
  return {
    kind: 'uploading',
    headline: 'Uploading file to workspace',
    detail: statusDetail || 'Sending your document to the server.'
  }
}
