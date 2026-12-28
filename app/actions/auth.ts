'use server'

import { signupAdmin, requireSignupOwner } from '@/lib/signup'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { loginSchema, registerSchema } from '@/lib/validators/auth'

export type AuthState = {
  error?: string
  success?: boolean
  fieldErrors?: Record<string, string[]>
}

function parseFieldErrors<T>(result: { success: boolean; error?: { issues: { path: (string | number)[]; message: string }[] } }): Record<string, string[]> | undefined {
  if (result.success) return undefined
  const fieldErrors: Record<string, string[]> = {}
  for (const issue of result.error!.issues) {
    const path = issue.path.join('.')
    if (!fieldErrors[path]) fieldErrors[path] = []
    fieldErrors[path].push(issue.message)
  }
  return fieldErrors
}

export async function loginAction(
  _prev: AuthState | null,
  formData: FormData
): Promise<AuthState> {
  const parsed = loginSchema.safeParse({
    email:    formData.get('email'),
    password: formData.get('password'),
  })

  if (!parsed.success) {
    return { error: parsed.error.errors[0].message, fieldErrors: parseFieldErrors(parsed) }
  }

  const supabase = await createClient()
  const { email, password } = parsed.data
  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    return {
      error: error.code === 'user_banned' ? '로그인이 제한된 계정입니다. 가입 승인 여부를 관리자에게 확인해 주세요.' : error.message.includes('Invalid login credentials')
        ? '이메일 또는 비밀번호가 올바르지 않습니다'
        : error.message.includes('Email not confirmed')
        ? '이메일 인증이 완료되지 않았습니다. 받은 편지함을 확인해 주세요.'
        : error.message,
    }
  }

  return { success: true }
}

export async function registerAction(
  _prev: AuthState | null,
  formData: FormData
): Promise<AuthState> {
  const parsed = registerSchema.safeParse({
    full_name: formData.get('full_name'),
    email:     formData.get('email'),
    password:  formData.get('password'),
  })

  if (!parsed.success) {
    return { error: parsed.error.errors[0].message, fieldErrors: parseFieldErrors(parsed) }
  }

  const { email, password, full_name } = parsed.data
  const { error } = await signupAdmin().createUser({
    email, password, user_metadata: { full_name },
    app_metadata: { approval_status: 'pending' }, ban_duration: '876000h',
  })
  if (error && !['email_exists', 'user_already_exists'].includes(error.code ?? ''))
    return { error: '가입 신청을 처리하지 못했습니다. 관리자에게 문의해 주세요.' }
  return { success: true }
}

export async function decideSignup(form: FormData) {
  const reviewer = await requireSignupOwner()
  const id = String(form.get('id'))
  const decision = form.get('decision')
  if (!['approved','rejected'].includes(String(decision)) || !/^[0-9a-f-]{36}$/.test(id)) return
  const approve = decision === 'approved'
  if (approve && form.get('verified') !== 'on') return
  const admin = signupAdmin()
  const { data: { user }, error } = await admin.getUserById(id)
  if (error || !user?.banned_until || user.app_metadata.approval_status !== 'pending') return
  const result = await admin.updateUserById(id, {
    ...(approve ? { ban_duration: 'none', email_confirm: true } : {}),
    app_metadata: { approval_status: decision, reviewed_by: reviewer, reviewed_at: new Date().toISOString() },
  })
  if (result.error) throw Error('신청 처리 실패')
  revalidatePath('/admin/users')
}

export async function logoutAction() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}

export async function forgotPasswordAction(
  _prev: AuthState | null,
  formData: FormData
): Promise<AuthState> {
  const email = formData.get('email') as string
  if (!email) return { error: '이메일을 입력해 주세요' }

  const supabase = await createClient()
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/reset-password`,
  })

  if (error) return { error: error.message }
  return { success: true }
}
