const {chromium} = require('playwright-core')
const {unzipSync,strFromU8} = require('fflate')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const {spawn} = require('node:child_process')

async function run(){
  let server, browser
  try{
    if(!process.argv[2]){
      server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3593'],{windowsHide:true})
      await new Promise((resolve,reject)=>{
        server.stdout.on('data',chunk=>{if(chunk.toString().includes('Ready'))resolve()})
        server.on('exit',()=>reject(Error('server stopped')))
      })
    }
    browser=await chromium.launch({channel:'chrome',headless:true})
    const p=await browser.newPage()
    p.setDefaultTimeout(10000)
    await p.goto(process.argv[2]||'http://127.0.0.1:3593/')
    const form=p.locator('#sample')
    await form.waitFor()
    await form.getByRole('button',{name:'정신병원'}).click()
    await form.getByText(/정신의료기관 6주기/).waitFor()
    await form.getByRole('textbox').fill('문서검증 A&B')
    for(const i of [0,1,2]){
      if(i===1){
        await p.setViewportSize({width:375,height:812})
        await form.getByRole('button',{name:'요양병원'}).click()
      }
      if(i===2)await form.locator('input[type=file]').setInputFiles('public/draft.hwpx')
      await form.locator('select').selectOption(String(i))
      const dl=p.waitForEvent('download')
      await form.getByRole('button',{name:/내려받기/}).click()
      const file=fs.readFileSync(await (await dl).path())
      const xml=strFromU8(unzipSync(file)['Contents/section0.xml'])
      assert(xml.includes('문서검증 A&amp;B'))
      assert(xml.includes(i===0?'정신의료기관 6주기':'요양병원 4주기') || (i===0 && xml.includes('8.1')))
      assert(!xml.includes('{{본문}}'))
      assert(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth))
      console.log('PASS',i,file.length)
    }
    await p.getByRole('link',{name:'문서 비서 열기'}).click()
    await p.waitForURL(/login\?redirectTo=%2Fwriter/i)
    console.log('PASS login redirect')
  }finally{await browser?.close();server?.kill()}
}
run()
