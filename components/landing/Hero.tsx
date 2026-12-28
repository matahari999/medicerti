'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, Download, FileText } from 'lucide-react'
import { renderHwpx } from '@/lib/hancom'
import { draftMinutes } from '@/lib/documentRequest'
import { standardDraft } from '@/lib/standardDraft'
import pages from '@/lib/sourcePages.json'

const titles = ['운영위원회 회의록', '감염관리 규정집', '감염관리 점검표']

export function Hero() {
  const [psy, setPsy] = useState(false)
  const [name, setName] = useState('')
  const [choice, setChoice] = useState(0)
  const [custom, setCustom] = useState<File>()
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const cycle = psy ? '정신의료기관 6주기' : '요양병원 4주기 Ver. 4.1'
  const refs = pages[psy ? 'psychiatric' : 'nursing'].filter((x) =>
    choice ? x.no.startsWith('7.') : x.no === '8.1',
  )
  const title = titles[choice]
  async function save() {
    setBusy(true)
    setNotice('')
    try {
      if (custom && custom.size > 3_000_000) throw Error('양식은 3MB 이하로 선택하세요.')
      const source = custom || (await fetch(choice ? '/draft.hwpx' : '/minutes.hwpx'))
      const hospital = name.trim() || '[병원명 입력]'
      const file = renderHwpx(new Uint8Array(await source.arrayBuffer()), {
        병원명: hospital,
        제목: title,
        기준: cycle,
        근거: refs.map((x) => x.no + ' (기준서 ' + x.standard + '쪽 · 지침서 ' + x.guide + '쪽)').join(', '),
        본문: choice
          ? standardDraft(title, refs, '')[0].body
          : draftMinutes(hospital, title, {}).split('\n\n').slice(3).join('\n\n').replace(/^## /gm, ''),
      })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([new Uint8Array(file)]))
      link.download = title + '.hwpx'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
      setNotice('한글에서 파일을 열고 확인이 필요한 항목을 작성하세요.')
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '양식을 확인하세요.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="relative overflow-hidden bg-[#081b32] text-white">
      <div className="absolute inset-0 bg-grid opacity-30 pointer-events-none" />
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-32 lg:grid-cols-2 lg:gap-20 lg:px-10 lg:py-40">
        <div className="space-y-7 break-keep">
          <p className="text-sm font-semibold tracking-wide text-teal-300">
            요양병원 4주기 · 정신의료기관 6주기
          </p>
          <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:leading-[1.28]">
            인증 준비 문서,
            <br />
            <span className="text-teal-300">우리 병원 한글 양식</span>으로
          </h1>
          <p className="max-w-md text-lg leading-8 text-slate-300">
            회의록과 규정집을 만들고, 관련 기준서와 지침서의 페이지까지 확인하세요. 한글에서 바로 편집할 수
            있습니다.
          </p>
          <div className="flex flex-wrap items-center gap-5">
            <Link
              href="/writer"
              className="flex items-center gap-3 rounded-xl bg-teal-300 px-6 py-4 font-bold text-slate-950 hover:bg-teal-200"
            >
              문서 비서 열기 <ArrowRight size={18} />
            </Link>
            <a href="#check" className="text-sm underline underline-offset-4">
              증빙 준비 상태 점검
            </a>
          </div>
          <p className="text-sm text-slate-400">
            로그인 후 AI 작성과 수정 요청을 사용할 수 있습니다. AI 연결이 필요합니다.
          </p>
        </div>
        <fieldset
          id="sample"
          disabled={busy}
          className="min-w-0 scroll-mt-24 space-y-5 rounded-3xl bg-white p-6 text-slate-900 shadow-2xl sm:p-8"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">한글 문서 체험</h2>
            <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
              가입 없이 사용
            </span>
          </div>
          <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
            {['요양병원', '정신병원'].map((v, i) => (
              <button
                key={v}
                aria-pressed={psy === !!i}
                onClick={() => {
                  setPsy(!!i)
                  setNotice('')
                }}
                className={
                  'rounded-lg py-2 font-semibold ' +
                  (psy === !!i ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-500')
                }
              >
                {v}
              </button>
            ))}
          </div>
          <label className="block text-sm font-medium">
            병원명 (선택)
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="한글 문서에 표시할 병원명"
              maxLength={70}
              className="mt-2 w-full rounded-xl border bg-white p-3 text-base"
            />
          </label>
          <label className="block text-sm font-medium">
            만들 문서
            <select
              className="mt-2 w-full rounded-xl border bg-white p-3 text-base"
              value={choice}
              onChange={(e) => {
                setChoice(+e.target.value)
                setNotice('')
              }}
            >
              {titles.map((x, i) => (
                <option key={x} value={i}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-2 text-sm text-teal-800">
            <FileText size={17} />
            {cycle} · 관련 기준 {refs.length}개
          </div>
          <details className="space-y-2 text-sm">
            <summary className="cursor-pointer font-semibold">우리 병원 HWPX 양식 적용</summary>
            <p>
              빈 양식에 {'{{제목}}'}, {'{{병원명}}'}을 넣고 {'{{본문}}'}은 한 문단에 한 번만 넣으세요. 다른
              내용은 그대로 남습니다.
            </p>
            <input
              aria-label="체험 양식"
              className="w-full"
              type="file"
              accept=".hwpx"
              onChange={(e) => {
                setCustom(e.target.files?.[0])
                setNotice('')
              }}
            />
          </details>
          <button
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-800 py-4 font-semibold text-white hover:bg-teal-700"
            onClick={save}
          >
            <Download size={18} />
            {busy ? '문서 만드는 중…' : 'HWPX 초안 내려받기'}
          </button>
          <p role="status" className="text-sm text-slate-600">
            {notice || '체험은 AI 없이 작동합니다. 병원명과 양식은 이 브라우저에서만 처리합니다.'}
          </p>
        </fieldset>
      </div>
    </section>
  )
}
