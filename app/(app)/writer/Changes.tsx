'use client'
import { readHwpx } from '@/lib/hancom'
import { useEffect, useMemo, useState } from 'react'
import { affected, amendment, diffExcerpt, type Policy, type Watch } from '@/lib/regulationChange'

const input = 'w-full min-w-0 rounded-lg border bg-white p-2 text-sm'
const status: Record<string, string> = {
  draft: '초안',
  under_review: '검토 중',
  approved: '승인',
  local: '불러온 파일',
}
export default function Changes({
  hospitalId,
  prepare,
}: {
  hospitalId: string
  prepare: (title: string, body: string) => void
}) {
  const [data, set] = useState<(Watch & { policies: Policy[] }) | null>(null)
  const [key, select] = useState('')
  const [file, attach] = useState<Policy | null>(null)
  const [row, pick] = useState(0)
  const [edited, edit] = useState<string | null>(null)
  const [error, say] = useState('')
  const [tick, reload] = useState(0)
  function choose(i: number) {
    pick(i)
    edit(null)
  }
  useEffect(() => {
    const controller = new AbortController()
    const target = new URLSearchParams(location.search).get('change')
    set(null)
    say('')
    fetch('/api/regulation-watch?hospital=' + hospitalId, { signal: controller.signal, cache: 'no-store' })
      .then(async (res) => {
        const d = await res.json()
        if (!res.ok) throw Error(d.error)
        if (controller.signal.aborted) return
        set(d)
        const item = d.events.find((e: { id: string }) => e.id === target)
        select(item?.id || d.events[0]?.id || d.sources[0]?.key || '')
        choose(0)
        if (target && !item) say('알림에 해당하는 변경 이력을 찾지 못했습니다. 최근 자료를 표시합니다.')
      })
      .catch((e) => {
        if (!controller.signal.aborted) say(e.message)
      })
    return () => controller.abort()
  }, [hospitalId, tick])
  const event = data?.events.find((e) => e.id === key)
  const source = event?.after ?? data?.sources.find((x) => x.key === key)
  const matches = useMemo(
    () => (source && data ? affected(source, file ? [file] : data.policies) : []),
    [source, data, file],
  )
  const match = matches[row]
  const proposal = edited ?? (source && match ? amendment(source, match.before, event?.before) : '')
  const [before, after] = diffExcerpt(event?.before?.text || '', source?.text || '')
  const label = match
    ? match.policy.title +
      ' · ' +
      status[match.policy.status] +
      (file ? '' : ' v' + match.policy.version_number) +
      ' · ' +
      match.line +
      '행'
    : ''
  const body =
    source && match
      ? [
          '규정 개정 검토안 · 원본 유지',
          label,
          '원본 수정일 ' + match.policy.updated_at.slice(0, 10),
          '근거  ' + source.label,
          source.url,
          event
            ? '변경 감지일 ' + new Date(event.at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
            : '현행 자료 대조 · 자동 감지된 변경이 아님',
          '1. 개정 사유',
          event?.before ? '변경 전 근거 발췌  ' + before : '',
          '검토 근거 발췌  ' + after,
          '관련 항목  ' + match.hits.join(', '),
          '2. 신구조문 대비',
          '현행 문구  ' + match.before,
          '개정안  ' + proposal,
          '3. 시행 전 확인',
          '□ 적용 대상 및 시행일   □ 부서별 절차와 관련 서식   □ 교육 및 이행 점검',
          '시행 예정일  __________   담당 부서  __________   검토자  __________',
          '결재 후 원본 반영 및 배포 이력을 별도 관리합니다.',
        ]
          .filter(Boolean)
          .join('\n')
      : ''
  return (
    <details id="watch" open={!!event || !!error} className="rounded-xl border bg-white p-5 text-sm">
      <summary className="cursor-pointer font-bold text-teal-900">
        법령·인증 변경 및 규정 개정 {data ? ' · 변경 이력 ' + data.events.length + '건' : ''}
      </summary>
      <div className="mt-4 space-y-3">
        <p>
          매일 오전 6시 17분(한국 시간) 점검 예정 · 마지막 점검{' '}
          {data?.checked
            ? new Date(data.checked).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })
            : '확인 중'}
          <button className="ml-3 underline" onClick={() => reload(tick + 1)}>
            기록 다시 읽기
          </button>
        </p>
        {error && <p role="alert">{error}</p>}
        {data?.failed.length ? (
          <p className="bg-amber-50 p-3">조회 실패 · 이전 자료 유지 · {data.failed.join(', ')}</p>
        ) : null}
        {data && source && (
          <>
            <p>
              첫 수집은 비교 기준입니다. 감시 대상 조문과 인증원 공지의 변경을 확인합니다. 첨부 원문과 적용
              여부는 별도로 확인하세요.
            </p>
            <select
              className={input}
              aria-label="검토할 법령 또는 인증 공지"
              value={key}
              onChange={(e) => {
                select(e.target.value)
                choose(0)
              }}
            >
              <optgroup label="변경 이력">
                {data.events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {new Date(e.at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })} · {e.after.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="수집한 자료 직접 대조">
                {data.sources.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label}
                  </option>
                ))}
              </optgroup>
            </select>
            {event?.before && (
              <p className="bg-slate-50 p-3">
                이전 · {event.before.label}
                <br />
                {before}
              </p>
            )}
            <p className="bg-teal-50 p-3">
              {event ? '변경 감지' : '비교 기준'} · {source.label}
              <br />
              {after}{' '}
              <a className="font-bold underline" href={source.url} target="_blank" rel="noreferrer">
                원문 확인
              </a>
            </p>
            <label className="block">
              별도 규정집 대조 · HWPX 또는 TXT
              <input
                type="file"
                accept=".hwpx,.txt"
                className={input}
                onChange={async (e) => {
                  const f = e.currentTarget.files?.[0]
                  e.currentTarget.value = ''
                  if (!f) return
                  try {
                    if (f.size > 6000000) throw Error()
                    const content = /\.hwpx$/i.test(f.name)
                      ? readHwpx(new Uint8Array(await f.arrayBuffer()))
                      : await f.text()
                    if (!content.trim() || content.length > 1000000) throw Error()
                    attach({
                      id: 'local',
                      title: f.name,
                      content,
                      status: 'local',
                      version_number: 1,
                      updated_at: new Date(f.lastModified).toISOString(),
                    })
                    choose(0)
                    say('')
                  } catch {
                    say('파일을 읽지 못했습니다. 6MB 이하의 HWPX 또는 UTF-8 TXT를 선택하세요.')
                  }
                }}
              />
            </label>
            {file ? (
              <p>
                현재 파일 · {file.title} · 관련 문구 {matches.length}개{' '}
                <button
                  className="underline"
                  onClick={() => {
                    attach(null)
                    choose(0)
                  }}
                >
                  병원 관리 문서로 돌아가기
                </button>
              </p>
            ) : (
              <p>
                관리 문서의 규정집 {data.policies.length}건 중 본문이 있는{' '}
                {data.policies.filter((p) => p.content.trim()).length}건 검색 · 관련 문구 {matches.length}개
              </p>
            )}
            {!match ? (
              <p>제목과 본문에서 관련 문구를 찾지 못했습니다. 적용 여부를 직접 확인하세요.</p>
            ) : (
              <>
                <select
                  aria-label="개정 대상 문구"
                  value={row}
                  className={input}
                  onChange={(e) => choose(Number(e.target.value))}
                >
                  {matches.map((m, i) => (
                    <option key={i} value={i}>
                      {m.policy.title} · {status[m.policy.status]} {file ? '' : 'v' + m.policy.version_number}{' '}
                      · {m.line}행 · {m.before.slice(0, 50)}
                    </option>
                  ))}
                </select>
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <b>기존 문구</b>
                    <p className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3">
                      {match.before}
                    </p>
                  </div>
                  <label>
                    <b>개정안 · 수정 가능</b>
                    <textarea
                      className={input + ' mt-2 min-h-40'}
                      value={proposal}
                      onChange={(e) => edit(e.target.value)}
                    />
                  </label>
                </div>
                <p>
                  파일은 브라우저에서만 대조합니다. 결재 요청 시 선택한 문구와 개정안이 서버에 저장됩니다.
                </p>
                <p>
                  관련어와 원문 일치 여부를 이용한 검토 초안입니다. 담당자가 수정하고 결재를 요청해야 하며
                  승인해도 원본은 보존됩니다.
                </p>
                {body.length > 30000 && (
                  <p>비교 문서가 결재 한도 30,000자를 초과합니다. 개정안을 줄이세요.</p>
                )}
                <button
                  className="rounded-lg bg-teal-800 px-4 py-2 text-white disabled:opacity-50"
                  disabled={
                    !proposal.trim() || proposal.trim() === match.before.trim() || body.length > 30000
                  }
                  onClick={() => prepare(('개정 전후 비교표 · ' + match.policy.title).slice(0, 150), body)}
                >
                  비교표와 개정안 결재 준비
                </button>
              </>
            )}
          </>
        )}
      </div>
    </details>
  )
}
