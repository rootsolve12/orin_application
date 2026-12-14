import { isSupabaseConfigured } from '@/lib/supabase'

/** Turns the browser's blunt "Failed to fetch" into something a person can act on. */
export function authMessage(error: { message: string }): string {
  if (!isSupabaseConfigured) {
    return 'Orin is not connected to its database. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to a file named .env.local, then restart the dev server.'
  }
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(error.message)) {
    return 'Could not reach the server. Check your internet connection and try again.'
  }
  return error.message
}
