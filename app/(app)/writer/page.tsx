import { getUserHospitals } from '@/lib/services/hospital.service'
import { createClient } from '@/lib/supabase/server'
import Writer from './Writer'

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ hospital?: string; change?: string }>
}) {
  const params = await searchParams
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) return null
  const hospitals = (await getUserHospitals())
    .filter((h) => h.status === 'active' && ['long_term_care', 'nursing', 'psychiatric'].includes(h.type))
    .map((h) => ({ id: h.id, name: h.name, psy: h.type === 'psychiatric', role: h.role }))
  return (
    <Writer
      key={(params.hospital ?? '') + ':' + (params.change ?? '')}
      hospitals={hospitals}
      userId={user.id}
    />
  )
}
