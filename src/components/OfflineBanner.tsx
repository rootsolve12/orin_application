import { WifiOff } from 'lucide-react'
import { useSyncExternalStore } from 'react'

function subscribe(cb: () => void) {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}

/** Atlas SYS-05W: say so when the connection drops. Nothing is queued, so changes made now are not saved. */
export function OfflineBanner() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true)
  if (online) return null
  return (
    <div role="status" className="flex items-center gap-2 bg-warning-soft px-4 py-2 text-[13px] font-medium text-warning">
      <WifiOff className="size-4" /> You’re offline. Changes can’t be saved until you reconnect.
    </div>
  )
}
