import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import imageCompression from 'browser-image-compression'
import { ArrowDown, ArrowUp, Check, ExternalLink, GripVertical, ImagePlus, Link2, Pencil, Share2, Trophy } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input, Label, Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { uploadPortfolioImage, usePortfolioViews, usePublicPortfolio, useSavePortfolioItem, useSavePortfolioSettings } from '@/features/profile/api'
import { VISIBILITY_LABEL, move, portfolioPath, resultLabel, viewStats } from '@/features/profile/portfolio'
import { usePageCrumb } from '@/layouts/crumbs'
import { bannerClass } from '@/lib/banner'
import type { PortfolioEvent } from '@/lib/database.types'
import { cn } from '@/lib/utils'

const MAX_FEATURED = 12

/** Portfolio overview (atlas STU-50W): the public link, reach, and which events to feature in what order. */
export function PortfolioPage() {
  usePageCrumb('Portfolio')
  const { session } = useAuth()
  const me = session?.user.id
  const portfolio = usePublicPortfolio(me)
  const views = usePortfolioViews()
  const save = useSavePortfolioSettings()
  const p = portfolio.data
  const [local, setFeatured] = useState<string[] | null>(null)
  const [copied, setCopied] = useState(false)
  const [editing, setEditing] = useState<PortfolioEvent | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))

  if (portfolio.isPending || !me) return <Skeleton className="h-96 w-full" />
  if (!p) return <EmptyState icon={Trophy} title="We couldn’t load your portfolio" />

  const saved = p.settings.featured.filter((id) => p.events.some((e) => e.event_id === id))
  // Show my latest order until the server returns the same one, then follow the server again.
  const featured = local && local.join() !== saved.join() ? local : saved
  const v = viewStats(views.data ?? [])
  const update = (next: string[]) => {
    setFeatured(next)
    save.mutate(
      { featured: next },
      { onSuccess: () => toast.success('Saved', { id: 'portfolio-saved', duration: 1500 }), onError: () => setFeatured(null) },
    )
  }
  const link = `${window.location.origin}${portfolioPath(p)}`
  const byId = new Map(p.events.map((e) => [e.event_id, e]))
  const featuredEvents = featured.map((id) => byId.get(id)).filter((e): e is PortfolioEvent => Boolean(e))
  const rest = p.events.filter((e) => !featured.includes(e.event_id))

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
    } catch {
      toast.error('Couldn’t copy. Select the link and copy it yourself.')
      return
    }
    toast.success('Portfolio link copied')
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }
  const share = async () => {
    if (navigator.share) await navigator.share({ title: `${p.full_name} on Orin`, url: link }).catch(() => undefined)
    else await copy()
  }
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    update(arrayMove(featured, featured.indexOf(String(active.id)), featured.indexOf(String(over.id))))
  }

  const stats = [
    { label: 'Views this month', value: v.current, sub: v.change === null ? null : `${v.change >= 0 ? '↗' : '↘'} ${Math.abs(v.change)}%`, tone: v.change !== null && v.change < 0 ? 'text-danger' : 'text-success' },
    { label: 'Events completed', value: p.stats.events, sub: p.stats.podiums ? `${p.stats.podiums} ${p.stats.podiums === 1 ? 'podium' : 'podiums'}` : null, tone: 'text-text-2' },
    { label: 'Certificates shown', value: p.settings.show_certificates ? p.stats.certificates : 'Hidden', sub: null, tone: '' },
    { label: 'Featured', value: `${featured.length} of ${MAX_FEATURED}`, sub: null, tone: '' },
  ]

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm">
          <span className="truncate font-mono text-[13px]">{link.replace(/^https?:\/\//, '')}</span>
          <span className="shrink-0 rounded-full bg-sunken px-2 py-0.5 text-xs text-text-2">{VISIBILITY_LABEL[p.settings.visibility].label}</span>
          {!p.settings.username && (
            <Link to="/portfolio/edit#username" className="shrink-0 text-xs font-medium text-primary-text hover:underline">
              Pick a username
            </Link>
          )}
          <Button type="button" variant="ghost" size="sm" className="ml-auto shrink-0" onClick={() => void copy()} aria-label="Copy portfolio link">
            {copied ? <Check /> : <Link2 />} {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
        <Button type="button" variant="secondary" onClick={() => void share()}>
          <Share2 /> Share portfolio
        </Button>
        <Button asChild variant="secondary">
          <Link to={portfolioPath(p)}>
            <ExternalLink /> View public page
          </Link>
        </Button>
        <Button asChild>
          <Link to="/portfolio/edit">
            <Pencil /> Edit portfolio
          </Link>
        </Button>
      </div>

      <dl className="grid grid-cols-2 divide-border rounded-[var(--radius-card)] border border-border bg-surface sm:grid-cols-4 sm:divide-x">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-row-reverse items-baseline justify-end gap-2 px-4 py-3">
            <dt className="min-w-0 text-[13px] text-text-2">
              {s.label}
              {s.sub && <span className={cn('ml-1.5 text-xs', s.tone)}>{s.sub}</span>}
            </dt>
            <dd className="text-xl font-semibold tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Featured work</CardTitle>
          <span className="text-[13px] text-text-2">Drag or use the arrows to set the order visitors see</span>
        </CardHeader>
        {p.events.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-muted-foreground">Events you complete show up here. You can then choose which ones lead your portfolio.</p>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <ul className="divide-y divide-border border-t border-border">
              <SortableContext items={featured} strategy={verticalListSortingStrategy}>
                {featuredEvents.map((e, i) => (
                  <FeaturedRow
                    key={e.event_id}
                    event={e}
                    first={i === 0}
                    last={i === featuredEvents.length - 1}
                    onMove={(dir) => update(move(featured, e.event_id, dir))}
                    onToggle={() => update(featured.filter((id) => id !== e.event_id))}
                    onDetails={() => setEditing(e)}
                  />
                ))}
              </SortableContext>
            {rest.map((e) => (
              <li key={e.event_id} className="flex items-center gap-3 px-5 py-3">
                <span className="w-5 shrink-0" aria-hidden />
                <EventInfo event={e} />
                <FeatureToggle event={e} on={false} disabled={featured.length >= MAX_FEATURED} onChange={() => update([...featured, e.event_id])} />
              </li>
            ))}
          </ul>
          </DndContext>
        )}
      </Card>
      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && <DetailsDialog key={editing.event_id} event={editing} userId={me} onDone={() => setEditing(null)} />}
      </Dialog>
    </>
  )
}

/** A featured event's picture, short description and project or code link, so visitors can see what was built. */
function DetailsDialog({ event: e, userId, onDone }: { event: PortfolioEvent; userId: string; onDone: () => void }) {
  const save = useSavePortfolioItem()
  const fileRef = useRef<HTMLInputElement>(null)
  const [image, setImage] = useState(e.image_url)
  const [summary, setSummary] = useState(e.summary ?? '')
  const [link, setLink] = useState(e.link ?? '')
  const [uploading, setUploading] = useState(false)
  const linkError = link.trim() && !/^https?:\/\/\S+$/.test(link.trim()) ? 'Start the link with https://' : null

  async function onImage(file: File | undefined) {
    if (!file) return
    setUploading(true)
    try {
      const small = await imageCompression(file, { maxSizeMB: 0.6, maxWidthOrHeight: 1200, useWebWorker: true })
      setImage(await uploadPortfolioImage(userId, e.event_id, small))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  function submit(ev: FormEvent) {
    ev.preventDefault()
    save.mutate(
      { event_id: e.event_id, image_url: image, summary: summary.trim() || null, link: link.trim() || null },
      { onSuccess: () => { toast.success('Saved', { id: 'portfolio-saved', duration: 1500 }); onDone() } },
    )
  }

  return (
    <DialogContent title={`Details for ${e.title}`} description="Shown on your public portfolio card for this event.">
      <form className="grid gap-4" onSubmit={submit}>
        <div className="grid gap-1.5">
          <span className="text-sm font-medium">Picture</span>
          <div className="flex items-center gap-3">
            <div className={cn('h-20 w-32 shrink-0 overflow-hidden rounded-lg', !image && bannerClass(e.event_id))}>
              {image && <img src={image} alt="" className="size-full object-cover" />}
            </div>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(x) => void onImage(x.target.files?.[0])} />
            <Button type="button" variant="secondary" size="sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
              <ImagePlus /> {uploading ? 'Uploading…' : image ? 'Change' : 'Add picture'}
            </Button>
            {image && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setImage(null)}>
                Remove
              </Button>
            )}
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pf-summary">What you built</Label>
          <Textarea id="pf-summary" rows={3} maxLength={280} value={summary} onChange={(x) => setSummary(x.target.value)} placeholder="One or two lines visitors can read at a glance" />
          <span className="text-right text-xs text-text-2">{summary.length}/280</span>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pf-link">Project or GitHub link</Label>
          <Input id="pf-link" type="url" maxLength={500} value={link} aria-invalid={Boolean(linkError)} onChange={(x) => setLink(x.target.value)} placeholder="https://github.com/you/project" />
          {linkError && <p className="text-xs text-danger">{linkError}</p>}
        </div>
        <div className="flex gap-2">
          <Button type="submit" disabled={save.isPending || uploading || Boolean(linkError)}>
            {save.isPending ? 'Saving…' : 'Save details'}
          </Button>
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </DialogContent>
  )
}

function EventInfo({ event: e }: { event: PortfolioEvent }) {
  return (
    <>
      <div className={cn('size-11 shrink-0 overflow-hidden rounded-xl', !e.image_url && bannerClass(e.event_id))} aria-hidden>
        {e.image_url && <img src={e.image_url} alt="" className="size-full object-cover" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold">{e.title}</div>
        <div className="truncate text-[13px] text-text-2">
          {e.college} · {resultLabel(e)}
        </div>
      </div>
    </>
  )
}

function FeatureToggle({ event: e, on, disabled, onChange }: { event: PortfolioEvent; on: boolean; disabled?: boolean; onChange: () => void }) {
  const id = `feature-${e.event_id}`
  return (
    <div className="flex shrink-0 items-center gap-2">
      <label htmlFor={id} className="text-[13px] text-text-2">
        Featured
      </label>
      <Switch id={id} aria-label={`Feature ${e.title}`} checked={on} disabled={disabled} onCheckedChange={onChange} />
    </div>
  )
}

function FeaturedRow({
  event: e,
  first,
  last,
  onMove,
  onToggle,
  onDetails,
}: {
  event: PortfolioEvent
  first: boolean
  last: boolean
  onMove: (dir: -1 | 1) => void
  onToggle: () => void
  onDetails: () => void
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: e.event_id })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn('relative flex items-center gap-3 bg-surface px-5 py-3', isDragging && 'z-10 shadow-[var(--shadow-2)]')}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Drag to reorder ${e.title}`}
        className="flex w-5 shrink-0 cursor-grab touch-none justify-center text-text-3 outline-none hover:text-foreground focus-visible:rounded focus-visible:shadow-[0_0_0_3px_var(--ring)] active:cursor-grabbing"
      >
        <GripVertical className="size-4" />
      </button>
      <EventInfo event={e} />
      <Button variant="ghost" size="sm" className="shrink-0" onClick={onDetails} aria-label={`${e.summary || e.link || e.image_url ? 'Edit' : 'Add'} details for ${e.title}`}>
        {e.summary || e.link || e.image_url ? 'Edit details' : 'Add details'}
      </Button>
      <div className="flex shrink-0">
        <Button variant="ghost" size="icon" aria-label={`Move ${e.title} up`} disabled={first} className="disabled:opacity-30" onClick={() => onMove(-1)}>
          <ArrowUp />
        </Button>
        <Button variant="ghost" size="icon" aria-label={`Move ${e.title} down`} disabled={last} className="disabled:opacity-30" onClick={() => onMove(1)}>
          <ArrowDown />
        </Button>
      </div>
      <FeatureToggle event={e} on onChange={onToggle} />
    </li>
  )
}
