import { createContext, useContext, useEffect, useState } from 'react';
const ThemeContext = createContext();
const KEY = 'orin.appearance.v1';
const valid = ['light', 'dark', 'system'];
function readPreference() {
  try { const value = localStorage.getItem(KEY); return valid.includes(value) ? value : 'system'; }
  catch { return 'system'; }
}
// eslint-disable-next-line react-refresh/only-export-components -- the hook reads the paired provider context
export function useTheme() { return useContext(ThemeContext); }
export function ThemeProvider({ children }) {
  const [preference, setPreference] = useState(readPreference);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const theme = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const change = e => setSystemDark(e.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
    try { localStorage.setItem(KEY, preference); } catch { /* storage unavailable */ }
  }, [theme, preference]);
  const setTheme = value => { if (valid.includes(value)) setPreference(value); };
  const toggleTheme = () => setPreference(theme === 'dark' ? 'light' : 'dark');
  return <ThemeContext.Provider value={{ theme, preference, setTheme, toggleTheme }}>{children}</ThemeContext.Provider>;
}
