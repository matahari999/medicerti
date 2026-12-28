export type Rule = {
  key: string
  kind: 'all' | 'nursing' | 'psychiatric'
  label: string
  url: string
  text: string
  version: string
  topics: string[]
}
export type Change = { id: string; at: string; before?: Rule; after: Rule }
export type Policy = {
  id: string
  title: string
  content: string
  status: string
  version_number: number
  updated_at: string
}
export type Watch = { checked: string; failed: string[]; sources: Rule[]; events: Change[] }

export function compareSources(previous: Rule[], next: Rule[], at: string): Change[] {
  const old = new Map(previous.map((r) => [r.key, r]))
  return next.flatMap((after) => {
    const before = old.get(after.key)
    if (before?.version === after.version) return []
    if (
      !before &&
      (!after.key.startsWith('notice:') ||
        !previous.some((x) => x.kind === after.kind && x.key.startsWith('notice:')))
    )
      return []
    return [{ before, after, at, id: after.version }]
  })
}

export function affected(rule: Rule, policies: Policy[]) {
  const matches: { policy: Policy; line: number; before: string; hits: string[]; score: number }[] = []
  for (const policy of policies) {
    const lines = policy.content.split(/\r?\n/)
    const candidates = lines
      .map((before, i) => {
        const text = before.replace(/\s/g, '')
        const hits = rule.topics.filter((t) => text.includes(t))
        const score =
          hits.length * 3 +
          rule.topics.filter((t) => policy.title.replace(/\s/g, '').includes(t)).length +
          (text.length > 15 ? 1 : 0)
        return { policy, line: i + 1, before, hits, score }
      })
      .filter((x) => x.hits.length && x.before.trim())
      .sort((a, b) => b.score - a.score)
    if (!candidates.length && rule.topics.some((t) => policy.title.replace(/\s/g, '').includes(t))) {
      const line = lines.findIndex((x) => x.trim().length > 10)
      if (line !== -1)
        candidates.push({ policy, line: line + 1, before: lines[line], hits: ['제목 일치'], score: 1 })
    }
    matches.push(...candidates)
  }
  return matches.sort((a, b) => b.score - a.score)
}

export function amendment(rule: Rule, existing: string, prior?: Rule) {
  if (prior && !rule.key.startsWith('notice:') && prior.text !== rule.text) {
    let start = 0,
      end = 0
    const a = prior.text,
      b = rule.text
    while (start < Math.min(a.length, b.length) && a[start] === b[start]) start++
    while (end < Math.min(a.length, b.length) - start && a[a.length - end - 1] === b[b.length - end - 1])
      end++
    const left = Math.max(0, start - 12),
      right = Math.max(0, end - 12)
    const old = a.slice(left, a.length - right),
      next = b.slice(left, b.length - right)
    if (old.length >= 12 && existing.split(old).length === 2) return existing.replace(old, () => next)
  }
  const byArticle: Record<string, string> = {
    '의료법 시행규칙 제43조':
      '감염관리 담당자는 병상 규모와 기관 종별에 따른 설치 대상 여부를 확인하고 위원회와 감염관리실의 업무 분장을 문서화한다.',
    '의료법 시행규칙 제44조':
      '위원회 간사는 위원 구성 요건을 위촉 명단과 대조하고 변경 시 위촉 내역을 갱신한다.',
    '의료법 시행규칙 제45조':
      '위원회 간사는 정기·임시회의 구분과 소집 사유, 참석 인원, 의결 결과를 회의록에 기록하고 후속 조치 이행을 확인한다.',
    '의료법 시행규칙 제46조':
      '감염관리실 책임자는 배치 인력의 자격, 전담 여부, 교육 이수 내역을 확인하고 변동 사항을 관리한다.',
    '소방시설 설치 및 관리에 관한 법률 제22조':
      '시설 담당자는 자체점검 대상과 일정을 확인하고 점검 결과와 보완 이행 기록을 함께 보관한다.',
    '화재의 예방 및 안전관리에 관한 법률 제37조':
      '소방안전 담당자는 근무조별 훈련·교육 대상과 참여 내역을 대조하고 미참여자 보완 계획과 훈련 후 개선사항을 기록한다.',
  }

  const topic = rule.topics[0]
  const action =
    byArticle[rule.key] ||
    (topic === '감염' || topic.startsWith('감염')
      ? '감염관리 담당자는 위원회 구성, 전담 인력 및 교육 대상의 적용 여부를 확인하고 검토 결과와 교육 증빙을 관리한다.'
      : topic === '소방'
        ? '시설관리 담당자는 적용 대상과 점검·훈련 계획을 대조하고, 미흡 사항의 조치 기한과 재확인 결과를 기록한다.'
        : topic === '격리'
          ? '담당 부서는 제한 사유와 인권 보호 절차, 관련 기록의 누락 여부를 검토하고 미비 사항을 보고한다.'
          : topic === '의무기록'
            ? '의무기록 담당자는 작성·서명·보존 절차와 기록의 완결 여부를 점검하고 보완 내역을 관리한다.'
            : '인증 담당자는 적용 대상과 조사 시기를 확인하고 변경 기준별 담당 부서, 증빙 및 교육 계획을 갱신한다.')
  if (existing.includes(action)) return existing
  return (
    existing.trim() +
    '\n' +
    action +
    '\n' +
    rule.label +
    '의 적용 범위를 확인한 후 관련 서식과 부서별 업무 절차에 반영하고 그 결과를 문서화한다.'
  )
}

export function diffExcerpt(previous: string, current: string) {
  let i = 0
  while (i < previous.length && previous[i] === current[i]) i++
  const start = Math.max(0, i - 70)
  return [previous, current].map(
    (s) => (start ? '…' : '') + s.slice(start, start + 550) + (s.length > start + 550 ? '…' : ''),
  )
}
