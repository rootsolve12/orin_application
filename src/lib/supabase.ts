import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const isSupabaseConfigured = Boolean(url && key)

if (!isSupabaseConfigured && import.meta.env.MODE !== 'test') {
  console.warn('Supabase is not configured. Copy .env.example to .env.local and fill in your project keys.')
}

export const supabase = createClient<Database>(
  url ?? 'http://localhost:54321',
  key ?? 'public-anon-key-placeholder',
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } },
)
