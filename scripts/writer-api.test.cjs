const fs = require('node:fs')
const ts = require('typescript')
const assert = require('node:assert/strict')
const source = fs.readFileSync('app/api/writer/route.ts', 'utf8')
const compile = (code) =>
  ts.transpileModule(code, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  }).outputText
const moduleExports = {}
let member = false
const db = {
  auth: { getUser: async () => ({ data: { user: { id: 'test' } } }) },
  from(table) {
    return {
      select() {
        return this
      },
      eq() {
        return this
      },
      in() {
        return this
      },
      async maybeSingle() {
        return { data: table === 'hospitals' ? { type: 'psychiatric' } : member ? { role: 'manager' } : null }
      },
    }
  },
}
const presets = {}
new Function('exports', compile(fs.readFileSync('lib/publicGeminiPresets.ts', 'utf8')))(presets)
const modules = {
  '@/lib/writerEvidence': { evidence: async () => ({ checked: 'test', entries: [{label:'PRIVATE_EVIDENCE',text:'PRIVATE_BODY'}] }) },
  '@/lib/publicGeminiPresets': presets,
  '@/lib/supabase/server': { createClient: async () => db },
  '@/lib/sourcePages.json': require('../lib/sourcePages.json'),
}
new Function('exports', 'require', compile(source))(moduleExports, (name) => modules[name] || require(name))
const call = (overrides = {}) =>
  moduleExports.POST({
    json: async () => ({
      hospitalId: '00000000-0000-4000-8000-000000000001',
      request: '운영위원회 회의록 만들어줘',
      notes: '',
      previous: '',
      numbers: [],
      ...overrides,
    }),
  })
;(async () => {
  assert.equal((await call()).status, 403)
  member = true
  assert.equal((await call({ numbers: ['12.1'] })).status, 400)
  const live = process.argv.includes('--live')
  if (!live) {
    let calls = 0
    global.fetch = async () => { calls++; throw Error('unexpected request') }
    assert.equal((await call({ request: 'PRIVATE_REQUEST' })).status, 400)
    assert.equal((await call({ notes: 'PRIVATE_NOTES' })).status, 400)
    assert.equal((await call({ previous: 'PRIVATE_DRAFT' })).status, 400)
    assert.equal((await (await call({ preview: true })).json()).checked, 'test')
    assert.equal(calls, 0)
    delete process.env.GEMINI_API_KEY
    assert.equal((await call()).status, 503)
    process.env.GEMINI_API_KEY = 'test'
    global.fetch = async () => Response.json({ candidates: [{ finishReason: 'MAX_TOKENS' }] })
    assert.equal((await call()).status, 502)
    global.fetch = async () => Response.json({}, { status: 429 })
    assert.equal((await call()).status, 429)
    global.fetch = async () => Response.json({}, { status: 403 })
    assert.equal((await call()).status, 503)
    global.fetch = async (url, init) => {
      assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent')
      assert.equal(init.headers['x-goog-api-key'], 'test')
      const payload = JSON.parse(init.body)
      assert.deepEqual(JSON.parse(payload.contents[0].parts[0].text), { title: '운영위원회 회의록', references: [] })
      assert(!init.body.includes('PRIVATE_'))
      assert(!init.body.includes('00000000-0000-4000-8000-000000000001'))
      assert(!init.body.includes('psychiatric'))
      return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [
        { thought: true, text: 'ignored' },
        { text: JSON.stringify({ body: '[직접 입력]' }) },
      ] } }] })
    }
  }
  const response = await call()
  assert.equal(response.status, 200)
  const { docs } = await response.json()
  assert.match(docs[0].title, /회의/)
  console.log('PASS', live ? 'live Gemini, simulated membership' : 'mock Gemini, data isolation and membership')
})().catch((error) => { console.error(error); process.exitCode = 1 })
