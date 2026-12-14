import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import type { Project, ProjectSnapshot } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

export function useProjects() {
  const { session } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: ['projects', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase.from('projects').select('*').order('updated_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useProject(projectId: string | undefined) {
  return useQuery({
    queryKey: ['project', projectId],
    enabled: Boolean(projectId),
    queryFn: async () => {
      const { data, error } = await supabase.from('projects').select('*').eq('id', projectId!).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export type ProjectInput = Pick<Project, 'name' | 'pitch' | 'description' | 'track' | 'skills' | 'repo_url' | 'team_id'>

export function useCreateProject() {
  const { session } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: Partial<ProjectInput> & { name: string }) => {
      const { data, error } = await supabase.from('projects').insert({ ...input, owner_id: session!.user.id }).select().single()
      if (error) throw error
      return data
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['projects'] }),
    onError: (e) => toast.error(e.message),
  })
}

export function useUpdateProject(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (patch: Partial<ProjectInput>) => {
      const { error } = await supabase.from('projects').update(patch).eq('id', projectId)
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['project', projectId] })
      void queryClient.invalidateQueries({ queryKey: ['projects'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useDeleteProject() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('projects').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['projects'] }),
    onError: (e) => toast.error(e.message),
  })
}

// Files ---------------------------------------------------------------------

export function useProjectFiles(projectId: string | undefined) {
  return useQuery({
    queryKey: ['project-files', projectId],
    enabled: Boolean(projectId),
    queryFn: async () => {
      const { data, error } = await supabase.from('project_files').select('*').eq('project_id', projectId!).order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useUploadProjectFile(projectId: string) {
  const { session } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (file: File) => {
      if (file.size > 50 * 1024 * 1024) throw new Error(`${file.name} is over the 50 MB limit`)
      const path = `${projectId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, '_').slice(-120)}`
      const up = await supabase.storage.from('project-files').upload(path, file, { contentType: file.type || undefined })
      if (up.error) throw up.error
      const { error } = await supabase.from('project_files').insert({
        project_id: projectId,
        name: file.name.slice(0, 200),
        path,
        size_bytes: file.size,
        mime: file.type || null,
        uploaded_by: session!.user.id,
      })
      if (error) {
        await supabase.storage.from('project-files').remove([path])
        throw error
      }
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['project-files', projectId] }),
    onError: (e) => toast.error(e.message),
  })
}

export function useDeleteProjectFile(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (file: { id: string; path: string }) => {
      const { error } = await supabase.from('project_files').delete().eq('id', file.id)
      if (error) throw error
      await supabase.storage.from('project-files').remove([file.path])
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['project-files', projectId] }),
    onError: (e) => toast.error(e.message),
  })
}

export async function openProjectFile(path: string) {
  const { data, error } = await supabase.storage.from('project-files').createSignedUrl(path, 120)
  if (error) return void toast.error(error.message)
  window.open(data.signedUrl, '_blank', 'noopener')
}

// Versions -------------------------------------------------------------------

export function useVersions(projectId: string | undefined) {
  return useQuery({
    queryKey: ['project-versions', projectId],
    enabled: Boolean(projectId),
    queryFn: async () => {
      const { data, error } = await supabase.from('project_versions').select('*').eq('project_id', projectId!).order('number', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useSaveVersion(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (label: string) => {
      const { data, error } = await supabase.rpc('save_project_version', { p_project: projectId, p_label: label })
      if (error) throw error
      return data
    },
    onSuccess: (v) => {
      toast.success(`Saved as v${v.number}`)
      void queryClient.invalidateQueries({ queryKey: ['project-versions', projectId] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useRestoreVersion(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (versionId: string) => {
      const { data, error } = await supabase.rpc('restore_project_version', { p_version: versionId })
      if (error) throw error
      return data
    },
    onSuccess: () => {
      toast.success('Restored. The old text is back and your files are untouched.')
      void queryClient.invalidateQueries({ queryKey: ['project-versions', projectId] })
      void queryClient.invalidateQueries({ queryKey: ['project', projectId] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useSubmitProject(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (roundId: string) => {
      const { data, error } = await supabase.rpc('submit_project', { p_project: projectId, p_round: roundId })
      if (error) throw error
      return data
    },
    onSuccess: (v) => {
      toast.success(`Submitted as v${v.number}`)
      void queryClient.invalidateQueries({ queryKey: ['project-versions', projectId] })
      void queryClient.invalidateQueries({ queryKey: ['submissions'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

// Feedback and results ---------------------------------------------------------

export function useMyFeedback(registrationId: string | undefined) {
  return useQuery({
    queryKey: ['feedback', registrationId],
    enabled: Boolean(registrationId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_feedback', { p_registration: registrationId! })
      if (error) throw error
      return data
    },
  })
}

export function useLeaderboard(eventId: string | undefined) {
  return useQuery({
    queryKey: ['leaderboard', eventId],
    enabled: Boolean(eventId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('event_leaderboard', { p_event: eventId! })
      if (error) throw error
      return data
    },
  })
}

export type { ProjectSnapshot }
