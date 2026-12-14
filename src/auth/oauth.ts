import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'

export async function signInWithGoogle(returnTo = '/sign-in') {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}${returnTo}` },
  })
  if (error) toast.error(error.message)
}
