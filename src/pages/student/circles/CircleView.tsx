import { MessageSquare, Pencil, Trash2, ArrowBigUp } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router'
import { useAuth } from '@/auth/useAuth'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input, Textarea } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { useCircles, useCreatePost, useDeletePost, useMembership, usePosts, useReplies, useReply, useToggleVote, type PostRow } from '@/features/circles/api'
import { Avatar } from '@/features/profile/Avatar'
import type { PostKind } from '@/lib/database.types'
import { relative } from '@/lib/dates'
import { cn } from '@/lib/utils'

const KIND: Record<PostKind, string> = { discussion: 'Discussion', question: 'Question', writeup: 'Write-up' }
type Tab = 'latest' | 'top' | 'questions'

/** One circle: its posts with votes and replies (atlas STU-27W). */
export function CircleView() {
  const { circleId = '' } = useParams()
  const circles = useCircles()
  const circle = circles.data?.find((c) => c.id === circleId)
  const posts = usePosts(circleId)
  const { join, leave } = useMembership(circleId)
  const [tab, setTab] = useState<Tab>('latest')
  const [composing, setComposing] = useState(false)

  if (circles.isPending) return <Skeleton className="h-64 w-full" />
  if (!circle) return <EmptyState icon={MessageSquare} title="Circle not found" body="It may have been removed." />

  let list = posts.data ?? []
  if (tab === 'top') list = [...list].sort((a, b) => b.votes - a.votes)
  if (tab === 'questions') list = list.filter((p) => p.kind === 'question')

  return (
    <div className="grid gap-6">
      <PageHeader
        title={circle.name}
        description={`${circle.memberCount} ${circle.memberCount === 1 ? 'member' : 'members'}${circle.description ? ` · ${circle.description}` : ''}`}
        actions={
          circle.joined ? (
            <>
              <Button variant="secondary" onClick={() => leave.mutate()}>
                Leave
              </Button>
              <Button onClick={() => setComposing(true)}>
                <Pencil className="size-4" /> New post
              </Button>
            </>
          ) : (
            <Button onClick={() => join.mutate()} disabled={join.isPending}>
              Join circle
            </Button>
          )
        }
      />
      <Segmented
        label="Sort"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'latest', label: 'Latest' },
          { value: 'top', label: 'Top' },
          { value: 'questions', label: 'Questions' },
        ]}
        className="self-start"
      />
      {posts.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : list.length === 0 ? (
        <EmptyState icon={MessageSquare} title="No posts yet" body={circle.joined ? 'Start the conversation.' : 'Join the circle to post.'} />
      ) : (
        <div className="grid gap-3">
          {list.map((p) => (
            <Post key={p.id} post={p} joined={circle.joined} />
          ))}
        </div>
      )}
      <Composer circleId={circleId} open={composing} onClose={() => setComposing(false)} />
    </div>
  )
}

function Post({ post, joined }: { post: PostRow; joined: boolean }) {
  const { session } = useAuth()
  const [open, setOpen] = useState(false)
  const vote = useToggleVote()
  const del = useDeletePost()
  return (
    <article className="rounded-lg border bg-card p-4">
      <div className="flex items-center gap-2 text-[13px]">
        <Avatar name={post.authorName} url={post.authorAvatar} className="size-8" />
        <span className="font-semibold">{post.authorName}</span>
        <span className="text-muted-foreground">{relative(post.created_at)}</span>
        <span className="rounded-md bg-sunken px-2 py-0.5 text-[12px] font-medium text-text-2">{KIND[post.kind]}</span>
      </div>
      <h3 className="mt-3 text-[15px] font-semibold">{post.title}</h3>
      <p className="mt-1 whitespace-pre-wrap text-[13px] text-text-2">{post.body}</p>
      <div className="mt-3 flex items-center gap-4 text-[13px] text-muted-foreground">
        <button
          type="button"
          disabled={!joined || vote.isPending}
          onClick={() => vote.mutate({ postId: post.id, voted: post.voted })}
          className={cn('inline-flex items-center gap-1 disabled:opacity-60', post.voted && 'font-semibold text-primary-text')}
        >
          <ArrowBigUp className="size-4" /> {post.votes}
        </button>
        <button type="button" onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1">
          <MessageSquare className="size-4" /> {post.replies} {post.replies === 1 ? 'reply' : 'replies'}
        </button>
        {post.author_id === session?.user.id && (
          <button type="button" onClick={() => del.mutate(post.id)} className="ml-auto inline-flex items-center gap-1 hover:text-danger">
            <Trash2 className="size-4" /> Delete
          </button>
        )}
      </div>
      {open && <Replies postId={post.id} joined={joined} />}
    </article>
  )
}

function Replies({ postId, joined }: { postId: string; joined: boolean }) {
  const replies = useReplies(postId, true)
  const send = useReply(postId)
  const [text, setText] = useState('')
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    send.mutate(text, { onSuccess: () => setText('') })
  }
  return (
    <div className="mt-3 grid gap-3 border-t pt-3">
      {replies.data?.map((r) => (
        <div key={r.id} className="flex gap-2 text-[13px]">
          <Avatar name={r.authorName} url={r.authorAvatar} className="size-7" />
          <div>
            <p>
              <span className="font-semibold">{r.authorName}</span> <span className="text-muted-foreground">{relative(r.created_at)}</span>
            </p>
            <p className="whitespace-pre-wrap text-text-2">{r.body}</p>
          </div>
        </div>
      ))}
      {joined && (
        <form onSubmit={submit} className="flex gap-2">
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a reply" maxLength={4000} />
          <Button type="submit" disabled={send.isPending}>
            Reply
          </Button>
        </form>
      )}
    </div>
  )
}

function Composer({ circleId, open, onClose }: { circleId: string; open: boolean; onClose: () => void }) {
  const create = useCreatePost(circleId)
  const [kind, setKind] = useState<PostKind>('discussion')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  function submit(e: FormEvent) {
    e.preventDefault()
    create.mutate(
      { kind, title, body },
      {
        onSuccess: () => {
          setTitle('')
          setBody('')
          onClose()
        },
      },
    )
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="New post">
        <form onSubmit={submit} className="grid gap-3">
          <Segmented label="Type" value={kind} onChange={setKind} options={(Object.keys(KIND) as PostKind[]).map((k) => ({ value: k, label: KIND[k] }))} className="self-start" />
          <Input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} maxLength={200} />
          <Textarea placeholder="Details" value={body} onChange={(e) => setBody(e.target.value)} required maxLength={8000} />
          <Button type="submit" disabled={create.isPending}>
            Post
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
