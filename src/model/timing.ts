import type { Measure, Project, TimeSignature, WrittenDuration } from './types'

/** Pulses per quarter note. All score timing is an integer number of these. */
export const PPQ = 960

export function ticksOf(written: WrittenDuration): number {
  const base = (PPQ * 4) / written.value
  const tuplet = written.triplet ? (base * 2) / 3 : base
  const ticks = written.dotted ? (tuplet * 3) / 2 : tuplet
  if (!Number.isInteger(ticks) || ticks <= 0) {
    throw new Error('Duration did not resolve to a positive number of ticks.')
  }
  return ticks
}

export function clampBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return 100
  return Math.min(280, Math.max(40, Math.round(bpm)))
}

export function measureLengthTicks(signature: TimeSignature): number {
  return signature.beats * ((PPQ * 4) / signature.beatValue)
}

export function effectiveSignature(project: Project, measure: Measure): TimeSignature {
  return measure.timeSignature ?? project.timeSignature
}

export function measureLength(project: Project, measure: Measure): number {
  return measureLengthTicks(effectiveSignature(project, measure))
}

export interface TempoSpan {
  startTick: number
  endTick: number
  bpm: number
}

export interface TempoMap {
  spans: TempoSpan[]
  totalTicks: number
}

export function buildTempoMap(project: Project): TempoMap {
  const spans: TempoSpan[] = []
  let tick = 0
  let bpm = clampBpm(project.tempo)
  for (const measure of project.measures) {
    if (measure.tempo != null) bpm = clampBpm(measure.tempo)
    const len = measureLength(project, measure)
    const last = spans[spans.length - 1]
    if (last && last.bpm === bpm && last.endTick === tick) last.endTick += len
    else spans.push({ startTick: tick, endTick: tick + len, bpm })
    tick += len
  }
  if (spans.length === 0) spans.push({ startTick: 0, endTick: 0, bpm })
  return { spans, totalTicks: tick }
}

export function ticksToSeconds(tick: number, map: TempoMap): number {
  if (tick <= 0) return 0
  let seconds = 0
  for (const span of map.spans) {
    if (tick <= span.startTick) break
    const to = Math.min(tick, span.endTick)
    const delta = to - span.startTick
    if (delta > 0) seconds += (delta / PPQ) * (60 / span.bpm)
    if (tick <= span.endTick) break
  }
  return seconds
}

export function secondsToTicks(seconds: number, map: TempoMap): number {
  if (seconds <= 0) return 0
  let left = seconds
  for (const span of map.spans) {
    const spanTicks = span.endTick - span.startTick
    const spanSeconds = (spanTicks / PPQ) * (60 / span.bpm)
    const last = span === map.spans[map.spans.length - 1]
    if (left <= spanSeconds || last) {
      const ticks = (left * span.bpm * PPQ) / 60
      return Math.min(map.totalTicks, span.startTick + ticks)
    }
    left -= spanSeconds
  }
  return map.totalTicks
}

export function measureStartTicks(project: Project): number[] {
  const starts: number[] = []
  let tick = 0
  for (const measure of project.measures) {
    starts.push(tick)
    tick += measureLength(project, measure)
  }
  return starts
}

export function measureIndexAtTick(project: Project, tick: number): number {
  const starts = measureStartTicks(project)
  let index = 0
  for (let i = 0; i < starts.length; i += 1) {
    if (starts[i] <= tick) index = i
  }
  return index
}

/** Snap inside a measure. The last legal cell is the last grid that still starts inside the bar. */
export function snapTick(tick: number, grid: number, measureTicks: number): number {
  if (measureTicks <= 0 || grid <= 0) return 0
  const max = grid >= measureTicks ? 0 : Math.floor((measureTicks - 1) / grid) * grid
  const snapped = Math.round(Math.max(0, tick) / grid) * grid
  if (snapped > max) return max
  return Math.max(0, snapped)
}

export function beatLabel(tick: number, signature: TimeSignature): { beat: number; pulse: number } {
  const beatTicks = (PPQ * 4) / signature.beatValue
  const beat = Math.floor(tick / beatTicks) + 1
  const pulse = Math.floor(tick % beatTicks)
  return { beat, pulse }
}

export interface MetronomeClick {
  tick: number
  accent: boolean
}

export function metronomeClicks(project: Project): MetronomeClick[] {
  const clicks: MetronomeClick[] = []
  let abs = 0
  for (const measure of project.measures) {
    const signature = effectiveSignature(project, measure)
    const beatTicks = (PPQ * 4) / signature.beatValue
    for (let beat = 0; beat < signature.beats; beat += 1) {
      clicks.push({ tick: abs + beat * beatTicks, accent: beat === 0 })
    }
    abs += measureLength(project, measure)
  }
  return clicks
}
