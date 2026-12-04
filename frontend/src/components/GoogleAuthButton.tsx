import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2, AlertCircle } from 'lucide-react'
import { apiRequest, errorMessage, saveSession } from '../lib/api'
import type { AuthResponse } from '../lib/api'

interface GoogleAuthButtonProps {
  linkAccount?: boolean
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

export default function GoogleAuthButton({ onSuccess, onError, linkAccount = false, label = 'Continue with Google' }: GoogleAuthButtonProps) {
  const navigate = useNavigate()
  const container = useRef<HTMLDivElement>(null)
  const callbacks = useRef({ onSuccess, onError, navigate })
  useEffect(() => { callbacks.current = { onSuccess, onError, navigate } }, [onSuccess, onError, navigate])
  const [loading, setLoading] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(GOOGLE_CLIENT_ID ? null : 'Google sign-in is not configured in this environment. Please use email and password below.')
  const [attempt, setAttempt] = useState(0)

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
        const previousToken = localStorage.getItem('token')
        const endpoint = linkAccount ? '/api/auth/google/link' : '/api/auth/google'
        const result = await apiRequest<AuthResponse>(endpoint, {
          method: 'POST', body: JSON.stringify({ credential })
        })
        if (!active) return
        if (linkAccount) {
          if (previousToken !== localStorage.getItem('token')) return
          if (!result.access_token || localStorage.getItem('user_id') !== String(result.user_id)) {
            throw new Error('Google returned a different CareerAI account. Please sign in again.')
          }
          localStorage.setItem('token', result.access_token)
        } else {
          saveSession(result)
        }
        if (callbacks.current.onSuccess) callbacks.current.onSuccess()
        else callbacks.current.navigate('/dashboard')
      } catch (failure) {
        report(errorMessage(failure))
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
        const targetWidth = Math.min(Math.max(container.current.clientWidth || 280, 200), 380)
        id.renderButton(container.current, {
          theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular',
          width: targetWidth
        })
        setReady(true)
      } catch {
        report('Google sign-in could not start. Please retry or use email sign-in.')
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
  }, [attempt, linkAccount])

  return (
    <div className="w-full min-w-0 space-y-2 overflow-hidden" aria-label={label}>
      <div
        ref={container}
        className={`w-full min-w-0 flex justify-center [&_iframe]:max-w-full [&>div]:max-w-full ${
          loading ? 'pointer-events-none opacity-60' : ''
        }`}
      />
      {((!ready && !error) || loading) && (
        <p className="text-xs text-[#666973] flex items-center justify-center gap-2 py-1">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4338CA]" aria-hidden="true" />
          <span>{loading ? (linkAccount ? 'Connecting…' : 'Completing Google sign-in…') : 'Loading Google sign-in…'}</span>
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs space-y-1.5"
        >
          <p className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </p>
          {GOOGLE_CLIENT_ID && (
            <button
              type="button"
              className="underline font-medium hover:text-[#7F1D1D] pl-6"
              onClick={() => {
                setError(null)
                setAttempt((value) => value + 1)
              }}
            >
              Retry Google sign-in
            </button>
          )}
        </div>
      )}
    </div>
  )
}
