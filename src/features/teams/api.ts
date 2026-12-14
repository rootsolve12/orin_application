import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import type { TaskPriority, TaskStatus, TeamTask } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

/** Every team I'm on, with its event. */
export function useMyTeams() {
  const { session } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: ['my-teams', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data: rows, error } = await supabase.from('team_members').select('team_id').eq('user_id', userId!)
      if (error) throw error
      if (!rows.length) return []
      const ids = rows.map((r) => r.team_id)
      const [{ data: teams, error: e1 }, { data: members, error: e2 }] = await Promise.all([
        supabase.from('teams').select('*').in('id', ids),
        supabase.from('team_members').select('*').in('team_id', ids),
      ])
      if (e1) throw e1
      if (e2) throw e2
      const { data: events, error: e3 } = await supabase.from('events').select('*').in('id', [...new Set(teams.map((t) => t.event_id))])
      if (e3) throw e3
      return teams
        .map((t) => ({
          ...t,
          event: events.find((e) => e.id === t.event_id) ?? null,
          memberIds: members.filter((m) => m.team_id === t.id).map((m) => m.user_id),
        }))
        .sort((a, b) => (b.event?.starts_at ?? '').localeCompare(a.event?.starts_at ?? ''))
    },
  })
}

/** Refetch a team's data whenever a row for it changes. */
function useTeamRealtime(teamId: string | undefined, table: 'team_messages' | 'team_tasks', key: unknown[]) {
  const queryClient = useQueryClient()
  const keyString = JSON.stringify(key)
  // Several components can watch the same team at once and a topic cannot take new callbacks after it subscribes, so each hook gets its own channel.
  const instance = useId()
  useEffect(() => {
    if (!teamId) return
    const channel = supabase
      .channel(`${table}:${teamId}:${instance}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, filter: `team_id=eq.${teamId}` }, () =>
        void queryClient.invalidateQueries({ queryKey: JSON.parse(keyString) }),
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [teamId, table, keyString, queryClient, instance])
}

// Channels and chat -------------------------------------------------------------

export function useChannels(teamId: string | undefined) {
  return useQuery({
    queryKey: ['team-channels', teamId],
    enabled: Boolean(teamId),
    queryFn: async () => {
      const { data, error } = await supabase.from('team_channels').select('*').eq('team_id', teamId!).order('created_at')
      if (error) throw error
      return data
    },
  })
}

export function useCreateChannel(teamId: string) {
  const { session } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (name: string) => {
      const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32)
      if (!slug) throw new Error('Use letters or numbers in the channel name')
      const { data, error } = await supabase
        .from('team_channels')
        .insert({ team_id: teamId, name: slug, created_by: session!.user.id })
        .select()
        .single()
      if (error) throw error.code === '23505' ? new Error('That channel already exists') : error
      return data
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['team-channels', teamId] }),
    onError: (e) => toast.error(e.message),
  })
}

export function useMessages(teamId: string | undefined) {
  const key = ['team-messages', teamId]
  useTeamRealtime(teamId, 'team_messages', key)
  return useQuery({
    queryKey: key,
    enabled: Boolean(teamId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('team_messages')
        .select('*')
        .eq('team_id', teamId!)
        .order('created_at', { ascending: false })
        .limit(500)
      if (error) throw error
      return data.sort((a, b) => a.created_at.localeCompare(b.created_at))
    },
  })
}

export function useSendMessage(teamId: string) {
  const { session } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { channelId: string; body: string; fileId?: string }) => {
      const { error } = await supabase.from('team_messages').insert({
        team_id: teamId,
        channel_id: input.channelId,
        author_id: session!.user.id,
        body: input.body.trim(),
        file_id: input.fileId ?? null,
      })
      if (error) throw error
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['team-messages', teamId] }),
    onError: (e) => toast.error(e.message),
  })
}

// Tasks ------------------------------------------------------------------------

export function useTasks(teamId: string | undefined) {
  const key = ['team-tasks', teamId]
  useTeamRealtime(teamId, 'team_tasks', key)
  return useQuery({
    queryKey: key,
    enabled: Boolean(teamId),
    queryFn: async () => {
      const { data, error } = await supabase.from('team_tasks').select('*').eq('team_id', teamId!).order('created_at')
      if (error) throw error
      return data
    },
  })
}

export type TaskInput = { title: string; status: TaskStatus; priority: TaskPriority; assignee_id: string | null; due_on: string | null; notes: string | null }

export function useSaveTask(teamId: string) {
  const { session } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: Partial<TaskInput> & { id?: string }) => {
      const { id, ...fields } = input
      const { error } = id
        ? await supabase.from('team_tasks').update(fields).eq('id', id)
        : await supabase.from('team_tasks').insert({ team_id: teamId, created_by: session!.user.id, title: fields.title ?? '', ...fields })
      if (error) throw error
    },
    onMutate: async (input) => {
      // Moving a card should feel instant.
      if (!input.id) return
      const key = ['team-tasks', teamId]
      await queryClient.cancelQueries({ queryKey: key })
      queryClient.setQueryData<TeamTask[]>(key, (old) => old?.map((t) => (t.id === input.id ? { ...t, ...input } as TeamTask : t)))
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['team-tasks', teamId] })
      void queryClient.invalidateQueries({ queryKey: ['team-activity', teamId] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useDeleteTask(teamId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('team_tasks').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['team-tasks', teamId] }),
    onError: (e) => toast.error(e.message),
  })
}

// Files ------------------------------------------------------------------------

export function useFiles(teamId: string | undefined) {
  return useQuery({
    queryKey: ['team-files', teamId],
    enabled: Boolean(teamId),
    queryFn: async () => {
      const { data, error } = await supabase.from('team_files').select('*').eq('team_id', teamId!).order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

const MAX_FILE = 50 * 1024 * 1024

export function useUploadFile(teamId: string) {
  const { session } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { file: File; folder: string | null; taskId?: string | null }) => {
      if (input.file.size > MAX_FILE) throw new Error(`${input.file.name} is over the 50 MB limit`)
      const safe = input.file.name.replace(/[^\w.-]+/g, '_').slice(-120)
      const path = `${teamId}/${crypto.randomUUID()}-${safe}`
      const up = await supabase.storage.from('team-files').upload(path, input.file, { contentType: input.file.type || undefined })
      if (up.error) throw up.error
      const { data, error } = await supabase
        .from('team_files')
        .insert({
          team_id: teamId,
          name: input.file.name.slice(0, 200),
          path,
          folder: input.folder,
          size_bytes: input.file.size,
          mime: input.file.type || null,
          task_id: input.taskId ?? null,
          uploaded_by: session!.user.id,
        })
        .select()
        .single()
      if (error) {
        await supabase.storage.from('team-files').remove([path])
        throw error
      }
      return data
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['team-files', teamId] })
      void queryClient.invalidateQueries({ queryKey: ['team-activity', teamId] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useDeleteFile(teamId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (file: { id: string; path: string }) => {
      const { error } = await supabase.from('team_files').delete().eq('id', file.id)
      if (error) throw error
      await supabase.storage.from('team-files').remove([file.path])
    },
    onSuccess: () => {
      toast.success('File deleted')
      void queryClient.invalidateQueries({ queryKey: ['team-files', teamId] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export async function openTeamFile(path: string) {
  const { data, error } = await supabase.storage.from('team-files').createSignedUrl(path, 120)
  if (error) {
    toast.error(error.message)
    return
  }
  window.open(data.signedUrl, '_blank', 'noopener')
}

// Activity -----------------------------------------------------------------------

export function useActivity(teamId: string | undefined) {
  return useQuery({
    queryKey: ['team-activity', teamId],
    enabled: Boolean(teamId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('team_activity')
        .select('*')
        .eq('team_id', teamId!)
        .order('created_at', { ascending: false })
        .limit(12)
      if (error) throw error
      return data
    },
  })
}
