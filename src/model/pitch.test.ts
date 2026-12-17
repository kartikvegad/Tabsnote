import { describe, expect, it } from 'vitest'
import { formatPitch, midiToFrequency, midiToPitch, pitchMidi, soundingMidi } from './pitch'

describe('pitch', () => {
  it('maps standard open strings', () => {
    expect(pitchMidi({ semitone: 4, octave: 2, spelling: 'sharp' })).toBe(40)
    expect(pitchMidi({ semitone: 4, octave: 4, spelling: 'sharp' })).toBe(64)
    expect(formatPitch(midiToPitch(40))).toBe('E2')
    expect(formatPitch({ semitone: 3, octave: 2, spelling: 'flat' })).toBe('Eb2')
  })

  it('adds capo and fret to the open string', () => {
    expect(soundingMidi(40, 3, 2)).toBe(45)
    expect(soundingMidi(35, 0, 0)).toBe(35)
    expect(midiToFrequency(69)).toBeCloseTo(440, 5)
  })
})
