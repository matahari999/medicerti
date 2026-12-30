const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const code = fs.readFileSync('lib/regulationVisuals.ts', 'utf8')
const compile = (text, fileName = 'test.ts') => ts.transpileModule(text, { fileName, reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } })
const testExports = {}
new Function('exports', compile(code).outputText)(testExports)
const { makeVisual, suggestVisual, chartValues, visualText, withVisualAppendix, remotionEntry } = testExports
assert.equal(suggestVisual('환자안전 지표관리'), 'bar')
assert.equal(suggestVisual('화재 대피 훈련'), 'motion')
assert.equal(suggestVisual('규정 관리'), 'flow')
const chart = makeVisual('bar', '손위생 지표', '7.1', 'id')
assert.equal(chartValues(chart), null)
assert.match(visualText(chart), /그래프 미완성/)
chart.unit = '%'
chart.rows = [{ label: '1월', value: '0' }, { label: '2월', value: '95.7' }]
assert.deepEqual(chartValues(chart), [0, 95.7])
assert.match(visualText(chart), /1월: 0 %/)
for (const invalid of ['', '-1', '101', '1e3', 'NaN']) {
  chart.rows[0].value = invalid
  assert.equal(chartValues(chart), null)
}
chart.rows[0].value = '0'
const flow = makeVisual('flow', '문서 관리', '1.1', 'flow')
assert.match(visualText(flow), /승인된 규정 및 적용 대상 확인/)
assert.match(withVisualAppendix('본문', [chart, flow]), /본문\n\n\[부록\]/)
assert.equal(withVisualAppendix('본문'), '본문')
assert.match(remotionEntry, /registerRoot\(Root\)/)
assert.match(remotionEntry, /useCurrentFrame/)
for (const [name, source] of [
  ['index.tsx', remotionEntry],
  ...['lib/regulationVisualCanvas.ts', 'app/(app)/writer/RegulationVisuals.tsx', 'app/(app)/writer/Writer.tsx'].map((name) => [name, fs.readFileSync(name, 'utf8')]),
]) {
  assert.deepEqual(compile(source, name).diagnostics, [], name)
}
console.log('Visual recommendations, missing/invalid/zero values, appendices and TS/TSX syntax passed')
