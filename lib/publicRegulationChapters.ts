import pages from '@/lib/sourcePages.json'

export type PublicRegulationKind = keyof typeof pages
export const publicRegulationRequest = '공개 규정집 장별 초안'
export const publicCriterionRequest = '기준별 샘플 규정 초안'

const titles = [
  '환자안전보장활동', '진료전달체계와 평가', '환자진료', '의약품관리', '환자권리존중 및 보호',
  '질 향상 및 환자안전 활동', '감염관리', '경영 및 조직운영', '인적자원관리', '시설 및 환경관리',
  '의료정보·의무기록 관리', '성과관리',
]

export function publicChapters(kind: PublicRegulationKind) {
  return titles.flatMap((title, index) => {
    const no = String(index + 1)
    const rows = pages[kind].filter((row) => row.no.split('.')[0] === no)
    return rows.length ? [{ no, title, rows }] : []
  })
}
