import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { PlatformFlag } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

/** Maintenance mode and feature flags, readable by anyone. Checked again every minute. */
export function usePlatformStatus() {
  return useQuery({
    queryKey: ['platform-status'],
    refetchInterval: 60_000,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('platform_status')
      if (error) throw error
      return data
    },
  })
}

/** True unless a super admin switched the feature off. Treats "not loaded yet" as on. */
export function useFeature(flag: PlatformFlag) {
  const status = usePlatformStatus()
  return status.data?.flags[flag] !== false
}

export function useSetMaintenance() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { on: boolean; message: string }) => {
      const { error } = await supabase.rpc('admin_set_maintenance', { p_on: v.on, p_message: v.message })
      if (error) throw error
    },
    onSuccess: (_d, v) => {
      toast.success(v.on ? 'Maintenance mode is on' : 'Maintenance mode is off')
      void qc.invalidateQueries({ queryKey: ['platform-status'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

export function useSetFlag() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { flag: PlatformFlag; enabled: boolean }) => {
      const { error } = await supabase.rpc('admin_set_flag', { p_flag: v.flag, p_enabled: v.enabled })
      if (error) throw error
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['platform-status'] }),
    onError: (e: Error) => toast.error(e.message),
  })
}

export function useSuspendedUsers() {
  return useQuery({
    queryKey: ['admin', 'suspended'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_suspended')
      if (error) throw error
      return new Map(data.map((s) => [s.id, s]))
    },
  })
}

export function useSetSuspended() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { user: string; suspended: boolean; reason?: string }) => {
      const { error } = await supabase.rpc('admin_set_suspended', { p_user: v.user, p_suspended: v.suspended, p_reason: v.reason ?? null })
      if (error) throw error
    },
    onSuccess: (_d, v) => {
      toast.success(v.suspended ? 'Account suspended and logged' : 'Account restored and logged')
      void qc.invalidateQueries({ queryKey: ['admin'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

/** Live health numbers for the super admin. Refreshed every 30 seconds while the page is open. */
export function useSystemHealth() {
  return useQuery({
    queryKey: ['admin', 'system-health'],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_system_health')
      if (error) throw error
      return data
    },
  })
}
