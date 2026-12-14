import { ImagePlus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input, Select, Textarea } from '@/components/ui/input'
import { EVENT_CATEGORIES } from '@/features/events/categories'
import { useDepartments } from '@/features/profile/api'
import { MODE_LABEL } from '@/features/events/registration'
import type { EventMode, OrinEvent } from '@/lib/database.types'
import { fromLocalInput, toLocalInput } from '@/lib/datetime'
import { uploadEventImage, useSaveEvent } from '../api'
import { Field } from './Field'

const schema = z
  .object({
    title: z.string().trim().min(3, 'Use at least 3 characters').max(160),
    summary: z.string().trim().max(300, 'Keep the summary under 300 characters'),
    category: z.string(),
    department_id: z.string(),
    mode: z.enum(['online', 'offline', 'hybrid']),
    venue: z.string().trim().max(200),
    starts_at: z.string().nullable(),
    ends_at: z.string().nullable(),
    registration_opens_at: z.string().nullable(),
    registration_closes_at: z.string().nullable(),
    team_min: z.number().int().min(1, 'At least 1'),
    team_max: z.number().int().min(1, 'At least 1').max(20, 'At most 20'),
    capacity: z.number().int().positive('Must be more than 0').nullable(),
    fee_amount: z.number().min(1, 'Enter at least 1 rupee').max(100000, 'At most 1,00,000').nullable(),
    payment_instructions: z.string().trim().max(500, 'Keep it under 500 characters'),
    about_text: z.string().max(20000),
    skills: z.string().max(300),
  })
  .refine((v) => v.team_max >= v.team_min, { path: ['team_max'], message: 'Must be at least the minimum team size' })
  .refine((v) => !v.starts_at || !v.ends_at || v.ends_at >= v.starts_at, { path: ['ends_at'], message: 'Ends before it starts' })
  .refine((v) => !v.registration_opens_at || !v.registration_closes_at || v.registration_closes_at >= v.registration_opens_at, {
    path: ['registration_closes_at'],
    message: 'Closes before it opens',
  })

export type BasicsValues = z.infer<typeof schema>

function initial(e?: OrinEvent): BasicsValues {
  return {
    title: e?.title ?? '',
    summary: e?.summary ?? '',
    category: e?.category ?? '',
    department_id: e?.department_id ?? '',
    mode: e?.mode ?? 'offline',
    venue: e?.venue ?? '',
    starts_at: e?.starts_at ?? null,
    ends_at: e?.ends_at ?? null,
    registration_opens_at: e?.registration_opens_at ?? null,
    registration_closes_at: e?.registration_closes_at ?? null,
    team_min: e?.team_min ?? 1,
    team_max: e?.team_max ?? 1,
    capacity: e?.capacity ?? null,
    fee_amount: e?.fee_amount && e.fee_amount > 0 ? e.fee_amount : null,
    payment_instructions: e?.payment_instructions ?? '',
    about_text: e?.about_text ?? '',
    skills: (e?.skills ?? []).join(', '),
  }
}

export function BasicsStep({ event, onSaved }: { event?: OrinEvent; onSaved: (e: OrinEvent) => void }) {
  const [v, setV] = useState<BasicsValues>(() => initial(event))
  const [banner, setBanner] = useState(event?.banner_url ?? null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const save = useSaveEvent()
  const { profile } = useAuth()
  const departments = useDepartments(event?.college_id ?? profile?.college_id)
  const [baseline] = useState(() => JSON.stringify(initial(event)))
  const [saved, setSaved] = useState(false)
  const savedRef = useRef(false)
  const current = JSON.stringify(v)
  const dirty = !saved && current !== baseline
  const blocker = useBlocker(() => !savedRef.current && current !== baseline)
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  const set = <K extends keyof BasicsValues>(k: K, value: BasicsValues[K]) => setV((prev) => ({ ...prev, [k]: value }))

  async function onBanner(file: File | undefined) {
    if (!file || !event) return
    setUploading(true)
    try {
      setBanner(await uploadEventImage(event.id, file))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const parsed = schema.safeParse(v)
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])))
      return
    }
    setErrors({})
    const d = parsed.data
    save.mutate(
      {
        id: event?.id,
        patch: {
          ...d,
          summary: d.summary || null,
          category: d.category || null,
          department_id: d.department_id || null,
          venue: d.venue || null,
          payment_instructions: d.fee_amount ? d.payment_instructions || null : null,
          about_text: d.about_text || null,
          banner_url: banner,
          skills: [...new Set(d.skills.split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 12),
        },
      },
      {
        onSuccess: (e) => {
          savedRef.current = true
          setSaved(true)
          onSaved(e)
        },
      },
    )
  }

  const dt = (key: 'starts_at' | 'ends_at' | 'registration_opens_at' | 'registration_closes_at', label: string, hint?: string) => (
    <Field id={key} label={label} hint={hint} error={errors[key]}>
      <Input id={key} type="datetime-local" value={toLocalInput(v[key])} onChange={(e) => set(key, fromLocalInput(e.target.value))} />
    </Field>
  )

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      {blocker.state === 'blocked' && (
        <div role="alertdialog" aria-label="Unsaved changes" className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-border bg-warning-soft px-4 py-3 text-sm">
          <span>You have unsaved changes. Leave without saving?</span>
          <span className="flex gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => blocker.reset()}>
              Keep editing
            </Button>
            <Button type="button" variant="danger" size="sm" onClick={() => blocker.proceed()}>
              Leave
            </Button>
          </span>
        </div>
      )}
      <Field id="title" label="Event name" error={errors.title}>
        <Input id="title" value={v.title} onChange={(e) => set('title', e.target.value)} aria-invalid={!!errors.title} />
      </Field>
      <Field id="summary" label="One-line summary" hint="Shown on event cards." error={errors.summary}>
        <Input id="summary" value={v.summary} maxLength={300} onChange={(e) => set('summary', e.target.value)} />
      </Field>
      <Field id="skills" label="Skills this event builds" hint="Comma-separated. Participants who earn a certificate get these verified on their profile." error={errors.skills}>
        <Input id="skills" value={v.skills} maxLength={300} placeholder="Python, Machine learning, Pitching" onChange={(e) => set('skills', e.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="category" label="Category">
          <Select id="category" value={v.category} onChange={(e) => set('category', e.target.value)}>
            <option value="">Choose…</option>
            {EVENT_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        {departments.data && departments.data.length > 0 && (
          <Field id="department_id" label="Department" hint="Counts toward that department’s report.">
            <Select id="department_id" value={v.department_id} onChange={(e) => set('department_id', e.target.value)}>
              <option value="">None</option>
              {departments.data.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field id="mode" label="Mode">
          <Select id="mode" value={v.mode} onChange={(e) => set('mode', e.target.value as EventMode)}>
            {(Object.keys(MODE_LABEL) as EventMode[]).map((m) => (
              <option key={m} value={m}>
                {MODE_LABEL[m]}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="venue" label="Venue" hint={v.mode === 'online' ? 'Optional for online events' : undefined}>
          <Input id="venue" value={v.venue} onChange={(e) => set('venue', e.target.value)} />
        </Field>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">Banner image</span>
        {banner && <img src={banner} alt="" className="h-36 w-full rounded-lg object-cover" />}
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void onBanner(e.target.files?.[0])} />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="self-start"
          disabled={!event || uploading}
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus /> {uploading ? 'Uploading…' : banner ? 'Replace banner' : 'Upload banner'}
        </Button>
        {!event && <p className="text-xs text-muted-foreground">Save the basics first, then add a banner.</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {dt('starts_at', 'Event starts', 'Needed before you submit for approval.')}
        {dt('ends_at', 'Event ends')}
        {dt('registration_opens_at', 'Registration opens', 'Leave empty to open as soon as it’s published.')}
        {dt('registration_closes_at', 'Registration closes')}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="team_min" label="Min team size" error={errors.team_min}>
          <Input id="team_min" type="number" min={1} value={v.team_min} onChange={(e) => set('team_min', Number(e.target.value))} />
        </Field>
        <Field id="team_max" label="Max team size" hint="1 means individual." error={errors.team_max}>
          <Input id="team_max" type="number" min={1} value={v.team_max} onChange={(e) => set('team_max', Number(e.target.value))} />
        </Field>
        <Field id="capacity" label="Capacity (people)" hint="Empty for no limit. Extra people are waitlisted." error={errors.capacity}>
          <Input
            id="capacity"
            type="number"
            min={1}
            value={v.capacity ?? ''}
            onChange={(e) => set('capacity', e.target.value ? Number(e.target.value) : null)}
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="pricing" label="Entry" hint="Paid events collect the fee when a student registers.">
          <Select
            id="pricing"
            value={v.fee_amount === null ? 'free' : 'paid'}
            onChange={(e) => set('fee_amount', e.target.value === 'paid' ? (v.fee_amount ?? 100) : null)}
          >
            <option value="free">Free</option>
            <option value="paid">Paid</option>
          </Select>
        </Field>
        {v.fee_amount !== null && (
          <Field id="fee_amount" label="Fee per person (₹)" error={errors.fee_amount}>
            <Input
              id="fee_amount"
              type="number"
              min={1}
              step="1"
              value={v.fee_amount}
              onChange={(e) => set('fee_amount', e.target.value ? Number(e.target.value) : null)}
            />
          </Field>
        )}
        {v.fee_amount !== null && (
          <Field id="payment_instructions" label="Payment note (optional)" hint="For example, who to contact about refunds." error={errors.payment_instructions}>
            <Input id="payment_instructions" value={v.payment_instructions} onChange={(e) => set('payment_instructions', e.target.value)} />
          </Field>
        )}
      </div>

      <Field id="about_text" label="About the event" hint="Markdown supported: **bold**, lists, links.">
        <Textarea id="about_text" rows={8} value={v.about_text} onChange={(e) => set('about_text', e.target.value)} />
      </Field>

      <Button type="submit" className="self-end" disabled={save.isPending}>
        {save.isPending ? 'Saving…' : event ? 'Save and continue' : 'Create draft and continue'}
      </Button>
    </form>
  )
}
