import type { Icon } from '@phosphor-icons/react'

/** A page that sits under a menu link and shows as a tab at the top of that link's pages. */
export type NavTab = { to: string; label: string; icon?: Icon; end?: boolean }

export type NavItem = { to: string; label: string; icon: Icon; end?: boolean; count?: number; tabs?: NavTab[] }

export interface NavSection {
  title?: string
  items: NavItem[]
  /** Folded away until opened, unless the current page is inside it. Keeps the visible menu short. */
  collapsed?: boolean
}

function matches(link: { to: string; end?: boolean }, pathname: string) {
  return link.end ? pathname === link.to : pathname === link.to || pathname.startsWith(`${link.to}/`)
}

/** The tab of an item that best matches the current location, if any. */
export function activeTab(item: NavItem | undefined, pathname: string): NavTab | undefined {
  let best: NavTab | undefined
  for (const tab of item?.tabs ?? []) {
    if (matches(tab, pathname) && (!best || tab.to.length > best.to.length)) best = tab
  }
  return best
}

/** The nav item whose path, or one of whose tabs, best matches the current location. */
export function activeItem(sections: NavSection[], pathname: string): NavItem | undefined {
  let best: NavItem | undefined
  let bestLen = -1
  for (const item of sections.flatMap((s) => s.items)) {
    const len = Math.max(matches(item, pathname) ? item.to.length : -1, activeTab(item, pathname)?.to.length ?? -1)
    if (len > bestLen) {
      best = item
      bestLen = len
    }
  }
  return best
}

/** Whether a section shows its items: open sections always do; a collapsed one does when asked or when the page is inside it. */
export function sectionOpen(section: NavSection, pathname: string, opened: boolean): boolean {
  if (!section.collapsed) return true
  return opened || activeItem([section], pathname) !== undefined
}
