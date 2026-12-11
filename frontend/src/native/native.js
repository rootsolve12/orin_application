// Capacitor bridge — every call is a safe no-op in a plain browser.
import { Capacitor } from '@capacitor/core';

export const isNative = () => Capacitor.isNativePlatform();

/** Splash, status bar and Android back-button handling */
export async function initNative(navigate) {
  if (!isNative()) return;
  try {
    const [{ SplashScreen }, { StatusBar }, { App }] = await Promise.all([import('@capacitor/splash-screen'), import('@capacitor/status-bar'), import('@capacitor/app')]);
    await StatusBar.setBackgroundColor({ color: '#6D28D9' }).catch(() => {});
    App.addListener('backButton', ({ canGoBack }) => { if (canGoBack) window.history.back(); else App.exitApp(); });
    await SplashScreen.hide();
  } catch (e) { console.warn('Native init failed', e); }
  void navigate;
}

/** Native share sheet, falling back to Web Share, then clipboard */
export async function shareLink({ title, text, url }) {
  if (isNative()) {
    const { Share } = await import('@capacitor/share');
    return Share.share({ title, text, url, dialogTitle: title });
  }
  if (navigator.share) return navigator.share({ title, text, url });
  await navigator.clipboard.writeText(url);
  return 'copied';
}
