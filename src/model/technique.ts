import { pitchMidi, soundingMidi } from './pitch'
import { measureLength, measureStartTicks } from './timing'
import type { Note, Project, Technique } from './types'

export const TECHNIQUE_ORDER = [
  'hammer-on',
  'pull-off',
  'slide-up',
  'slide-down',
  'bend',
  'release',
  'vibrato',
  'palm-mute',
  'dead',
  'harmonic',
  'let-ring',
  'tap',
  'grace',
] as const

export type TechniqueType = (typeof TECHNIQUE_ORDER)[number]

export const TECHNIQUE_LABEL: Record<TechniqueType, string> = {
  'hammer-on': 'Hammer-on',
  'pull-off': 'Pull-off',
  'slide-up': 'Slide up',
  'slide-down': 'Slide down',
  bend: 'Bend',
  release: 'Release bend',
  vibrato: 'Vibrato',
  'palm-mute': 'Palm mute',
  dead: 'Dead note',
  harmonic: 'Harmonic',
  'let-ring': 'Let ring',
  tap: 'Tapping',
  grace: 'Grace note',
}

/** Short marks printed in the technique lane. All of these are heard as synthesized approximations. */
export function techniqueMark(technique: Technique): string {
  switch (technique.type) {
    case 'hammer-on':
      return 'h'
    case 'pull-off':
      return 'p'
    case 'slide-up':
      return '/'
    case 'slide-down':
      return '\\'
    case 'bend':
      return `b${formatBend(technique.semitones)}`
    case 'release':
      return 'r'
    case 'vibrato':
      return '~'
    case 'palm-mute':
      return 'PM'
    case 'dead':
      return 'X'
    case 'harmonic':
      return 'har'
    case 'let-ring':
      return 'let'
    case 'tap':
      return 'T'
    case 'grace':
      return `g${technique.fret}`
  }
}

/** Keys typed on a selected note. The same mark is printed on the tab. */
export const TECHNIQUE_KEY: Partial<Record<TechniqueType, string>> = {
  'hammer-on': 'h',
  'pull-off': 'p',
  'slide-up': '/',
  'slide-down': '\\',
  bend: 'b',
  release: 'r',
  vibrato: '~',
  'palm-mute': 'm',
  dead: 'x',
  harmonic: '*',
  'let-ring': 'l',
  tap: 't',
}

export type TechniqueKey =
  | { kind: 'toggle'; technique: Technique }
  | { kind: 'slide' }

export function techniqueForKey(key: string): TechniqueKey | null {
  const symbol = key === '/' || key === '\\' || key === '~' || key === '*' ? key : key.toLowerCase()
  switch (symbol) {
    case 'h':
      return { kind: 'toggle', technique: { type: 'hammer-on' } }
    case 'p':
      return { kind: 'toggle', technique: { type: 'pull-off' } }
    case '/':
      return { kind: 'toggle', technique: { type: 'slide-up' } }
    case '\\':
      return { kind: 'toggle', technique: { type: 'slide-down' } }
    case 's':
      return { kind: 'slide' }
    case 'b':
      return { kind: 'toggle', technique: { type: 'bend', semitones: 1 } }
    case 'r':
      return { kind: 'toggle', technique: { type: 'release' } }
    case '~':
    case 'v':
      return { kind: 'toggle', technique: { type: 'vibrato' } }
    case 'x':
      return { kind: 'toggle', technique: { type: 'dead' } }
    case 'm':
      return { kind: 'toggle', technique: { type: 'palm-mute' } }
    case '*':
      return { kind: 'toggle', technique: { type: 'harmonic' } }
    case 'l':
      return { kind: 'toggle', technique: { type: 'let-ring' } }
    case 't':
      return { kind: 'toggle', technique: { type: 'tap' } }
    default:
      return null
  }
}

export function slideToward(fret: number | null, nextFret: number | null): Technique | null {
  if (fret == null || nextFret == null || fret === nextFret) return null
  return { type: nextFret > fret ? 'slide-up' : 'slide-down' }
}

export function formatBend(semitones: number): string {
  if (semitones === 0.5) return '.5'
  if (semitones === 1.5) return '1.5'
  return String(semitones)
}

export const SYNTHESIS_NOTE =
  'Playback is synthesized. Hammer-ons, pull-offs, slides, bends, releases, vibrato, palm mutes, dead notes, harmonics, let ring, taps, and grace notes are audible approximations, not sampled guitar.'

interface Located {
  note: Note
  measureIndex: number
  abs: number
}

function locate(project: Project): Located[] {
  const starts = measureStartTicks(project)
  const rows: Located[] = []
  project.measures.forEach((measure, measureIndex) => {
    const length = measureLength(project, measure)
    for (const note of measure.notes) {
      if (note.tick < 0 || note.tick >= length) continue
      rows.push({ note, measureIndex, abs: starts[measureIndex] + note.tick })
    }
  })
  return rows
}

function neighbor(project: Project, note: Note, direction: -1 | 1): Note | null {
  if (!note.stringId || note.rest) return null
  const rows = locate(project).filter((row) => row.note.stringId === note.stringId && !row.note.rest)
  const self = rows.find((row) => row.note.id === note.id)
  if (!self) return null
  const candidates = rows
    .filter((row) => (direction < 0 ? row.abs < self.abs : row.abs > self.abs))
    .sort((a, b) => a.abs - b.abs)
  if (direction < 0) return candidates.length ? candidates[candidates.length - 1].note : null
  return candidates[0]?.note ?? null
}

export function previousNote(project: Project, note: Note): Note | null {
  return neighbor(project, note, -1)
}

export function nextNote(project: Project, note: Note): Note | null {
  return neighbor(project, note, 1)
}

export function validateTechniques(project: Project, note: Note, techniques: Technique[]): string | null {
  if (note.rest) return 'Rests cannot take a guitar technique.'
  for (const technique of techniques) {
    const error = validateOne(project, note, techniques, technique)
    if (error) return error
  }
  return null
}

function validateOne(project: Project, note: Note, all: Technique[], technique: Technique): string | null {
  const prev = previousNote(project, note)
  const next = nextNote(project, note)
  const fret = note.fret
  switch (technique.type) {
    case 'hammer-on': {
      if (!prev || prev.fret == null || fret == null || prev.fret >= fret) {
        return 'Hammer-on needs an earlier note on the same string at a lower fret.'
      }
      return null
    }
    case 'pull-off': {
      if (!prev || prev.fret == null || fret == null || prev.fret <= fret) {
        return 'Pull-off needs an earlier note on the same string at a higher fret.'
      }
      return null
    }
    case 'slide-up': {
      if (!next || next.fret == null || fret == null || next.fret <= fret) {
        return 'Slide up needs a following note on the same string at a higher fret.'
      }
      return null
    }
    case 'slide-down': {
      if (!next || next.fret == null || fret == null || next.fret >= fret) {
        return 'Slide down needs a following note on the same string at a lower fret.'
      }
      return null
    }
    case 'bend': {
      if (![0.5, 1, 1.5, 2, 3].includes(technique.semitones)) {
        return 'Bend amount must be 1/2, 1, 1 1/2, 2, or 3 semitones.'
      }
      return null
    }
    case 'release': {
      const bendHere = all.some((item) => item.type === 'bend')
      const bendPrev = prev?.techniques.some((item) => item.type === 'bend')
      if (!bendHere && !bendPrev) {
        return 'Release needs a bend on this note or the previous note on the same string.'
      }
      return null
    }
    case 'grace': {
      if (!Number.isInteger(technique.fret) || technique.fret < 0 || technique.fret > project.instrument.maxFret) {
        return `Grace fret must be a whole number from 0 to ${project.instrument.maxFret}.`
      }
      return null
    }
    default:
      return null
  }
}

export function soundingOf(project: Project, note: Note): number | null {
  if (note.rest || note.fret == null || !note.stringId) return null
  const string = project.instrument.strings.find((item) => item.id === note.stringId)
  if (!string) return null
  return soundingMidi(pitchMidi(string.pitch), note.fret, project.instrument.capo)
}
