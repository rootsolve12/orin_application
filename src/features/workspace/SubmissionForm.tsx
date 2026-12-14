import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label, Textarea } from '@/components/ui/input'
import { formatDateTime } from '@/lib/dates'
import type { Round, Submission } from '@/lib/database.types'
import { useSaveSubmission } from './api'

export function SubmissionForm({
  round,
  registrationId,
  existing,
}: {
  round: Round
  registrationId: string
  existing?: Submission
}) {
  const [content, setContent] = useState(existing?.content ?? '')
  const [links, setLinks] = useState<Submission['links']>(existing?.links.length ? existing.links : [{ url: '' }])
  const [error, setError] = useState<string>()
  const save = useSaveSubmission(registrationId)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const cleaned = links.map((l) => ({ ...l, url: l.url.trim() })).filter((l) => l.url)
    if (cleaned.some((l) => !/^https?:\/\//.test(l.url))) return setError('Links must start with https://')
    if (!content.trim() && cleaned.length === 0) return setError('Add a description or at least one link')
    setError(undefined)
    save.mutate({ roundId: round.id, existing, content: content.trim(), links: cleaned })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="content">Your submission</Label>
        <Textarea
          id="content"
          rows={5}
          placeholder="Describe what you’re submitting. Markdown is supported."
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Links (repo, demo, slides)</legend>
        {links.map((l, i) => (
          <div key={i} className="flex gap-2">
            <Input
              type="url"
              aria-label={`Link ${i + 1}`}
              placeholder="https://"
              value={l.url}
              onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Remove link ${i + 1}`}
              onClick={() => setLinks(links.length === 1 ? [{ url: '' }] : links.filter((_, j) => j !== i))}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setLinks([...links, { url: '' }])}>
          <Plus /> Add another link
        </Button>
      </fieldset>
      <FieldError message={error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : existing ? 'Update submission' : 'Submit'}
        </Button>
        {existing && <span className="text-xs text-muted-foreground">Last saved {formatDateTime(existing.updated_at)}</span>}
        {round.ends_at && <span className="text-xs text-muted-foreground">You can edit until {formatDateTime(round.ends_at)}</span>}
      </div>
    </form>
  )
}
