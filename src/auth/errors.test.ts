import { vi } from 'vitest'

describe('authMessage', () => {
  afterEach(() => vi.resetModules())

  it('explains a network failure', async () => {
    vi.doMock('@/lib/supabase', () => ({ isSupabaseConfigured: true }))
    const { authMessage } = await import('./errors')
    expect(authMessage({ message: 'Failed to fetch' })).toMatch(/Could not reach the server/)
    expect(authMessage({ message: 'Invalid login credentials' })).toBe('Invalid login credentials')
  })

  it('says what to do when the project settings are missing', async () => {
    vi.doMock('@/lib/supabase', () => ({ isSupabaseConfigured: false }))
    const { authMessage } = await import('./errors')
    expect(authMessage({ message: 'Failed to fetch' })).toMatch(/\.env\.local/)
  })
})
