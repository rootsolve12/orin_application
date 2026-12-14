import { useCallback, useEffect, useState } from 'react'

export const SIDEBAR_KEY = 'orin:sidebar'
export const SIDEBAR_WIDE = 248
export const SIDEBAR_RAIL = 64

/** True when the person last chose the narrow icon rail. Anything unreadable means the full sidebar. */
export function readCollapsed(storage: Pick<Storage, 'getItem'> | undefined): boolean {
  try {
    return storage?.getItem(SIDEBAR_KEY) === 'rail'
  } catch {
    return false
  }
}

/** True for keys typed into a field, where a shortcut must not fire. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/** The sidebar width choice, saved on this device. The "[" key flips it, except while typing. */
export function useSidebar() {
  const [collapsed, setCollapsed] = useState(() => readCollapsed(typeof localStorage === 'undefined' ? undefined : localStorage))
  const toggle = useCallback(() => {
    setCollapsed((c) => {
      const next = !c
      try {
        localStorage.setItem(SIDEBAR_KEY, next ? 'rail' : 'wide')
      } catch {
        // Private mode can refuse storage; the choice still applies for this visit.
      }
      return next
    })
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '[' || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return
      e.preventDefault()
      toggle()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle])
  return { collapsed, toggle, width: collapsed ? SIDEBAR_RAIL : SIDEBAR_WIDE }
}
