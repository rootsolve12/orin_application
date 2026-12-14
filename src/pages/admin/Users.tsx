import { Users as UsersIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useAdminUsers, useSetUserRole } from '@/features/admin/api'
import { useSetSuspended, useSuspendedUsers } from '@/features/platform/api'
import type { AdminUser, AppRole } from '@/lib/database.types'
import { formatDate } from '@/lib/dates'

const ROLES: AppRole[] = ['student', 'organizer', 'college_admin', 'super_admin']
const LABEL: Record<AppRole, string> = { student: 'Student', organizer: 'Organizer', college_admin: 'College admin', super_admin: 'Super admin' }

/** Users and roles. Every change needs a reason and lands in the audit log (atlas ADM-07W to ADM-09W). */
export function Users() {
  const [q, setQ] = useState('')
  const users = useAdminUsers(q)
  const setRole = useSetUserRole()
  const suspended = useSuspendedUsers()
  const setSuspended = useSetSuspended()
  const [suspending, setSuspending] = useState<AdminUser | null>(null)
  const [suspendReason, setSuspendReason] = useState('')
  const [target, setTarget] = useState<AdminUser | null>(null)
  const [role, setRoleValue] = useState<AppRole>('student')
  const [reason, setReason] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    setRole.mutate({ user: target!.id, role, reason }, { onSuccess: () => { setTarget(null); setReason('') } })
  }

  return (
    <div className="grid gap-5">
      <PageHeader overline="Governance" title="Users & roles" description="Find an account and change its role. Changes are logged and the person is notified." />
      <Input placeholder="Search by name or email" aria-label="Search users" className="max-w-sm" value={q} onChange={(e) => setQ(e.target.value)} />
      {users.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : !users.data?.length ? (
        <EmptyState icon={UsersIcon} title="No users found" />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-[13px]">
            <thead className="border-b bg-sunken text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">User</th>
                <th className="px-4 py-2.5 font-medium">Role</th>
                <th className="px-4 py-2.5 font-medium">College</th>
                <th className="px-4 py-2.5 font-medium">Joined</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.data.map((u) => (
                <tr key={u.id} className="border-t">
                  <td className="px-4 py-2.5">
                    <p className="font-medium">{u.full_name || 'Unnamed'}</p>
                    <p className="text-muted-foreground">{u.email}</p>
                  </td>
                  <td className="px-4 py-2.5">
                    {LABEL[u.role]}
                    {suspended.data?.has(u.id) && (
                      <span className="ml-2 rounded-full bg-danger-soft px-2 py-0.5 text-xs font-medium text-danger">Suspended</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-muted-foreground">{u.college ?? '–'}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{formatDate(u.created_at)}</td>
                  <td className="px-4 py-2.5"><div className="flex justify-end gap-2">
                    <Button size="sm" variant="secondary" onClick={() => { setTarget(u); setRoleValue(u.role) }}>
                      Change role
                    </Button>
                    {suspended.data?.has(u.id) ? (
                      <Button size="sm" variant="secondary" disabled={setSuspended.isPending} onClick={() => setSuspended.mutate({ user: u.id, suspended: false })}>
                        Restore
                      </Button>
                    ) : (
                      u.role !== 'super_admin' && (
                        <Button size="sm" variant="danger-outline" onClick={() => setSuspending(u)}>
                          Suspend
                        </Button>
                      )
                    )}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Dialog open={suspending !== null} onOpenChange={(o) => !o && setSuspending(null)}>
        <DialogContent title={`Suspend ${suspending?.full_name || suspending?.email || 'this account'}?`} description="They can sign in but not register, post or message. They will see the reason you give.">
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              setSuspended.mutate({ user: suspending!.id, suspended: true, reason: suspendReason }, { onSuccess: () => { setSuspending(null); setSuspendReason('') } })
            }}
          >
            <Input placeholder="Reason (shown to them and logged)" value={suspendReason} onChange={(e) => setSuspendReason(e.target.value)} required minLength={3} />
            <Button type="submit" variant="danger" disabled={setSuspended.isPending}>Suspend account</Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={target !== null} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent title={`Change role for ${target?.full_name || target?.email || 'user'}`}>
          <form onSubmit={submit} className="grid gap-3">
            <Select aria-label="Role" value={role} onChange={(e) => setRoleValue(e.target.value as AppRole)}>
              {ROLES.map((r) => (
                <option key={r} value={r}>{LABEL[r]}</option>
              ))}
            </Select>
            <Input placeholder="Reason (audit log)" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={3} />
            <Button type="submit" disabled={setRole.isPending || role === target?.role}>Update role</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
