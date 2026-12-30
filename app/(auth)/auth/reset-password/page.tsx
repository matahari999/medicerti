import type { Metadata } from 'next'
import Link from 'next/link'
import ResetPasswordForm from './ResetPasswordForm'

export const metadata: Metadata = {
  title: '비밀번호 재설정',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string; type?: string; code?: string }>
}) {
  const { token_hash, type, code } = await searchParams
  const validHash = typeof token_hash === 'string' && token_hash.length > 0 && token_hash.length <= 512 && type === 'recovery'
  const validCode = typeof code === 'string' && code.length > 0 && code.length <= 512
  const valid = validHash !== validCode
  return (
    <div className="bg-white rounded-xl shadow-sm border p-8">
      <h2 className="text-xl font-semibold mb-1">비밀번호 재설정</h2>
      {valid ? (
        <>
          <p className="text-sm text-muted-foreground mb-6">새 비밀번호를 입력해 주세요.</p>
          <ResetPasswordForm tokenHash={validHash ? token_hash : ''} code={validCode ? code : ''} />
        </>
      ) : (
        <p className="text-sm text-red-700 mt-4">재설정 링크가 없거나 올바르지 않습니다. 새 링크를 요청해 주세요.</p>
      )}
      <p className="text-sm text-center text-muted-foreground mt-6">
        <Link href="/forgot-password" className="text-brand-600 hover:underline">새 재설정 링크 요청</Link>
        {' · '}
        <Link href="/login" className="text-brand-600 hover:underline">로그인으로 돌아가기</Link>
      </p>
    </div>
  )
}
