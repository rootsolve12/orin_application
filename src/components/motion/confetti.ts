import { prefersReducedMotion } from './useReducedMotion'

const COLOURS = ['#7a5af0', '#ff7a59', '#3f8f7a', '#f5b942', '#4aa8ff', '#ff5d8f']

/** Confetti burst (4): about 28 light pieces from a point (the middle of the element by default). Does nothing for reduced motion. */
export function confetti(from?: Element | { x: number; y: number }, count = 28) {
  if (typeof document === 'undefined' || prefersReducedMotion()) return
  let x = window.innerWidth / 2
  let y = window.innerHeight / 3
  if (from instanceof Element) {
    const r = from.getBoundingClientRect()
    x = r.left + r.width / 2
    y = r.top + r.height / 2
  } else if (from) {
    x = from.x
    y = from.y
  }
  for (let i = 0; i < count; i++) {
    const el = document.createElement('span')
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5
    const dist = 70 + Math.random() * 110
    el.className = 'm-confetti'
    el.style.left = `${x}px`
    el.style.top = `${y}px`
    el.style.background = COLOURS[i % COLOURS.length]
    el.style.setProperty('--dx', `${Math.cos(angle) * dist}px`)
    el.style.setProperty('--dy', `${Math.sin(angle) * dist + 60}px`)
    el.style.setProperty('--rot', `${Math.random() * 540 - 270}deg`)
    document.body.appendChild(el)
    el.addEventListener('animationend', () => el.remove(), { once: true })
  }
}
