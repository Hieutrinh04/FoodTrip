/** A deterministic random generator, so a street looks the same on every visit. */
export function seeded(seed) {
  let s = seed >>> 0
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
}
export const pick = (r, list) => list[Math.floor(r() * list.length)]

/** Points around a circle facing its centre; angle 0 is +z (behind an arriving visitor), π is the landmark's far side. */
export function around(r, count, { skip = [], jitter = 0, seed = 1, from = 0, to = Math.PI * 2 } = {}) {
  const rand = seeded(seed)
  const out = []
  for (let i = 0; i < count; i++) {
    const a = from + ((to - from) * (i + 0.5)) / count + (rand() - 0.5) * jitter
    const n = Math.atan2(Math.sin(a), Math.cos(a))
    if (skip.some(([lo, hi]) => n > lo && n < hi)) continue
    out.push({ x: Math.sin(a) * r, z: Math.cos(a) * r, rot: a + Math.PI, a, rand })
  }
  return out
}

export function trangAnLayout() {
  const karsts = around(62, 30, { seed: 31, jitter: 0.2 }).map((p, i) => ({ x: p.x * (0.6 + p.rand() * 0.8), z: p.z * (0.6 + p.rand() * 0.8), h: 18 + p.rand() * 28, r: 5 + p.rand() * 7, seed: i * 7 + 3 })).filter((k) => Math.hypot(k.x, k.z) - k.r > 38)
  const paddies = around(40, 12, { seed: 8, jitter: 0.3 }).map((p) => ({ ...p, w: 5 + p.rand() * 4, d: 3 + p.rand() * 3, ripe: p.rand() > 0.5 }))
  return { karsts, paddies }
}
