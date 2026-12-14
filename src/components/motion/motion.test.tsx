import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ClearableSearch } from './ClearableSearch'
import { IconSwap } from './IconSwap'
import { TextReveal } from './TextReveal'
import { confetti } from './confetti'

function setReducedMotion(reduce: boolean) {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: reduce && q.includes('reduce'), addEventListener: vi.fn(), removeEventListener: vi.fn() })) as never
}

afterEach(() => {
  document.querySelectorAll('.m-confetti').forEach((n) => n.remove())
  vi.useRealTimers()
})

describe('motion kit', () => {
  it('throws confetti, and skips it for reduced motion', () => {
    setReducedMotion(false)
    confetti(undefined, 10)
    expect(document.querySelectorAll('.m-confetti')).toHaveLength(10)
    document.querySelectorAll('.m-confetti').forEach((n) => n.remove())
    setReducedMotion(true)
    confetti(undefined, 10)
    expect(document.querySelectorAll('.m-confetti')).toHaveLength(0)
  })

  it('clears a search immediately for reduced motion', () => {
    setReducedMotion(true)
    function Host() {
      const [v, setV] = useState('saveetha')
      return <ClearableSearch aria-label="Search" value={v} onValueChange={setV} />
    }
    render(<Host />)
    fireEvent.click(screen.getByLabelText('Clear search'))
    expect((screen.getByLabelText('Search') as HTMLInputElement).value).toBe('')
  })

  it('clears after the dissolve when motion is allowed', () => {
    setReducedMotion(false)
    vi.useFakeTimers()
    function Host() {
      const [v, setV] = useState('saveetha')
      return <ClearableSearch aria-label="Search" value={v} onValueChange={setV} />
    }
    render(<Host />)
    fireEvent.click(screen.getByLabelText('Clear search'))
    expect((screen.getByLabelText('Search') as HTMLInputElement).value).toBe('saveetha')
    act(() => void vi.advanceTimersByTime(250))
    expect((screen.getByLabelText('Search') as HTMLInputElement).value).toBe('')
  })

  it('keeps text readable for screen readers while words animate', () => {
    render(<TextReveal text="College events" />)
    expect(screen.getByLabelText('College events')).toBeTruthy()
  })

  it('renders both icons in a swap so layout never jumps', () => {
    const { container } = render(<IconSwap on={false} from={<i data-testid="a" />} to={<i data-testid="b" />} />)
    expect(container.querySelectorAll('i')).toHaveLength(2)
  })
})
