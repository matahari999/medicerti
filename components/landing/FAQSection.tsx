'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Reveal } from './Reveal'

const faqs = [
  {
    q: '어떤 병원을 지원하나요?',
    a: '요양병원 4주기 Ver. 4.1과 정신의료기관 6주기 자료를 종별로 구분합니다. 개별 병원의 적용 조건은 기준서와 지침서에서 확인하세요.',
  },
  {
    q: '기존 한글 양식을 쓸 수 있나요?',
    a: '한글에서 빈 양식을 HWPX로 저장하고 {{병원명}}, {{제목}}, {{본문}} 표시를 넣으세요. 본문 표시는 단독 문단에 한 번만 넣으세요. 표시 이외의 내용은 파일에 남습니다.',
  },
  {
    q: '가입 없이 무엇을 할 수 있나요?',
    a: '첫 화면에서 운영위원회 회의록, 감염관리 규정집, 점검표를 한글 파일로 받을 수 있습니다. 증빙 준비 상태도 점검하고 인쇄할 수 있습니다.',
  },
  {
    q: 'AI에 어떤 정보가 전송되나요?',
    a: '첫 화면의 문서 체험은 병원명과 양식을 브라우저에서 처리합니다. 문서 비서의 무료 Gemini에는 지정된 일반 빈 서식 종류, 공개 기준 색인 및 장별 행정 규정집용 확인된 공개 법령 발췌만 전송됩니다. 임상 절차는 전문 담당자가 검토·작성해야 합니다. 병원 정보, 메모, 업로드 문서, 기존 초안은 보내지 않습니다. 실제 내용은 직접 작성하세요.',
  },
]

export function FAQSection() {
  const [openId, setOpenId] = useState<number | null>(0)

  return (
    <section className="font-nanum py-24 lg:py-32 bg-[#0a1830]">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal className="text-center max-w-2xl mx-auto mb-16">
          <h2 className="font-jalnan text-2xl sm:text-3xl font-bold text-white">자주 묻는 질문</h2>
        </Reveal>

        <div className="space-y-3">
          {faqs.map((faq, i) => (
            <Reveal
              key={i}
              delay={i * 60}
              className={`border rounded-xl overflow-hidden transition-all duration-200 ${
                openId === i
                  ? 'border-teal-400/40 shadow-elevated bg-white/[0.04]'
                  : 'border-white/10 hover:border-white/20'
              }`}
            >
              <button
                onClick={() => setOpenId(openId === i ? null : i)}
                className="w-full flex items-center justify-between px-5 py-4 text-left text-sm font-medium text-white hover:bg-white/[0.03] transition-colors"
              >
                {faq.q}
                <ChevronDown
                  className={`w-4 h-4 text-slate-500 transition-transform duration-200 ${
                    openId === i ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <div
                className={`overflow-hidden transition-all duration-200 ${
                  openId === i ? 'max-h-96' : 'max-h-0'
                }`}
              >
                <div className="px-5 pb-4 text-sm text-slate-400 leading-relaxed">{faq.a}</div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
