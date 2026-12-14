import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { IconSwap } from '@/components/motion/IconSwap'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useTeam } from './api'

/** Team name, members, and the join code to share. */
export function TeamCode({ teamId }: { teamId: string }) {
  const team = useTeam(teamId)
  const [copied, setCopied] = useState(false)
  if (!team.data) return <Skeleton className="h-16 w-full" />
  const { team: t, members } = team.data
  return (
    <div className="rounded-lg bg-surface-muted p-3 text-sm">
      <p className="font-medium">{t.name}</p>
      <p className="text-xs text-muted-foreground">{members.map((m) => m.full_name || 'Member').join(', ')}</p>
      <div className="mt-2 flex items-center gap-2">
        <code className="rounded bg-surface px-2 py-1 font-mono text-sm tracking-widest">{t.join_code}</code>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            void navigator.clipboard.writeText(t.join_code)
            toast.success('Team code copied')
            setCopied(true)
            window.setTimeout(() => setCopied(false), 1600)
          }}
        >
          <IconSwap on={copied} from={<Copy />} to={<Check />} /> Copy code
        </Button>
      </div>
    </div>
  )
}
