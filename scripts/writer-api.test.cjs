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
const constants = {}
new Function('exports', compile(fs.readFileSync('lib/constants.ts', 'utf8')))(constants)
const claude = {}
new Function('exports', 'require', compile(fs.readFileSync('lib/claude.ts', 'utf8')))(claude, () => constants)
const modules = {
  '@/lib/writerEvidence': { evidence: async () => ({ checked: 'test', entries: [] }) },
  '@/lib/claude': claude,
  '@/lib/supabase/server': { createClient: async () => db },
  '@/lib/constants': constants,
  '@/lib/standardCatalog': { getCatalog: () => ({ chapters: [] }) },
  '@/lib/sourcePages.json': require('../lib/sourcePages.json'),
}
new Function('exports', 'require', compile(source))(moduleExports, (name) => modules[name] || require(name))
const call = (numbers = [], preview = false) =>
  moduleExports.POST({
    json: async () => ({
      hospitalId: '00000000-0000-4000-8000-000000000001',
      request: '운영위원회 회의록 빈 서식 한 개만 만들어줘. 300자 이하.',
      notes: '',
      previous: '',
      numbers,
      preview,
    }),
  })
;(async () => {
  assert.equal((await call()).status, 403)
  member = true
  assert.equal((await call(['12.1'])).status, 400)
  const live = process.argv.includes('--live')
  if (!live) {
    assert.equal((await (await call([], true)).json()).checked, 'test')
    process.env.ANTHROPIC_API_KEY = 'test'
    global.fetch = async () => Response.json({ stop_reason: 'max_tokens' })
    assert.equal((await call()).status, 502)
    global.fetch = async () =>
      Response.json({ error: { message: 'Your credit balance is too low' } }, { status: 400 })
    assert.equal((await call()).status, 402)
    global.fetch = async (url, init) => {
      assert.equal(url, 'https://api.anthropic.com/v1/messages')
      assert.equal(init.headers['x-api-key'], 'test')
      assert.equal(JSON.parse(JSON.parse(init.body).messages[0].content).basis.checked, 'test')
      assert.equal(JSON.parse(init.body).tool_choice.name, 'submit_documents')
      return Response.json({
        stop_reason: 'tool_use',
        content: [
          {
            type: 'tool_use',
            name: 'submit_documents',
            input: { docs: [{ title: '회의록', body: '[확인 필요]' }] },
          },
        ],
      })
    }
  } else {
    const send = global.fetch
    global.fetch = async (...args) => {
      try {
        const r = await send(...args)
        console.log('provider HTTP', r.status)
        return r
      } catch (e) {
        console.log(e.cause?.code)
        throw e
      }
    }
  }
  const response = await call()
  assert.equal(response.status, 200)
  const { docs } = await response.json()
  assert.match(docs[0].title, /회의/)
  console.log(
    'PASS',
    live ? 'live model, simulated membership' : 'simulated model and membership',
    docs[0].body.length,
  )
})()
