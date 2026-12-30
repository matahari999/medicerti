'use client'

import { useEffect, useRef, useState } from 'react'
import { makeVisual, suggestVisual, visualLabels, visualText, chartValues, type RegulationVisual, type VisualKind } from '@/lib/regulationVisuals'
import { drawVisual, visualWidth, visualHeight } from '@/lib/regulationVisualCanvas'

const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'
const button = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold hover:border-teal-600 disabled:opacity-50'

function VisualEditor({ visual, onChange, remove }: { visual: RegulationVisual; onChange: (value: RegulationVisual) => void; remove: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [active, setActive] = useState(-1)
  useEffect(() => {
    if (canvas.current) drawVisual(canvas.current, visual, active)
  }, [visual, active])
  useEffect(() => {
    if (active < 0) return
    const timer = window.setTimeout(() => setActive(active + 1 < visual.rows.length ? active + 1 : -1), 3000)
    return () => window.clearTimeout(timer)
  }, [active, visual.rows.length])
  const updateRow = (index: number, key: 'label' | 'value', value: string) => {
    setActive(-1)
    onChange({ ...visual, rows: visual.rows.map((row, i) => i === index ? { ...row, [key]: value } : row) })
  }
  return (
    <div className="space-y-3 rounded-xl border bg-white p-3">
      <div className="flex items-center justify-between gap-2">
        <strong className="text-sm text-teal-800">{visual.criterion && visual.criterion + ' · '}{visualLabels[visual.kind]}</strong>
        <button type="button" className={button} onClick={remove}>삭제</button>
      </div>
      <label className="block text-xs">자료 제목<input className={field} maxLength={48} value={visual.title} onChange={(e) => onChange({ ...visual, title: e.target.value })}/></label>
      <label className="block text-xs">근거 문서 / 집계 기간<input className={field} maxLength={90} placeholder="승인된 규정 번호 또는 실제 집계 기간" value={visual.source} onChange={(e) => onChange({ ...visual, source: e.target.value })}/></label>
      {visual.kind === 'bar' && <label className="block text-xs">단위<input className={field} maxLength={12} placeholder="%, 건, 명 등" value={visual.unit} onChange={(e) => onChange({ ...visual, unit: e.target.value })}/></label>}
      {visual.rows.map((row, index) => (
        <div key={index} className="flex items-end gap-2">
          <label className="min-w-0 flex-1 text-xs">{visual.kind === 'bar' ? '항목' : '단계'} {index + 1}<input className={field} maxLength={visual.kind === 'bar' ? 20 : 48} value={row.label} onChange={(e) => updateRow(index, 'label', e.target.value)}/></label>
          {visual.kind === 'bar' && <label className="w-24 text-xs">실제 값<input className={field} inputMode="decimal" maxLength={16} value={row.value} onChange={(e) => updateRow(index, 'value', e.target.value)}/></label>}
          <button type="button" aria-label={index+1+'번 행 삭제'} disabled={visual.rows.length <= 2} className={button} onClick={() => { setActive(-1); onChange({ ...visual, rows: visual.rows.filter((_, i) => i !== index) }) }}>−</button>
        </div>
      ))}
      <button type="button" className={button} disabled={visual.rows.length >= 6} onClick={() => {setActive(-1); onChange({ ...visual, rows: [...visual.rows, {label:'',value:''}] })}}>+ 항목 추가</button>
      {visual.kind === 'bar' && !chartValues(visual) && <p className="text-xs text-amber-800">실제 값(0 이상), 항목, 단위를 입력하면 그래프가 표시됩니다. %는 100 이하입니다.</p>}
      <canvas ref={canvas} width={visualWidth} height={visualHeight} role="img" aria-label={visualText(visual)} className="h-auto w-full rounded-lg border"/>
      {visual.kind === 'motion' && <button type="button" className={button} onClick={() => setActive(active >= 0 ? -1 : 0)}>{active >= 0 ? '재생 중지' : '모션 미리보기 재생'}</button>}
      <p className="text-xs text-slate-600">기관 승인 전 검토용 · 개인정보나 환자 식별 정보를 입력하지 마세요.</p>
    </div>
  )
}

export default function RegulationVisuals({ title, rows, visuals, onChange }: {
  title: string
  rows: { no: string; title: string }[]
  visuals: RegulationVisual[]
  onChange: (visuals: RegulationVisual[]) => void
}) {
  const [criterion, selectCriterion] = useState('')
  const [kind, setKind] = useState<VisualKind | ''>('')
  const row = rows.find((item) => item.no === criterion) || rows[0]
  const recommended = suggestVisual(row?.title || title)
  const selectedKind = kind || recommended
  return (
    <section className="space-y-3 rounded-xl border bg-slate-50 p-3">
      <h3 className="font-bold">규정집 시각자료</h3>
      <p className="text-xs text-slate-600">기준별 추천을 선택하거나 직접 추가하세요. 흐름과 교육 단계는 행정 검토 예시이며 실제 절차로 변경해야 합니다. 데이터는 이 화면에서 직접 입력합니다.</p>
      {rows.length > 0 && <label className="block text-xs">연결할 기준<select className={field} value={row?.no || ''} onChange={(e) => {selectCriterion(e.target.value); setKind('')}}>{rows.map((item) => <option key={item.no} value={item.no}>{item.no} {item.title}</option>)}</select></label>}
      <label className="block text-xs">자료 형식 · 추천 {visualLabels[recommended]}<select className={field} value={selectedKind} onChange={(e) => setKind(e.target.value as VisualKind)}>{Object.entries(visualLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <button type="button" className={button} disabled={visuals.length >= 12} onClick={() => onChange([...visuals, makeVisual(selectedKind, row?.title || title, row?.no, crypto.randomUUID())])}>+ 시각자료 추가</button>
      {visuals.map((visual) => <VisualEditor key={visual.id} visual={visual} onChange={(value) => onChange(visuals.map((item) => item.id === value.id ? value : item))} remove={() => onChange(visuals.filter((item) => item.id !== visual.id))}/>)}
      <p className="text-xs text-slate-600">HWPX에는 검토용 텍스트 요약을 넣고, 시각자료 포함 ZIP에는 PNG와 모션그래픽의 Remotion 편집용 원본을 함께 저장합니다. MP4는 별도 Remotion 렌더가 필요합니다.</p>
    </section>
  )
}
