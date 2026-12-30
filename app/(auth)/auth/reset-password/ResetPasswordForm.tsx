'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { resetPasswordAction } from '@/app/actions/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function ResetPasswordForm({ tokenHash, code }: { tokenHash: string; code: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, null)
  if (state?.success) {
    return (
      <div className="space-y-4">
        <p role="status" className="rounded-lg bg-green-50 border border-green-200 px-3 py-3 text-sm text-green-800">
          비밀번호가 변경되었습니다. 새 비밀번호로 로그인해 주세요.
        </p>
        <Link href="/login" className="block text-center text-sm text-brand-600 hover:underline font-medium">로그인하기</Link>
      </div>
    )
  }
  return (
    <form action={action} className="space-y-4">
      {tokenHash && <input type="hidden" name="token_hash" value={tokenHash} />}
      {code && <input type="hidden" name="code" value={code} />}
      {state?.error && (
        <p role="alert" className="bg-red-50 text-red-700 text-sm px-3 py-2.5 rounded-lg border border-red-200">{state.error}</p>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="password">새 비밀번호</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required disabled={pending} />
        <p className="text-xs text-muted-foreground">영문과 숫자를 포함한 8자 이상</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="confirm_password">새 비밀번호 확인</Label>
        <Input id="confirm_password" name="confirm_password" type="password" autoComplete="new-password" minLength={8} required disabled={pending} />
      </div>
      <Button type="submit" className="w-full bg-brand-600 hover:bg-brand-700" disabled={pending}>
        {pending ? '변경 중…' : '비밀번호 변경'}
      </Button>
    </form>
  )
}
