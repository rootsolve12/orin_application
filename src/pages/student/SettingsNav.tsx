import { NavLink } from 'react-router'
import { cn } from '@/lib/utils'

const ITEMS = [
  { to: '/settings/account', label: 'Account' },
  { to: '/settings/notifications', label: 'Notifications' },
  { to: '/settings/privacy', label: 'Privacy & data' },
]

/** Secondary navigation for personal settings (atlas STU-55). */
export function SettingsNav() {
  return (
    <nav aria-label="Settings" className="flex gap-1 lg:flex-col">
      {ITEMS.map((i) => (
        <NavLink
          key={i.to}
          to={i.to}
          end
          className={({ isActive }) =>
            cn(
              'flex h-9 items-center rounded-lg px-2.5 text-[13.5px] font-medium text-text-2 hover:bg-surface-muted',
              isActive && 'bg-primary-soft text-primary-text hover:bg-primary-soft',
            )
          }
        >
          {i.label}
        </NavLink>
      ))}
    </nav>
  )
}
