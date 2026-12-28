type Source = { no: string; title: string; standard: number; guide: number; topics: string[] }

export function standardDraft(title: string, refs: Source[], notes: string) {
  const empty = '[확인 필요]'
  const checklist = {
    title: title.replace(/\s*(규정집|규정|지침서|점검표)$/, '') + ' 점검표',
    body: [
      '점검일  __________      점검 부서  __________      점검자  __________',
      '적용 여부를 확인한 뒤 증빙 위치와 후속 조치를 기록하세요.',
      ...refs.map((x) =>
        [
          x.no + '  ' + x.title,
          '□ 확인   □ 보완   □ 미해당    증빙 / 사유  ____________________',
          '조치 내용  ____________________   담당  ________   기한  ________',
          '기준서 PDF ' + x.standard + '쪽 · 지침서 PDF ' + x.guide + '쪽',
        ].join('\n'),
      ),
      '재점검일  __________      검토자  __________',
    ].join('\n\n'),
  }
  if (/점검표$/.test(title)) return [checklist]
  if (!/규정|지침/.test(title)) return [{ title, body: notes || empty }]
  const body = [
    '1. 목적',
    title + '에 따른 부서별 책임과 업무 절차, 증빙 관리 방법을 정한다.',
    '2. 적용 범위와 용어',
    '대상 부서 및 제외 대상  ' + empty + '\n기관 내 용어와 정의  ' + empty,
    '3. 책임과 권한',
    '담당자는 수행 내역과 관련 자료를 정리하고 검토자는 누락 사항과 개선 결과를 확인한다.\n담당 직책 및 보고 경로  ' +
      empty,
    '4. 기준별 업무 절차',
    ...refs.map((x) =>
      [
        x.no + '  ' + x.title,
        '근거 확인  기준서 PDF ' + x.standard + '쪽 · 지침서 PDF ' + x.guide + '쪽',
        x.topics.length ? '지침서 검토 키워드  ' + x.topics.join(', ') : '',
        '적용 조건 및 수행 절차  ' + empty,
        '수행 주기, 책임자 및 기록 위치  ' + empty,
      ]
        .filter(Boolean)
        .join('\n'),
    ),
    '5. 병원 운영 절차 및 예외 사항',
    notes || empty,
    '6. 기록 및 개정 관리',
    '관련 서식, 보관 부서 및 보관 기간  ' + empty + '\n개정 사유, 변경 내용 및 승인 기록  ' + empty,
    '이 초안은 기준 색인을 이용해 구성했습니다. 적용 여부와 세부 절차는 해당 지침서 원문 및 병원 운영 방식과 대조하세요.',
  ].join('\n\n')
  return [{ title, body }, checklist]
}
