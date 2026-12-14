import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { toast } from 'sonner'
import { authMessage } from '@/auth/errors'
import { signInWithGoogle } from '@/auth/oauth'
import { useAuth } from '@/auth/useAuth'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { homePathFor } from '@/lib/roles'
import { supabase } from '@/lib/supabase'
import { AuthLayout, GoogleIcon } from '@/pages/public/AuthLayout'

const STAFF = ['organizer', 'college_admin', 'super_admin']

/** Keeps this page out of search results. */
function useNoIndex() {
  useEffect(() => {
    const meta = Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex,nofollow' })
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])
}

/** Staff sign-in. Password or Google. The student pages never link here, and staff areas still check the role on every request. */
export function StaffSignIn() {
  useNoIndex()
  const { session, initializing, profile, profileLoading, signOut } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  if (initializing || (session && profileLoading)) {
    return (
      <AuthLayout title="Staff sign-in" subtitle="One moment.">
        <Skeleton className="h-32 w-full" />
      </AuthLayout>
    )
  }

  if (!session) {
    return (
      <AuthLayout title="Staff sign-in" subtitle="For Orin organizers, college admins and platform admins.">
        <Button variant="secondary" className="w-full" onClick={() => void signInWithGoogle('/staff')}>
          <GoogleIcon /> Continue with Google
        </Button>
        <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
        </div>
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
            setBusy(false)
            if (error) toast.error(authMessage(error))
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <Button type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Continue'}
          </Button>
        </form>
      </AuthLayout>
    )
  }

  if (!profile || !STAFF.includes(profile.role)) {
    return (
      <AuthLayout title="No staff access" subtitle="This account isn’t an organizer, college admin or platform admin.">
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to={homePathFor(profile)}>Go to my home</Link>
          </Button>
          <Button variant="secondary" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </AuthLayout>
    )
  }

  return <Navigate to={homePathFor(profile)} replace />
}
