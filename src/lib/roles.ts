import type { AppRole, Profile } from './database.types'

export const ROLE_HOME: Record<AppRole, string> = {
  student: '/home',
  organizer: '/organizer',
  college_admin: '/college',
  super_admin: '/admin',
}

export const ROLE_LABEL: Record<AppRole, string> = {
  student: 'Student',
  organizer: 'Organizer',
  college_admin: 'College admin',
  super_admin: 'Super admin',
}

/** Where a signed-in person should land. */
export function homePathFor(profile: Pick<Profile, 'role' | 'onboarded_at'> | null | undefined): string {
  if (!profile) return '/sign-in'
  if (!profile.onboarded_at) return '/onboarding'
  return ROLE_HOME[profile.role]
}

/** Which roles may open each area. Organizers keep their student pages. */
export const AREA_ROLES = {
  student: ['student', 'organizer', 'college_admin', 'super_admin'],
  organizer: ['organizer', 'college_admin'],
  college: ['college_admin'],
  admin: ['super_admin'],
} as const satisfies Record<string, readonly AppRole[]>

export function canAccess(role: AppRole | undefined, allowed: readonly AppRole[]): boolean {
  return role !== undefined && allowed.includes(role)
}
