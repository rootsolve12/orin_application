import { ImagePlus, Loader2, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useDropzone } from 'react-dropzone'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import type { Contact, EventDetails, GalleryItem, OrinEvent, Reward, ThemeTrack } from '@/lib/database.types'
import { uploadEventImage, useSaveEvent } from '../api'
import { Field } from './Field'
import { RepeatableList } from './RepeatableList'

type StepProps = { event: OrinEvent; onDone: (e?: OrinEvent) => void }

/** Every optional step: save, or skip without saving. */
function StepActions({ saving, onSkip }: { saving: boolean; onSkip: () => void }) {
  return (
    <div className="flex justify-end gap-2 pt-2">
      <Button type="button" variant="ghost" onClick={onSkip}>
        Skip this step
      </Button>
      <Button type="submit" disabled={saving}>
        {saving ? 'Saving…' : 'Save and continue'}
      </Button>
    </div>
  )
}

function useStepSave(event: OrinEvent, onDone: StepProps['onDone']) {
  const save = useSaveEvent()
  return {
    saving: save.isPending,
    submit: (patch: Partial<OrinEvent>) => save.mutate({ id: event.id, patch }, { onSuccess: (e) => onDone(e) }),
  }
}

function Form({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) {
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      {children}
    </form>
  )
}

export function TracksStep({ event, onDone }: StepProps) {
  const [items, setItems] = useState<ThemeTrack[]>(event.theme_tracks)
  const { saving, submit } = useStepSave(event, onDone)
  return (
    <Form onSubmit={() => submit({ theme_tracks: items.filter((t) => t.title.trim()) })}>
      <p className="text-sm text-muted-foreground">The theme and the tracks participants can pick from.</p>
      <RepeatableList
        items={items}
        onChange={setItems}
        makeEmpty={() => ({ title: '', description: '' })}
        addLabel="Add another track"
        itemLabel="track"
        renderItem={(t, update, i) => (
          <div className="flex flex-col gap-3">
            <Field id={`track-${i}`} label="Track name">
              <Input id={`track-${i}`} value={t.title} onChange={(e) => update({ title: e.target.value })} />
            </Field>
            <Field id={`track-d-${i}`} label="Description" hint="Markdown supported.">
              <Textarea id={`track-d-${i}`} rows={3} value={t.description ?? ''} onChange={(e) => update({ description: e.target.value })} />
            </Field>
          </div>
        )}
      />
      <StepActions saving={saving} onSkip={() => onDone()} />
    </Form>
  )
}

export function DetailsStep({ event, onDone }: StepProps) {
  const [d, setD] = useState<EventDetails>({ faqs: [], ...event.details })
  const { saving, submit } = useStepSave(event, onDone)
  const text = (key: 'eligibility' | 'rules' | 'schedule', label: string) => (
    <Field id={key} label={label} hint="Markdown supported.">
      <Textarea id={key} rows={4} value={d[key] ?? ''} onChange={(e) => setD({ ...d, [key]: e.target.value })} />
    </Field>
  )
  return (
    <Form
      onSubmit={() =>
        submit({
          details: {
            eligibility: d.eligibility?.trim() || undefined,
            rules: d.rules?.trim() || undefined,
            schedule: d.schedule?.trim() || undefined,
            faqs: (d.faqs ?? []).filter((f) => f.question.trim()),
          },
        })
      }
    >
      {text('eligibility', 'Who can take part')}
      {text('rules', 'Rules')}
      {text('schedule', 'Schedule')}
      <span className="text-sm font-medium">FAQs</span>
      <RepeatableList
        items={d.faqs ?? []}
        onChange={(faqs) => setD({ ...d, faqs })}
        makeEmpty={() => ({ question: '', answer: '' })}
        addLabel="Add another question"
        itemLabel="question"
        renderItem={(f, update, i) => (
          <div className="flex flex-col gap-3">
            <Input aria-label={`Question ${i + 1}`} placeholder="Question" value={f.question} onChange={(e) => update({ question: e.target.value })} />
            <Textarea aria-label={`Answer ${i + 1}`} placeholder="Answer" rows={2} value={f.answer} onChange={(e) => update({ answer: e.target.value })} />
          </div>
        )}
      />
      <StepActions saving={saving} onSkip={() => onDone()} />
    </Form>
  )
}

export function GalleryStep({ event, onDone }: StepProps) {
  const [items, setItems] = useState<GalleryItem[]>(event.gallery)
  const [uploading, setUploading] = useState(0)
  const { saving, submit } = useStepSave(event, onDone)
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { 'image/png': [], 'image/jpeg': [], 'image/webp': [] },
    maxFiles: 12,
    onDrop: async (files) => {
      setUploading((n) => n + files.length)
      for (const f of files) {
        try {
          const url = await uploadEventImage(event.id, f)
          setItems((prev) => [...prev, { url }])
        } catch (e) {
          toast.error(e instanceof Error ? e.message : 'Upload failed')
        } finally {
          setUploading((n) => n - 1)
        }
      }
    },
  })
  return (
    <Form onSubmit={() => submit({ gallery: items })}>
      <div
        {...getRootProps()}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-8 text-center text-sm ${isDragActive ? 'border-primary bg-primary-soft' : 'border-border'}`}
      >
        <input {...getInputProps()} />
        {uploading ? <Loader2 className="size-6 animate-spin text-primary" /> : <ImagePlus className="size-6 text-primary" />}
        <p>{uploading ? `Uploading ${uploading}…` : 'Drop photos here, or click to choose'}</p>
        <p className="text-xs text-muted-foreground">Images are compressed before upload.</p>
      </div>
      {items.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {items.map((g, i) => (
            <li key={g.url} className="flex flex-col gap-2 rounded-lg border border-border p-2">
              <img src={g.url} alt="" className="aspect-video w-full rounded object-cover" />
              <div className="flex gap-1">
                <Input
                  aria-label={`Caption for photo ${i + 1}`}
                  placeholder="Caption"
                  value={g.caption ?? ''}
                  onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, caption: e.target.value } : x)))}
                />
                <Button type="button" variant="ghost" size="icon" aria-label={`Remove photo ${i + 1}`} onClick={() => setItems(items.filter((_, j) => j !== i))}>
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <StepActions saving={saving || uploading > 0} onSkip={() => onDone()} />
    </Form>
  )
}

export function ContactsStep({ event, onDone }: StepProps) {
  const [items, setItems] = useState<Contact[]>(event.contacts)
  const { saving, submit } = useStepSave(event, onDone)
  return (
    <Form onSubmit={() => submit({ contacts: items.filter((c) => c.name.trim()) })}>
      <p className="text-sm text-muted-foreground">Who participants can reach with questions.</p>
      <RepeatableList
        items={items}
        onChange={setItems}
        makeEmpty={() => ({ name: '', role: '', email: '', phone: '' })}
        addLabel="Add another contact"
        itemLabel="contact"
        renderItem={(c, update, i) => (
          <div className="grid gap-3 sm:grid-cols-2">
            <Input aria-label={`Contact ${i + 1} name`} placeholder="Name" value={c.name} onChange={(e) => update({ name: e.target.value })} />
            <Input aria-label={`Contact ${i + 1} role`} placeholder="Role, e.g. Event lead" value={c.role ?? ''} onChange={(e) => update({ role: e.target.value })} />
            <Input aria-label={`Contact ${i + 1} email`} type="email" placeholder="Email" value={c.email ?? ''} onChange={(e) => update({ email: e.target.value })} />
            <Input aria-label={`Contact ${i + 1} phone`} type="tel" placeholder="Phone" value={c.phone ?? ''} onChange={(e) => update({ phone: e.target.value })} />
          </div>
        )}
      />
      <StepActions saving={saving} onSkip={() => onDone()} />
    </Form>
  )
}

export function RewardsStep({ event, onDone }: StepProps) {
  const [items, setItems] = useState<Reward[]>(event.rewards)
  const { saving, submit } = useStepSave(event, onDone)
  return (
    <Form onSubmit={() => submit({ rewards: items.filter((r) => r.title.trim()) })}>
      <RepeatableList
        items={items}
        onChange={setItems}
        makeEmpty={() => ({ title: '', amount: '', description: '' })}
        addLabel="Add another reward"
        itemLabel="reward"
        renderItem={(r, update, i) => (
          <div className="flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
              <Input aria-label={`Reward ${i + 1} title`} placeholder="e.g. First place" value={r.title} onChange={(e) => update({ title: e.target.value })} />
              <Input aria-label={`Reward ${i + 1} amount`} placeholder="e.g. ₹50,000" value={r.amount ?? ''} onChange={(e) => update({ amount: e.target.value })} />
            </div>
            <Textarea aria-label={`Reward ${i + 1} description`} placeholder="Details (optional)" rows={2} value={r.description ?? ''} onChange={(e) => update({ description: e.target.value })} />
          </div>
        )}
      />
      <StepActions saving={saving} onSkip={() => onDone()} />
    </Form>
  )
}

export function HostStep({ event, onDone }: StepProps) {
  const [text, setText] = useState(event.about_host ?? '')
  const { saving, submit } = useStepSave(event, onDone)
  return (
    <Form onSubmit={() => submit({ about_host: text.trim() || null })}>
      <Field id="about_host" label="About the host" hint="Your club or department: who you are and what you do. Markdown supported.">
        <Textarea id="about_host" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <StepActions saving={saving} onSkip={() => onDone()} />
    </Form>
  )
}
