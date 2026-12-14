import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { isSplit, staffUrl } from '@/lib/host'

/** Link to the staff sign-in: a normal route on one address, the separate staff address when there is one. */
export function StaffLink({ className, children }: { className?: string; children?: ReactNode }) {
  const label = children ?? 'College and staff sign-in'
  if (isSplit()) {
    return (
      <a href={staffUrl('/staff')} className={className}>
        {label}
      </a>
    )
  }
  return (
    <Link to="/staff" className={className}>
      {label}
    </Link>
  )
}
