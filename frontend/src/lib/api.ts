export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function clearSession(): void {
  const keys = ['token', 'user', 'email', 'user_id', 'user_name', 'profile', 'chat', 'last_uploaded_filename', 'career_ai_profile']
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index)
    if (key?.startsWith('career_ai_')) keys.push(key)
  }
  keys.forEach(key => localStorage.removeItem(key))
  if (typeof window !== 'undefined') window.sessionStorage.clear()
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function responseError(data: unknown, status: number): string {
  if (isRecord(data)) {
    if (typeof data.detail === 'string') return data.detail
    if (Array.isArray(data.detail)) {
      const messages = data.detail.flatMap((item: unknown) =>
        isRecord(item) && typeof item.msg === 'string' ? [item.msg] : [])
      if (messages.length) return messages.join('. ')
    }
  }
  if (status === 401) return 'Your session has expired. Please sign in again.'
  if (status === 503) return 'This service is temporarily unavailable. Please retry.'
  return `The request failed (${status}). Please retry.`
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please retry.'
}

export async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const token = localStorage.getItem('token')
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`)
  let response: Response
  try {
    response = await fetch(endpoint, { ...options, headers })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(0, 'Unable to reach the server. Check your connection and retry.')
  }
  if (response.status === 401) {
    clearSession()
    if (typeof window !== 'undefined' && !endpoint.startsWith('/api/auth/') && window.location.pathname !== '/login') {
      window.location.assign('/login')
    }
  }
  if (response.status === 204) return undefined as T
  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    throw new ApiError(response.status, 'The server returned an unexpected response. Please retry.')
  }
  let data: unknown
  try {
    data = await response.json()
  } catch {
    throw new ApiError(response.status, 'The server returned an unreadable response. Please retry.')
  }
  if (!response.ok) throw new ApiError(response.status, responseError(data, response.status))
  return data as T
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user_id: number
  email: string
}

export function saveSession(data: AuthResponse): void {
  if (!data || typeof data.access_token !== 'string' || !data.access_token ||
      typeof data.email !== 'string' || !Number.isInteger(data.user_id)) {
    throw new ApiError(502, 'Sign-in returned an incomplete response. Please retry.')
  }
  clearSession()
  localStorage.setItem('email', data.email)
  localStorage.setItem('user_id', String(data.user_id))
  localStorage.setItem('token', data.access_token)
}
