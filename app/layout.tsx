import type { Metadata } from 'next'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './globals.css'

export const metadata: Metadata = {
  title: {
    default: 'AccrediQ',
    template: '%s | AccrediQ',
  },
  description: '의료기관인증 갭 분석 플랫폼 — AI 기반 요양병원 인증 준비 솔루션',
  keywords: ['의료기관인증', '요양병원', '인증준비', '갭분석', '헬스케어'],
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
      </head>
      <body className="font-sans antialiased">
        {children}
      </body>
    </html>
  )
}
