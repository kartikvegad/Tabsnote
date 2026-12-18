import { describe, expect, it } from 'vitest'
import { renderPluck } from './pluck'

function energy(data: Float32Array, start: number, end: number): number {
  let sum = 0
  for (let i = start; i < end; i += 1) sum += data[i] * data[i]
  return sum / Math.max(1, end - start)
}

function correlation(data: Float32Array, lag: number, start: number, end: number): number {
  let sum = 0
  for (let i = start; i < end; i += 1) sum += data[i] * data[i + lag]
  return sum
}

describe('pluck', () => {
  it('decays and rings at the requested pitch', () => {
    const sampleRate = 44100
    const freq = 110
    const data = renderPluck(sampleRate, freq, 1.2, { decay: 0.996, body: 0.2, brightness: 0.7 })
    const early = energy(data, 500, 4000)
    const late = energy(data, data.length - 5000, data.length - 200)
    expect(late).toBeLessThan(early * 0.55)
    const period = Math.round(sampleRate / freq)
    const matched = correlation(data, period, 6000, 14000)
    const off = correlation(data, period + 23, 6000, 14000)
    expect(matched).toBeGreaterThan(off)
    expect(matched).toBeGreaterThan(0)
  })
})