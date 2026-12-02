import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as api from '../src/lib/api.ts'

test('logout clears all account and career state before another account signs in', () => {
  const values = new Map([['token','user-a'], ['user_id','1'], ['career_ai_profile:1','private-a'], ['career_ai_chat:1','private-chat'], ['user_name','A']])
  Object.defineProperty(globalThis, 'localStorage', {configurable:true, value: {
    get length() {return values.size}, key: i => [...values.keys()][i] ?? null,
    getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,String(v)), removeItem: k => values.delete(k)
  }})
  assert.equal(typeof api.clearSession, 'function')
  api.clearSession()
  assert.equal(values.size, 0)
  api.saveSession({access_token:'user-b', user_id:2, email:'b@example.com', token_type:'bearer'})
  assert.equal(values.has('career_ai_profile:1'), false)
  assert.equal(values.has('career_ai_chat:1'), false)
})
