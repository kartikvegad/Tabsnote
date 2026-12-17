import { uid } from './ids'
import { TUNING_PRESETS, instrumentFromPreset } from './presets'
import { emptyMeasure } from './score'
import { ticksOf } from './timing'
import type { GuitarString, Measure, Note, Project, Technique, WrittenDuration } from './types'

const E: WrittenDuration = { value: 8, dotted: false, triplet: false }
const Q: WrittenDuration = { value: 4, dotted: false, triplet: false }
const S: WrittenDuration = { value: 16, dotted: false, triplet: false }
const T8: WrittenDuration = { value: 8, dotted: false, triplet: true }
const DQ: WrittenDuration = { value: 4, dotted: true, triplet: false }
const F32: WrittenDuration = { value: 32, dotted: false, triplet: false }

export function createBlankProject(presetId = 'guitar-standard', title = 'Untitled'): Project {
  const preset = TUNING_PRESETS.find((item) => item.id === presetId) ?? TUNING_PRESETS[0]
  const now = Date.now()
  return {
    version: 1,
    id: uid('song'),
    title,
    artist: '',
    subtitle: '',
    tempo: 100,
    timeSignature: { beats: 4, beatValue: 4 },
    instrument: instrumentFromPreset(preset),
    measures: [emptyMeasure(), emptyMeasure(), emptyMeasure(), emptyMeasure()],
    createdAt: now,
    updatedAt: now,
  }
}

interface Spec {
  s: number
  tick: number
  fret: number
  w?: WrittenDuration
  tech?: Technique[]
  rest?: boolean
}

export function createDemoProject(): Project {
  const instrument = instrumentFromPreset(TUNING_PRESETS[0])
  const strings = instrument.strings
  const cycle = ['em', 'em', 'g', 'em'] as const
  const measures: Measure[] = []
  for (let index = 0; index < 8; index += 1) {
    if (index === 5) {
      measures.push(bar(strings, slideBar()))
      continue
    }
    if (index === 6) {
      measures.push(bar(strings, [
        { s: 1, tick: 0, fret: 3, w: Q, tech: [{ type: 'bend', semitones: 2 }, { type: 'vibrato' }] },
        { s: 5, tick: 1920, fret: 0, w: E, tech: [{ type: 'palm-mute' }] },
        { s: 4, tick: 2400, fret: 2, w: E },
        { s: 3, tick: 2880, fret: 2, w: E },
        { s: 2, tick: 3360, fret: 0, w: E },
      ]))
      continue
    }
    const specs = arpeggio(cycle[index % cycle.length])
    if (index === 4) specs[3] = { ...specs[3], fret: 2, tech: [{ type: 'hammer-on' }] }
    measures.push(bar(strings, specs))
  }
  measures.push(bar(strings, [...chord(0, EM, Q), ...chord(1920, G, Q)]))
  measures.push(bar(strings, [
    { s: 1, tick: 0, fret: 5, w: E },
    { s: 1, tick: 480, fret: 3, w: E },
    { s: 1, tick: 960, fret: 0, w: E },
    { s: 1, tick: 1440, fret: 3, w: E },
    { s: 0, tick: 1920, fret: 0, w: E },
    { s: 0, tick: 2400, fret: 3, w: E },
    { s: 0, tick: 2880, fret: 5, w: E, tech: [{ type: 'tap' }] },
    { s: 0, tick: 3360, fret: 3, w: E },
  ]))
  measures.push(bar(strings, [
    { s: 3, tick: 0, fret: 2, w: DQ, tech: [{ type: 'let-ring' }] },
    { s: 2, tick: 1440, fret: 0, w: E },
    { s: 1, tick: 1920, fret: 0, w: Q },
    { s: 0, tick: 2880, fret: 0, rest: true, w: E },
  ]))
  measures.push(bar(strings, arpeggio('em').map((spec, index) => (index === 0 ? { ...spec, tech: [{ type: 'palm-mute' }] } : spec))))
  for (let index = 0; index < 8; index += 1) measures.push(bar(strings, arpeggio(cycle[index % cycle.length])))
  measures.push(bar(strings, [
    { s: 2, tick: 0, fret: 0, w: E, tech: [{ type: 'grace', fret: 2 }] },
    { s: 2, tick: 480, fret: 2, w: E },
    { s: 1, tick: 960, fret: 0, w: E },
    { s: 0, tick: 1440, fret: 0, w: E },
    { s: 5, tick: 1920, fret: 12, w: Q, tech: [{ type: 'harmonic' }] },
    { s: 4, tick: 2880, fret: 2, w: E, tech: [{ type: 'dead' }] },
    { s: 4, tick: 3360, fret: 2, w: E },
  ]))
  measures.push(bar(strings, [
    { s: 3, tick: 0, fret: 4, w: S },
    { s: 3, tick: 240, fret: 2, w: S, tech: [{ type: 'pull-off' }] },
    { s: 3, tick: 480, fret: 4, w: S },
    { s: 3, tick: 720, fret: 5, w: S },
    { s: 2, tick: 960, fret: 2, w: Q },
    ...chord(1920, EM, Q),
  ]))
  measures.push(bar(strings, [
    { s: 1, tick: 0, fret: 5, w: T8 },
    { s: 1, tick: 320, fret: 3, w: T8 },
    { s: 1, tick: 640, fret: 0, w: T8 },
    { s: 0, tick: 960, fret: 0, w: Q },
    { s: 5, tick: 1920, fret: 0, w: E },
    { s: 4, tick: 2400, fret: 2, w: E },
    { s: 3, tick: 2880, fret: 2, w: E },
    { s: 2, tick: 3360, fret: 0, w: E },
  ]))
  measures.push(bar(strings, [
    { s: 0, tick: 0, fret: 0, w: F32 },
    { s: 0, tick: 120, fret: 3, w: F32 },
    { s: 0, tick: 240, fret: 5, w: F32 },
    { s: 0, tick: 360, fret: 3, w: F32 },
    { s: 1, tick: 480, fret: 5, w: DQ },
    ...chord(1920, G, Q),
    ...chord(2880, EM, Q),
  ]))
  const now = Date.now()
  return {
    version: 1,
    id: 'song_lantern_study',
    title: 'Lantern Study',
    artist: 'Tabsnote',
    subtitle: 'Original demo in E minor',
    tempo: 92,
    timeSignature: { beats: 4, beatValue: 4 },
    instrument,
    measures,
    createdAt: now,
    updatedAt: now,
  }
}

const EM: [number, number][] = [[5, 0], [4, 2], [3, 2], [2, 0], [1, 0], [0, 0]]
const G: [number, number][] = [[5, 3], [4, 2], [3, 0], [2, 0], [1, 0], [0, 3]]

function arpeggio(kind: 'em' | 'g'): Spec[] {
  const frets = kind === 'em' ? [0, 2, 2, 0, 0, 0, 0, 0] : [3, 2, 0, 0, 0, 3, 0, 0]
  const strings = [5, 4, 3, 2, 1, 0, 1, 2]
  return frets.map((fret, index) => ({ s: strings[index], tick: index * 480, fret }))
}

function slideBar(): Spec[] {
  return [
    { s: 3, tick: 0, fret: 2, w: Q, tech: [{ type: 'slide-up' }] },
    { s: 3, tick: 960, fret: 4, w: Q },
    { s: 5, tick: 1920, fret: 0, w: E },
    { s: 4, tick: 2400, fret: 2, w: E },
    { s: 3, tick: 2880, fret: 4, w: E },
    { s: 2, tick: 3360, fret: 0, w: E },
  ]
}

function chord(tick: number, pairs: [number, number][], written: WrittenDuration): Spec[] {
  return pairs.map(([s, fret]) => ({ s, tick, fret, w: written }))
}

function bar(strings: GuitarString[], specs: Spec[]): Measure {
  const measure = emptyMeasure()
  measure.notes = specs.map((spec) => toNote(strings, spec))
  return measure
}

function toNote(strings: GuitarString[], spec: Spec): Note {
  const written = spec.w ?? E
  return {
    id: uid('note'),
    stringId: spec.rest ? null : strings[spec.s].id,
    tick: spec.tick,
    durationTicks: ticksOf(written),
    written,
    fret: spec.rest ? null : spec.fret,
    rest: Boolean(spec.rest),
    techniques: spec.tech ? spec.tech.map((technique) => ({ ...technique })) : [],
  }
}
