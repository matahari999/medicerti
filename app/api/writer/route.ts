import { evidence } from '@/lib/writerEvidence'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { publicGeminiTitle } from '@/lib/publicGeminiPresets'
import pages from '@/lib/sourcePages.json'
import { generatePublicRegulation } from '@/lib/publicRegulation'
import { publicRegulationRequest, publicCriterionRequest } from '@/lib/publicRegulationChapters'

export const maxDuration = 120
const input = z.object({
  preview: z.boolean().optional(),
  chapter: z.string().regex(/^(?:[1-9]|1[0-2])$/).optional(),
  criterion: z.string().regex(/^\d{1,2}\.\d{1,2}(?:\.\d{1,2})?$/).optional(),
  hospitalId: z.string().uuid(),
  request: z.string().trim().min(2).max(500),
  notes: z.string().max(16000),
  previous: z.string().max(30000),
  numbers: z.array(z.string().max(12)).max(12),
})

export async function POST(req: Request) {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) return Response.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  const parsed = input.safeParse(await req.json().catch(() => null))
  if (!parsed.success)
    return Response.json(
      { error: '요청은 500자, 자료는 16,000자, 이전 초안은 30,000자까지 입력하세요.' },
      { status: 400 },
    )
  const { hospitalId, request, notes, previous, numbers } = parsed.data
  const { data: member } = await db
    .from('hospital_members')
    .select('role')
    .eq('hospital_id', hospitalId)
    .eq('user_id', user.id)
    .eq('status', 'active')
    .in('role', ['admin', 'manager'])
    .maybeSingle()
  if (!member) return Response.json({ error: '소속 병원의 작성 권한이 필요합니다.' }, { status: 403 })
  const { data: h } = await db
    .from('hospitals')
    .select('type')
    .eq('id', hospitalId)
    .eq('status', 'active')
    .maybeSingle()
  const kind = h?.type === 'long_term_care' ? 'nursing' : h?.type
  if (kind !== 'nursing' && kind !== 'psychiatric')
    return Response.json({ error: '병원 종별과 활성 상태를 확인하세요.' }, { status: 400 })
  if (parsed.data.criterion && !parsed.data.chapter)
    return Response.json({ error: '장과 기준을 함께 선택하세요.' }, { status: 400 })
  if (parsed.data.chapter) {
    const criterion = parsed.data.criterion
    if (parsed.data.preview || request !== (criterion ? publicCriterionRequest : publicRegulationRequest) || notes.trim() || previous.trim() || numbers.length)
      return Response.json({ error: '장별 규정집은 공개 기준과 법령만 사용합니다. 사용자 자료는 전송할 수 없습니다.' }, { status: 400 })
    let includeRaw = false
    if (criterion) {
      const { data: profile } = await db.from('profiles').select('is_platform_admin').eq('id', user.id).maybeSingle()
      includeRaw = (profile as { is_platform_admin?: boolean } | null)?.is_platform_admin === true
    }
    return generatePublicRegulation(kind, parsed.data.chapter, criterion, includeRaw)
  }
  const source = pages[kind as keyof typeof pages].filter((x) => numbers.includes(x.no))
  if (source.length !== numbers.length)
    return Response.json({ error: '기준을 다시 선택하세요.' }, { status: 400 })
  const preview = parsed.data.preview === true
  const title = publicGeminiTitle(request)
  if (!preview && (!title || notes.trim() || previous.trim()))
    return Response.json(
      { error: '무료 Gemini는 지정된 비기밀 빈 서식만 작성합니다. 메모와 기존 문서는 직접 작성하세요.' },
      { status: 400 },
    )
  // Evidence can contain uploaded/internal documents. Never include it in a Gemini request.
  const basis = await evidence(kind, preview ? request : title!, source)
  if (preview) return Response.json(basis, { headers: { 'Cache-Control': 'no-store' } })

  const key = process.env.GEMINI_API_KEY?.trim()
  if (!key) return Response.json({ error: '관리자가 Gemini 연결을 설정해야 합니다.' }, { status: 503 })

  try {
    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        cache: 'no-store',
        signal: AbortSignal.timeout(45000),
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: '한국어 일반 행정문서의 빈 서식 한 개만 작성한다. 병원명, 이름, 일시, 실제 참석·의결·교육 내용 등 모든 실제 값은 빈 작성란 또는 [직접 입력]으로 둔다. 임상 판단, 의료 조언, 치료·간호·감염관리 절차, 법적 의무에 관한 단정은 작성하지 않는다. 공개 기준은 제목과 페이지 색인에 불과하며 원문 검토를 주장하지 않는다. 본문은 일반 텍스트로 작성한다.',
            }],
          },
          contents: [{
            parts: [{
              text: JSON.stringify({
                // The title comes from a fixed allowlist, and references from the static public index.
                title,
                references: source.map(({ no, title, standard, guide }) => ({ no, title, standard, guide })),
              }),
            }],
          }],
          generationConfig: {
            maxOutputTokens: 4096,
            responseMimeType: 'application/json',
            responseJsonSchema: {
              type: 'object',
              properties: { body: { type: 'string' } },
              required: ['body'],
              additionalProperties: false,
            },
          },
        }),
      },
    )
    if ([401, 403].includes(response.status))
      return Response.json({ error: 'Gemini 인증에 실패했습니다. 관리자에게 연결 확인을 요청하세요.' }, { status: 503 })
    if (response.status === 429)
      return Response.json({ error: '무료 Gemini 요청 한도에 도달했습니다. 잠시 후 다시 시도하세요.' }, { status: 429 })
    if (!response.ok) throw Error()
    const result = await response.json()
    const candidate = result.candidates?.[0]
    if (candidate?.finishReason !== 'STOP') throw Error()
    const text = candidate.content?.parts
      ?.filter((part: { thought?: boolean; text?: string }) => !part.thought && typeof part.text === 'string')
      .map((part: { text: string }) => part.text)
      .join('')
    const { body } = z.object({ body: z.string().trim().min(1).max(30000) }).parse(JSON.parse(text))
    const docs = [{ title: title!, body: body + '\n\n일반 빈 서식 · 적용 전 담당자가 직접 검토하고 작성하세요.' }]
    return Response.json({ docs, basis }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json(
      { error: '완전한 Gemini 응답을 받지 못했습니다. 잠시 후 다시 시도하세요.' },
      { status: 502 },
    )
  }
}
