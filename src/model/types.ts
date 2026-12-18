export const PROJECT_VERSION = 1 as const

export type DurationValue = 1 | 2 | 4 | 8 | 16 | 32

export interface WrittenDuration {
  value: DurationValue
  dotted: boolean
  triplet: boolean
}

export interface TimeSignature {
  beats: number
  beatValue: 1 | 2 | 4 | 8 | 16
}

export interface Pitch {
  semitone: number
  octave: number
  spelling: 'sharp' | 'flat'
}

export interface GuitarString {
  id: string
  name: string
  pitch: Pitch
}

export interface Instrument {
  id: string
  name: string
  family: 'guitar' | 'bass' | 'custom'
  capo: number
  maxFret: number
  /** Index 0 is the top line of the tab. Pitch order is independent. */
  strings: GuitarString[]
}

export type Technique =
  | { type: 'hammer-on' }
  | { type: 'pull-off' }
  | { type: 'slide-up' }
  | { type: 'slide-down' }
  | { type: 'bend'; semitones: number }
  | { type: 'release' }
  | { type: 'vibrato' }
  | { type: 'palm-mute' }
  | { type: 'dead' }
  | { type: 'harmonic' }
  | { type: 'let-ring' }
  | { type: 'tap' }
  | { type: 'grace'; fret: number }

export interface Note {
  id: string
  /** Null when the event is a rest for the whole staff. */
  stringId: string | null
  tick: number
  durationTicks: number
  written: WrittenDuration
  fret: number | null
  rest: boolean
  techniques: Technique[]
}

export interface Lyric {
  id: string
  tick: number
  text: string
}

export interface Measure {
  id: string
  notes: Note[]
  timeSignature: TimeSignature | null
  tempo: number | null
  lyrics?: Lyric[]
}

/** A named part of the song. It starts on `measureId` and runs until the next section. */
export interface Section {
  id: string
  name: string
  measureId: string
  /** One of the predefined pastel ids. Missing colors fall back to the first pastel. */
  color?: string
}

export interface Project {
  version: typeof PROJECT_VERSION
  id: string
  title: string
  artist: string
  subtitle: string
  tempo: number
  timeSignature: TimeSignature
  instrument: Instrument
  measures: Measure[]
  sections?: Section[]
  createdAt: number
  updatedAt: number
}

export interface Cursor {
  measureIndex: number
  stringIndex: number
  tick: number
}

export interface ClipboardNote {
  dMeasure: number
  dString: number
  dTick: number
  written: WrittenDuration
  fret: number | null
  rest: boolean
  techniques: Technique[]
}

export interface Clipboard {
  notes: ClipboardNote[]
}

export type EditResult =
  | { ok: true; project: Project; warning?: string }
  | { ok: false; project: Project; error: string }
