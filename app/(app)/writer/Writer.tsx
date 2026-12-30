'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { zipSync, strToU8 } from 'fflate'
import { readHwpx, renderHwpx } from '@/lib/hancom'
import pages from '@/lib/sourcePages.json'
import { minuteFields, minutesBody, parseRequest } from '@/lib/documentRequest'
import { standardDraft } from '@/lib/standardDraft'
import { publicGeminiPresets, publicGeminiTitle } from '@/lib/publicGeminiPresets'
import { publicChapters, publicRegulationRequest, publicCriterionRequest } from '@/lib/publicRegulationChapters'
import Dictate from './Dictate'
import Review from './Review'
import Changes from './Changes'
import RegulationVisuals from './RegulationVisuals'
import { withVisualAppendix, remotionEntry, remotionReadme, type RegulationVisual } from '@/lib/regulationVisuals'
import { visualPng } from '@/lib/regulationVisualCanvas'

type Hospital = { id: string; name: string; psy: boolean; role: string }
type Doc = { title: string; body: string; chapter?: string; criterion?: string; visuals?: RegulationVisual[] }
const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900'
const btn =
  'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:border-teal-600 disabled:opacity-50'
const primary = 'rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50'
const labels = [
  '문서번호',
  '담당부서',
  '검토자',
  '승인자',
  '제정일',
  '개정일',
  '시행일',
  '검토주기',
  '검토예정일',
]
const fileName = (s: string) => s.replace(/[^가-힣a-zA-Z0-9 _.-]/g, '_').slice(0, 90)
const download = (name: string, data: Uint8Array) => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([new Uint8Array(data)]))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export default function Writer({ hospitals, userId }: { hospitals: Hospital[]; userId: string }) {
  const [id, select] = useState(hospitals[0]?.id)
  useEffect(() => {
    const target = new URLSearchParams(location.search).get('hospital')
    if (target && hospitals.some((x) => x.id === target)) select(target)
  }, [hospitals])
  const h = hospitals.find((x) => x.id === id)
  return (
    <main className="mx-auto max-w-6xl space-y-5 pb-14 text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-teal-700">AccrediQ · 한글 문서</p>
          <h1 className="text-2xl font-bold">인증 문서 비서</h1>
        </div>
        {h && (
          <label>
            소속 병원{' '}
            <select className={btn} value={id} onChange={(e) => select(e.target.value)}>
              {hospitals.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <Link className={btn} href="/hospitals/new">
          병원 등록
        </Link>
      </header>
      {h ? (
        <Desk key={h.id} h={h} userId={userId} />
      ) : (
        <p>등록된 요양병원 또는 정신병원이 필요합니다. 소속 정보를 확인해 주세요.</p>
      )}
    </main>
  )
}

function Desk({ h, userId }: { h: Hospital; userId: string }) {
  const kind = h.psy ? 'psychiatric' : 'nursing'
  const cycle = h.psy ? '정신의료기관 6주기' : '요양병원 4주기 Ver. 4.1'
  const storage = 'writer-v1:' + userId + ':' + h.id
  const [minutesTemplate, setMinutesTemplate] = useState('')
  const [template, setTemplate] = useState('')
  const [fields, setFields] = useState<Record<string, string>>({})
  const [prompt, ask] = useState('')
  const [meeting, setMeeting] = useState<Record<string, string>>({})
  const [notes, note] = useState('')
  const [old, compare] = useState('')
  const [docs, setDocs] = useState<Doc[]>([])
  const [index, choose] = useState(0)
  const [numbers, setNumbers] = useState<string[]>([])
  const [sources, bind] = useState<string[]>([])
  const [busy, wait] = useState(false)
  const [message, tell] = useState('')
  const [consent, allow] = useState(false)
  const [chapter, setChapter] = useState('1')
  const [criterion, setCriterion] = useState('')
  const [chapterProgress, setChapterProgress] = useState('')
  const [basis, showBasis] = useState<{
    checked: string
    entries: { label: string; url?: string; text: string; warning?: boolean }[]
  } | null>(null)
  const publicInputsEmpty = !notes.trim() && !old && !Object.values(meeting).some(Boolean)
  const publicReady = !!publicGeminiTitle(prompt.trim()) && publicInputsEmpty
  const chapters = publicChapters(kind)
  const completedChapters = docs.filter((doc) => doc.chapter && !doc.criterion).length
  const allCriteria = chapters.flatMap((item) => item.rows.map((row) => ({ chapter: item.no, ...row })))
  const currentCriteria = allCriteria.filter((item) => item.chapter === chapter)
  const currentCriterion = currentCriteria.find((item) => item.no === criterion) ?? currentCriteria[0]
  const completedCriteria = docs.filter((doc) => doc.criterion).length
  const selected = docs[index]
  const refs = pages[kind].filter((row) => sources.includes(row.no))
  const cite = (title: string, chapterNo?: string, criterionNo?: string) =>
    (criterionNo ? pages[kind].filter((row) => row.no === criterionNo) : chapterNo ? pages[kind].filter((row) => row.no.split('.')[0] === chapterNo) : refs)
      .filter((x) => {
        if (chapterNo) return true
        if (refs.some((r) => r.no === '8.1') && refs.some((r) => r.no.startsWith('7.'))) {
          if (/운영위원회/.test(title)) return x.no === '8.1'
          if (/감염/.test(title)) return x.no.startsWith('7.')
        }
        return true
      })
      .map((x) => x.no + ' (기준서 PDF ' + x.standard + '쪽, 지침서 PDF ' + x.guide + '쪽)')
      .join(', ')
  const citation = cite(selected?.title || '', selected?.chapter, selected?.criterion)
  const fieldMap = { ...fields, 병원명: h.name, 기준: cycle, 근거: citation || '[확인 필요]' }
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storage) || '{}')
      setMinutesTemplate(saved.minutesTemplate || '')
      setTemplate(saved.template || '')
      setFields(saved.fields || {})
    } catch {
      tell('저장된 양식을 읽지 못했습니다. 다시 등록하세요.')
    }
  }, [storage])
  const run = async (fn: () => Promise<void>) => {
    tell('')
    wait(true)
    try {
      await fn()
    } catch (e) {
      tell(e instanceof Error ? e.message : '처리할 수 없습니다.')
    } finally {
      wait(false)
    }
  }
  function request(value: string) {
    showBasis(null)
    ask(value)
    const q = value.replace(/\s/g, '')
    setNumbers(
      pages[kind]
        .filter(
          (x) =>
            (/감염/.test(q) && x.no.startsWith('7.')) ||
            (/운영위원회/.test(q) && x.no === '8.1') ||
            (/소방|화재|대피|피난/.test(q) && x.title.includes('화재')) ||
            (/의무기록/.test(q) && x.no.startsWith('11.')) ||
            (/낙상/.test(q) && x.title.includes('낙상')) ||
            (h.psy && /격리|강박/.test(q) && ['3.7', '3.8'].includes(x.no)),
        )
        .map((x) => x.no),
    )
  }
  function open(items: Doc[], generated = false) {
    const audit =
      basis && !generated
        ? [
            '자료 조회 기록 · ' + basis.checked + ' (적용 여부 별도 검토)',
            ...new Set(basis.entries.map((x) => (x.warning ? '[확인 필요] ' : '') + x.label)),
          ].join('\n')
        : ''
    setDocs(
      items.map((d) =>
        audit && /규정|지침|사례집|검토표/.test(d.title) ? { ...d, body: d.body + '\n\n' + audit } : d,
      ),
    )
    choose(0)
    bind(numbers)
  }
  function edit(doc: Doc) {
    setDocs(docs.map((x, i) => (i === index ? doc : x)))
  }
  function generate(preview = false) {
    return run(async () => {
      if (!preview && (!publicReady || !consent)) throw Error('무료 Gemini는 비기밀 빈 서식만 작성합니다.')
      const res = await fetch('/api/writer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hospitalId: h.id,
          preview,
          request: preview ? prompt : publicGeminiTitle(prompt.trim()) + ' 만들어줘',
          notes: '',
          previous: '',
          numbers,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw Error(json.error)
      if (preview) {
        showBasis(json)
        return
      }
      showBasis(json.basis ?? null)
      open(json.docs, true)
    })
  }
  function generateChapters(all: boolean) {
    if (!consent || !publicInputsEmpty || h.role === 'viewer') return
    const existing = docs.filter((doc) => doc.chapter && !doc.criterion)
    if (docs.some((doc) => !doc.chapter || doc.criterion) && !window.confirm('현재 초안을 장별 규정집으로 바꿀까요?')) return
    const targets = all ? chapters.filter((item) => !existing.some((doc) => doc.chapter === item.no)) : chapters.filter((item) => item.no === chapter)
    if (!targets.length) {
      tell('모든 장을 작성했습니다. 전체 ZIP 저장을 이용하세요.')
      return
    }
    return run(async () => {
      let collected = [...existing]
      let warnings = 0, missingGuidelines = 0
      showBasis(null)
      try {
        for (const item of targets) {
          setChapterProgress('제' + item.no + '장 생성 중 · ' + collected.length + '/' + chapters.length + '장 완료')
          const res = await fetch('/api/writer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ hospitalId: h.id, request: publicRegulationRequest, chapter: item.no, notes: '', previous: '', numbers: [] }),
          })
          const json = await res.json()
          if (!res.ok) throw Error(json.error || '장별 초안 생성에 실패했습니다.')
          if (!Array.isArray(json.docs) || json.docs.length !== 1 || json.docs[0].chapter !== item.no)
            throw Error('장별 응답이 올바르지 않습니다.')
          collected = [...collected.filter((doc) => doc.chapter !== item.no), { ...json.docs[0], visuals: collected.find((doc) => doc.chapter === item.no)?.visuals }]
            .sort((a, b) => Number(a.chapter) - Number(b.chapter))
          warnings += Number(json.lawWarnings) || 0
          missingGuidelines += Number(json.missingGuidelines) || 0
          setDocs(collected)
          choose(collected.findIndex((doc) => doc.chapter === item.no))
          bind([])
        }
        tell(collected.length + '/' + chapters.length + '장 작성 완료. 이번 작성 중 지침 발췌 미확인 ' + missingGuidelines + '건, 법령 조회 실패 ' + warnings + '건. 초안의 확인 필요 항목을 검토하고 한글 파일로 저장하세요.')
      } finally {
        setChapterProgress('')
      }
    })
  }
  function generateCriteria(mode: 'one' | 'chapter' | 'all') {
    if (!consent || !publicInputsEmpty || h.role === 'viewer') return
    const existing = docs.filter((doc) => doc.criterion)
    if (docs.some((doc) => !doc.criterion) && !window.confirm('현재 초안을 기준별 규정집으로 바꿀까요?')) return
    const targets = (mode === 'one' ? currentCriterion ? [currentCriterion] : [] : mode === 'chapter' ? currentCriteria : allCriteria)
      .filter((item) => mode === 'one' || !existing.some((doc) => doc.criterion === item.no))
    if (!targets.length) {
      tell('선택 범위의 모든 기준을 작성했습니다.')
      return
    }
    return run(async () => {
      let collected = [...existing]
      let missingSample = 0, missingGuide = 0, lawWarnings = 0
      showBasis(null)
      try {
        for (const item of targets) {
          setChapterProgress(item.no + ' 기준 생성 중 · ' + collected.length + '/' + allCriteria.length + '기준 완료')
          const res = await fetch('/api/writer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ hospitalId: h.id, request: publicCriterionRequest, chapter: item.chapter, criterion: item.no, notes: '', previous: '', numbers: [] }),
          })
          const json = await res.json()
          if (!res.ok) throw Error(json.error || '기준별 초안 생성에 실패했습니다.')
          if (!Array.isArray(json.docs) || json.docs.length !== 1 || json.docs[0].criterion !== item.no)
            throw Error('기준별 응답이 올바르지 않습니다.')
          collected = [...collected.filter((doc) => doc.criterion !== item.no), { ...json.docs[0], visuals: collected.find((doc) => doc.criterion === item.no)?.visuals }]
            .sort((a, b) => allCriteria.findIndex((row) => row.no === a.criterion) - allCriteria.findIndex((row) => row.no === b.criterion))
          missingSample += json.sampleStatus === 'matched' ? 0 : 1
          missingGuide += json.guidelineMatched ? 0 : 1
          lawWarnings += Number(json.lawWarnings) || 0
          setDocs(collected)
          choose(collected.findIndex((doc) => doc.criterion === item.no))
          bind([])
        }
        tell(collected.length + '/' + allCriteria.length + '기준 작성 완료. 이번 작성 중 샘플 미확인 ' + missingSample + '건, 지침 발췌 미확인 ' + missingGuide + '건, 법령 조회 실패 ' + lawWarnings + '건. 초안의 확인 필요 항목을 검토한 뒤 저장하세요.')
      } finally {
        setChapterProgress('')
      }
    })
  }
  async function exportDocs(items: Doc[], includeVisuals = false) {
    const files: Record<string, Uint8Array> = {}
    for (const [i, x] of items.entries()) {
      const name = i + 1 + '_' + fileName(x.title) + '.hwpx'
      const chosen = /회의\s*록/.test(x.title) ? minutesTemplate : template
      const bytes = chosen
        ? Uint8Array.from(atob(chosen.split(',')[1]), (c) => c.charCodeAt(0))
        : new Uint8Array(
            await (await fetch(/회의\s*록/.test(x.title) ? '/minutes.hwpx' : '/draft.hwpx')).arrayBuffer(),
          )
      files[name] = renderHwpx(bytes, {
        ...fieldMap,
        근거: x.title.startsWith('개정 전후 비교표') ? '본문 검토 근거 참조' : cite(x.title, x.chapter, x.criterion) || '[확인 필요]',
        제목: x.title,
        본문: withVisualAppendix(x.body, x.visuals),
      })
      if (includeVisuals) {
        for (const [j, visual] of (x.visuals || []).entries()) {
          const folder = 'visuals/' + (i + 1) + '_' + (j + 1) + '_' + fileName(visual.title || 'visual')
          files[folder + '/diagram.png'] = await visualPng(visual)
          if (visual.kind === 'motion') {
            files[folder + '/index.tsx'] = strToU8(remotionEntry)
            files[folder + '/visual.json'] = strToU8(JSON.stringify(visual, null, 2))
            files[folder + '/README.txt'] = strToU8(remotionReadme)
          }
        }
      }
    }
    if (items.length === 1 && !includeVisuals) download(fileName(items[0].title) + '.hwpx', Object.values(files)[0])
    else download(fileName(h.name) + (includeVisuals ? '_문서_시각자료.zip' : '_문서.zip'), zipSync(files))
  }
  return (
    <>
      {h.role !== 'viewer' && (
        <Changes
          hospitalId={h.id}
          prepare={(title, body) => {
            if (docs.length && !window.confirm('현재 작업 중인 초안을 개정안으로 교체할까요?')) return
            showBasis(null)
            setDocs([{ title, body }])
            choose(0)
            bind([])
            tell('비교표와 개정안을 확인한 뒤 아래 결재자와 기한을 선택하세요.')
            const panel = document.getElementById('review') as HTMLDetailsElement | null
            if (panel) {
              panel.open = true
              panel.scrollIntoView({ block: 'center' })
            }
          }}
        />
      )}
      <fieldset disabled={busy} className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="min-w-0 space-y-4">
          <section className="space-y-3 rounded-2xl border bg-white p-5">
            <p className="text-sm font-bold text-teal-800">{cycle}</p>
            <label className="block font-bold">
              어떤 문서가 필요하세요?
              <textarea
                className={input + ' mt-2'}
                value={prompt}
                onChange={(e) => request(e.target.value)}
                maxLength={500}
                placeholder="감염관리 규정집과 점검표를 각각 만들어줘"
              />
            </label>
            <Dictate onText={request} />
            <div className="flex flex-wrap gap-2">
              {[
                ...publicGeminiPresets,
                '감염관리 규정집과 점검표',
                '화재 발생 시 야간 대피 지침서',
                '손위생 감염관리 사례집',
                '감염관리 규정 개정 검토표',
                h.psy ? '격리 및 강박 기록 검토표' : '낙상 예방 교육일지',
              ].map((x) => (
                <button className={btn} key={x} onClick={() => request(x + ' 만들어줘')}>
                  {x}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={busy || !prompt.trim() || h.role === 'viewer'}
              onClick={() => generate(true)}
              className={btn}
            >
              법령·인증기준·사례 조회
            </button>
            <p className="text-xs text-slate-600">
              AI 없이도 조회할 수 있습니다. 인증원 공개 공지 50건 중 해당 종별 공지를 최대 5건 표시합니다.
              일부 조문과 보관 자료이므로 적용 대상과 최신 공지는 원문에서 확인하세요.
            </p>
            {basis && (
              <section className="rounded-xl bg-slate-50 p-3 text-sm">
                <strong>작성 근거 검토 · {basis.checked}</strong>
                {h.psy && (
                  <p className="text-amber-800">
                    정신병원 인증과 정신의료기관 평가는 별개입니다. 아래 6주기 자료는 평가용입니다. 조사
                    종류와 적용 연도를 먼저 확인하세요.
                  </p>
                )}
                {basis.entries.map((item, i) => (
                  <details key={i} open={item.warning} className="border-b py-2">
                    <summary className={item.warning ? 'cursor-pointer text-amber-800' : 'cursor-pointer'}>
                      {item.warning ? '확인 필요 · ' : ''}
                      {item.label}
                    </summary>
                    <p className="my-2 whitespace-pre-wrap text-xs leading-5">{item.text}</p>
                    {item.url && (
                      <a className="text-teal-800 underline" href={item.url} target="_blank" rel="noreferrer">
                        공식 원문 열기
                      </a>
                    )}
                  </details>
                ))}
              </section>
            )}
            <details>
              <summary className="cursor-pointer text-sm font-semibold">
                참고 기준 선택 · {numbers.join(', ') || '미지정'}
              </summary>
              <p className="my-2 text-xs">
                종별 기준 제목과 PDF 페이지 색인입니다. 추천 항목과 적용 여부를 확인하세요.
              </p>
              <div className="max-h-60 overflow-auto">
                {pages[kind].map((x) => (
                  <label key={x.no} className="block py-1 text-sm">
                    <input
                      type="checkbox"
                      checked={numbers.includes(x.no)}
                      onChange={(e) => {
                        showBasis(null)
                        setNumbers(e.target.checked ? [...numbers, x.no] : numbers.filter((n) => n !== x.no))
                      }}
                    />{' '}
                    {x.no} {x.title} · 기준서 {x.standard} / 지침서 {x.guide}쪽{' '}
                    {x.topics.length > 0 && (
                      <span className="block text-xs text-slate-500">
                        해당 쪽 키워드 · {x.topics.join(' · ')}
                      </span>
                    )}
                  </label>
                ))}
              </div>
            </details>
            {/회의\s*록/.test(prompt) && (
              <details>
                <summary className="cursor-pointer text-sm font-semibold">
                  회의 세부 정보 · 기기 내 직접 작성 전용
                </summary>
                <div className="grid gap-2 sm:grid-cols-2">
                  {minuteFields
                    .filter((k) => k !== '논의 내용')
                    .map((k) => (
                      <label className="text-xs" key={k}>
                        {k}
                        <input
                          className={input}
                          value={meeting[k] || ''}
                          onChange={(e) => setMeeting({ ...meeting, [k]: e.target.value })}
                        />
                      </label>
                    ))}
                </div>
              </details>
            )}
            <label className="block text-sm">
              회의 메모 또는 기존 규정 발췌
              <textarea
                className={input}
                rows={5}
                maxLength={16000}
                value={notes}
                onChange={(e) => note(e.target.value)}
                placeholder="실제 논의 내용, 결정 사항 또는 병원별 운영 절차를 입력하세요."
              />
            </label>
            <label className="block text-sm">
              기존 HWPX 불러오기 · 개정 비교
              <input
                type="file"
                accept=".hwpx"
                className={input}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f)
                    void run(async () => {
                      const text = readHwpx(new Uint8Array(await f.arrayBuffer()))
                      if (!text.trim()) throw Error('본문을 읽을 수 없습니다.')
                      compare(text)
                      note(text.slice(0, 16000))
                      allow(false)
                      if (text.length > 16000)
                        tell('처음 16,000자만 메모에 넣었습니다. 필요한 범위로 편집하세요.')
                    })
                }}
              />
            </label>
            <p className="text-xs text-slate-600">무료 Gemini는 일반 빈 서식과 공개 기준 기반 장별 행정 규정집 초안을 작성합니다. 실제 기관 내용과 임상 절차는 직접 작성·검토하세요.</p>
            <label className="block text-xs leading-relaxed">
              <input type="checkbox" checked={consent} onChange={(e) => allow(e.target.checked)} /> 무료 Gemini에 지정된 서식 종류, 공개 기준 색인 및 장별 규정집용 확인된 공개 법령 발췌만 전송하는 데 동의합니다. 병원 정보, 메모, 업로드 문서, 실제 초안은 전송하지 않습니다.
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                disabled={
                  !consent ||
                  !publicReady ||
                  busy ||
                  h.role === 'viewer'
                }
                className={primary}
                onClick={() => generate()}
              >
                Gemini 빈 서식 작성
              </button>
              <button
                disabled={!prompt.trim()}
                className={btn}
                onClick={() => {
                  const title = /사례집|개정 검토표|지침서/.test(prompt)
                    ? prompt.replace(/\s*만들어줘$/, '')
                    : parseRequest(prompt)?.title || prompt
                  if (/사례집|개정 검토표|지침서/.test(title)) {
                    const selectedRefs = pages[kind].filter((x) => numbers.includes(x.no))
                    const topics = selectedRefs.length
                      ? selectedRefs.map(
                          (x) =>
                            x.no +
                            ' ' +
                            x.title +
                            ' (지침서 ' +
                            x.guide +
                            '쪽)' +
                            (x.topics.length ? '\n검토 항목 · ' + x.topics.join(', ') : ''),
                        )
                      : [title]
                    const body = topics
                      .map((topic) =>
                        [
                          topic,
                          ...(/사례집/.test(title)
                            ? [
                                '사례 출처와 확인일  __________    검토 부서  __________',
                                '관찰된 사실과 증빙  [확인 필요]',
                                '해당 기준과 차이  __________    영향 범위  __________',
                                '원인 검토와 개선안  __________    책임자와 기한  __________',
                                '재점검 방법과 결과  __________',
                              ]
                            : /개정 검토표/.test(title)
                              ? [
                                  '현행 문구와 문서번호  __________',
                                  '변경 근거 및 시행일  [확인 필요]    적용 대상  __________',
                                  '개정 제안 문구  __________    검토자  __________',
                                  '변경 서식과 교육 대상  __________    시행 전 점검일  __________',
                                ]
                              : [
                                  '적용 대상 및 업무 시작 조건  __________',
                                  '1. 근무조별 담당자와 대체 담당자, 연락망을 대조한다.',
                                  '2. 기관 승인 절차와 준비 사항을 확인한다. 세부 행동 순서  [확인 필요]',
                                  '3. 예외 발생 시 보고 대상과 인계할 내용을 기록한다. 보고 경로  __________',
                                  '4. 수행 시각, 담당자, 미완료 사유를 기록하고 재확인자를 지정한다.',
                                  '관련 서식과 보관 위치  __________    재점검일  __________',
                                ]),
                        ].join('\n'),
                      )
                      .join('\n\n')
                    open([{ title, body: [body, notes].filter(Boolean).join('\n\n') }])
                    tell('검토용 빈 서식입니다. 실제 사례와 승인된 절차를 입력하세요.')
                    return
                  }
                  if (!/회의\s*록/.test(title) && numbers.length && /규정|지침|점검표/.test(title)) {
                    const name = title.replace(/(규정집|규정|지침서|점검표).*$/, '$1')
                    open(
                      standardDraft(
                        name,
                        pages[kind].filter((x) => numbers.includes(x.no)),
                        notes,
                      ),
                    )
                    tell('AI를 사용하지 않고 기준 색인으로 작성했습니다. 확인 필요 항목을 채워 주세요.')
                    return
                  }
                  const text = /회의\s*록/.test(title)
                    ? minutesBody({ ...meeting, '논의 내용': notes })
                    : notes
                  open([{ title, body: text || '[확인 필요]' }])
                }}
              >
                AI 없이 초안 만들기
              </button>
            </div>
          </section>
          <section className="space-y-3 rounded-2xl border bg-white p-5">
            <h2 className="font-bold">전체 규정집 · 공개 자료 전용 Gemini</h2>
            <p className="text-sm text-slate-600">
              {cycle} · {chapters.length}개 장 / {pages[kind].length}개 기준. 기준별 인증원 보관 지침 발췌, 공개 기준 색인, 조회된 법령과 관련 문서·서식·증빙 후보를 대조하여
              행정 관리 규정 초안을 구성합니다. 지침 미확인 사항과 임상 판단·처치 및 실제 기관 절차는 전문 담당자 확인란으로 남깁니다.
              {h.psy && ' 정신의료기관 평가 자료이며 정신병원 인증과 구분합니다.'}
            </p>
            <label className="block text-sm">
              작성할 장
              <select className={input + ' mt-1'} value={chapter} onChange={(e) => setChapter(e.target.value)}>
                {chapters.map((item) => <option key={item.no} value={item.no}>제{item.no}장 {item.title} ({item.rows.length}기준)</option>)}
              </select>
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btn} disabled={!consent || !publicInputsEmpty || h.role === 'viewer' || busy} onClick={() => generateChapters(false)}>선택한 장 생성</button>
              <button type="button" className={primary} disabled={!consent || !publicInputsEmpty || h.role === 'viewer' || busy || completedChapters === chapters.length} onClick={() => generateChapters(true)}>전체 생성(이어하기)</button>
            </div>
            <p className="text-xs text-slate-600">{completedChapters}/{chapters.length}장 완료 · 위 전송 동의가 필요합니다. 메모나 기존 문서를 입력한 상태에서는 생성할 수 없습니다. 무료 한도 초과 시 현재 화면에서 이어서 생성하거나 완료한 장을 ZIP으로 저장하세요.</p>
            <div className="space-y-3 border-t pt-4">
              <h3 className="font-semibold">샘플 규정집 기반 · 기준별 작성</h3>
              <p className="text-sm text-slate-600">등록된 샘플에서 같은 기준번호와 제목을 찾고, 인증원 보관 지침·법령·관련 서식 및 증빙을 대조합니다. 플랫폼 관리자는 일치한 샘플 원문을 초안으로 불러올 수 있습니다. 다른 사용자는 비기밀 문서 구성만 반영합니다. 샘플 원문은 Gemini에 전송하지 않습니다.</p>
              {h.psy && <p className="text-xs text-amber-700">정신의료기관용 등록 샘플이 없으면 공개 자료 기반 초안으로 표시합니다.</p>}
              <label className="block text-sm">
                작성할 기준
                <select className={input + ' mt-1'} value={currentCriterion?.no ?? ''} onChange={(e) => setCriterion(e.target.value)}>
                  {currentCriteria.map((item) => <option key={item.no} value={item.no}>{item.no} {item.title}</option>)}
                </select>
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={primary} disabled={!consent || !publicInputsEmpty || h.role === 'viewer' || busy} onClick={() => generateCriteria('one')}>선택 기준 샘플 초안</button>
                <button type="button" className={btn} disabled={!consent || !publicInputsEmpty || h.role === 'viewer' || busy} onClick={() => generateCriteria('chapter')}>선택 장 기준별 전체</button>
                <button type="button" className={btn} disabled={!consent || !publicInputsEmpty || h.role === 'viewer' || busy || completedCriteria === allCriteria.length} onClick={() => generateCriteria('all')}>모든 기준 순차 생성(이어하기)</button>
              </div>
              <p className="text-xs text-slate-600">{completedCriteria}/{allCriteria.length}기준 완료 · 기준별 한글 파일 저장 또는 전체 ZIP 저장. 원문과 임상 절차는 담당자 검토·승인 후 사용하세요.</p>
            </div>
          </section>
          <details className="space-y-3 rounded-2xl border bg-white p-5">
            <summary className="cursor-pointer font-bold">
              기관 양식 · {template || minutesTemplate ? '등록 양식' : '기본 양식 자동 선택'}
            </summary>
            <a className="text-sm text-teal-800 underline" href="/draft.hwpx" download>
              기본 규정 양식 받기
            </a>{' '}
            ·{' '}
            <a className="text-sm text-teal-800 underline" href="/minutes.hwpx" download>
              회의록 양식 받기
            </a>
            <p className="text-xs leading-5">
              HWP는 한글에서 HWPX로 저장하세요. 양식의 제목과 본문 위치에 각각 {'{{제목}}'}, {'{{본문}}'}을
              넣고 표에는 {'{{병원명}}'}, {'{{기준}}'}, {'{{근거}}'} 또는 아래 항목명을 같은 방식으로
              넣으세요. 다른 내용은 그대로 남으므로 빈 양식만 사용하세요.
            </p>
            {['규정·점검표', '회의록'].map((label, i) => (
              <label key={label} className="block text-sm">
                {label} 양식 {(i ? minutesTemplate : template) ? '· 등록됨' : ''}
                <input
                  aria-label={label + ' 양식'}
                  className={input}
                  type="file"
                  accept=".hwpx"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f)
                      void run(async () => {
                        if (f.size > 3000000) throw Error('양식은 3MB 이하로 준비하세요.')
                        renderHwpx(new Uint8Array(await f.arrayBuffer()), {
                          ...fieldMap,
                          제목: '검사',
                          본문: '검사',
                        })
                        const url = await new Promise<string>((resolve, reject) => {
                          const r = new FileReader()
                          r.onload = () => resolve(String(r.result))
                          r.onerror = () => reject(Error('읽기 실패'))
                          r.readAsDataURL(f)
                        })
                        if (i) setMinutesTemplate(url)
                        else setTemplate(url)
                        tell('양식을 적용했습니다. 다음 방문에도 사용하려면 저장하세요.')
                      })
                  }}
                />
              </label>
            ))}
            <div className="grid grid-cols-2 gap-2">
              {labels.map((x) => (
                <label key={x} className="text-xs">
                  {x}
                  <input
                    className={input}
                    value={fields[x] || ''}
                    onChange={(e) => setFields({ ...fields, [x]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <p className="text-xs">개인 기기에서만 저장하세요. 로그아웃해도 이 브라우저에 남습니다.</p>
            <button
              className={btn}
              onClick={() =>
                run(async () => {
                  localStorage.setItem(storage, JSON.stringify({ template, minutesTemplate, fields }))
                  tell('이 기기에 병원별로 저장했습니다.')
                })
              }
            >
              양식과 항목 저장
            </button>
            <button
              className={btn}
              onClick={() => {
                setFields({})
                setTemplate('')
                setMinutesTemplate('')
                localStorage.removeItem(storage)
              }}
            >
              기본 양식으로 초기화
            </button>
          </details>
        </div>
        <section className="min-w-0 space-y-4 rounded-2xl border bg-white p-5">
          <h2 className="font-bold">초안 검토 · {h.name}</h2>
          {busy && <p role="status">{chapterProgress || '처리 중입니다…'}</p>}
          {message && (
            <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm">
              {message}
            </p>
          )}
          {!selected ? (
            <p className="text-sm text-slate-600">
              작성한 문서가 여기에 표시됩니다. 관련 서식을 함께 요청하면 각각 검토하고 한 번에 내려받을 수
              있습니다.
            </p>
          ) : (
            <>
              {docs.length > 1 && (
                <div className="flex flex-wrap gap-1">
                  {docs.map((d, i) => (
                    <button className={btn} key={i} onClick={() => choose(i)}>
                      {i === index ? '● ' : ''}
                      {d.title}
                    </button>
                  ))}
                </div>
              )}
              <input
                aria-label="제목"
                className={input}
                value={selected.title}
                onChange={(e) => edit({ ...selected, title: e.target.value })}
              />
              <textarea
                aria-label="본문"
                className={input + ' leading-6'}
                rows={16}
                value={selected.body}
                onChange={(e) => edit({ ...selected, body: e.target.value })}
              />
              <p className="text-xs text-slate-600">
                참고 색인 · {citation || '기준 미지정'} · 원문과 실제 기록을 대조하세요.
              </p>
              {old && (
                <details>
                  <summary>기존 문서와 변경된 줄 비교</summary>
                  {[
                    ['기존에만 있음', old, selected.body],
                    ['초안에만 있음', selected.body, old],
                  ].map(([key, a, b]) => {
                    const lines = new Set(b.split('\n').map((s) => s.trim()))
                    return (
                      <div key={key}>
                        <b>{key}</b>
                        <pre className="max-h-48 overflow-auto whitespace-pre-wrap text-xs">
                          {a
                            .split('\n')
                            .filter((s) => s.trim() && !lines.has(s.trim()))
                            .join('\n')}
                        </pre>
                      </div>
                    )
                  })}
                </details>
              )}
              {h.role !== 'viewer' && (selected.chapter || /규정|지침|교육|사례집|성과|지표/.test(selected.title) || !!selected.visuals?.length) && (
                <RegulationVisuals
                  key={index + ':' + (selected.criterion || selected.chapter || '')}
                  title={selected.title}
                  rows={selected.criterion ? pages[kind].filter((row) => row.no === selected.criterion) : selected.chapter ? pages[kind].filter((row) => row.no.split('.')[0] === selected.chapter) : refs}
                  visuals={selected.visuals || []}
                  onChange={(visuals) => edit({ ...selected, visuals })}
                />
              )}
              <p className="text-xs text-slate-600">무료 Gemini에는 기존 초안을 보내지 않습니다. 위 본문에서 직접 수정하세요.</p>
              <button
                className={primary}
                disabled={!selected.title.trim() || !selected.body.trim()}
                onClick={() => run(() => exportDocs([selected]))}
              >
                한글 HWPX 저장
              </button>
              {!!selected.visuals?.length && (
                <button className={btn} onClick={() => run(() => exportDocs([selected], true))}>
                  HWPX + 시각자료 ZIP 저장
                </button>
              )}
              {docs.length > 1 && (
                <button className={btn} onClick={() => run(() => exportDocs(docs, docs.some((doc) => !!doc.visuals?.length)))}>
                  전체 ZIP 저장
                </button>
              )}
            </>
          )}
        </section>
      </fieldset>
      <Review hospitalId={h.id} userId={userId} draft={selected ? { ...selected, body: withVisualAppendix(selected.body, selected.visuals) } : selected} />
    </>
  )
}
