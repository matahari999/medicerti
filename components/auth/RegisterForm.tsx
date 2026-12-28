'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { registerAction } from '@/app/actions/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function RegisterForm() {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [pending, setPending] = useState(false)

  async function handleSubmit(formData: FormData) {
    setPending(true)
    setError(null)
    const result = await registerAction(null, formData)

    if (result.success) {
      setSubmitted(true)
      return
    }

    if (result.error) setError(result.error)
    setPending(false)
  }

  if (submitted) {
    return (
      <div className="space-y-4 text-center">
        <h2 className="text-lg font-semibold">가입 신청 안내</h2>
        <p className="text-sm text-muted-foreground">
          새 이메일로 신청하셨다면 관리자에게 신청 이메일과 이름을 알려 주세요.
          본인 확인과 승인 후 로그인할 수 있습니다. 기존 계정은 변경되지 않습니다.
        </p>
        <Button variant="outline" className="w-full" onClick={() => router.push('/login')}>
          로그인 페이지로 이동
        </Button>
      </div>
    )
  }

  return (
    <form action={handleSubmit} className="space-y-4">
      {error != null && (
        <div className="bg-red-50 text-red-700 text-sm px-3 py-2.5 rounded-lg border border-red-200">
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="full_name">이름</Label>
        <Input
          id="full_name"
          name="full_name"
          type="text"
          placeholder="홍길동"
          autoComplete="name"
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="email">이메일</Label>
        <Input
          id="email"
          name="email"
          type="email"
          placeholder="hospital@example.com"
          autoComplete="email"
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="password">비밀번호</Label>
        <Input
          id="password"
          name="password"
          type="password"
          placeholder="영문+숫자 8자 이상"
          autoComplete="new-password"
          required
        />
        <p className="text-xs text-muted-foreground">영문자와 숫자를 포함한 8자 이상</p>
      </div>

      <Button
        type="submit"
        className="w-full bg-brand-600 hover:bg-brand-700"
        disabled={pending}
      >
        {pending ? '가입 중…' : '가입 신청'}
      </Button>
    </form>
  )
}
