import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, CheckCircle2, Loader2, ArrowRight, ShieldCheck } from 'lucide-react'
import { ApiError, apiRequest, errorMessage, saveSession } from '../lib/api'
import type { AuthResponse } from '../lib/api'
import GoogleAuthButton from '../components/GoogleAuthButton'
import BrandMark from '../components/BrandMark'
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
  const doPasswordsMatch = Boolean(password && confirmPassword && password === confirmPassword)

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
        setRecoveryHint('That email already has an account—switch to Sign In below.')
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
            Create your account
          </h1>
          <p className="text-sm text-[#4B4E57]">
            Set up your private workspace to audit résumés and benchmark skills.
          </p>
        </div>

        <Card className="p-5 sm:p-7 space-y-5 overflow-hidden">
          <GoogleAuthButton
            label="Continue with Google"
            onSuccess={() => navigate('/dashboard')}
            onError={(msg) => {
              setError(msg)
              setRecoveryHint(
                msg.toLowerCase().includes('password')
                  ? 'This email already uses password sign-in. Go to Sign In to access it.'
                  : null
              )
            }}
          />

          <div className="relative flex items-center justify-center" aria-hidden="true">
            <div className="w-full border-t border-[#E6E3DC]" />
            <span className="px-3 bg-white text-xs text-[#666973] whitespace-nowrap">
              or register with email
            </span>
            <div className="w-full border-t border-[#E6E3DC]" />
          </div>

          {error && (
            <AlertBanner tone="error" title="Could not create account">
              <p>{error}</p>
              {recoveryHint && <p className="mt-1 text-xs opacity-90">{recoveryHint}</p>}
            </AlertBanner>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="register-email" className="block text-xs font-medium text-[#14151A]">
                Email address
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
              <label htmlFor="register-password" className="block text-xs font-medium text-[#14151A]">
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
                  aria-describedby="register-password-rules"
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

            <div className="space-y-1.5">
              <label htmlFor="register-confirm-password" className="block text-xs font-medium text-[#14151A]">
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
                  placeholder="Re-enter your password"
                  className={`${INPUT_FIELD} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                  aria-pressed={showConfirmPassword}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-[#666973] hover:text-[#14151A] rounded-r-lg transition-colors"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            <div id="register-password-rules" className="space-y-1.5 pt-0.5 text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className={`w-3.5 h-3.5 shrink-0 ${isPasswordLongEnough ? 'text-[#166534]' : 'text-[#B9B4A9]'}`}
                  aria-hidden="true"
                />
                <span className={isPasswordLongEnough ? 'text-[#14151A]' : 'text-[#666973]'}>
                  At least 6 characters
                </span>
              </div>
              {!isWithinByteLimit && (
                <div className="text-[#991B1B] font-medium">
                  Password exceeds the 72-byte security limit.
                </div>
              )}
              {confirmPassword && (
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    className={`w-3.5 h-3.5 shrink-0 ${doPasswordsMatch ? 'text-[#166534]' : 'text-[#B9B4A9]'}`}
                    aria-hidden="true"
                  />
                  <span className={doPasswordsMatch ? 'text-[#14151A]' : 'text-[#666973]'}>
                    Passwords match
                  </span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className={`${BUTTON_PRIMARY} w-full`}
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Creating account…</span>
                </>
              ) : (
                <>
                  <span>Create Account</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          <div className="pt-4 border-t border-[#E6E3DC] text-center">
            <p className="text-xs text-[#4B4E57]">
              Already have an account?{' '}
              <Link to="/login" className="text-[#4338CA] hover:text-[#3730A3] font-semibold hover:underline">
                Sign in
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
