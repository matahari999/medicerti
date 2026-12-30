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
let kind = 'psychiatric'
let lawCalls = 0
let evidenceCalls = 0
let lawFailure = false
let platformAdmin = false
let referenceCalls = 0
let missingGuide = false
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
        return { data: table === 'hospitals' ? { type: kind } : table === 'profiles' ? { is_platform_admin: platformAdmin } : member ? { role: 'manager' } : null }
      },
    }
  },
}
const presets = {}
new Function('exports', compile(fs.readFileSync('lib/publicGeminiPresets.ts', 'utf8')))(presets)
const chapters = {}
const regulation = {}
const actualReferences = {}
const catalog = {}
const sampleLive = process.argv.includes('--sample-live')
const live = process.argv.includes('--live') || sampleLive
let realLaw
if (live) {
  const actual = {}
  new Function('exports', 'require', compile(fs.readFileSync('lib/writerEvidence.ts', 'utf8')))(actual, require)
  realLaw = actual.law
}
const pageIndex = require('../lib/sourcePages.json')
const modules = {
  '@/lib/writerEvidence': {
    evidence: async () => {
      evidenceCalls++
      return { checked: 'test', entries: [{label:'PRIVATE_EVIDENCE',text:'PRIVATE_BODY'}] }
    },
    law: async (name, articles) => {
      lawCalls++
      if (live) return realLaw(name, articles)
      return { label: name, text: lawFailure ? 'UNVERIFIED' : 'PUBLIC_LAW_FIXTURE', url: 'https://www.law.go.kr/', warning: lawFailure }
    },
  },
  '@/lib/publicRegulationChapters': chapters,
  '@/lib/publicRegulation': regulation,
  '@/lib/standardCatalog': catalog,
  '@/lib/criterionReferences': {
    criterionReferences: async (kind, chapter, criterion, includeRaw, guidelineOnly = false) => {
      referenceCalls++
      if (live) return actualReferences.criterionReferences(kind, chapter, criterion, includeRaw, guidelineOnly)
      if (guidelineOnly) assert.equal(includeRaw, false)
      return { sample: { status: 'matched', sections: ['목적'], ...(includeRaw ? { raw: 'PRIVATE_SAMPLE_RAW', source: 'PRIVATE_SAMPLE_TITLE' } : {}) }, guideline: missingGuide ? null : { title: '공개 지침', pages: '1', text: 'PUBLIC_GUIDE_FIXTURE ' + criterion.no }, suggestions: { documents: ['관련 규정'], forms: [], checklists: [], evidence: [] } }
    },
  },
  '@/lib/publicGeminiPresets': presets,
  '@/lib/supabase/server': { createClient: async () => db },
  '@/lib/sourcePages.json': pageIndex,
}
const load = (path, target) =>
  new Function('exports', 'require', compile(fs.readFileSync(path, 'utf8')))(target, (name) => modules[name] || require(name))
load('lib/publicRegulationChapters.ts', chapters)
load('lib/standardCatalog.ts', catalog)
load('lib/criterionReferences.ts', actualReferences)
load('lib/publicRegulation.ts', regulation)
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
  if (sampleLive) {
    kind = 'nursing'
    member = true
    const row = pageIndex.nursing.find(x => x.no === '7.1')
    const local = await actualReferences.criterionReferences(kind, '7', row, false)
    console.log('SAMPLE_DATA_CHECK', JSON.stringify({ sample: local.sample.status, guideline: !!local.guideline, ...local.diagnostic }))
    assert.equal(local.sample.status, 'matched')
    assert(local.guideline)
    const realFetch = global.fetch
    global.fetch = async (url, init) => {
      const response = await realFetch(url, init)
      if (typeof url === 'string' && url.startsWith('https://generativelanguage.googleapis.com/')) {
        const data = await response.clone().json().catch(() => ({}))
        console.log('GEMINI_HTTP', response.status, 'finishReason=' + (data.candidates?.[0]?.finishReason || '-'), 'status=' + (data.error?.status || '-'))
      }
      return response
    }
    const res = await call({ request: chapters.publicCriterionRequest, chapter: '7', criterion: '7.1' })
    console.log('SAMPLE_ROUTE_HTTP', res.status)
    assert.equal(res.status, 200)
    const out = await res.json()
    assert.equal(out.docs[0].criterion, '7.1')
    assert.equal(out.sampleStatus, 'matched')
    assert(out.guidelineMatched)
    console.log('PASS production sample 7.1, guideline and live Gemini')
    return
  }
  assert.equal((await call()).status, 403)
  member = true
  assert.equal((await call({ numbers: ['12.1'] })).status, 400)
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
  const chapterCall = (chapter, overrides = {}) => call({ request: chapters.publicRegulationRequest, chapter, ...overrides })
  const criterionCall = (chapter, criterion, overrides = {}) => chapterCall(chapter, { request: chapters.publicCriterionRequest, criterion, ...overrides })
  if (!live) {
    const before = evidenceCalls
    const lawsBefore = lawCalls
    assert.equal((await chapterCall('12')).status, 400)
    assert.equal((await chapterCall('1', { request: 'PRIVATE_REQUEST' })).status, 400)
    assert.equal((await chapterCall('1', { notes: 'PRIVATE_NOTES' })).status, 400)
    assert.equal((await chapterCall('1', { previous: 'PRIVATE_DRAFT' })).status, 400)
    assert.equal((await chapterCall('1', { preview: true })).status, 400)
    assert.equal((await chapterCall('1', { numbers: ['1.1'] })).status, 400)
    assert.equal(evidenceCalls, before)
    assert.equal(lawCalls, lawsBefore)
    member = false
    assert.equal((await chapterCall('1')).status, 403)
    member = true
    const responseTo = (items) => Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ items }) }] } }] })
    global.fetch = async (url, init) => {
      assert.match(url, /gemini-3.5-flash-lite:generateContent$/)
      assert(!init.body.includes('PRIVATE_'))
      assert(!init.body.includes('00000000-0000-4000-8000-000000000001'))
      assert(!init.body.includes('UNVERIFIED'))
      assert(!init.body.includes('PUBLIC_GUIDE_FIXTURE'))
      const input = JSON.parse(JSON.parse(init.body).contents[0].parts[0].text)
      assert(input.laws.length > 0)
      if (lawFailure) assert(input.laws.every(x => x.label.includes('현행 재확인 필요')))
      assert.deepEqual(input.references.map(x => x.no), pageIndex[kind].filter(x => x.no.split('.')[0] === input.chapter.no).map(x => x.no))
      return responseTo(input.references.map((x) => ({ no: x.no, actions: ['approval', 'records'] })))
    }
    let count = 0
    for (kind of ['nursing', 'psychiatric']) {
      const all = chapters.publicChapters(kind)
      assert.equal(all.length, kind === 'nursing' ? 12 : 11)
      assert.equal(all.reduce((n, x) => n + x.rows.length, 0), kind === 'nursing' ? 60 : 44)
      for (const item of all) {
        const res = await chapterCall(item.no)
        assert.equal(res.status, 200)
        const output = await res.json()
        assert.equal(output.docs[0].chapter, item.no)
        for (const ref of item.rows) {
          assert(output.docs[0].body.includes(ref.no + ' ' + ref.title))
          assert(output.docs[0].body.includes('PUBLIC_GUIDE_FIXTURE ' + ref.no))
        }
        assert.equal(output.missingGuidelines, 0)
        assert(!output.docs[0].body.includes('PRIVATE_'))
        assert.equal(output.lawWarnings, 0)
        count++
      }
    }
    missingGuide = true
    const noGuide = await (await chapterCall('1')).json()
    assert.equal(noGuide.missingGuidelines, chapters.publicChapters(kind).find(x => x.no === '1').rows.length)
    assert(noGuide.docs[0].body.includes('보관 지침 발췌 미확인'))
    missingGuide = false
    lawFailure = true
    const res = await chapterCall('1')
    assert.equal(res.status, 200)
    const missing = await res.json()
    assert(missing.lawWarnings > 0)
    assert(missing.docs[0].body.includes('조회 실패'))
    assert(!missing.docs[0].body.includes('UNVERIFIED'))
    lawFailure = false
    assert.equal(evidenceCalls, before)
    global.fetch = async () => responseTo([{no:'1.1',actions:['PRIVATE_INSTRUCTION','records']}])
    assert.equal((await chapterCall('1')).status, 502)
    global.fetch = async () => Response.json({}, { status: 429 })
    assert.equal((await chapterCall('1')).status, 429)
    console.log('PASS all', count, 'chapter drafts; public-only payload, legal lookup failure, malformed output, quota')
    kind = 'nursing'
    const item = pageIndex.nursing.find(x => x.no === '7.1')
    const record = { id: '1', source_id: 'owner-sample', source_title: '등록 샘플', reg_code: '7.1', reg_title: '감염예방 및 관리체계', page_from: 1, page_to: 2, content: '제1조 목적 PRIVATE_SAMPLE_RAW' }
    assert.equal(actualReferences.matchSampleRows([record], item, '감염예방·관리체계').length, 1)
    assert.equal(actualReferences.matchSampleRows([{ ...record, reg_code: '7.2' }], item, '감염예방·관리체계').length, 0)
    assert.equal(actualReferences.matchSampleRows([{ ...record, reg_title: '직원 인사정보' }], item, '감염예방·관리체계').length, 0)
    assert.equal(actualReferences.matchSampleRows([record, { ...record, source_id: 'other' }], item, '감염예방·관리체계').length, 0)
    assert(actualReferences.guidelineExtract([{ ...record, reg_code: null, content: '7.1 감염예방 및 관리체계를 운영한다. 공개 지침' }], item, '감염예방·관리체계'))
    assert.equal(actualReferences.guidelineExtract([{ ...record, reg_code: null, content: '17.1 감염예방 및 관리체계를 운영한다.' }], item, '감염예방·관리체계'), null)
    global.fetch = async (url, init) => {
      assert(!init.body.includes('PRIVATE_'))
      assert(!init.body.includes('PUBLIC_GUIDE_FIXTURE'))
      const input = JSON.parse(JSON.parse(init.body).contents[0].parts[0].text)
      assert.deepEqual(input.references.map(x => x.no), ['7.1'])
      return responseTo([{ no: '7.1', actions: ['approval', 'records'] }])
    }
    const beforeRefs = referenceCalls
    assert.equal((await criterionCall('7', '8.1')).status, 400)
    assert.equal((await criterionCall('7', '7.1', { notes: 'PRIVATE_NOTES' })).status, 400)
    assert.equal(referenceCalls, beforeRefs)
    const normal = await criterionCall('7', '7.1')
    assert.equal(normal.status, 200)
    const normalOutput = await normal.json()
    assert.equal(normalOutput.docs[0].criterion, '7.1')
    assert(normalOutput.docs[0].body.includes('PUBLIC_GUIDE_FIXTURE'))
    assert(!normalOutput.docs[0].body.includes('PRIVATE_SAMPLE'))
    platformAdmin = true
    const admin = await criterionCall('7', '7.1')
    assert.equal(admin.status, 200)
    assert((await admin.json()).docs[0].body.includes('PRIVATE_SAMPLE_RAW'))
    console.log('PASS criterion exact match, private sample excluded from Gemini and restricted to platform admin')
  } else {
    kind = 'nursing'
    const result = await chapterCall('8')
    assert.equal(result.status, 200)
    const output = await result.json()
    assert.equal(output.docs[0].chapter, '8')
    for (const ref of chapters.publicChapters(kind).find(x => x.no === '8').rows)
      assert(output.docs[0].body.includes(ref.no + ' ' + ref.title))
    console.log('PASS live public regulation chapter 8; public law warnings=' + output.lawWarnings)
    const criterion = await criterionCall('7', '7.1')
    assert.equal(criterion.status, 200)
    const one = await criterion.json()
    assert.equal(one.docs[0].criterion, '7.1')
    console.log('LIVE criterion sample status=' + one.sampleStatus + '; guideline matched=' + one.guidelineMatched + '; law warnings=' + one.lawWarnings)
    assert.equal(one.sampleStatus, 'matched')
    assert(one.guidelineMatched)
    console.log('PASS live 7.1 sample and guideline, public-only Gemini')
  }
})().catch((error) => { console.error(error); process.exitCode = 1 })
