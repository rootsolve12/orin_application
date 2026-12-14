// Atlas avatar colours: picked from the name so a person keeps the same colour everywhere.
const COLORS = ['#5A3FE0', '#0C8A7B', '#C9861F', '#D9487A', '#3E8BEA', '#7A5AF8', '#2F855A', '#B4400A', '#4A31BD', '#0E7490']

export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || '?'
  )
}

export function avatarColor(name: string): string {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return COLORS[h % COLORS.length]
}
