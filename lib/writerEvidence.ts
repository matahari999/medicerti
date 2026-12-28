import { createClient } from '@supabase/supabase-js'

type Kind = 'nursing' | 'psychiatric'
type Section = { no: string; title: string }
type Entry = {
  label: string
  url?: string
  text: string
  warning?: boolean
  articles?: string[]
  revision?: string
}
const board = 'https://www.koiha.or.kr/web/kr/community/notice_board.do'
const clean = (s: string) =>
  s
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10)

async function read(url: string, options: RequestInit = {}) {
  const r = await fetch(url, { ...options, cache: 'no-store', signal: AbortSignal.timeout(5000) })
  if (!r.ok) throw Error()
  return r
}

export async function law(name: string, articles: string[], monitor = false): Promise<Entry> {
  const url = 'https://www.law.go.kr/법령/' + name
  try {
    const page = await (await read(url)).text()
    const seq = page.match(/name="lsiSeq" value="(\d+)"/)?.[1]
    const date = page.match(/name="efYd" value="(\d{8})"/)?.[1]
    if (!seq || !date || date > today().replaceAll('-', '')) throw Error()
    const raw = clean(
      await (
        await read(
          'https://www.law.go.kr/LSW/lsInfoR.do?lsiSeq=' +
            seq +
            '&efYd=' +
            date +
            '&chrClsCd=010202&urlMode=lsInfoP',
        )
      ).text(),
    )
    const stamp = raw.match(/시행\s*(\d{4})\.\s*(\d+)\.\s*(\d+)\./)
    if (
      !stamp ||
      stamp
        .slice(1)
        .map((n) => n.padStart(2, '0'))
        .join('') !== date ||
      !raw.slice(0, 500).replace(/\s/g, '').includes(name.replace(/\s/g, ''))
    )
      throw Error()
    const parts = raw.split(/(?=제\d+조(?:의\d+)?\()/)
    const extracts = articles.map((no) => parts.find((p) => p.startsWith('제' + no + '조(')))
    if (extracts.some((p) => !p)) throw Error()
    return {
      ...(monitor ? { articles: extracts.map((p) => p!.trim()) } : {}),
      label: name + ' · 시행 ' + date + ' · ' + articles.map((n) => '제' + n + '조').join(', '),
      url,
      text: extracts.map((p) => p!.slice(0, 1000) + (p!.length > 1000 ? ' …[이하 생략]' : '')).join('\n'),
    }
  } catch {
    return { label: name, url, text: '현행 조문 조회 실패. 원문과 시행일 확인 필요', warning: true }
  }
}

export async function notices(kind: Kind, monitor = false): Promise<Entry[]> {
  try {
    const json = await (
      await read('https://www.koiha.or.kr/web/contents/board/list.do', {
        method: 'POST',
        headers: { AJAX: 'true' },
        body: new URLSearchParams({ boardCd: 'notice', limitRecords: '50', pageNo: '1' }),
      })
    ).json()
    if (String(json.resultCode) !== '0' || !json.records?.length) throw Error()
    type Notice = {
      tit: string
      publicStDt: string
      content: string
      boardId: string
      modDt?: string
      repsFileId?: string
    }
    const target = kind === 'nursing' ? /요양병원/ : /정신의료기관|정신병원/
    const rows = (json.records as Notice[])
      .filter((x) => target.test(x.tit) && /기준|개정|공표|조사|인증|평가|지침/.test(x.tit))
      .sort((a, b) => b.publicStDt.localeCompare(a.publicStDt))
      .slice(0, monitor ? 50 : 5)
    if (!rows.length) throw Error()
    return rows.map((x) => {
      const title = clean(x.tit).replaceAll('&#40;', '(').replaceAll('&#41;', ')').slice(0, 130)
      const excerpt = (x.content ?? '')
        .split(/\r?\n/)
        .map(clean)
        .filter(
          (line) =>
            /^(?:□|○|·|-)?\s*(?:적용|대상|시행|주요 변경|개정 내용)/.test(line) &&
            !/@|\d{2,3}-\d{3,4}-\d{4}/.test(line),
        )
        .slice(0, 4)
      return {
        ...(monitor ? { revision: JSON.stringify([x.modDt, x.repsFileId, x.content]) } : {}),
        label: '인증원 공지 ' + x.publicStDt.slice(0, 10) + ' · ' + title,
        url:
          'https://www.koiha.or.kr/web/kr/community/notice_view.do?boardCd=notice&boardId=' +
          encodeURIComponent(x.boardId),
        text: [...excerpt, '공지 일부 발췌 · 조사 종류와 첨부 원문 확인 필요'].join('\n').slice(0, 550),
      }
    })
  } catch {
    return [
      {
        label: '의료기관평가인증원',
        url: board,
        text: '공개 공지 최신본 미확인 · 첨부 지침과 적용일 대조 필요',
        warning: true,
      },
    ]
  }
}

type Chunk = {
  source_kind: string
  source_title: string
  reg_title: string | null
  reg_code: string | null
  content: string
}
const topics =
  '감염관리위원회 감염관리실 감염감시 손위생 보호구 세척 소독 멸균 세탁물 폐기물 노출 격리 강박 환경관리 소방훈련 화재 대피 피난 소화기 비상연락 야간 당직 낙상 욕창 투약 환자확인 위험평가 위원회 의결 회의록 교육 기록 보관 보고 모니터링 개선활동 결과보고'.split(
    ' ',
  )

export function rank(rows: Chunk[], query: string, sections: Section[], kind: Kind): Entry[] {
  const words = [
    ...new Set(
      (query + ' ' + sections.map((x) => x.title.split(' ')[0]).join(' ')).match(/[가-힣]{2,}/g) ?? [],
    ),
  ].filter((x) => !/^(규정집|지침서?|사례집|만들어줘|규정|수행한다|관리한다|운영한다|활동을|적절히)$/.test(x))
  if (/감염/.test(query)) words.push('감염', '손위생', '소독')
  if (/화재|소방/.test(query)) words.push('화재', '피난', '소방')
  const results: Entry[] = []
  for (const group of ['guideline', 'casebook', 'uploaded_pdf']) {
    const seen = new Set<string>()
    const ranked = rows
      .filter(
        (r) =>
          r.source_kind === group &&
          (group === 'guideline'
            ? r.source_title.startsWith(kind === 'nursing' ? '4주기 요양병원' : '6주기 정신의료기관')
            : group === 'casebook'
              ? r.source_title.startsWith('기본 인증기준 규정 사례집')
              : kind === 'nursing' && nursingChapters.includes(r.source_title)),
      )
      .map((r) => {
        const heading = (r.reg_title ?? '').replace(/\s/g, '')
        const body = r.content.replace(/\s/g, '')
        const exact = group === 'uploaded_pdf' && sections.some((x) => x.no === r.reg_code)
        const score =
          (group === 'guideline'
            ? sections.filter((x) => body.includes(x.no + x.title.slice(0, 3))).length * 20
            : 0) +
          words.reduce((n, w) => n + (heading.includes(w) ? 10 : body.includes(w) ? 1 : 0), exact ? 30 : 0)
        return { r, score, body }
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
    for (const { r, body } of ranked) {
      const key = group === 'guideline' ? r.content.slice(0, 80) : r.reg_title
      if (
        group !== 'guideline' &&
        !(group === 'uploaded_pdf' && sections.some((x) => x.no === r.reg_code)) &&
        !words.some((w) => key?.replace(/\s/g, '').includes(w))
      )
        continue
      if (!key || seen.has(key) || /표지|목차/.test(key)) continue
      let text = ''
      if (group === 'guideline') {
        const terms = [...sections.map((x) => x.no + x.title.replace(/\s/g, '').slice(0, 3)), ...words]
        const focus = terms.map((w) => body.indexOf(w)).find((i) => i >= 0)
        const at = focus === undefined ? undefined : Array.from(r.content.matchAll(/\S/g))[focus]?.index
        if (at === undefined) continue
        text = r.content.slice(Math.max(0, at - 60), at + 800).replace(/\s+/g, ' ')
      } else {
        const found = topics.filter((t) => body.includes(t))
        const steps = [
          ...new Set(
            r.content
              .split(/\n/)
              .map((line) => topics.filter((t) => line.replace(/\s/g, '').includes(t)))
              .filter((items) => items.length >= 2)
              .map((items) => items.join(' · ')),
          ),
        ].slice(0, 5)
        if (!found.length) continue
        text =
          '참고용 절차 키워드 · ' +
          found.join(', ') +
          (steps.length ? '\n함께 기록된 항목\n' + steps.join('\n') : '')
      }
      seen.add(key)
      results.push({
        label:
          group === 'guideline'
            ? r.source_title + ' 발췌'
            : (group === 'casebook' ? '기본 규정 사례집' : '제공 규정집') +
              ' ' +
              (r.reg_code ?? '') +
              ' ' +
              r.reg_title?.slice(0, 50),
        text,
      })
      if (seen.size >= (group === 'uploaded_pdf' ? 7 : 3)) break
    }
  }
  return results
}

async function library(kind: Kind, q: string, sections: Section[]): Promise<Entry[]> {
  try {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data, error } = await db
      .from('reference_chunks')
      .select('source_kind,source_title,reg_title,reg_code,content')
      .in('source_title', [
        '기본 인증기준 규정 사례집 (Ver. 1.0)',
        ...(kind === 'nursing'
          ? ['4주기 요양병원 인증기준 (Ver. 4.1)', ...nursingChapters]
          : ['6주기 정신의료기관 평가기준']),
      ])
      .or('hospital_type.is.null,hospital_type.eq.' + (kind === 'nursing' ? 'long_term_care' : 'psychiatric'))
      .order('id')
      .abortSignal(AbortSignal.timeout(6500))
    if (error) throw error
    const entries = rank(data, q, sections, kind)
    const { data: updates } = await db
      .from('notices')
      .select('title,published_at,target_hospital_types')
      .eq('source', 'koiha')
      .order('published_at', { ascending: false })
      .limit(30)
      .abortSignal(AbortSignal.timeout(3000))
    for (const n of (updates ?? [])
      .filter(
        (n) =>
          !n.target_hospital_types?.length ||
          n.target_hospital_types.includes(kind) ||
          (kind === 'nursing' && n.target_hospital_types.includes('long_term_care')),
      )
      .slice(0, 4)) {
      entries.unshift({
        label: '인증원 보관 공지 ' + String(n.published_at).slice(0, 10),
        text: clean(n.title).slice(0, 150) + ' · 적용일과 첨부 확인 필요',
        url: 'https://ae.koiha.or.kr/mdl/crt/medmain.do',
      })
    }
    if (entries.length) return entries
  } catch {}
  return [{ label: '보관 자료', text: '관련 자료 미확인', warning: true }]
}

export async function evidence(kind: Kind, q: string, sections: Section[]) {
  const topic = (q + ' ' + sections.map((x) => x.title).join(' ')).replace(/\s/g, '')
  const tasks = [
    law('의료법', [
      ...(/의무기록|차트/.test(topic) ? ['22'] : []),
      ...(/감염|위생|소독/.test(topic) ? ['47'] : []),
      '58',
    ]),
  ]
  if (/감염|위생|소독/.test(topic)) tasks.push(law('의료법 시행규칙', ['43', '44', '45', '46']))
  if (/화재|피난|소방|대피/.test(topic))
    tasks.push(
      law('화재의 예방 및 안전관리에 관한 법률', ['24', '37']),
      law('소방시설 설치 및 관리에 관한 법률', ['12', '22']),
    )
  if (kind === 'psychiatric')
    tasks.push(
      law('정신건강증진 및 정신질환자 복지서비스 지원에 관한 법률', [
        '2',
        ...(/격리|강박/.test(topic) ? ['75'] : []),
      ]),
    )
  const [laws, news, refs] = await Promise.all([
    Promise.all(tasks),
    notices(kind),
    library(kind, q, sections),
  ])
  return { checked: today(), entries: [...laws, ...news, ...refs] }
}

const nursingChapters = [
  '제10장 시설 및 환경관리 수정_250630',
  '제11장 의료정보 의무기록관리_250810',
  '제12장 성과관리- 250810',
  '제1장 환자안전보장활동_250810',
  '제2장 진료전달체계와 평가_250810',
  '제3장 환자진료_250810',
  '제4장 의약품 관리 규정_250810',
  '제5장 환자 권리존중 및 보호_250810',
  '제6장 질향상 및 환자안전 활동_250810',
  '제7장 감염관리_250810',
  '제8장 경영 및 조직_250810',
  '제9장 인적자원관리 수정_250829',
]
