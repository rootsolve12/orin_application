import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, Label } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { CertificateDocument } from '@/features/profile/CertificateDocument'
import { ACCENTS } from '@/features/profile/certificate'
import type { CertificateAccent, CertificateStyle, OrinEvent } from '@/lib/database.types'
import { useCertificateStyleRow, useSaveCertificateStyle } from '../api'

/** Sets who signs an event's certificates and how they look, with a live preview. */
export function CertificateDesigner({ event }: { event: OrinEvent }) {
  const saved = useCertificateStyleRow(event.id)
  if (saved.isPending) return <Skeleton className="h-64 w-full" />
  return (
    <DesignerForm
      event={event}
      initial={{
        signatory_name: saved.data?.signatory_name ?? null,
        signatory_title: saved.data?.signatory_title ?? null,
        accent: saved.data?.accent ?? 'gold',
        note: saved.data?.note ?? null,
      }}
    />
  )
}

function DesignerForm({ event, initial }: { event: OrinEvent; initial: CertificateStyle }) {
  const save = useSaveCertificateStyle(event.id)
  const [style, setStyle] = useState(initial)
  const set = (patch: Partial<CertificateStyle>) => setStyle((s) => ({ ...s, ...patch }))
  const blank = (v: string | null) => (v && v.trim() ? v.trim() : null)
  const clean: CertificateStyle = {
    signatory_name: blank(style.signatory_name),
    signatory_title: blank(style.signatory_title),
    accent: style.accent,
    note: blank(style.note),
  }
  const needsPair = Boolean(clean.signatory_title) && !clean.signatory_name

  return (
    <Card className="flex flex-col gap-4 p-5">
      <div>
        <h3 className="font-semibold">Design</h3>
        <p className="text-sm text-muted-foreground">Applies to every certificate for this event, including ones already issued.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="sname">Signatory name</Label>
          <Input id="sname" maxLength={80} value={style.signatory_name ?? ''} onChange={(e) => set({ signatory_name: e.target.value })} placeholder="e.g. Dr A. Rao" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="stitle">Signatory title</Label>
          <Input id="stitle" maxLength={80} value={style.signatory_title ?? ''} onChange={(e) => set({ signatory_title: e.target.value })} placeholder="e.g. Dean of Students" />
        </div>
        <div className="flex flex-col gap-1.5 md:col-span-2">
          <Label htmlFor="snote">Line of text</Label>
          <Input id="snote" maxLength={160} value={style.note ?? ''} onChange={(e) => set({ note: e.target.value })} placeholder="Shown under the event name" />
        </div>
        <fieldset className="flex flex-wrap items-center gap-2 md:col-span-2">
          <legend className="mb-1.5 text-sm font-medium">Accent colour</legend>
          {(Object.keys(ACCENTS) as CertificateAccent[]).map((key) => (
            <label key={key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5">
              <input type="radio" name="accent" className="sr-only" checked={style.accent === key} onChange={() => set({ accent: key })} />
              <span className="size-3 rounded-full" style={{ background: ACCENTS[key].color }} />
              {ACCENTS[key].label}
            </label>
          ))}
        </fieldset>
      </div>
      <div className="rounded-xl bg-sunken p-3">
        <CertificateDocument
          style={clean}
          verifyUrl={`${window.location.origin}/verify/PREVIEW`}
          cert={{
            title: 'Certificate of participation',
            kind: 'participation',
            recipient: 'Student name',
            event_id: event.id,
            event_title: event.title,
            event_category: event.category,
            college: '',
            starts_at: event.starts_at,
            ends_at: event.ends_at,
            issuer: null,
            issued_at: event.starts_at ?? event.created_at,
            verification_code: 'PREVIEW',
            revoked_at: null,
          }}
        />
      </div>
      {needsPair && <p className="text-sm text-danger">Add a signatory name to go with the title.</p>}
      <Button className="self-end" disabled={save.isPending || needsPair} onClick={() => save.mutate(clean)}>
        Save design
      </Button>
    </Card>
  )
}
