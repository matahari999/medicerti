const assert = require('node:assert/strict')
const ts = require('typescript')
const lib = {}
const code = require('node:fs').readFileSync('lib/writerEvidence.ts', 'utf8')
new Function(
  'exports',
  'require',
  ts.transpile(code, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }),
)(lib, require)
const sample = {
  source_kind: 'uploaded_pdf',
  source_title: '제7장 감염관리_250810',
  reg_title: '의료기구 감염관리',
  reg_code: '7.2',
  content: '담당자 개인정보 010-0000-0000\n세척 후 소독 기록',
}
const cases = [sample, { ...sample, source_title: '타 기관 미승인 자료' }]
const matched = lib.rank(cases, '감염관리', [], 'nursing')
assert.equal(matched.length, 1)
assert.match(matched[0].text, /소독/)
assert.doesNotMatch(JSON.stringify(matched), /010|개인정보/)
assert.equal(lib.rank(cases, '감염관리', [], 'psychiatric').length, 0)
assert.equal(lib.rank(cases, '화재', [], 'nursing').length, 0)
;(async () => {
  global.fetch = async () =>
    new Response('<input name="lsiSeq" value="123"><input name="efYd" value="20990101">')
  assert.equal((await lib.law('의료법', ['47'])).warning, true)
  global.fetch = async (url) =>
    new Response(
      url.includes('lsInfoR')
        ? '의료법 [시행 2024. 1. 1.] 제47조(테스트) 내용 제48조(다음) 제외'
        : '<input name="lsiSeq" value="123"><input name="efYd" value="20240101">',
    )
  assert.equal((await lib.law('의료법', ['47'])).text.trim(), '제47조(테스트) 내용')
  assert.equal((await lib.law('의료법', ['22'])).warning, true)
  console.log('PASS evidence scope, redaction, effective dates, missing clauses')
})()
