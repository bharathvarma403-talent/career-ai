// Run with Node 22.18+ or Node 24: node --test tests/api.test.mjs
// These tests exercise the shared HTTP/session helper without network requests.
import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { ApiError, apiRequest, errorMessage, saveSession } from '../src/lib/api.ts'

const originalFetch = globalThis.fetch
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
let storage

beforeEach(() => {
  storage = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key),
    },
  })
  globalThis.fetch = async () => { throw new Error('Unexpected network request in test') }
})

afterEach(() => {
  globalThis.fetch = originalFetch
  if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage)
  else delete globalThis.localStorage
})

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

test('authenticated JSON request preserves method, body and caller headers', async () => {
  storage.set('token', 'test-jwt')
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/profile')
    assert.equal(options.method, 'PUT')
    assert.equal(options.body, '{"full_name":"Test Candidate"}')
    assert.equal(options.headers.get('Authorization'), 'Bearer test-jwt')
    assert.equal(options.headers.get('Content-Type'), 'application/json')
    assert.equal(options.headers.get('X-Test'), 'audit')
    return json({ saved: true })
  }
  assert.deepEqual(await apiRequest('/api/profile', {
    method: 'PUT', body: '{"full_name":"Test Candidate"}', headers: { 'X-Test': 'audit' },
  }), { saved: true })
})

test('anonymous GET sends no authorization or unnecessary content type', async () => {
  globalThis.fetch = async (_url, options) => {
    assert.equal(options.headers.has('Authorization'), false)
    assert.equal(options.headers.has('Content-Type'), false)
    return json([])
  }
  assert.deepEqual(await apiRequest('/api/public'), [])
})

test('explicit authorization and content type override defaults', async () => {
  storage.set('token', 'stored-token')
  globalThis.fetch = async (_url, options) => {
    assert.equal(options.headers.get('Authorization'), 'Bearer caller-token')
    assert.equal(options.headers.get('Content-Type'), 'text/plain')
    return json({ ok: true })
  }
  await apiRequest('/api/test', {
    method: 'POST', body: 'test',
    headers: { Authorization: 'Bearer caller-token', 'Content-Type': 'text/plain' },
  })
})

test('multipart upload lets fetch generate the content boundary', async () => {
  const body = new FormData()
  body.append('file', new Blob(['test'], { type: 'application/pdf' }), 'test.pdf')
  globalThis.fetch = async (_url, options) => {
    assert.equal(options.body, body)
    assert.equal(options.headers.has('Content-Type'), false)
    return json({ id: 10 })
  }
  assert.deepEqual(await apiRequest('/api/resumes/upload', { method: 'POST', body }), { id: 10 })
})

test('204 response succeeds without trying to parse JSON', async () => {
  globalThis.fetch = async () => new Response(null, { status: 204 })
  assert.equal(await apiRequest('/api/item', { method: 'DELETE' }), undefined)
})

test('backend detail is preserved for an HTTP failure', async () => {
  globalThis.fetch = async () => json({ detail: 'Incorrect email or password' }, 401)
  await assert.rejects(apiRequest('/api/auth/login'), error =>
    error instanceof ApiError && error.status === 401 && error.message === 'Incorrect email or password')
})

test('FastAPI validation detail arrays become readable messages', async () => {
  globalThis.fetch = async () => json({ detail: [
    { loc: ['body', 'email'], msg: 'Invalid email' },
    null,
    { loc: ['body', 'password'], msg: 'Password too short' },
  ] }, 422)
  await assert.rejects(apiRequest('/api/auth/register'), error =>
    error.status === 422 && error.message === 'Invalid email. Password too short')
})

test('401 without backend detail provides session-expired message', async () => {
  globalThis.fetch = async () => json({}, 401)
  await assert.rejects(apiRequest('/api/profile'), /Your session has expired/)
})

test('503 without backend detail provides service-unavailable message', async () => {
  globalThis.fetch = async () => json({}, 503)
  await assert.rejects(apiRequest('/api/profile'), /temporarily unavailable/)
})

test('other HTTP errors provide a status-specific fallback', async () => {
  globalThis.fetch = async () => json({ detail: [{}] }, 500)
  await assert.rejects(apiRequest('/api/profile'), /request failed \(500\)/)
})

test('HTML response is rejected even when the server returns 200', async () => {
  globalThis.fetch = async () => new Response('<html>SPA fallback</html>', {
    headers: { 'Content-Type': 'text/html' },
  })
  await assert.rejects(apiRequest('/api/profile'), error =>
    error instanceof ApiError && error.status === 200 && /unexpected response/.test(error.message))
})

test('invalid JSON is rejected with an actionable error', async () => {
  globalThis.fetch = async () => new Response('{', {
    headers: { 'Content-Type': 'application/json' },
  })
  await assert.rejects(apiRequest('/api/profile'), /unreadable response/)
})

test('network failure is converted to status 0 without exposing internals', async () => {
  globalThis.fetch = async () => { throw new TypeError('internal transport detail') }
  await assert.rejects(apiRequest('/api/profile'), error =>
    error instanceof ApiError && error.status === 0 && error.message ===
      'Unable to reach the server. Check your connection and retry.')
})

test('intentional request cancellation preserves AbortError identity', async () => {
  const controller = new AbortController()
  const cancellation = new DOMException('Cancelled', 'AbortError')
  globalThis.fetch = async (_url, options) => {
    assert.equal(options.signal, controller.signal)
    throw cancellation
  }
  await assert.rejects(apiRequest('/api/profile', { signal: controller.signal }),
    error => error === cancellation)
})

test('valid session persists identity and clears stale display name', () => {
  storage.set('user_name', 'Previous Candidate')
  saveSession({ access_token: 'jwt', token_type: 'bearer', user_id: 42, email: 'new@example.com' })
  assert.equal(storage.get('token'), 'jwt')
  assert.equal(storage.get('user_id'), '42')
  assert.equal(storage.get('email'), 'new@example.com')
  assert.equal(storage.has('user_name'), false)
})

test('malformed authentication payloads never partially overwrite an existing session', () => {
  for (const invalid of [null, {}, { access_token: '', email: 'a@example.com', user_id: 1 },
    { access_token: 'jwt', email: null, user_id: 1 },
    { access_token: 'jwt', email: 'a@example.com', user_id: '1' }]) {
    storage.set('token', 'previous-token')
    assert.throws(() => saveSession(invalid), error => error instanceof ApiError && error.status === 502)
    assert.equal(storage.get('token'), 'previous-token')
    assert.equal(storage.has('email'), false)
  }
})

test('errorMessage safely handles Error and non-Error failures', () => {
  assert.equal(errorMessage(new Error('Specific error')), 'Specific error')
  assert.equal(errorMessage(null), 'Something went wrong. Please retry.')
  assert.equal(errorMessage({ detail: 'opaque' }), 'Something went wrong. Please retry.')
})
