// Only these exact, non-clinical preset requests can reach free Gemini.
export const publicGeminiPresets = [
  '운영위원회 회의록',
  '규정관리 점검표',
  '직원교육 참석 기록표',
] as const

export function publicGeminiTitle(request: string) {
  return publicGeminiPresets.find((title) => request === title + ' 만들어줘')
}
