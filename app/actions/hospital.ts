'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { hospitalSchema } from '@/lib/validators/hospital'
import { STAFF_ROLES, OPERATING_HOUR_SLOTS } from '@/lib/constants'
import {
  createHospital,
  updateHospital,
  deleteHospital,
} from '@/lib/services/hospital.service'
import { requireAuth, requireHospitalMember } from '@/lib/auth'

export type HospitalState = {
  error?: string
  success?: boolean
  fieldErrors?: Record<string, string[]>
}

function hospitalInput(formData: FormData) {
  const staffComposition: Record<string, number> = {}
  for (const { key } of STAFF_ROLES) {
    const value = formData.get(`staff_${key}`)
    if (value) staffComposition[key] = Number(value)
  }

  const operatingHours: Record<string, string> = {}
  for (const { key } of OPERATING_HOUR_SLOTS) {
    const value = formData.get(`hours_${key}`)
    if (value) operatingHours[key] = String(value)
  }

  return {
    name:                 formData.get('name'),
    license_number:       formData.get('license_number') || null,
    type:                 formData.get('type') || 'long_term_care',
    bed_count:            formData.get('bed_count') || null,
    region:               formData.get('region') || null,
    address:              formData.get('address') || null,
    phone:                formData.get('phone') || null,
    accreditation_cycle:  formData.get('accreditation_cycle') || 1,
    accreditation_start:  formData.get('accreditation_start') || null,
    accreditation_target: formData.get('accreditation_target') || null,
    departments:          formData.getAll('departments'),
    special_units:        formData.getAll('special_units'),
    staff_composition:    staffComposition,
    operating_hours:      operatingHours,
  }
}

export async function createHospitalAction(
  _prev: HospitalState | null,
  formData: FormData
): Promise<HospitalState> {
  await requireAuth()

  const parsed = hospitalSchema.safeParse(hospitalInput(formData))
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const issue of parsed.error.issues) {
      const path = issue.path.join('.')
      if (!fieldErrors[path]) fieldErrors[path] = []
      fieldErrors[path].push(issue.message)
    }
    return { error: parsed.error.errors[0].message, fieldErrors }
  }

  if (!['long_term_care','psychiatric'].includes(parsed.data.type)) return {error:'지원하지 않는 병원 종별입니다.'}
  let hospital
  try {
    hospital = await createHospital(parsed.data)
  } catch (e) {
    return { error: e instanceof Error ? e.message : '병원 생성에 실패했습니다' }
  }
  const {departments,special_units,staff_composition,operating_hours}=parsed.data
  try {
    await updateHospital(hospital.id,{departments,special_units,staff_composition,operating_hours})
  } catch {
    return {error:'병원은 등록됐지만 상세 프로필 저장에 실패했습니다. 병원 관리에서 수정하세요.'}
  }
  revalidatePath('/hospitals')
  redirect('/hospitals/'+hospital.id)
}

export async function updateHospitalAction(
  hospitalId: string,
  _prev: HospitalState | null,
  formData: FormData
): Promise<HospitalState> {
  await requireHospitalMember(hospitalId, 'manager')

  const parsed = hospitalSchema.safeParse(hospitalInput(formData))
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const issue of parsed.error.issues) {
      const path = issue.path.join('.')
      if (!fieldErrors[path]) fieldErrors[path] = []
      fieldErrors[path].push(issue.message)
    }
    return { error: parsed.error.errors[0].message, fieldErrors }
  }

  try {
    await updateHospital(hospitalId, parsed.data)
    revalidatePath(`/hospitals/${hospitalId}`)
    return { success: true }
  } catch (e) {
    return { error: e instanceof Error ? e.message : '저장에 실패했습니다' }
  }
}

export async function deleteHospitalAction(hospitalId: string) {
  await requireHospitalMember(hospitalId, 'admin')
  await deleteHospital(hospitalId)
  revalidatePath('/hospitals')
  redirect('/hospitals')
}
