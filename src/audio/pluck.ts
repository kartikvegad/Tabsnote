export interface PluckOptions {
  /** Loss applied once per period. Lower values die faster. */
  decay: number
  /** Level of the in-tune sine body, 0–1. */
  body: number
  /** 0 is dull, 1 keeps more of the pick brightness. */
  brightness: number
}

/** One-shot plucked string. The buffer decays and is tuned to `freq`; it is not a looped noise grain. */
export function renderPluck(sampleRate: number, freq: number, seconds: number, options: PluckOptions): Float32Array {
  const voiced = Math.max(40, freq)
  const period = Math.max(2, Math.round(sampleRate / voiced))
  const length = Math.max(period + 8, Math.floor(sampleRate * Math.max(0.05, seconds)))
  const data = new Float32Array(length)
  let seed = (Math.round(voiced * 13) + 17) >>> 0
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return (seed / 4294967296) * 2 - 1
  }
  for (let i = 0; i < period; i += 1) data[i] = rand()
  const decay = Math.min(0.9995, Math.max(0.8, options.decay))
  for (let i = period; i < length; i += 1) {
    const older = i - period - 1 >= 0 ? data[i - period - 1] : 0
    data[i] = decay * 0.5 * (data[i - period] + older)
  }
  const coeff = 0.18 + 0.78 * Math.min(1, Math.max(0, options.brightness))
  let low = 0
  for (let i = 0; i < length; i += 1) {
    low += coeff * (data[i] - low)
    data[i] = low
  }
  const body = Math.max(0, options.body)
  for (let i = 0; i < length; i += 1) {
    const t = i / sampleRate
    const pick = rand() * Math.exp(-t * 380) * 0.55
    const tone = Math.sin((2 * Math.PI * voiced * i) / sampleRate) * Math.exp(-t * 4.2) * body
    data[i] += pick + tone
  }
  let peak = 0.0001
  for (let i = 0; i < length; i += 1) peak = Math.max(peak, Math.abs(data[i]))
  const norm = 0.82 / peak
  for (let i = 0; i < length; i += 1) data[i] *= norm
  return data
}
