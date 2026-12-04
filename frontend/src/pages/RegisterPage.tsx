import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Loader2, ArrowRight } from 'lucide-react'
import { ApiError, apiRequest, errorMessage, saveSession } from '../lib/api'
import type { AuthResponse } from '../lib/api'
import GoogleAuthButton from '../components/GoogleAuthButton'
import { AlertBanner, BUTTON_PRIMARY, Card, INPUT_FIELD } from '../components/ui/Primitives'

export default function RegisterPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [recoveryHint, setRecoveryHint] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const passwordBytes = new TextEncoder().encode(password).length
  const isPasswordLongEnough = password.length >= 6
  const isWithinByteLimit = passwordBytes <= 72

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setRecoveryHint(null)

    const trimmedEmail = email.trim()
    if (!trimmedEmail || !password || !confirmPassword) {
      setError('Complete your email address, password, and confirmation.')
      return
    }
    if (!isPasswordLongEnough) {
      setError('Password must contain at least 6 characters.')
      return
    }
    if (!isWithinByteLimit) {
      setError('Password must not exceed 72 UTF-8 bytes.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)
    try {
      const data = await apiRequest<AuthResponse>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email: trimmedEmail, password })
      })
      saveSession(data)
      navigate('/dashboard')
    } catch (failure) {
      const msg = errorMessage(failure)
      setError(msg)
      if (failure instanceof ApiError && failure.status === 400 && msg.toLowerCase().includes('already')) {
        setRecoveryHint('That email already has an account—sign in instead.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-[calc(100vh-120px)] flex items-center justify-center px-4 py-10 bg-[#FAFAFA]">
      <div className="w-full max-w-[400px] min-w-0 space-y-5">
        <h1 className="text-2xl font-semibold tracking-tight text-[#111318] text-center">
          Create your account
        </h1>

        <Card className="p-5 sm:p-6 space-y-5 overflow-hidden">
          <GoogleAuthButton
            label="Continue with Google"
            onSuccess={() => navigate('/dashboard')}
            onError={(msg) => {
              setError(msg)
              setRecoveryHint(
                msg.toLowerCase().includes('password')
                  ? 'This email already uses password sign-in. Go to Sign in.'
                  : null
              )
            }}
          />

          <div className="relative flex items-center justify-center" aria-hidden="true">
            <div className="w-full border-t border-[#E4E4E7]" />
            <span className="px-3 bg-white text-xs text-[#6B7280]">or</span>
            <div className="w-full border-t border-[#E4E4E7]" />
          </div>

          {error && (
            <AlertBanner tone="error">
              <p>{error}</p>
              {recoveryHint && <p className="mt-1 text-xs">{recoveryHint}</p>}
            </AlertBanner>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="register-email" className="block text-xs font-medium text-[#111318]">
                Email
              </label>
              <input
                id="register-email"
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
              <label htmlFor="register-password" className="block text-xs font-medium text-[#111318]">
                Password
              </label>
              <div className="relative">
                <input
                  id="register-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  aria-describedby="register-password-hint"
                  className={`${INPUT_FIELD} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-[#6B7280] hover:text-[#111318] rounded-r-lg transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
              <p id="register-password-hint" className={`text-xs ${!isWithinByteLimit ? 'text-[#B91C1C]' : 'text-[#6B7280]'}`}>
                {!isWithinByteLimit
                  ? 'Password exceeds the 72-byte limit.'
                  : 'Minimum 6 characters.'}
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="register-confirm-password" className="block text-xs font-medium text-[#111318]">
                Confirm password
              </label>
              <div className="relative">
                <input
                  id="register-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className={`${INPUT_FIELD} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                  aria-pressed={showConfirmPassword}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-[#6B7280] hover:text-[#111318] rounded-r-lg transition-colors"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading} className={`${BUTTON_PRIMARY} w-full py-2.5`}>
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Creating account…</span>
                </>
              ) : (
                <>
                  <span>Create account</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          <div className="pt-4 border-t border-[#E4E4E7] text-center">
            <p className="text-xs text-[#4B5563]">
              Already have an account?{' '}
              <Link to="/login" className="text-[#4338CA] hover:text-[#3730A3] font-medium hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        </Card>
      </div>
    </div>
  )
}
