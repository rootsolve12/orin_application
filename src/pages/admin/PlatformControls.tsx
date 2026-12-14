import { useState } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Label, Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { usePlatformStatus, useSetFlag, useSetMaintenance } from '@/features/platform/api'
import type { PlatformFlag, PlatformStatus } from '@/lib/database.types'

const FLAGS: { key: PlatformFlag; label: string; body: string }[] = [
  { key: 'circles', label: 'Groups', body: 'Topic communities with posts and replies. Off hides it from the menu and closes the pages.' },
]

/** Maintenance mode and feature switches (super admin). */
export function PlatformControls() {
  const status = usePlatformStatus()
  if (!status.data) return <Skeleton className="h-64 w-full" />
  return <Controls status={status.data} />
}

function Controls({ status }: { status: PlatformStatus }) {
  const maintenance = useSetMaintenance()
  const flag = useSetFlag()
  const [message, setMessage] = useState(status.maintenance_message)

  return (
    <div className="grid max-w-3xl gap-5">
      <PageHeader overline="Platform" title="Platform controls" description="Take Orin offline for maintenance, or switch features off. Every change is logged." />
      <Card className="grid gap-4 p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold">Maintenance mode</h2>
            <p className="text-sm text-muted-foreground">Everyone except super admins sees a maintenance page until you turn this off.</p>
          </div>
          <Switch
            aria-label="Maintenance mode"
            checked={status.maintenance}
            disabled={maintenance.isPending}
            onCheckedChange={(on) => maintenance.mutate({ on, message })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="mmsg">Message people see</Label>
          <Textarea id="mmsg" maxLength={300} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="We’ll be back at 6 PM." />
          <Button
            variant="secondary"
            className="justify-self-end"
            disabled={maintenance.isPending || message === status.maintenance_message}
            onClick={() => maintenance.mutate({ on: status.maintenance, message })}
          >
            Save message
          </Button>
        </div>
      </Card>
      <Card className="grid gap-4 p-5">
        <h2 className="font-semibold">Features</h2>
        {FLAGS.map((f) => (
          <div key={f.key} className="flex items-start justify-between gap-4 border-t border-border pt-4 first:border-0 first:pt-0">
            <div>
              <p className="font-medium">{f.label}</p>
              <p className="text-sm text-muted-foreground">{f.body}</p>
            </div>
            <Switch aria-label={f.label} checked={status.flags[f.key]} disabled={flag.isPending} onCheckedChange={(enabled) => flag.mutate({ flag: f.key, enabled })} />
          </div>
        ))}
      </Card>
    </div>
  )
}
