// Generative banner styles from the atlas, used when an event has no uploaded banner.
const BANNERS = ['bn-hack', 'bn-spec', 'bn-data', 'bn-robo', 'bn-startup', 'bn-design', 'bn-quant', 'bn-relay'] as const

export function bannerClass(seed: string): (typeof BANNERS)[number] {
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return BANNERS[h % BANNERS.length]
}
