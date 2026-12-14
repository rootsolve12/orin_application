import { format, isSameDay } from 'date-fns'
import { FileText, Hash, Paperclip, Plus, SendHorizontal } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Avatar } from '@/features/profile/Avatar'
import { openTeamFile, useChannels, useCreateChannel, useFiles, useMessages, useSendMessage, useUploadFile } from '@/features/teams/api'
import { formatBytes } from '@/features/teams/board'
import { memberName, useTeamContext } from '@/features/teams/context'
import { cn } from '@/lib/utils'

/** Team chat with channels and file attachments (atlas STU-23W). Updates live. */
export function TeamChat() {
  const { team, members } = useTeamContext()
  const [params, setParams] = useSearchParams()
  const channels = useChannels(team.id)
  const messages = useMessages(team.id)
  const files = useFiles(team.id)
  const send = useSendMessage(team.id)
  const upload = useUploadFile(team.id)
  const createChannel = useCreateChannel(team.id)
  const [text, setText] = useState('')
  const [newOpen, setNewOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLDivElement>(null)

  const current = channels.data?.find((c) => c.name === params.get('c')) ?? channels.data?.find((c) => c.name === 'general') ?? channels.data?.[0]
  const list = (messages.data ?? []).filter((m) => m.channel_id === current?.id)
  const counts = new Map<string, number>()
  for (const m of messages.data ?? []) counts.set(m.channel_id, (counts.get(m.channel_id) ?? 0) + 1)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [list.length, current?.id])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!current || !text.trim()) return
    send.mutate({ channelId: current.id, body: text }, { onSuccess: () => setText('') })
  }

  const attach = async (file: File | undefined) => {
    if (!file || !current) return
    const row = await upload.mutateAsync({ file, folder: current.name === 'general' ? null : current.name })
    send.mutate({ channelId: current.id, body: text.trim() || `Shared ${row.name}`, fileId: row.id }, { onSuccess: () => setText('') })
  }

  return (
    <div className="grid min-h-[560px] overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface md:grid-cols-[240px_1fr]">
      <aside className="flex gap-1 overflow-x-auto border-b border-border p-3 md:flex-col md:border-r md:border-b-0">
        <div className="hidden items-center justify-between px-2 pb-1 md:flex">
          <span className="text-[11px] font-semibold tracking-[0.08em] text-text-2 uppercase">Channels</span>
          <button type="button" aria-label="New channel" onClick={() => setNewOpen(true)} className="rounded p-1 text-text-2 hover:bg-sunken hover:text-foreground">
            <Plus className="size-4" />
          </button>
        </div>
        {channels.data?.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setParams({ c: c.name }, { replace: true })}
            className={cn(
              'flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-left text-[14px] text-text-2 hover:bg-sunken',
              c.id === current?.id && 'bg-primary-soft font-medium text-primary-text hover:bg-primary-soft',
            )}
          >
            <Hash className="size-4 opacity-70" aria-hidden /> <span className="flex-1 truncate">{c.name}</span>
            {Boolean(counts.get(c.id)) && <span className="text-xs opacity-70">{counts.get(c.id)}</span>}
          </button>
        ))}
        <Button variant="ghost" size="sm" className="shrink-0 md:hidden" onClick={() => setNewOpen(true)}>
          <Plus /> Channel
        </Button>
      </aside>

      <section className="flex min-h-0 flex-col">
        <div className="flex-1 space-y-4 overflow-y-auto p-5" style={{ maxHeight: 'calc(100vh - 340px)', minHeight: 420 }} aria-live="polite">
          {messages.isPending ? null : list.length === 0 ? (
            <p className="pt-16 text-center text-sm text-muted-foreground">No messages in #{current?.name} yet. Say hello.</p>
          ) : (
            list.map((m, i) => {
              const prev = list[i - 1]
              const author = memberName(members, m.author_id)
              const grouped = prev && prev.author_id === m.author_id && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60_000
              const newDay = !prev || !isSameDay(new Date(prev.created_at), new Date(m.created_at))
              const file = m.file_id ? files.data?.find((f) => f.id === m.file_id) : undefined
              return (
                <div key={m.id}>
                  {newDay && (
                    <div className="mb-3 flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="h-px flex-1 bg-border" /> {format(new Date(m.created_at), 'EEE d MMM')} <span className="h-px flex-1 bg-border" />
                    </div>
                  )}
                  <div className={cn('flex gap-3', grouped && !newDay && '-mt-3')}>
                    {grouped && !newDay ? (
                      <span className="w-9 shrink-0" />
                    ) : (
                      <Avatar name={author} url={members.find((x) => x.id === m.author_id)?.avatar_url} className="size-9 text-xs" />
                    )}
                    <div className="min-w-0">
                      {!(grouped && !newDay) && (
                        <div className="text-[13px]">
                          <b className="font-semibold">{author}</b> <span className="text-muted-foreground">{format(new Date(m.created_at), 'HH:mm')}</span>
                        </div>
                      )}
                      <p className="text-[14.5px] break-words whitespace-pre-wrap">{m.body}</p>
                      {file && (
                        <button
                          type="button"
                          onClick={() => void openTeamFile(file.path)}
                          className="mt-2 flex w-72 max-w-full items-center gap-3 rounded-xl border border-border px-3 py-2.5 text-left hover:bg-sunken"
                        >
                          <FileText className="size-5 shrink-0 text-text-2" aria-hidden />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium">{file.name}</span>
                            <span className="text-xs text-text-2">{formatBytes(file.size_bytes)} · Files</span>
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })
          )}
          <div ref={endRef} />
        </div>
        <form onSubmit={submit} className="border-t border-border p-3">
          <div className="flex items-end gap-2 rounded-xl border border-border-strong bg-surface px-2 py-1.5 focus-within:shadow-[0_0_0_3px_var(--ring)]">
            <input ref={fileRef} type="file" className="sr-only" onChange={(e) => void attach(e.target.files?.[0]).finally(() => (e.target.value = ''))} />
            <Button type="button" variant="ghost" size="icon" aria-label="Attach a file" disabled={upload.isPending} onClick={() => fileRef.current?.click()}>
              <Paperclip />
            </Button>
            <textarea
              rows={1}
              value={text}
              maxLength={4000}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  submit(e)
                }
              }}
              placeholder={upload.isPending ? 'Uploading…' : `Message #${current?.name ?? ''}`}
              aria-label="Message"
              className="max-h-40 min-h-9 flex-1 resize-none bg-transparent py-2 text-[14.5px] outline-none"
            />
            <Button type="submit" size="icon" aria-label="Send" disabled={!text.trim() || send.isPending}>
              <SendHorizontal />
            </Button>
          </div>
        </form>
      </section>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent title="New channel" description="Channels keep topics apart, like one per round or for hardware.">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              createChannel.mutate(newName, {
                onSuccess: (c) => {
                  setNewOpen(false)
                  setNewName('')
                  setParams({ c: c.name }, { replace: true })
                },
              })
            }}
          >
            <Input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. round-2" maxLength={32} aria-label="Channel name" />
            <Button type="submit" disabled={!newName.trim() || createChannel.isPending}>
              Create
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
