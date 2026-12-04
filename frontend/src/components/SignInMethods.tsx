import { useEffect, useState } from 'react'
import { KeyRound, CheckCircle2, Loader2, ChevronDown } from 'lucide-react'
import { apiRequest, errorMessage } from '../lib/api'
import GoogleAuthButton from './GoogleAuthButton'
import {
  AlertBanner,
  BUTTON_PRIMARY,
  BUTTON_SECONDARY,
  INPUT_FIELD
} from './ui/Primitives'

interface Methods {
  google_linked: boolean
  password_setup_available: boolean
}

export default function SignInMethods() {
  const [open, setOpen] = useState(false)
  const [methods, setMethods] = useState<Methods | null>(null)
  const [revision, setRevision] = useState(0)
  const [editingPassword, setEditingPassword] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  function reloadMethods() {
    setError('')
    setMethods(null)
    setRevision(value => value + 1)
  }

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    apiRequest<Methods>('/api/auth/sign-in-methods', { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setMethods(data) })
      .catch(failure => { if (!controller.signal.aborted) setError(errorMessage(failure)) })
    return () => controller.abort()
  }, [open, revision])

  async function setPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const password = new FormData(event.currentTarget).get('password')
    if (!password) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiRequest<void>('/api/auth/password', { method: 'POST', body: JSON.stringify({ password }) })
      setEditingPassword(false)
      setNotice('Email and password sign-in enabled.')
      reloadMethods()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setSaving(false)
    }
  }

  return (
    <details
      className="workspace-card overflow-hidden text-sm text-[#4B5563]"
      onToggle={event => {
        setOpen(event.currentTarget.open)
        if (!event.currentTarget.open) {
          setEditingPassword(false)
          setMethods(null)
          setError('')
          setNotice('')
        }
      }}
    >
      <summary className="px-5 py-3.5 cursor-pointer font-semibold text-[#111318] flex items-center justify-between gap-2 list-none hover:bg-[#F4F4F5]/60 transition-colors">
        <span className="inline-flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
          <span>Sign-in methods</span>
        </span>
        <ChevronDown className="w-4 h-4 text-[#6B7280]" aria-hidden="true" />
      </summary>
      {open && (
        <div className="p-5 pt-4 border-t border-[#E4E4E7] space-y-4">
          {notice && <AlertBanner tone="success">{notice}</AlertBanner>}
          {error && <AlertBanner tone="error">{error}</AlertBanner>}

          {!methods && (
            error ? (
              <button type="button" className={BUTTON_SECONDARY} onClick={reloadMethods}>
                Retry
              </button>
            ) : (
              <p role="status" className="text-xs text-[#6B7280] flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4338CA]" aria-hidden="true" />
                <span>Loading…</span>
              </p>
            )
          )}

          {methods?.google_linked && (
            <p className="inline-flex items-center gap-2 text-xs font-medium text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-md px-3 py-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Google connected</span>
            </p>
          )}

          {methods && !methods.google_linked && (
            <div className="max-w-sm space-y-2.5">
              <p className="text-xs text-[#4B5563]">Connect Google for your CareerAI email.</p>
              <GoogleAuthButton linkAccount label="Connect Google" onSuccess={reloadMethods} />
            </div>
          )}

          {methods?.password_setup_available && (
            editingPassword ? (
              <form className="max-w-sm space-y-3" onSubmit={setPassword}>
                <label className="block text-xs font-medium text-[#111318]" htmlFor="new-sign-in-password">
                  New password
                </label>
                <input
                  id="new-sign-in-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  maxLength={128}
                  className={INPUT_FIELD}
                />
                <div className="flex flex-wrap items-center gap-2.5">
                  <button type="submit" disabled={saving} className={BUTTON_PRIMARY}>
                    {saving ? 'Saving…' : 'Save password'}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    className={BUTTON_SECONDARY}
                    onClick={() => { setEditingPassword(false); setError('') }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div>
                <button
                  type="button"
                  className={BUTTON_SECONDARY}
                  onClick={() => { setEditingPassword(true); setNotice('') }}
                >
                  Enable password sign-in
                </button>
              </div>
            )
          )}
        </div>
      )}
    </details>
  )
}
