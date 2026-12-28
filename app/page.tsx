import type { Metadata } from 'next'
import { Header } from '@/components/landing/Header'
import { Hero } from '@/components/landing/Hero'
import { ReadinessCheck } from '@/components/landing/ReadinessCheck'
import { FeaturesSection } from '@/components/landing/FeaturesSection'
import { TrustSection } from '@/components/landing/TrustSection'
import { PricingSection } from '@/components/landing/PricingSection'
import { FAQSection } from '@/components/landing/FAQSection'
import { CTASection } from '@/components/landing/CTASection'
import { Footer } from '@/components/landing/Footer'

export const metadata: Metadata = {
  title: '한글 문서 비서 | 요양병원·정신병원',
  description: '병원 양식으로 회의록, 감염관리 규정집과 점검표를 만들고 HWPX로 내려받으세요.',
  openGraph: {
    title: '한글 문서 비서 | 요양병원·정신병원',
    description: '요양병원과 정신병원을 위한 한글 문서 작성과 기준별 증빙 점검',
  },
}

export default function LandingPage() {
  return (
    <>
      <Header />
      <Hero />
      <div className="bg-slate-100 px-4 py-14">
        <div className="mx-auto max-w-2xl">
          <ReadinessCheck />
        </div>
      </div>
      <FeaturesSection />
      <TrustSection />
      <PricingSection />
      <FAQSection />
      <CTASection />
      <Footer />
    </>
  )
}
