export const minuteFields = ['일시', '장소', '참석자', '안건', '논의 내용', '의결 사항', '후속 조치 및 담당자·기한', '작성자 및 검토자', '회의 구분 및 차수', '지난 회의 개선사항', '다음 회의 일정']

export function parseRequest(input: string) {
  const title = input.trim().replace(/\s*(?:만들어|작성해|생성해)\s*(?:줘|주세요)[.!?]*$/, '').trim()
  if (/회의\s*록$/.test(title)) return { title, type: 'other' as const }
  if (/규정\s*집$/.test(title)) return { title, type: 'regulation' as const }
  return null
}

export function minutesBody(notes: Record<string, string>) {
  return minuteFields.map(field => field + '    ' + (notes[field]?.trim() || '[확인 필요]')).join('\n\n')
}

export function draftMinutes(hospital: string, title: string, notes: Record<string, string>) {
  const sections = minuteFields.map(field => '## ' + field + '\n' + (notes[field]?.trim() || '[확인 필요]'))
  return ['[검토용 초안] 실제 회의 기록과 대조한 후 확정하세요.', '# ' + title, hospital, ...sections].join('\n\n')
}
