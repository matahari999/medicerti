const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const { z } = require('zod')
const compile = (s) => ts.transpileModule(s, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText
const validators = {}
new Function('exports', 'require', compile(fs.readFileSync('lib/validators/auth.ts', 'utf8')))(validators, require)
const calls = []
let verifyError = false, updateError = false, redirectType = 'recovery'
const db = { auth: {
  resetPasswordForEmail: async (email, options) => { calls.push(['request', email, options.redirectTo]); return { error: null } },
  exchangeCodeForSession: async (code) => { calls.push(['exchange', code]); return verifyError ? { data: {}, error: {} } : { data: { session: {}, redirectType }, error: null } },
  verifyOtp: async (data) => { calls.push(['verify', data]); return verifyError ? { data: {}, error: {} } : { data: { session: {} }, error: null } },
  updateUser: async (data) => { calls.push(['update', data]); return { error: updateError ? {} : null } },
  signOut: async (options) => { calls.push(['signOut', options.scope]); return { error: null } },
} }
const modules = {
  '@/lib/signup': {},
  'next/navigation': {},
  'next/cache': {},
  '@/lib/supabase/server': { createClient: async () => db },
  '@/lib/validators/auth': validators,
}
const auth = {}
new Function('exports', 'require', compile(fs.readFileSync('app/actions/auth.ts', 'utf8')))(auth, (name) => modules[name] || require(name))
const form = (values) => { const f = new FormData(); for (const [k,v] of Object.entries(values)) f.set(k, v); return f }
;(async () => {
  delete process.env.NEXT_PUBLIC_APP_URL
  assert((await auth.forgotPasswordAction(null, form({email: 'bad-email'}))).error)
  assert.equal(calls.length, 0)
  assert((await auth.forgotPasswordAction(null, form({email: 'example@example.com'}))).success)
  assert.equal(calls[0][2], 'https://medicerti.vercel.app/auth/reset-password')
  calls.length = 0
  const inputs = { token_hash: 'test-recovery-hash', password: 'ExamplePass123', confirm_password: 'ExamplePass123' }
  assert((await auth.resetPasswordAction(null, form({...inputs, confirm_password:'wrong'}))).error)
  assert((await auth.resetPasswordAction(null, form({...inputs, token_hash:''}))).error)
  assert.equal(calls.length, 0)
  verifyError = true
  assert((await auth.resetPasswordAction(null, form(inputs))).error)
  assert.deepEqual(calls.map(x=>x[0]), ['verify'])
  calls.length = 0
  verifyError = false
  updateError = true
  assert((await auth.resetPasswordAction(null, form(inputs))).error)
  assert.deepEqual(calls.map(x=>x[0]), ['verify', 'update', 'signOut'])
  assert.equal(calls[2][1], 'local')
  calls.length = 0
  updateError = false
  assert((await auth.resetPasswordAction(null, form(inputs))).success)
  assert.deepEqual(calls.map(x=>x[0]), ['verify', 'update', 'signOut'])
  assert.equal(calls[0][1].type, 'recovery')
  assert.equal(calls[2][1], 'global')
  calls.length = 0
  const pkce = { code: 'mock-pkce-code', password: inputs.password, confirm_password: inputs.confirm_password }
  redirectType = null
  assert((await auth.resetPasswordAction(null, form(pkce))).error)
  assert.deepEqual(calls.map(x=>x[0]), ['exchange', 'signOut'])
  redirectType = 'recovery'
  calls.length = 0
  assert((await auth.resetPasswordAction(null, form(pkce))).success)
  assert.deepEqual(calls.map(x=>x[0]), ['exchange', 'update', 'signOut'])
  console.log('PASS password recovery request, default PKCE and token-hash validation, expired links, password update and sign-out')
})().catch(e=>{ console.error(e); process.exitCode=1 })
