import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { OtpForm } from '../OtpForm'

const verifyOtp = vi.fn()
vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: { auth: { verifyOtp: (a: unknown) => verifyOtp(a), resend: vi.fn(), signInWithOtp: vi.fn() } },
}))

describe('OtpForm', () => {
  beforeEach(() => verifyOtp.mockReset())

  it('rejects a code that is not digits without calling the server', async () => {
    render(<OtpForm email="a@b.test" kind="signup" onBack={() => {}} />)
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'abc' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }))
    expect(await screen.findByText(/6 to 8 digit code/)).toBeInTheDocument()
    expect(verifyOtp).not.toHaveBeenCalled()
  })

  it('verifies the code for the right email and type', async () => {
    verifyOtp.mockResolvedValue({ error: null })
    render(<OtpForm email="a@b.test" kind="email" onBack={() => {}} />)
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: '123 456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }))
    await waitFor(() => expect(verifyOtp).toHaveBeenCalledWith({ email: 'a@b.test', token: '123456', type: 'email' }))
  })

  it('shows the server error for a wrong code', async () => {
    verifyOtp.mockResolvedValue({ error: { message: 'Token has expired or is invalid' } })
    render(<OtpForm email="a@b.test" kind="signup" onBack={() => {}} />)
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: '000000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }))
    expect(await screen.findByText('Token has expired or is invalid')).toBeInTheDocument()
  })
})

describe('OtpForm recovery', () => {
  it('verifies with the recovery type and tells the page it worked', async () => {
    verifyOtp.mockResolvedValue({ error: null })
    const done = vi.fn()
    render(<OtpForm email="a@b.test" kind="recovery" onBack={() => {}} onVerified={done} />)
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: '654321' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }))
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(verifyOtp).toHaveBeenCalledWith({ email: 'a@b.test', token: '654321', type: 'recovery' })
  })
})
