import { createClient } from '@/lib/supabase/server'
import { digest, service, state, scan } from '@/lib/regulationWatch'
import { z } from 'zod'

export const maxDuration = 120
const response = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
  if (!token) return response({ error: 'unauthorized' }, 401)
  try {
    const db = service(),
      old = await state(db)
    if (digest(token) !== old.hash) return response({ error: 'unauthorized' }, 401)
    const result = await scan(db, old)
    return response(result, result.failed.length ? 503 : 200)
  } catch {
    return response({ error: 'Monitor unavailable' }, 500)
  }
}

export async function GET(req: Request) {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  const id = new URL(req.url).searchParams.get('hospital')
  if (!user || !z.string().uuid().safeParse(id).success)
    return response({ error: '로그인과 병원 선택이 필요합니다.' }, 401)
  const { data: member } = await db
    .from('hospital_members')
    .select('role')
    .eq('hospital_id', id)
    .eq('user_id', user.id)
    .eq('status', 'active')
    .in('role', ['admin', 'manager'])
    .maybeSingle()
  if (!member) return response({ error: '문서 관리 권한이 필요합니다.' }, 403)
  const { data: h } = await db
    .from('hospitals')
    .select('type')
    .eq('id', id)
    .eq('status', 'active')
    .maybeSingle()
  if (!h || !['long_term_care', 'nursing', 'psychiatric'].includes(h.type))
    return response({ error: '병원 상태를 확인하세요.' }, 403)
  const kind = h.type === 'psychiatric' ? 'psychiatric' : 'nursing'
  try {
    const { checked, failed, sources, events } = await state(service())
    const { data: policies, error } = await db
      .from('managed_documents')
      .select('id,title,content,status,version_number,updated_at')
      .eq('hospital_id', id)
      .eq('doc_type', 'regulation')
      .neq('status', 'archived')
      .order('updated_at', { ascending: false })
    if (error) throw error
    return response({
      checked,
      failed,
      sources: sources.filter((r) => r.kind === 'all' || r.kind === kind),
      events: events.filter((x) => x.after.kind === 'all' || x.after.kind === kind),
      policies,
    })
  } catch {
    return response({ error: '변경 이력 또는 규정집을 읽을 수 없습니다.' }, 503)
  }
}
