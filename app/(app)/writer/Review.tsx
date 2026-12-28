'use client'

import { useEffect, useState, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'

type Row = {
  id: string
  title: string
  body: string
  due_date: string
  reviewer_id: string
  author_id: string
  decision: 'pending' | 'approved' | 'returned'
}
const btn = 'rounded-lg border bg-white px-3 py-2 text-sm disabled:opacity-50'
export default function Review({
  hospitalId,
  userId,
  draft,
}: {
  hospitalId: string
  userId: string
  draft?: { title: string; body: string }
}) {
  const db = useMemo(() => createClient(), [])
  const [people, setPeople] = useState<{ member_id: string; member_email: string }[]>([])
  const [rows, setRows] = useState<Row[]>([])
  const [month, setMonth] = useState(() =>
    new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 7),
  )
  const [msg, say] = useState('')
  const [busy, setBusy] = useState(false)
  const [tick, reload] = useState(0)
  useEffect(() => {
    let live = true
    if (!month) return
    const next = new Date(month + '-01T00:00Z')
    next.setUTCMonth(next.getUTCMonth() + 1)
    setRows([])
    Promise.all([
      db.rpc('writer_members', { org: hospitalId }),
      db
        .from('writer_reviews')
        .select('*')
        .eq('hospital_id', hospitalId)
        .gte('due_date', month + '-01')
        .lt('due_date', next.toISOString().slice(0, 10))
        .order('due_date'),
    ]).then(([p, r]) => {
      if (!live) return
      if (p.error || r.error) {
        say('결재 연결을 확인하세요. 관리자에게 DB 마이그레이션과 권한 확인을 요청하세요.')
        return
      }
      setPeople(p.data || [])
      setRows(r.data || [])
    })
    return () => {
      live = false
    }
  }, [db, hospitalId, month, tick])
  async function save(values: FormData | { id: string; decision: string }) {
    setBusy(true)
    try {
      const insert = values instanceof FormData
      const q = insert
        ? db.from('writer_reviews').insert({
            hospital_id: hospitalId,
            title: draft?.title,
            body: draft?.body,
            reviewer_id: values.get('reviewer'),
            due_date: values.get('due'),
          })
        : db
            .from('writer_reviews')
            .update({ decision: values.decision })
            .eq('hospital_id', hospitalId)
            .eq('id', values.id)
            .eq('decision', 'pending')
      const { error } = await q.select('id').single()
      if (error) throw error
      if (insert) setMonth(String(values.get('due')).slice(0, 7))
      say('저장했습니다.')
      reload((t) => t + 1)
    } catch {
      say('저장하지 못했습니다. 소속, 권한, 처리 상태를 확인하세요.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <details id="review" className="rounded-xl border bg-white p-5">
      <summary className="cursor-pointer font-bold">
        월별 결재 업무 · {month} · 대기 {rows.filter((r) => r.decision === 'pending').length}건
      </summary>
      <p role="status" className="my-2 text-sm">
        {msg}
      </p>
      {draft && (
        <form
          className="my-4 space-y-2"
          onSubmit={(e) => {
            e.preventDefault()
            void save(new FormData(e.currentTarget))
          }}
        >
          <p className="text-sm">
            「{draft.title}」의 제목과 본문만 서버에 저장해 지정한 직원에게 보냅니다. 양식과 이후 수정은
            포함되지 않습니다.
          </p>
          <select name="reviewer" className={btn} required>
            <option value="">결재자 선택</option>
            {people
              .filter((p) => p.member_id !== userId)
              .map((p) => (
                <option key={p.member_id} value={p.member_id}>
                  {p.member_email}
                </option>
              ))}
          </select>
          <label>
            {' '}
            기한 <input className={btn} type="date" name="due" required />
          </label>
          <button disabled={busy} className={btn}>
            검토 요청
          </button>
        </form>
      )}
      <input
        aria-label="조회 월"
        type="month"
        value={month}
        onChange={(e) => {
          if (e.target.value) setMonth(e.target.value)
        }}
        className={btn}
      />
      <button className={btn} onClick={() => reload((t) => t + 1)}>
        새로고침
      </button>
      {rows.map((r) => (
        <details key={r.id} className="mt-3 rounded-lg border p-3">
          <summary>
            {r.due_date} · {r.title} · {{ approved: '승인', pending: '대기', returned: '반려' }[r.decision]}
          </summary>
          <p className="text-xs">
            {[r.author_id, r.reviewer_id]
              .map((id) => people.find((x) => x.member_id === id)?.member_email || '비활성')
              .join(' → ')}
          </p>
          <pre className="my-3 whitespace-pre-wrap break-words">{r.body}</pre>
          {r.reviewer_id === userId &&
            r.decision === 'pending' &&
            ['approved', 'returned'].map((d) => (
              <button className={btn} key={d} disabled={busy} onClick={() => save({ id: r.id, decision: d })}>
                {d === 'approved' ? '승인' : '반려'}
              </button>
            ))}
        </details>
      ))}
    </details>
  )
}
