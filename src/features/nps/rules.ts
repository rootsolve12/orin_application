/** When to ask: a finished profile, plus about five minutes of use or three separate days. */
export const NPS_MINUTES = 5
export const NPS_DAYS = 3

export type Usage = { seconds: number; days: string[] }

export const EMPTY_USAGE: Usage = { seconds: 0, days: [] }

export function readUsage(raw: string | null): Usage {
  if (!raw) return EMPTY_USAGE
  try {
    const v = JSON.parse(raw) as Partial<Usage>
    return {
      seconds: typeof v.seconds === 'number' && v.seconds >= 0 ? v.seconds : 0,
      days: Array.isArray(v.days) ? v.days.filter((d): d is string => typeof d === 'string').slice(-10) : [],
    }
  } catch {
    return EMPTY_USAGE
  }
}

/** Adds time spent and today's date. Days are kept as plain dates so a person counts once per day. */
export function addUsage(usage: Usage, seconds: number, today: string): Usage {
  return {
    seconds: usage.seconds + seconds,
    days: usage.days.includes(today) ? usage.days : [...usage.days, today].slice(-10),
  }
}

export function usedEnough(usage: Usage): boolean {
  return usage.seconds >= NPS_MINUTES * 60 || usage.days.length >= NPS_DAYS
}

export function category(score: number): 'promoter' | 'passive' | 'detractor' {
  return score >= 9 ? 'promoter' : score >= 7 ? 'passive' : 'detractor'
}

/** The Net Promoter Score: promoters minus detractors, as a whole-number percentage. */
export function npsScore(promoters: number, detractors: number, total: number): number | null {
  return total === 0 ? null : Math.round(((promoters - detractors) / total) * 100)
}
