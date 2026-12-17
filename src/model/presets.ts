import { uid } from './ids'
import { midiToPitch, parsePitch } from './pitch'
import type { Instrument, Pitch } from './types'

export interface TuningPreset {
  id: string
  name: string
  builtin: boolean
  family: Instrument['family']
  /** Top of the tab first. */
  strings: { name: string; pitch: Pitch }[]
}

function pitches(tokens: string[], spelling: Pitch['spelling']): { name: string; pitch: Pitch }[] {
  return tokens.map((token) => {
    const pitch = parsePitch(token)
    if (!pitch) throw new Error(`Bad preset pitch ${token}`)
    pitch.spelling = spelling
    return { name: token.replace(/-?\d$/, ''), pitch }
  })
}

function preset(
  id: string,
  name: string,
  family: Instrument['family'],
  tokens: string[],
  spelling: Pitch['spelling'] = 'sharp',
): TuningPreset {
  return { id, name, builtin: true, family, strings: pitches(tokens, spelling) }
}

export const TUNING_PRESETS: TuningPreset[] = [
  preset('guitar-standard', 'Standard', 'guitar', ['E4', 'B3', 'G3', 'D3', 'A2', 'E2']),
  preset('guitar-drop-d', 'Drop D', 'guitar', ['E4', 'B3', 'G3', 'D3', 'A2', 'D2']),
  preset('guitar-d-standard', 'D Standard', 'guitar', ['D4', 'A3', 'F3', 'C3', 'G2', 'D2']),
  preset('guitar-half-down', 'Half Step Down', 'guitar', ['Eb4', 'Bb3', 'Gb3', 'Db3', 'Ab2', 'Eb2'], 'flat'),
  preset('guitar-open-g', 'Open G', 'guitar', ['D4', 'B3', 'G3', 'D3', 'G2', 'D2']),
  preset('guitar-open-d', 'Open D', 'guitar', ['D4', 'A3', 'F#3', 'D3', 'A2', 'D2']),
  preset('guitar-7', 'Guitar 7-string', 'guitar', ['E4', 'B3', 'G3', 'D3', 'A2', 'E2', 'B1']),
  preset('guitar-8', 'Guitar 8-string', 'guitar', ['E4', 'B3', 'G3', 'D3', 'A2', 'E2', 'B1', 'F#1']),
  preset('guitar-5', 'Guitar 5-string', 'guitar', ['E4', 'B3', 'G3', 'D3', 'A2']),
  preset('bass-4', 'Bass 4-string', 'bass', ['G2', 'D2', 'A1', 'E1']),
  preset('bass-5', 'Bass 5-string', 'bass', ['G2', 'D2', 'A1', 'E1', 'B0']),
  preset('bass-6', 'Bass 6-string', 'bass', ['C3', 'G2', 'D2', 'A1', 'E1', 'B0']),
]

export function builtinPreset(id: string): TuningPreset | undefined {
  return TUNING_PRESETS.find((item) => item.id === id)
}

export function instrumentFromPreset(presetDef: TuningPreset, previous?: Instrument): Instrument {
  return {
    id: previous?.id ?? uid('inst'),
    name: presetDef.name,
    family: presetDef.family,
    capo: previous?.capo ?? 0,
    maxFret: previous?.maxFret ?? 24,
    strings: presetDef.strings.map((string, index) => ({
      id: previous?.strings[index]?.id ?? uid('str'),
      name: string.name,
      pitch: { ...string.pitch },
    })),
  }
}

export function pitchFromParts(semitone: number, octave: number, spelling: Pitch['spelling']): Pitch {
  return midiToPitch((octave + 1) * 12 + semitone, spelling)
}
