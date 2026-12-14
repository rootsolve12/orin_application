import { useEffect } from 'react'
import { useAuth } from './useAuth'

const EVENTS = ['pointerdown', 'keydown', 'scroll', 'visibilitychange'] as const

/** Signs staff out after a stretch of no activity, so a left-open laptop doesn't stay an open admin. */
export function useIdleSignOut(minutes: number | null) {
  const { signOut } = useAuth()
  useEffect(() => {
    if (!minutes) return
    let timer = setTimeout(() => void signOut(), minutes * 60_000)
    const reset = () => {
      clearTimeout(timer)
      timer = setTimeout(() => void signOut(), minutes * 60_000)
    }
    for (const e of EVENTS) window.addEventListener(e, reset, { passive: true })
    return () => {
      clearTimeout(timer)
      for (const e of EVENTS) window.removeEventListener(e, reset)
    }
  }, [minutes, signOut])
}
