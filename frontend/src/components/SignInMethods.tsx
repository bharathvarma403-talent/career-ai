import { useEffect, useState } from 'react'
import { apiRequest, errorMessage } from '../lib/api'
import GoogleAuthButton from './GoogleAuthButton'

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
    <details className="surface-panel p-5 text-sm text-zinc-200" onToggle={event => {
      setOpen(event.currentTarget.open)
      if (!event.currentTarget.open) {
        setEditingPassword(false)
        setMethods(null)
        setError('')
        setNotice('')
      }
    }}>
      <summary className="cursor-pointer font-semibold text-white">Sign-in methods</summary>
      {open && <div className="mt-4 space-y-3">
        {notice && <p role="status" className="text-emerald-300">{notice}</p>}
        {error && <p role="alert" className="text-rose-300">{error}</p>}
        {!methods && (error
          ? <button type="button" className="underline" onClick={reloadMethods}>Retry</button>
          : <p role="status">Loading sign-in methods…</p>)}
        {methods?.google_linked && <p>Google is connected.</p>}
        {methods && !methods.google_linked && <div className="max-w-sm space-y-2">
          <p>Connect the Google account that uses your CareerAI email.</p>
          <GoogleAuthButton linkAccount label="Connect Google" onSuccess={reloadMethods} />
        </div>}
        {methods?.password_setup_available && (editingPassword
          ? <form className="max-w-sm space-y-3" onSubmit={setPassword}>
              <label className="block" htmlFor="new-sign-in-password">New CareerAI password</label>
              <input id="new-sign-in-password" name="password" type="password" autoComplete="new-password" required minLength={6} maxLength={128}
                className="w-full rounded border border-zinc-600 bg-transparent px-3 py-2" />
              <div className="flex items-center gap-4">
                <button type="submit" disabled={saving} className="rounded bg-white px-3 py-2 font-medium text-black">{saving ? 'Saving…' : 'Save password'}</button>
                <button type="button" disabled={saving} className="underline" onClick={() => { setEditingPassword(false); setError('') }}>Cancel</button>
              </div>
            </form>
          : <button type="button" className="underline" onClick={() => { setEditingPassword(true); setNotice('') }}>Enable email and password sign-in</button>)}
      </div>}
    </details>
  )
}
