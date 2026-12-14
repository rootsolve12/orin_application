// Optional second address for staff (admins, college admins). Set VITE_STAFF_HOST to that hostname
// (for example orin-staff.example.com) and the staff areas answer only there; the public address
// no longer serves them. Leave it unset and everything stays on one address.
const staffHost = (import.meta.env.VITE_STAFF_HOST as string | undefined)?.trim().toLowerCase() || ''

export const STAFF_PREFIXES = ['/staff', '/admin', '/college'] as const

export function isSplit(): boolean {
  return staffHost !== ''
}

export function isStaffHost(hostname = window.location.hostname): boolean {
  return isSplit() && hostname.toLowerCase() === staffHost
}

export function isStaffPath(path: string): boolean {
  return STAFF_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`))
}

/** Full address of a staff page, for links from the public address. */
export function staffUrl(path = '/staff'): string {
  return `${window.location.protocol}//${staffHost}${path}`
}
