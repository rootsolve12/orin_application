export type WinnerCardData = { event: string; rank: number; of: number; score: number }

/** Draws the shareable result card. Plain canvas, so there is nothing to install; uses only the real numbers passed in. */
export function drawWinnerCard(d: WinnerCardData, size = 1080): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const g = c.getContext('2d')!
  const grad = g.createLinearGradient(0, 0, size, size)
  grad.addColorStop(0, '#14102E')
  grad.addColorStop(0.55, '#2A1B7A')
  grad.addColorStop(1, '#5A3FE0')
  g.fillStyle = grad
  g.fillRect(0, 0, size, size)
  g.fillStyle = 'rgba(255,255,255,0.08)'
  g.beginPath()
  g.arc(size * 0.92, size * 0.1, size * 0.28, 0, Math.PI * 2)
  g.fill()

  const font = (w: number, px: number) => `${w} ${px}px "Geist Sans", Geist, system-ui, sans-serif`
  g.fillStyle = '#fff'
  g.font = font(700, 56)
  g.fillText('orin', 80, 140)

  g.fillStyle = '#F2B33D'
  g.font = font(800, 400)
  g.fillText(`#${d.rank}`, 70, 620)

  g.fillStyle = 'rgba(255,255,255,0.8)'
  g.font = font(500, 52)
  g.fillText(`of ${d.of} ${d.of === 1 ? 'entrant' : 'entrants'}`, 80, 710)

  g.fillStyle = '#fff'
  g.font = font(700, 64)
  wrap(g, d.event, 80, 830, size - 160, 76, 2)

  g.fillStyle = 'rgba(255,255,255,0.7)'
  g.font = font(500, 44)
  g.fillText(`Final score ${d.score.toFixed(1)}`, 80, size - 90)
  return c
}

function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number, lines: number) {
  const words = text.split(' ')
  let line = ''
  let row = 0
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (g.measureText(test).width > max && line) {
      g.fillText(line, x, y + row * lh)
      row += 1
      line = w
      if (row >= lines) return
    } else line = test
  }
  if (line && row < lines) g.fillText(row === lines - 1 && g.measureText(line).width > max ? `${line.slice(0, 28)}…` : line, x, y + row * lh)
}

export function winnerCardBlob(d: WinnerCardData): Promise<Blob | null> {
  return new Promise((resolve) => drawWinnerCard(d).toBlob(resolve, 'image/png'))
}
