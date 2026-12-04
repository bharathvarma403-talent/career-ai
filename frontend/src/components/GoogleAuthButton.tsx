import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2, AlertCircle } from 'lucide-react'
import { ApiError, apiRequest, errorMessage, saveSession } from '../lib/api'
import type { AuthResponse } from '../lib/api'

interface GoogleAuthButtonProps {
  onSuccess?: () => void
  onError?: (message: string) => void
  label?: string
}
interface GoogleIdentity {
  initialize: (options: {
    client_id: string
    callback: (response: { credential: string }) => void
    auto_select: boolean
  }) => void
  renderButton: (element: HTMLElement, options: {
    theme: string; size: string; text: string; shape: string; width: number
  }) => void
}
declare global {
  interface Window { google?: { accounts?: { id?: GoogleIdentity } } }
}
const GOOGLE_CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID || ''

function authenticateGoogle(credential: string, password?: string) {
  return apiRequest<AuthResponse>('/api/auth/google', {
    method: 'POST', body: JSON.stringify({ credential, password })
  })
}

export default function GoogleAuthButton({ onSuccess, onError, label = 'Continue with Google' }: GoogleAuthButtonProps) {
  const navigate = useNavigate()
  const container = useRef<HTMLDivElement>(null)
  const callbacks = useRef({ onSuccess, onError, navigate })
  useEffect(() => { callbacks.current = { onSuccess, onError, navigate } }, [onSuccess, onError, navigate])
  const [loading, setLoading] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(GOOGLE_CLIENT_ID ? null : 'Google sign-in is not configured. Please sign in with email.')
  const [attempt, setAttempt] = useState(0)
  const [linkCredential, setLinkCredential] = useState('')
  const [password, setPassword] = useState('')

  const finish = (result: AuthResponse) => {
    saveSession(result)
    if (callbacks.current.onSuccess) callbacks.current.onSuccess()
    else callbacks.current.navigate('/dashboard')
  }

  const confirmLink = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!linkCredential || !password || loading) return
    setLoading(true)
    setError(null)
    try {
      const result = await authenticateGoogle(linkCredential, password)
      setLinkCredential('')
      finish(result)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setPassword('')
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) {
      return
    }
    let active = true
    let inFlight = false
    const report = (message: string) => {
      if (!active) return
      setError(message)
      callbacks.current.onError?.(message)
    }
    const submit = async ({ credential }: { credential: string }) => {
      if (!credential || inFlight || !active) return
      inFlight = true
      setLoading(true)
      setError(null)
      try {
        const result = await authenticateGoogle(credential)
        if (!active) return
        finish(result)
      } catch (failure) {
        if (active && failure instanceof ApiError && failure.status === 409) {
          setLinkCredential(credential)
          setPassword('')
          setError(null)
        } else report(errorMessage(failure))
      } finally {
        inFlight = false
        if (active) setLoading(false)
      }
    }
    const render = () => {
      const id = window.google?.accounts?.id
      if (!active || !id || !container.current) return
      try {
        container.current.replaceChildren()
        id.renderButton(container.current, {
          theme: 'filled_black', size: 'large', text: 'continue_with', shape: 'rectangular',
          width: Math.min(Math.max(container.current.clientWidth, 200), 360)
        })
        setReady(true)
      } catch {
        report('Google sign-in could not start. Please retry.')
      }
    }
    const initialize = () => {
      const id = window.google?.accounts?.id
      if (!active || !id) return
      id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: submit, auto_select: false })
      render()
    }
    const failed = () => report('Google sign-in could not load. Check your connection and retry.')
    let script = document.getElementById('google-gsi-client') as HTMLScriptElement | null
    if (window.google?.accounts?.id) initialize()
    else {
      if (script?.dataset.failed === 'true') { script.remove(); script = null }
      if (!script) {
        script = document.createElement('script')
        script.id = 'google-gsi-client'
        script.src = 'https://accounts.google.com/gsi/client'
        script.async = true
        script.defer = true
        document.body.appendChild(script)
      }
      script.addEventListener('load', initialize)
      script.addEventListener('error', failed)
    }
    const timeout = window.setTimeout(() => {
      if (!window.google?.accounts?.id) {
        if (script) script.dataset.failed = 'true'
        failed()
      }
    }, 12000)
    const observer = new ResizeObserver(render)
    if (container.current) observer.observe(container.current)
    return () => {
      active = false
      clearTimeout(timeout)
      observer.disconnect()
      script?.removeEventListener('load', initialize)
      script?.removeEventListener('error', failed)
    }
  }, [attempt])

  return (
    <div className="w-full space-y-2 overflow-hidden" aria-label={label}>
      <div hidden={!!linkCredential}><div ref={container} className={`w-full flex justify-center [&_iframe]:max-w-full ${loading ? 'pointer-events-none opacity-50' : ''}`} /></div>
      {linkCredential && <form onSubmit={confirmLink} className="space-y-3">
        <p className="text-sm">You already have a CareerAI account. Confirm your CareerAI password once to connect Google and keep your profile and résumés.</p>
        <label className="block text-sm">CareerAI password
          <input type="password" autoComplete="current-password" required maxLength={128}
            className="mt-1 w-full rounded border border-zinc-600 bg-transparent px-3 py-2"
            value={password} onChange={event => setPassword(event.target.value)} />
        </label>
        <button type="submit" disabled={loading} className="rounded bg-white px-3 py-2 text-sm text-black">{loading ? 'Connecting…' : 'Connect Google and sign in'}</button>
        <button type="button" disabled={loading} className="ml-3 text-sm underline" onClick={() => { setLinkCredential(''); setPassword(''); setError(null); setAttempt(value => value + 1) }}>Cancel</button>
      </form>}
      {!linkCredential && ((!ready && !error) || loading) && <p className="text-xs text-zinc-400 flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />{loading ? 'Signing in…' : 'Loading Google sign-in…'}</p>}
      {error && <div role="alert" className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs space-y-2">
        <p className="flex items-start gap-2"><AlertCircle className="w-4 h-4 shrink-0" />{error}</p>
        {GOOGLE_CLIENT_ID && !linkCredential && <button type="button" className="underline" onClick={() => { setError(null); setAttempt(value => value + 1) }}>Retry Google sign-in</button>}
      </div>}
    </div>
  )
}
