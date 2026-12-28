import { createHash } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { law, notices } from './writerEvidence'
import { affected, compareSources, type Rule, type Watch, type Change } from './regulationChange'

export const digest = (s: string) => createHash('sha256').update(s).digest('hex')
const infection = ['감염', '손위생', '소독', '멸균', '세탁물']
const fire = ['소방', '화재', '피난', '대피', '소화기']
const accreditation = ['인증', '규정관리', '평가', '개정', '운영위원회', '질향상']
const targets: [string, Record<string, string[]>, Rule['kind']][] = [
  ['의료법', { '22': ['의무기록', '진료기록', '기록부'], '47': infection, '58': accreditation }, 'all'],
  [
    '의료법 시행규칙',
    {
      '43': infection,
      '44': ['감염관리위원회', '감염관리'],
      '45': ['감염관리위원회', '위원회운영'],
      '46': ['감염관리실', '감염관리'],
    },
    'all',
  ],
  ['화재의 예방 및 안전관리에 관한 법률', { '24': fire, '37': fire }, 'all'],
  ['소방시설 설치 및 관리에 관한 법률', { '12': fire, '22': fire }, 'all'],
  [
    '정신건강증진 및 정신질환자 복지서비스 지원에 관한 법률',
    { '2': ['인권', '환자권리', '정신질환'], '75': ['격리', '강박', '신체제한'] },
    'psychiatric',
  ],
]

export function service() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
type Stored = Watch & { hash: string }
const bucket = (db: ReturnType<typeof service>) => db.storage.from('regulation-watch')
export async function state(db: ReturnType<typeof service>): Promise<Stored> {
  const { data, error } = await bucket(db).download('watch.json', { cacheNonce: Date.now().toString() })
  if (error) throw error
  return JSON.parse(await data.text())
}

async function collect() {
  const sources: Rule[] = [],
    failed: string[] = []
  await Promise.all([
    ...targets.map(async ([name, map, kind]) => {
      const numbers = Object.keys(map)
      const row = await law(name, numbers, true)
      if (!row.articles || !row.url) {
        failed.push(name)
        return
      }
      for (const [i, text] of row.articles.entries()) {
        const no = numbers[i],
          key = name + ' 제' + no + '조'
        sources.push({
          key,
          kind,
          label: key + ' · ' + row.label.split(' · ')[1],
          url: row.url + '/제' + no + '조',
          text,
          topics: map[no],
          version: digest(key + text.replace(/\s/g, '')),
        })
      }
    }),
    ...(['nursing', 'psychiatric'] as const).map(async (kind) => {
      const rows = await notices(kind, true)
      if (!rows[0]?.revision) {
        failed.push('인증원 ' + (kind === 'nursing' ? '요양' : '정신'))
        return
      }
      for (const row of rows) {
        if (!row.url || !row.revision) continue
        const key = 'notice:' + kind + ':' + row.url
        const topics = /감염/.test(row.label)
          ? infection
          : /화재|소방/.test(row.label)
            ? fire
            : [
                ...accreditation,
                ...(/기준|지침/.test(row.label)
                  ? ['규정', '환자안전', '감염', '소방', '교육', '기록', '환자권리']
                  : []),
              ]
        sources.push({
          key,
          kind,
          label: row.label,
          text: row.text,
          url: row.url,
          topics,
          version: digest(key + row.label + row.revision),
        })
      }
    }),
  ])
  return { sources, failed }
}

export async function notify(db: ReturnType<typeof service>, changes: Change[]) {
  if (!changes.length) return 0
  const { data, error } = await db
    .from('hospital_members')
    .select('user_id,hospital_id,hospitals!inner(type,status)')
    .eq('status', 'active')
    .eq('hospitals.status', 'active')
    .in('role', ['admin', 'manager'])
    .not('user_id', 'is', null)
  if (error) throw error
  const impacts = new Map<string, string>()
  for (const hospitalId of new Set(data.map((row) => row.hospital_id))) {
    const { data: docs, error: failure } = await db
      .from('managed_documents')
      .select('id,title,content,status,version_number,updated_at')
      .eq('hospital_id', hospitalId)
      .eq('doc_type', 'regulation')
      .neq('status', 'archived')
    for (const change of changes) {
      const matches = affected(change.after, docs ?? [])
      const count = new Set(matches.map((m) => m.policy.id)).size
      impacts.set(
        hospitalId + change.id,
        failure
          ? '규정 대조 실패 · 직접 확인 필요'
          : '관련 규정 ' + count + '건 · 후보 문구 ' + matches.length + '개',
      )
    }
  }
  const records = changes.flatMap((change) =>
    data.flatMap((member) => {
      const hospital = Array.isArray(member.hospitals) ? member.hospitals[0] : member.hospitals
      const kind = hospital.type === 'long_term_care' ? 'nursing' : hospital.type
      if (!['nursing', 'psychiatric'].includes(kind) || !['all', kind].includes(change.after.kind)) return []
      const hex = digest([member.hospital_id, member.user_id, change.id].join(':'))
      return [
        {
          id: [
            hex.slice(0, 8),
            hex.slice(8, 12),
            '4' + hex.slice(13, 16),
            '8' + hex.slice(17, 20),
            hex.slice(20, 32),
          ].join('-'),
          user_id: member.user_id,
          hospital_id: member.hospital_id,
          type: 'system',
          severity: 'warning',
          title: '법령·인증 기준 변경 검토',
          message: impacts.get(member.hospital_id + change.id) + ' · ' + change.after.label,
          link: '/writer?hospital=' + member.hospital_id + '&change=' + change.id + '#watch',
        },
      ]
    }),
  )
  if (records.length) {
    const result = await db
      .from('notifications')
      .upsert(records, { onConflict: 'id', ignoreDuplicates: true })
    if (result.error) throw result.error
  }
  return records.length
}

export async function scan(db: ReturnType<typeof service>, old: Stored) {
  const { sources, failed } = await collect()
  const checked = new Date().toISOString()
  const changes = compareSources(old.sources, sources, checked).map((x) => ({
    ...x,
    id: digest(old.checked + x.id),
  }))
  const merged = new Map(old.sources.map((r) => [r.key, r]))
  for (const r of sources) merged.set(r.key, r)
  const next: Stored = {
    hash: old.hash,
    checked,
    failed,
    sources: [...merged.values()],
    events: [...changes, ...old.events].slice(0, 100),
  }
  const count = await notify(db, changes)
  const result = await bucket(db).update('watch.json', JSON.stringify(next), {
    contentType: 'application/json',
    cacheControl: '0',
  })
  if (result.error) throw result.error
  return { checked, failed, sources: sources.length, changes: changes.length, notifications: count }
}
