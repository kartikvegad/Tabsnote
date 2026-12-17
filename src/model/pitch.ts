import type { Pitch } from './types'

export const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const
export const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const

export function pitchMidi(pitch: Pitch): number {
  return (pitch.octave + 1) * 12 + pitch.semitone
}

export function midiToPitch(midi: number, spelling: Pitch['spelling'] = 'sharp'): Pitch {
  const wrapped = Math.round(midi)
  const semitone = ((wrapped % 12) + 12) % 12
  const octave = Math.floor(wrapped / 12) - 1
  return { semitone, octave, spelling }
}

export function formatPitch(pitch: Pitch): string {
  const names = pitch.spelling === 'flat' ? FLAT_NAMES : SHARP_NAMES
  return `${names[pitch.semitone]}${pitch.octave}`
}

export function pitchClass(pitch: Pitch): string {
  const names = pitch.spelling === 'flat' ? FLAT_NAMES : SHARP_NAMES
  return names[pitch.semitone]
}

/** Written fret plus capo, added to the open-string MIDI note. */
export function soundingMidi(openMidi: number, fret: number, capo: number): number {
  return openMidi + fret + capo
}

export function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12)
}

export function clampMidi(midi: number): number {
  return Math.min(96, Math.max(16, Math.round(midi)))
}

const NAME_TO_SEMITONE: Record<string, { semitone: number; spelling: Pitch['spelling'] }> = {
  C: { semitone: 0, spelling: 'sharp' },
  'C#': { semitone: 1, spelling: 'sharp' },
  Db: { semitone: 1, spelling: 'flat' },
  D: { semitone: 2, spelling: 'sharp' },
  'D#': { semitone: 3, spelling: 'sharp' },
  Eb: { semitone: 3, spelling: 'flat' },
  E: { semitone: 4, spelling: 'sharp' },
  F: { semitone: 5, spelling: 'sharp' },
  'F#': { semitone: 6, spelling: 'sharp' },
  Gb: { semitone: 6, spelling: 'flat' },
  G: { semitone: 7, spelling: 'sharp' },
  'G#': { semitone: 8, spelling: 'sharp' },
  Ab: { semitone: 8, spelling: 'flat' },
  A: { semitone: 9, spelling: 'sharp' },
  'A#': { semitone: 10, spelling: 'sharp' },
  Bb: { semitone: 10, spelling: 'flat' },
  B: { semitone: 11, spelling: 'sharp' },
}

export function parsePitch(token: string): Pitch | null {
  const match = token.trim().match(/^([A-Ga-g])([#b])?(-?\d)$/)
  if (!match) return null
  const name = `${match[1].toUpperCase()}${match[2] ?? ''}`
  const found = NAME_TO_SEMITONE[name]
  if (!found) return null
  const octave = Number(match[3])
  if (octave < 0 || octave > 8) return null
  return { semitone: found.semitone, octave, spelling: found.spelling }
}
