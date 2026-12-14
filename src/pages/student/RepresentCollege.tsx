import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useAuth } from '@/auth/useAuth'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FieldError, Input, Label } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useColleges } from '@/features/events/api'
import { useMyCollegeAdminRequests, useSubmitCollegeAdminRequest } from '@/features/requests/api'
import { RequestStatus } from '@/features/requests/RequestStatus'

const schema = z.object({
  collegeName: z.string().trim().min(2, 'Enter your college’s name').max(200),
  city: z.string().trim().max(120),
  designation: z.string().trim().min(2, 'Enter your role at the college').max(120),
  proofUrl: z.union([z.literal(''), z.url('Enter a full link, starting with https://')]),
})
type Values = z.infer<typeof schema>

export function RepresentCollege() {
  const { profile } = useAuth()
  const colleges = useColleges()
  const myCollege = profile?.college_id ? colleges.data?.get(profile.college_id) : undefined
  const requests = useMyCollegeAdminRequests()
  const submit = useSubmitCollegeAdminRequest()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    values: { collegeName: myCollege?.name ?? '', city: myCollege?.city ?? '', designation: '', proofUrl: '' },
  })

  const latest = requests.data?.[0]
  const pending = latest?.status === 'pending'
  const canRequest = profile?.role === 'student' || profile?.role === 'organizer'

  return (
    <>
      <PageHeader
        title="Represent your college"
        description="College admins approve organizers and events for their college. The Orin team verifies each request."
      />
      {requests.isPending ? (
        <Skeleton className="h-20 w-full" />
      ) : (
        latest && <RequestStatus status={latest.status} createdAt={latest.created_at} note={latest.review_note} />
      )}
      {!canRequest && <p className="text-sm text-muted-foreground">You already manage a college on Orin.</p>}
      {canRequest && !pending && !requests.isPending && (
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
              <Label htmlFor="collegeName">College name</Label>
              <Input
                id="collegeName"
                readOnly={Boolean(myCollege)}
                aria-invalid={!!errors.collegeName}
                {...register('collegeName')}
              />
              <FieldError message={errors.collegeName?.message} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="city">City</Label>
              <Input id="city" readOnly={Boolean(myCollege)} {...register('city')} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="designation">Your role at the college</Label>
              <Input
                id="designation"
                placeholder="e.g. Dean of Student Affairs"
                aria-invalid={!!errors.designation}
                {...register('designation')}
              />
              <FieldError message={errors.designation?.message} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="proofUrl">Link that verifies your role (optional)</Label>
              <Input id="proofUrl" type="url" placeholder="https://" aria-invalid={!!errors.proofUrl} {...register('proofUrl')} />
              <FieldError message={errors.proofUrl?.message} />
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
