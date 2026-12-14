import { useOutletContext } from 'react-router'
import type { OrinEvent, Project, Registration, Round } from '@/lib/database.types'

export type ProjectContext = { project: Project; event: OrinEvent | null; rounds: Round[]; registration: Registration | null }
export const useProjectContext = () => useOutletContext<ProjectContext>()
