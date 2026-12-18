import { describe, expect, it } from 'vitest'
import { slideToward, techniqueForKey } from './technique'

describe('technique keys', () => {
  it('maps the usual tab letters and symbols', () => {
    expect(techniqueForKey('h')?.kind).toBe('toggle')
    expect(techniqueForKey('P')).toEqual({ kind: 'toggle', technique: { type: 'pull-off' } })
    expect(techniqueForKey('/')).toEqual({ kind: 'toggle', technique: { type: 'slide-up' } })
    expect(techniqueForKey('\\')).toEqual({ kind: 'toggle', technique: { type: 'slide-down' } })
    expect(techniqueForKey('s')).toEqual({ kind: 'slide' })
    expect(techniqueForKey('b')).toEqual({ kind: 'toggle', technique: { type: 'bend', semitones: 1 } })
    expect(techniqueForKey('~')).toEqual(techniqueForKey('v'))
    expect(techniqueForKey('*')).toEqual({ kind: 'toggle', technique: { type: 'harmonic' } })
    expect(techniqueForKey('x')).toEqual({ kind: 'toggle', technique: { type: 'dead' } })
    expect(techniqueForKey('1')).toBeNull()
  })

  it('picks the slide that reaches the next fret', () => {
    expect(slideToward(5, 7)).toEqual({ type: 'slide-up' })
    expect(slideToward(7, 5)).toEqual({ type: 'slide-down' })
    expect(slideToward(5, 5)).toBeNull()
    expect(slideToward(5, null)).toBeNull()
  })
})