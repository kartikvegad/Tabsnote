import { describe, expect, it } from 'vitest'
import { createBlankProject } from './project'
import { PPQ, buildTempoMap, metronomeClicks, secondsToTicks, ticksOf, ticksToSeconds } from './timing'

describe('timing', () => {
  it('resolves dotted and triplet durations to integer ticks', () => {
    expect(ticksOf({ value: 4, dotted: false, triplet: false })).toBe(PPQ)
    expect(ticksOf({ value: 4, dotted: true, triplet: false })).toBe(1440)
    expect(ticksOf({ value: 4, dotted: false, triplet: true })).toBe(640)
    expect(ticksOf({ value: 8, dotted: false, triplet: true })).toBe(320)
    expect(ticksOf({ value: 32, dotted: false, triplet: true })).toBe(80)
  })

  it('converts ticks and seconds at a steady tempo', () => {
    const project = createBlankProject()
    project.tempo = 120
    const map = buildTempoMap(project)
    expect(ticksToSeconds(PPQ, map)).toBeCloseTo(0.5, 5)
    expect(secondsToTicks(0.5, map)).toBeCloseTo(PPQ, 4)
    expect(metronomeClicks(project)).toHaveLength(16)
    expect(metronomeClicks(project)[0].accent).toBe(true)
    expect(metronomeClicks(project)[1].accent).toBe(false)
  })

  it('follows a tempo change at a measure', () => {
    const project = createBlankProject()
    project.tempo = 120
    project.measures[2].tempo = 60
    const map = buildTempoMap(project)
    const afterTwoBars = ticksToSeconds(PPQ * 8, map)
    expect(afterTwoBars).toBeCloseTo(4, 5)
    expect(ticksToSeconds(PPQ * 9, map) - afterTwoBars).toBeCloseTo(1, 5)
  })
})
