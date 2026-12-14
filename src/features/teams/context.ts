import { useOutletContext } from 'react-router'
import type { OrinEvent, Round, Team } from '@/lib/database.types'

export type Member = { id: string; full_name: string; avatar_url: string | null }
export type TeamContext = { team: Team; members: Member[]; event: OrinEvent | null; rounds: Round[]; me: string }

export const useTeamContext = () => useOutletContext<TeamContext>()

export const memberName = (members: Member[], id: string | null | undefined) =>
  members.find((m) => m.id === id)?.full_name || 'Former member'
