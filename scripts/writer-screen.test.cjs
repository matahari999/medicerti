const { build } = require('esbuild')
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { unzipSync } = require('fflate')
;(async () => {
  const result = await build({
    stdin: {
      contents: `import {createRoot} from 'react-dom/client'
    import Writer from './app/(app)/writer/Writer'
    createRoot(document.getElementById('root')).render(<Writer userId="test" hospitals={[{name:"요양병원",psy:false,id:"a",role:"admin"},{name:"정신병원",psy:true,id:"b",role:"admin"}]}/>)`,
      loader: 'tsx',
      resolveDir: process.cwd(),
    },
    plugins: [
      {
        name: 'test-services',
        setup(b) {
          b.onResolve({ filter: /^(next\/link|@\/lib\/supabase\/client)$/ }, (args) => ({
            path: args.path,
            namespace: 'test',
          }))
          b.onLoad({ filter: /.*/, namespace: 'test' }, (args) => ({
            contents:
              args.path === 'next/link'
                ? 'export default "a"'
                : 'export function createClient(){return {rpc:async()=>({data:[]}),from(){return {select(){return this},eq(){return this},gte(){return this},lt(){return this},order:async()=>({data:[]})}}}}',
          }))
        },
      },
    ],
    bundle: true,
    write: false,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  const b = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const p = await b.newPage()
    p.setDefaultTimeout(5000)
    p.on('pageerror', (e) => console.error(e.message))
    await p.route('**/*', (r) => {
      const path = new URL(r.request().url()).pathname
      if (['/minutes.hwpx', '/draft.hwpx'].includes(path))
        return r.fulfill({ body: fs.readFileSync('public' + path) })
      if (path === '/api/writer' && process.argv[3])
        return r.fulfill({ json: { docs: JSON.parse(fs.readFileSync(process.argv[3], 'utf8')) } })
      if (path === '/') return r.fulfill({ contentType: 'text/html', body: '<div id="root"></div>' })
      return r.abort()
    })
    await p.goto('http://localhost/')
    await p.addScriptTag({ content: result.outputFiles[0].text })
    const click = (text) => p.getByRole('button', { name: text, exact: true }).click()
    const save = async (label, name) => {
      const waiting = p.waitForEvent('download')
      await click(label)
      const data = fs.readFileSync(await (await waiting).path())
      if (process.argv[2]) fs.writeFileSync(process.argv[2] + '/' + name, data)
      return unzipSync(data)
    }
    if (process.argv[3]) {
      await p.getByLabel('규정·점검표 양식', { exact: true }).setInputFiles(process.argv[4])
      await p.getByText(/양식을 적용했습니다/).waitFor()
      await p.locator('textarea').first().fill('감염관리 규정집과 운영위원회 회의록 만들어줘')
      await p.locator('input[type=checkbox]').last().check()
      await click('AI 초안 작성')
      const both = await save('전체 ZIP 저장', 'claude.zip')
      assert.equal(Object.keys(both).length, 2)
      for (const [name, file] of Object.entries(both)) {
        const xml = new TextDecoder().decode(unzipSync(file)['Contents/section0.xml'])
        assert(!xml.includes('{{본문}}'))
        if (name.includes('회의록')) assert(xml.includes('참석자 서명') && xml.includes('8.1 (기준서'))
        else assert(xml.includes('규 정 번 호') && xml.includes('7.1 (기준서'))
      }
      console.log('PASS: recorded Claude documents, separate templates')
      return
    }
    await click('운영위원회 회의록')
    await click('AI 없이 초안 만들기')
    const m = await save('한글 HWPX 저장', 'minutes.hwpx')
    assert(m['Contents/section0.xml'])
    for (const [id, count] of [
      ['a', 7],
      ['b', 4],
    ]) {
      if (id === 'b') await p.locator('header select').selectOption('b')
      await click('감염관리 규정집과 점검표')
      await click('AI 없이 초안 만들기')
      const body = await p.getByLabel('본문', { exact: true }).inputValue()
      assert.equal(body.match(/근거 확인/g).length, count)
      const zip = await save('전체 ZIP 저장', id + '.zip')
      assert.equal(Object.keys(zip).length, 2)
      for (const file of Object.values(zip)) assert(unzipSync(file)['Contents/section0.xml'])
    }
    console.log('PASS: minutes, nursing 7, psychiatric 4, batch ZIP')
  } finally {
    await b.close()
  }
})()
