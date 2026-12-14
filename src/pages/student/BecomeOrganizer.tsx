import { zodResolver } from '@hookform/resolvers/zod'
import { Building2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { z } from 'zod'
import { useAuth } from '@/auth/useAuth'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FieldError, Input, Label, Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useMyOrganizerRequests, useSubmitOrganizerRequest } from '@/features/requests/api'
import { RequestStatus } from '@/features/requests/RequestStatus'

const schema = z.object({
  clubName: z.string().trim().min(2, 'Enter your club or department').max(160),
  reason: z.string().trim().max(2000),
})
type Values = z.infer<typeof schema>

export function BecomeOrganizer() {
  const { profile } = useAuth()
  const requests = useMyOrganizerRequests()
  const submit = useSubmitOrganizerRequest()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { clubName: '', reason: '' } })

  const header = (
    <PageHeader
      title="Become an organizer"
      description="Host events for your club or department. Your college admin reviews each request."
    />
  )

  if (profile?.role !== 'student') {
    return (
      <>
        {header}
        <EmptyState
          icon={Building2}
          title="You can already host events."
          action={
            <Button asChild size="sm">
              <Link to="/organizer">Go to organizer overview</Link>
            </Button>
          }
        />
      </>
    )
  }

  if (!profile.college_id) {
    return (
      <>
        {header}
        <EmptyState
          icon={Building2}
          title="Your college isn’t on Orin yet, so there’s no admin to approve organizers. Ask to represent your college first."
          action={
            <Button asChild size="sm">
              <Link to="/represent-college">Represent your college</Link>
            </Button>
          }
        />
      </>
    )
  }

  const latest = requests.data?.[0]
  const pending = latest?.status === 'pending'

  return (
    <>
      {header}
      {requests.isPending ? (
        <Skeleton className="h-20 w-full" />
      ) : (
        latest && <RequestStatus status={latest.status} createdAt={latest.created_at} note={latest.review_note} />
      )}
      {!pending && !requests.isPending && (
        <Card className="max-w-xl p-6">
          <form
            onSubmit={handleSubmit(async (v) => {
              await submit.mutateAsync(v)
              reset()
            })}
            className="flex flex-col gap-4"
            noValidate
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="clubName">Club or department</Label>
              <Input id="clubName" placeholder="e.g. Coding Club" aria-invalid={!!errors.clubName} {...register('clubName')} />
              <FieldError message={errors.clubName?.message} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="reason">What do you want to host? (optional)</Label>
              <Textarea id="reason" placeholder="Tell your college admin about the events you plan to run" {...register('reason')} />
              <FieldError message={errors.reason?.message} />
            </div>
            <Button type="submit" className="self-start" disabled={submit.isPending}>
              {submit.isPending ? 'Sending…' : 'Send request'}
            </Button>
          </form>
        </Card>
      )}
    </>
  )
}
