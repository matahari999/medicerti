import { createClient } from '@supabase/supabase-js'
import { getCatalog } from '@/lib/standardCatalog'
import type { PublicRegulationKind } from '@/lib/publicRegulationChapters'

type Criterion = { no: string; title: string; guide: number; standard: number; topics: string[] }
type Chunk = { id: string; source_id: string | null; source_title: string; reg_code: string | null; reg_title: string | null; page_from: number | null; page_to: number | null; content: string }

// This is the owner's registered 2025 sample set, not arbitrary uploads or tenant documents.
const nursingSamples = [
  '제1장 환자안전보장활동_250810', '제2장 진료전달체계와 평가_250810',
  '제3장 환자진료_250810', '제4장 의약품 관리 규정_250810',
  '제5장 환자 권리존중 및 보호_250810', '제6장 질향상 및 환자안전 활동_250810',
  '제7장 감염관리_250810', '제8장 경영 및 조직_250810',
  '제9장 인적자원관리 수정_250829', '제10장 시설 및 환경관리 수정_250630',
  '제11장 의료정보 의무기록관리_250810', '제12장 성과관리- 250810',
]
const fields = 'id,source_id,source_title,reg_code,reg_title,page_from,page_to,content'
const genericSections = [
  ['목적', /목\s*적|Purpose/i],
  ['적용범위', /적\s*용\s*범\s*위|Scope/i],
  ['용어의 정의', /용\s*어\s*(?:의\s*)?정\s*의|Definition/i],
  ['책임과 권한', /책\s*임|권\s*한|Responsibilit/i],
  ['규정 및 절차', /규\s*정\s*(?:및\s*)?절\s*차|업\s*무\s*절\s*차|Procedure/i],
  ['관련 서식 및 기록', /관\s*련\s*서\s*식|관\s*련\s*기\s*록|부\s*록|서\s*식/i],
  ['개정 및 승인', /개\s*정\s*(?:이\s*력|일)|승\s*인/i],
] as const
const normalized = (text: string) => text.replace(/[^가-힣a-zA-Z0-9]/g, '').toLowerCase()
function overlaps(a: string, b: string) {
  const x = normalized(a), y = normalized(b)
  return x.length >= 3 && y.length >= 3 && (
    x.includes(y) || y.includes(x) || Array.from({ length: Math.max(0, x.length - 2) }, (_, i) => x.slice(i, i + 3)).some((word) => y.includes(word))
  )
}

export function matchSampleRows(rows: Chunk[], criterion: Criterion, itemTitle: string) {
  const exact = rows.filter((row) => row.reg_code === criterion.no && row.reg_title && !/표지|목차/.test(row.reg_title)
    && (overlaps(row.reg_title, criterion.title) || overlaps(row.reg_title, itemTitle)))
  const ids = new Set(exact.map((row) => row.source_id))
  if (ids.size !== 1 || !exact.length) return []
  return exact
}

export function guidelineExtract(rows: Chunk[], criterion: Criterion, itemTitle: string) {
  const number = criterion.no.replace(/\./g, '\\.')
  const pattern = new RegExp('(?:^|[^0-9.])' + number + '(?![0-9.])', 'g')
  for (const row of rows) {
    if (row.reg_code && row.reg_code !== criterion.no) continue
    const body = row.content.replace(/\s+/g, ' ')
    for (const m of body.matchAll(pattern)) {
      const pos = m.index ?? 0
      const around = body.slice(Math.max(0, pos - 60), pos + 220)
      if (!overlaps(around, criterion.title) && !overlaps(around, itemTitle)) continue
      return { title: row.source_title, pages: row.page_from == null ? '' : String(row.page_from) + (row.page_to && row.page_to !== row.page_from ? '–' + row.page_to : ''), text: body.slice(Math.max(0, pos - 60), pos + 950) }
    }
  }
  return null
}

export async function criterionReferences(kind: PublicRegulationKind, chapter: string, criterion: Criterion, includeRaw: boolean, guidelineOnly = false) {
  const item = getCatalog(kind).chapters.find((ch) => ch.chapterNumber === chapter)?.items.find((it) => it.itemNumber === criterion.no)
  const suggestions = item ? { documents: item.requiredDocuments, forms: item.requiredForms, checklists: item.requiredChecklists, evidence: item.requiredEvidence } : null
  let sample: { status: 'not_found' | 'matched' | 'not_available' | 'error'; sections: string[]; raw?: string; source?: string; truncated?: boolean; coverage?: { topic: string; present: boolean }[] } = {
    status: kind === 'nursing' ? 'not_found' : 'not_available', sections: [],
  }
  let guideline: ReturnType<typeof guidelineExtract> = null
  const diagnostic = { envReady: false, sampleRows: 0, guideRows: 0, sampleError: '', guideError: '' }
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !key) throw Error()
    diagnostic.envReady = true
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
    const guideTitle = kind === 'nursing' ? '4주기 요양병원 인증기준 (Ver. 4.1)' : '6주기 정신의료기관 평가기준'
    const guideQuery = db.from('reference_chunks').select(fields).eq('source_kind', 'guideline')
      .eq('source_title', guideTitle).ilike('content', '%' + criterion.no + '%')
      .or('hospital_type.is.null,hospital_type.eq.' + (kind === 'nursing' ? 'long_term_care' : 'psychiatric'))
      .order('page_from').order('id').limit(80).abortSignal(AbortSignal.timeout(6500))
    const sampleTitle = nursingSamples[Number(chapter) - 1]
    const sampleQuery = () => !guidelineOnly && kind === 'nursing' && sampleTitle
      ? db.from('reference_chunks').select(fields).eq('source_kind', 'uploaded_pdf')
        .eq('source_title', sampleTitle).eq('reg_code', criterion.no)
        .or('hospital_type.is.null,hospital_type.eq.long_term_care')
        .order('page_from').order('id').limit(32).abortSignal(AbortSignal.timeout(6500))
      : Promise.resolve({ data: [], error: null })
    const guideResult = await guideQuery
    let sampleResult = await sampleQuery()
    // A transient authentication-claims failure is retried once using the same narrowly scoped query.
    if (sampleResult.error?.code === 'PGRST303') sampleResult = await sampleQuery()
    diagnostic.sampleRows = sampleResult.data?.length ?? 0
    diagnostic.guideRows = guideResult.data?.length ?? 0
    diagnostic.sampleError = sampleResult.error?.code ?? ''
    diagnostic.guideError = guideResult.error?.code ?? ''
    if (!guideResult.error) guideline = guidelineExtract((guideResult.data ?? []) as Chunk[], criterion, item?.itemTitle ?? '')
    if (sampleResult.error) sample.status = 'error'
    else if (kind === 'nursing') {
      const matched = matchSampleRows((sampleResult.data ?? []) as Chunk[], criterion, item?.itemTitle ?? '')
      if (matched.length) {
        const text = matched.map((row) => row.content).join('\n\n')
        // Shared users see only a list of known generic section names, never source text, identifying
        // metadata or sample-specific wording. The source text is accessible to platform admins only.
        const sections = genericSections.filter(([, pattern]) => pattern.test(text)).map(([label]) => label)
        sample = { status: 'matched', sections }
        if (includeRaw) {
          sample.raw = text.slice(0, 20000)
          sample.source = matched[0].source_title
          sample.truncated = text.length > 20000 || matched.length >= 32
          sample.coverage = criterion.topics.map((topic) => ({ topic, present: normalized(text).includes(normalized(topic)) }))
        }
      }
    }
  } catch {
    if (kind === 'nursing') sample.status = 'error'
  }
  return { sample, guideline, suggestions, diagnostic }
}
