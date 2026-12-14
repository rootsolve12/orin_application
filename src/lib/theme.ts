/** Light, dark, or follow the device. One choice applies to every role and to the public pages. */
export type ThemePreference = 'system' | 'light' | 'dark'

const KEY = 'orin_theme'
const query = () => window.matchMedia('(prefers-color-scheme: dark)')

export function themePreference(): ThemePreference {
  try {
    const v = window.localStorage.getItem(KEY)
    return v === 'dark' || v === 'system' ? v : 'light'
  } catch {
    return 'light'
  }
}

export function resolveTheme(pref: ThemePreference, deviceDark: boolean): 'light' | 'dark' {
  return pref === 'system' ? (deviceDark ? 'dark' : 'light') : pref
}

export function applyTheme(pref: ThemePreference = themePreference()) {
  const theme = resolveTheme(pref, query().matches)
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme
}

export function setThemePreference(pref: ThemePreference) {
  try {
    window.localStorage.setItem(KEY, pref)
  } catch {
    // Private mode: the choice lasts until the page is closed.
  }
  applyTheme(pref)
}

/** Call once at startup so a device change is followed while the preference is "system". */
export function watchDeviceTheme() {
  query().addEventListener('change', () => {
    if (themePreference() === 'system') applyTheme('system')
  })
}
