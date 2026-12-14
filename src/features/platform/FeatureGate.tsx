import { PowerOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { EmptyState } from '@/components/EmptyState'
import type { PlatformFlag } from '@/lib/database.types'
import { useFeature } from './api'

/** Renders its page only while a super admin has the feature switched on. */
export function FeatureGate({ flag, children }: { flag: PlatformFlag; children: ReactNode }) {
  const on = useFeature(flag)
  if (!on) return <EmptyState icon={PowerOff} title="This feature is switched off for now" body="Check back later." />
  return children
}
