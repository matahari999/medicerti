const fs = require('node:fs')
const ts = require('typescript')
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const { unzipSync, zipSync, strFromU8, strToU8 } = require('fflate')
const data = require('../lib/sourcePages.json')
for (const [kind, count] of [
  ['nursing', 60],
  ['psychiatric', 44],
]) {
  assert.equal(new Set(data[kind].map((x) => x.no)).size, count)
  assert(data[kind].every((x) => x.standard && x.guide && x.title))
}
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const page = await browser.newPage()
    await page.addScriptTag({ path: 'node_modules/fflate/umd/index.js' })
    const code = ts.transpileModule(fs.readFileSync('lib/hancom.ts', 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText
    await page.addScriptTag({ content: 'window.exports={};window.require=()=>fflate;' + code })
    const render = (bytes) =>
      page.evaluate(
        (arr) => {
          const file = window.exports.renderHwpx(new Uint8Array(arr), {
            병원명: 'A & B <검토>',
            제목: '감염관리 규정',
            본문: '첫 문단\n둘째 문단\n마지막',
            담당부서: '검토부',
          })
          return { arr: [...file], text: window.exports.readHwpx(file) }
        },
        [...bytes],
      )
    const raw = fs.readFileSync('public/draft.hwpx')
    const result = await render(raw)
    assert.match(result.text, /A & B <검토>/)
    assert.match(result.text, /첫 문단\n둘째 문단\n마지막/)
    assert.match(result.text, /확인 필요/)
    assert(!result.text.includes('{{'))
    const bytes = Buffer.from(result.arr)
    assert.equal(bytes.readUInt16LE(8), 0)
    assert.equal(bytes.toString('ascii', 30, 38), 'mimetype')
    if (process.argv[2]) fs.writeFileSync(process.argv[2], bytes)
    const entries = unzipSync(raw)
    const key = 'Contents/section0.xml'
    const xml = strFromU8(entries[key])
    entries[key] = strToU8(xml.replace('{{병원명}}', '{{병</hp:t><hp:t>원명}}'))
    assert.match((await render(zipSync(entries))).text, /A & B <검토>/)
    entries[key] = strToU8(xml.replace('{{본문}}', ''))
    await assert.rejects(render(zipSync(entries)), /본문/)
    console.log('PASS: 104 references, HWPX table, special characters, paragraphs, split and missing tokens')
  } finally {
    await browser.close()
  }
})()
