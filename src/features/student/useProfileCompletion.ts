import { useAuth } from '@/auth/useAuth'
import { useDepartments } from '@/features/profile/api'
import { getProfileCompletion } from './completeness'

/** The signed-in member's profile completion, the same on Home and My profile. */
export function useProfileCompletion() {
  const { profile } = useAuth()
  const departments = useDepartments(profile?.college_id)
  return getProfileCompletion(profile, { hasDepartments: Boolean(departments.data?.length) })
}
