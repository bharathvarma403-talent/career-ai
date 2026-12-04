import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Loader2, ArrowRight, ShieldCheck } from 'lucide-react'
import { ApiError, apiRequest, errorMessage, saveSession } from '../lib/api'
import type { AuthResponse } from '../lib/api'
import GoogleAuthButton from '../components/GoogleAuthButton'
import BrandMark from '../components/BrandMark'
import { AlertBanner, BUTTON_PRIMARY, Card, INPUT_FIELD } from '../components/ui/Primitives'

export default function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [recoveryHint, setRecoveryHint] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setRecoveryHint(null)

    const trimmedEmail = email.trim()
    if (!trimmedEmail || !password) {
      setError('Enter both your email address and password.')
      return
    }

    setLoading(true)
    try {
      const data = await apiRequest<AuthResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: trimmedEmail, password })
      })
      saveSession(data)
      navigate('/dashboard')
    } catch (failure) {
      setError(errorMessage(failure))
      if (failure instanceof ApiError) {
        if (failure.status === 401) {
          setRecoveryHint('Check for typos, or continue with Google above if you originally signed up with Google.')
        } else if (failure.status === 503 || failure.status === 0) {
          setRecoveryHint('Wait a few seconds and retry, or confirm your internet connection.')
        }
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-[calc(100vh-128px)] flex items-center justify-center px-4 py-10 sm:py-14 bg-[#FAF9F6]">
      <div className="w-full max-w-[420px] min-w-0 space-y-6">
        <div className="text-center space-y-2.5">
          <div className="flex justify-center">
            <BrandMark compact />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#14151A]">
            Sign in to CareerAI
          </h1>
          <p className="text-sm text-[#4B4E57]">
            Return to your résumé audits, skill roadmap, and advisor history.
          </p>
        </div>

        <Card className="p-5 sm:p-7 space-y-5 overflow-hidden">
          <div className="space-y-1.5">
            <GoogleAuthButton
              label="Continue with Google"
              onSuccess={() => navigate('/dashboard')}
              onError={(msg) => {
                setError(msg)
                setRecoveryHint(
                  msg.toLowerCase().includes('password')
                    ? 'Use the email and password form below to sign in to your existing account.'
                    : null
                )
              }}
            />
          </div>

          <div className="relative flex items-center justify-center" aria-hidden="true">
            <div className="w-full border-t border-[#E6E3DC]" />
            <span className="px-3 bg-white text-xs text-[#666973] whitespace-nowrap">
              or sign in with email
            </span>
            <div className="w-full border-t border-[#E6E3DC]" />
          </div>

          {error && (
            <AlertBanner tone="error" title="Could not sign in">
              <p>{error}</p>
              {recoveryHint && <p className="mt-1 text-xs opacity-90">{recoveryHint}</p>}
            </AlertBanner>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-xs font-medium text-[#14151A]">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={INPUT_FIELD}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="block text-xs font-medium text-[#14151A]">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={`${INPUT_FIELD} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-[#666973] hover:text-[#14151A] rounded-r-lg transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className={`${BUTTON_PRIMARY} w-full`}
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Signing in…</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          <div className="pt-4 border-t border-[#E6E3DC] text-center">
            <p className="text-xs text-[#4B4E57]">
              New to CareerAI?{' '}
              <Link to="/register" className="text-[#4338CA] hover:text-[#3730A3] font-semibold hover:underline">
                Create an account
              </Link>
            </p>
          </div>
        </Card>

        <p className="flex items-center justify-center gap-1.5 text-xs text-[#666973]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#4338CA]" aria-hidden="true" />
          <span>Protected with HTTPS & bcrypt password hashing</span>
        </p>
      </div>
    </div>
  )
}
