import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { vi } from 'vitest'
import { LandingEntry } from './guards'

const auth = vi.fn()
vi.mock('./useAuth', () => ({ useAuth: () => auth() }))
vi.mock('@/features/platform/api', () => ({ usePlatformStatus: () => ({ data: null }) }))
vi.mock('@/lib/supabase', () => ({ isSupabaseConfigured: true, supabase: {} }))

function renderAt() {
  render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<LandingEntry>landing page</LandingEntry>} />
        <Route path="/admin" element={<p>admin home</p>} />
        <Route path="/college" element={<p>college home</p>} />
        <Route path="/home" element={<p>student home</p>} />
        <Route path="/onboarding" element={<p>onboarding</p>} />
      </Routes>
    </MemoryRouter>,
  )
}
const at = '2026-01-01T00:00:00Z'

describe('LandingEntry', () => {
  it('shows the landing page to visitors', () => {
    auth.mockReturnValue({ session: null, profile: null, profileLoading: false })
    renderAt()
    expect(screen.getByText('landing page')).toBeInTheDocument()
  })

  it.each([
    ['super_admin', 'admin home'],
    ['college_admin', 'college home'],
    ['student', 'student home'],
  ])('sends a signed-in %s to their own home', (role, text) => {
    auth.mockReturnValue({ session: {}, profile: { role, onboarded_at: at }, profileLoading: false })
    renderAt()
    expect(screen.getByText(text)).toBeInTheDocument()
  })

  it('sends someone who has not finished onboarding to onboarding', () => {
    auth.mockReturnValue({ session: {}, profile: { role: 'student', onboarded_at: null }, profileLoading: false })
    renderAt()
    expect(screen.getByText('onboarding')).toBeInTheDocument()
  })
})
