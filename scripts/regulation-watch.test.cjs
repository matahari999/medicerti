const assert = require('node:assert/strict')
const ts = require('typescript')
const lib = {}
new Function(
  'exports',
  ts.transpile(require('fs').readFileSync('lib/regulationChange.ts', 'utf8'), { target: 9, module: 1 }),
)(lib)
const { compareSources, affected, amendment, diffExcerpt } = lib
const rule = {
  key: '의료법 제47조',
  kind: 'all',
  label: '시험 자료',
  text: '시험용 문장의 첫 번째 조건과 두 번째 조건을 대조한다.',
  version: 'old',
  topics: ['감염'],
}
const next = { ...rule, version: 'new', text: rule.text.replace('두 번째', '세 번째') }
const notice = { ...rule, key: 'notice:nursing:1', kind: 'nursing' }
assert.equal(compareSources([], [rule, notice], '').length, 0)
assert.equal(compareSources([rule], [], '').length, 0)
assert.equal(compareSources([rule], [rule], '').length, 0)
assert.equal(compareSources([rule], [next], '')[0].before.text, rule.text)
assert.equal(compareSources([notice], [{ ...notice, key: 'notice:nursing:2' }], '').length, 1)
assert.equal(
  compareSources([notice], [{ ...notice, key: 'notice:psychiatric:2', kind: 'psychiatric' }], '').length,
  0,
)
const matches = affected(next, [{ title: '시험', content: '별도 문구\n감염관리 ' + rule.text }])
assert.equal(matches.length, 1)
assert.equal(matches[0].line, 2)
assert.equal(amendment(next, matches[0].before, rule), '감염관리 ' + next.text)
assert.deepEqual(diffExcerpt(rule.text, next.text), [rule.text, next.text])
assert.equal(affected(rule, [{ title: '소방', content: '시설 점검' }]).length, 0)
console.log(
  'PASS baseline, unchanged, unavailable, revisions, new notices, hospital type, clause replacement',
)
