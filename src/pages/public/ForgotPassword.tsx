import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/input'
import { authMessage } from '@/auth/errors'
import { supabase } from '@/lib/supabase'
import { AuthLayout } from './AuthLayout'
import { OtpForm } from './OtpForm'

const emailSchema = z.object({ email: z.email('Enter a valid email') })
const passwordSchema = z
  .object({
    password: z.string().min(8, 'Use at least 8 characters'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: 'The two passwords do not match', path: ['confirm'] })

/** Forgot password with a one-time code: email, then the code, then a new password. */
export function ForgotPassword() {
  const [stage, setStage] = useState<'email' | 'code' | 'password'>('email')
  const [email, setEmail] = useState('')
  const navigate = useNavigate()

  const emailForm = useForm<z.infer<typeof emailSchema>>({ resolver: zodResolver(emailSchema) })
  const pwForm = useForm<z.infer<typeof passwordSchema>>({ resolver: zodResolver(passwordSchema) })

  const sendCode = async ({ email: value }: z.infer<typeof emailSchema>) => {
    const { error } = await supabase.auth.resetPasswordForEmail(value)
    if (error) {
      toast.error(authMessage(error))
      return
    }
    setEmail(value)
    setStage('code')
  }

  const setPassword = async ({ password }: z.infer<typeof passwordSchema>) => {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      toast.error(authMessage(error))
      return
    }
    toast.success('Password changed')
    // The sign-in page sends signed-in people to their own home.
    navigate('/sign-in', { replace: true })
  }

  if (stage === 'code') {
    return (
      <AuthLayout title="Check your email" subtitle="Enter the code we sent to reset your password.">
        <OtpForm email={email} kind="recovery" onBack={() => setStage('email')} onVerified={() => setStage('password')} />
      </AuthLayout>
    )
  }

  if (stage === 'password') {
    const { register, handleSubmit, formState } = pwForm
    return (
      <AuthLayout title="Choose a new password" subtitle="You are verified. Pick a password you have not used before.">
        <form onSubmit={handleSubmit(setPassword)} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="password">New password</Label>
            <Input id="password" type="password" autoComplete="new-password" aria-invalid={!!formState.errors.password} {...register('password')} />
            <FieldError message={formState.errors.password?.message} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="confirm">Confirm new password</Label>
            <Input id="confirm" type="password" autoComplete="new-password" aria-invalid={!!formState.errors.confirm} {...register('confirm')} />
            <FieldError message={formState.errors.confirm?.message} />
          </div>
          <Button type="submit" disabled={formState.isSubmitting} className="w-full">
            {formState.isSubmitting ? 'Saving…' : 'Save password'}
          </Button>
        </form>
      </AuthLayout>
    )
  }

  const { register, handleSubmit, formState } = emailForm
  return (
    <AuthLayout title="Forgot your password?" subtitle="We will email you a code to reset it.">
      <form onSubmit={handleSubmit(sendCode)} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!formState.errors.email} {...register('email')} />
          <FieldError message={formState.errors.email?.message} />
        </div>
        <Button type="submit" disabled={formState.isSubmitting} className="w-full">
          {formState.isSubmitting ? 'Sending…' : 'Email me a code'}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        <Link to="/sign-in" className="font-medium text-primary hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  )
}
