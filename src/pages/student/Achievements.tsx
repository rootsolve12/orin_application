import { CheckCircle2, Clock, Trophy, XCircle } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { KIND_LABEL, useAddAchievement, useDeleteAchievement, useMyAchievements } from '@/features/achievements/api'
import type { AchievementKind, AchievementStatus } from '@/lib/database.types'
import { formatDate } from '@/lib/dates'

const STATUS: Record<AchievementStatus, { label: string; icon: typeof Clock; tone: string }> = {
  pending: { label: 'Waiting for verification', icon: Clock, tone: 'text-warning' },
  verified: { label: 'Verified by your college', icon: CheckCircle2, tone: 'text-success' },
  rejected: { label: 'Not verified', icon: XCircle, tone: 'text-danger' },
}

const empty = { title: '', kind: 'academic' as AchievementKind, issuer: '', achieved_on: '', link: '', details: '' }

/** Academic achievements a student records; their college admin verifies each one. */
export function Achievements() {
  const list = useMyAchievements()
  const add = useAddAchievement()
  const remove = useDeleteAchievement()
  const [form, setForm] = useState(empty)
  const set = (patch: Partial<typeof empty>) => setForm((f) => ({ ...f, ...patch }))

  function submit(e: FormEvent) {
    e.preventDefault()
    add.mutate(
      {
        title: form.title.trim(),
        kind: form.kind,
        issuer: form.issuer.trim() || null,
        achieved_on: form.achieved_on || null,
        link: form.link.trim() || null,
        details: form.details.trim() || null,
      },
      { onSuccess: () => setForm(empty) },
    )
  }

  return (
    <div className="grid max-w-3xl gap-5">
      <PageHeader title="Achievements" description="Ranks, scholarships, papers and awards. Your college admin checks each one, and verified ones carry that mark." />
      <Card className="p-5">
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="atitle">What did you achieve?</Label>
            <Input id="atitle" required minLength={3} maxLength={160} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. University rank 3 in Semester 5" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="akind">Type</Label>
            <Select id="akind" value={form.kind} onChange={(e) => set({ kind: e.target.value as AchievementKind })}>
              {(Object.keys(KIND_LABEL) as AchievementKind[]).map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="adate">Date</Label>
            <Input id="adate" type="date" value={form.achieved_on} onChange={(e) => set({ achieved_on: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="aissuer">Given by</Label>
            <Input id="aissuer" maxLength={160} value={form.issuer} onChange={(e) => set({ issuer: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="alink">Link to proof</Label>
            <Input id="alink" type="url" maxLength={500} value={form.link} onChange={(e) => set({ link: e.target.value })} placeholder="https://" />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="adetails">Details</Label>
            <Textarea id="adetails" maxLength={1000} value={form.details} onChange={(e) => set({ details: e.target.value })} />
          </div>
          <Button type="submit" className="justify-self-end sm:col-span-2" disabled={add.isPending || form.title.trim().length < 3}>
            Add achievement
          </Button>
        </form>
      </Card>
      {list.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : list.data?.length === 0 ? (
        <EmptyState icon={Trophy} title="Nothing recorded yet" body="Add your first achievement above." />
      ) : (
        <ul className="grid gap-3">
          {list.data?.map((a) => {
            const s = STATUS[a.status]
            return (
              <li key={a.id}>
                <Card className="grid gap-1.5 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium">{a.title}</p>
                    <Button variant="ghost" size="sm" disabled={remove.isPending} onClick={() => remove.mutate(a.id)}>
                      Remove
                    </Button>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {[KIND_LABEL[a.kind], a.issuer, a.achieved_on ? formatDate(a.achieved_on) : null].filter(Boolean).join(' · ')}
                  </p>
                  {a.details && <p className="text-sm whitespace-pre-line">{a.details}</p>}
                  {a.link && (
                    <a href={a.link} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-primary-text hover:underline">
                      See proof
                    </a>
                  )}
                  <p className={`flex items-center gap-1.5 text-sm font-medium ${s.tone}`}>
                    <s.icon className="size-4" aria-hidden /> {s.label}
                  </p>
                  {a.review_note && <p className="text-sm text-muted-foreground">Note from your college: {a.review_note}</p>}
                </Card>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
