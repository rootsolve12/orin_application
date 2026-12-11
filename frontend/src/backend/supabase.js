// Supabase client. URL + anon key are public by design; data is protected by Row Level Security.
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL || 'https://nlmeyfhdrnsbpxigonfn.supabase.co';
const key = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5sbWV5Zmhkcm5zYnB4aWdvbmZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEzODEyNjYsImV4cCI6MjEwNjk1NzI2Nn0.2Qy5vXidYsC77OQ1aTGWwcq3wy2ipZyRfwwISOhClgE';

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
export default supabase;
