'use client'

import { useState } from 'react'

const checks = [
  ['규정 관리', '최신 승인본과 개정 이력을 확인했나요?', '규정별 승인일과 현행본을 대조하세요.'],
  ['직원 교육', '교육 대상자와 이수 기록을 대조했나요?', '미이수자를 확인하고 보충 교육을 배정하세요.'],
  ['현장 점검', '부서별 점검 기록을 모았나요?', '점검일과 부서별 기록 누락 여부를 확인하세요.'],
  ['시정 조치', '미완료 조치에 담당자와 기한이 있나요?', '남은 조치별 담당자와 완료 예정일을 정하세요.'],
  ['결과 검토', '완료한 조치의 증빙을 검토했나요?', '조치 전후 기록과 검토 결과를 함께 정리하세요.'],
]

export function ReadinessCheck() {
  const [done, setDone] = useState<number[]>([])
  const remaining = checks.filter((_, i) => !done.includes(i))
  return (
    <section id="check" aria-label="인증 준비 간편 점검" className="scroll-mt-24 rounded-2xl bg-white p-5 sm:p-7 text-slate-900 shadow-xl break-keep">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">인증 준비 간편 점검</h2>
        <button className="text-sm text-slate-600 underline print:hidden" onClick={() => setDone([])}>초기화</button>
      </div>
      <p className="mt-1 text-sm text-slate-600">확인을 마친 업무만 선택하세요. 응답은 저장되지 않습니다.</p>
      <div className="mt-5 flex items-center gap-4">
        <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
          <div className="h-full bg-teal-600 transition-all" style={{ width: done.length / checks.length * 100 + '%' }} />
        </div>
        <strong aria-live="polite" className="text-teal-800 text-sm">확인 {done.length} / {checks.length}</strong>
      </div>
      <div className="my-3 divide-y divide-slate-100">
        {checks.map(([name, question, action], i) => (
          <label key={name} className="flex items-center gap-3 py-3 cursor-pointer text-sm">
            <input className="size-5 shrink-0 accent-teal-700 print:hidden" type="checkbox" checked={done.includes(i)}
              onChange={() => setDone(prev => prev.includes(i) ? prev.filter(x => x !== i) : [...prev, i])} />
            <span><b className="mr-2">{name}</b>{question}
              <span className="hidden print:block">{done.includes(i) ? '확인 완료' : '미확인 · ' + action}</span>
            </span>
          </label>
        ))}
      </div>
      <div aria-live="polite" className="rounded-xl bg-teal-50 p-4 text-sm text-teal-900 print:hidden">
        <strong>{remaining.length ? '다음 업무 · ' + remaining[0][0] : '간편 점검 완료'}</strong>
        <p className="mt-1">{remaining[0]?.[2] ?? '부서별 증빙과 적용 기준을 최종 대조하세요.'}</p>
      </div>
      <button onClick={() => window.print()} className="mt-4 w-full rounded-lg bg-teal-800 py-3 font-semibold text-white hover:bg-teal-900 print:hidden">
        점검표 인쇄 / PDF 저장
      </button>
      <p className="mt-3 text-xs text-slate-500">AccrediQ 내부 업무 정리용 · 공식 인증 평가나 합격 예측에 사용할 수 없습니다.</p>
    </section>
  )
}
