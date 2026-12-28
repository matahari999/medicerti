import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { createClient as session } from '@/lib/supabase/server'
import { isPlatformAdmin } from '@/lib/services/admin.service'

export function signupAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).auth.admin
}

export async function requireSignupOwner() {
  const { data: { user } } = await (await session()).auth.getUser()
  if (user?.app_metadata.manage_signups !== true || !(await isPlatformAdmin())) throw Error('가입 관리 권한이 없습니다.')
  return user.id
}

export async function signupRequests() {
  await requireSignupOwner()
  const admin = signupAdmin()
  const rows: { id: string; name: string; email?: string }[] = []
  for (let page = 1; ; page++) {
    const { data, error } = await admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    for (const u of data.users) {
      if (u.app_metadata.approval_status === 'pending' && u.banned_until)
        rows.push({ id: u.id, name: String(u.user_metadata.full_name), email: u.email })
    }
    if (data.users.length < 200) return rows
  }
}
