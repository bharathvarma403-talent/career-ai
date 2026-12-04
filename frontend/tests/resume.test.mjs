import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  describeUploadStage,
  formatFileSize,
  interpretResumeScore,
  MAX_RESUME_BYTES,
  sortIssuesByPriority,
  validateResumeFile
} from '../src/lib/resume.ts'

test('validateResumeFile accepts valid PDF and DOCX within 10 MB', () => {
  assert.equal(validateResumeFile({ name: 'resume.pdf', size: 2048 }), null)
  assert.equal(validateResumeFile({ name: 'CV.DOCX', size: MAX_RESUME_BYTES }), null)
})

test('validateResumeFile rejects missing, empty, unsupported, and oversized files', () => {
  assert.match(validateResumeFile(null) || '', /choose a PDF or DOCX/i)
  assert.match(validateResumeFile({ name: 'resume.pdf', size: 0 }) || '', /empty/i)
  assert.match(validateResumeFile({ name: 'resume.doc', size: 1024 }) || '', /Unsupported format/i)
  assert.match(validateResumeFile({ name: 'resume.pdf', size: MAX_RESUME_BYTES + 1 }) || '', /10 MB/i)
})

test('formatFileSize formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatFileSize(undefined), '—')
  assert.equal(formatFileSize(500), '500 B')
  assert.equal(formatFileSize(1536), '1.5 KB')
  assert.equal(formatFileSize(2 * 1024 * 1024), '2.0 MB')
})

test('sortIssuesByPriority orders high, medium, low reliably', () => {
  const sorted = sortIssuesByPriority([
    { id: 1, severity: 'low' },
    { id: 2, severity: 'high' },
    { id: 3, severity: 'medium' }
  ])
  assert.deepEqual(sorted.map((item) => item.id), [2, 3, 1])
})

test('interpretResumeScore assigns honest qualitative bands', () => {
  assert.equal(interpretResumeScore(90).tone, 'success')
  assert.equal(interpretResumeScore(75).tone, 'indigo')
  assert.equal(interpretResumeScore(55).tone, 'warning')
  assert.equal(interpretResumeScore(30).tone, 'danger')
})

test('describeUploadStage distinguishes uploading/queued from analysis and failures', () => {
  assert.equal(describeUploadStage('uploaded').kind, 'processing')
  assert.match(describeUploadStage('uploaded').headline, /uploaded/i)
  assert.equal(describeUploadStage('processing', 'extracting').kind, 'processing')
  assert.equal(describeUploadStage('processed').kind, 'processed')
  assert.equal(describeUploadStage('error').kind, 'error')
})
