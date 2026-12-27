import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { ReadinessCheck } from './ReadinessCheck'

export function Hero() {
  return (
    <section className="font-nanum relative min-h-screen flex items-center overflow-hidden bg-sidebar pt-20">
      {/* Grid bg */}
      <div className="absolute inset-0 bg-grid opacity-50 pointer-events-none" />

      {/* Grain texture for editorial depth */}
      <div className="absolute inset-0 opacity-[0.035] pointer-events-none mix-blend-overlay [background-image:url('data:image/svg+xml;utf8,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22120%22 height=%22120%22%3E%3Cfilter id=%22n%22%3E%3CfeTurbulence type=%22fractalNoise%22 baseFrequency=%220.9%22 numOctaves=%222%22 stitchTiles=%22stitch%22/%3E%3C/filter%3E%3Crect width=%22100%25%22 height=%22100%25%22 filter=%22url(%23n)%22/%3E%3C/svg%3E')]" />

      {/* Decorative glows */}
      <div className="absolute top-1/4 -left-32 w-[480px] h-[480px] bg-teal-500/10 rounded-full blur-3xl" />
      <div className="absolute bottom-1/4 -right-32 w-[480px] h-[480px] bg-navy-500/25 rounded-full blur-3xl" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[720px] h-[300px] bg-teal-400/5 rounded-full blur-3xl" />

      <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          {/* Left: text */}
          <div className="space-y-8 animate-slide-up">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-white/[0.06] border border-teal-400/25 rounded-full text-sm text-teal-300 font-medium backdrop-blur-sm">
              <span className="w-2 h-2 rounded-full bg-teal-400 animate-pulse" />
              의료기관인증 갭 분석 플랫폼
            </div>

            <h1 className="font-jalnan text-2xl sm:text-3xl lg:text-4xl font-bold text-white leading-[1.45] text-balance">
              요양병원 인증 준비,<br /><span className="text-teal-300">빠진 증빙부터 확인하세요</span>
            </h1>
            <p className="text-lg text-slate-300 leading-relaxed max-w-lg">규정집과 실제 수행 기록을 대조하고, 부서별로 보완할 일을 정리하세요. 가입 전에도 간편 점검 결과를 인쇄할 수 있습니다.</p>

            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                href="/register"
                className="font-pretendard inline-flex items-center justify-center px-7 py-3.5 text-base text-white bg-gradient-to-r from-[#14b8a6] to-[#0d9488] rounded-xl hover:from-[#0d9488] hover:to-[#0f766e] transition-all shadow-lg shadow-teal-500/30 hover:shadow-teal-500/50 hover:-translate-y-0.5"
              >
                무료로 시작하기
              </Link>
              <a
                href="#features"
                className="font-pretendard inline-flex items-center justify-center px-7 py-3.5 text-base text-slate-200 bg-white/[0.04] border border-white/15 rounded-xl hover:bg-white/[0.08] hover:border-white/25 hover:text-white transition-all backdrop-blur-sm"
              >
                기능 살펴보기
                <ChevronDown className="w-4 h-4 ml-2" />
              </a>
            </div>

            <a href="#check" className="lg:hidden block text-teal-300 underline">간편 점검 시작하기 ↓</a>
          </div>
          <ReadinessCheck />
        </div>
      </div>

      {/* Bottom fade into next dark section */}
      <div className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-b from-transparent to-[#0a1830] pointer-events-none" />
    </section>
  )
}
