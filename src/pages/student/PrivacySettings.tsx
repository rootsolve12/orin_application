import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import { ConfirmButton } from '@/components/ConfirmButton'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase'
import { SettingsNav } from './SettingsNav'

function download(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

/** Download your data and delete your account. */
export function PrivacySettings() {
  const { signOut } = useAuth()

  const exportData = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('export_my_data')
      if (error) throw error
      return data
    },
    onSuccess: (data) => {
      download('orin-my-data.json', data)
      toast.success('Your data was downloaded')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteAccount = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('delete_my_account')
      if (error) throw error
      return data
    },
    onSuccess: async () => {
      toast.success('Your account was deleted')
      await signOut()
    },
    onError: (e: Error) => toast.error(e.message),
  })

  return (
    <div className="grid gap-8 lg:grid-cols-[216px_1fr]">
      <SettingsNav />
      <div className="flex max-w-[800px] flex-col gap-5">
        <PageHeader title="Privacy & data" description="See what Orin holds about you, or remove your account." />
        <section className="rounded-[var(--radius-card)] border border-border bg-surface p-4">
          <h2 className="text-sm font-semibold">Download your data</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            A JSON file with your profile, registrations, certificates, achievements, notifications, saved items,
            support tickets and what you posted.
          </p>
          <Button className="mt-3" variant="secondary" disabled={exportData.isPending} onClick={() => exportData.mutate()}>
            {exportData.isPending ? 'Preparing…' : 'Download my data'}
          </Button>
        </section>
        <section className="rounded-[var(--radius-card)] border border-border bg-surface p-4">
          <h2 className="text-sm font-semibold">Delete my account</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            This removes your registrations, certificates, achievements, notifications, saved items and portfolio, and
            signs you out for good. It cannot be undone. Posts and messages that other people rely on stay, shown as
            “Deleted user”, with every personal detail removed.
          </p>
          <ConfirmButton
            className="mt-3 text-destructive"
            title="Delete your account?"
            description="This cannot be undone. Your certificates will stop verifying."
            confirmLabel="Delete my account"
            disabled={deleteAccount.isPending}
            onConfirm={() => deleteAccount.mutate()}
          >
            Delete my account
          </ConfirmButton>
        </section>
      </div>
    </div>
  )
}
