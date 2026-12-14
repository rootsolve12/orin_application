import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Label, Textarea } from '@/components/ui/input'

/** Asks for a note before a review decision. A reason is required when `required` is set. */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  danger,
  required,
  pending,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmLabel: string
  danger?: boolean
  required?: boolean
  pending?: boolean
  onConfirm: (note: string) => void
}) {
  const [note, setNote] = useState('')
  const blocked = required && note.trim() === ''
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setNote('')
        onOpenChange(o)
      }}
    >
      <DialogContent title={title} description={description}>
        <div className="space-y-2">
          <Label htmlFor="review-note">{required ? 'Reason (shared with them)' : 'Note (optional, shared with them)'}</Label>
          <Textarea id="review-note" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            disabled={blocked || pending}
            onClick={() => {
              onConfirm(note.trim())
              setNote('')
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
