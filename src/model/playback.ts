import { pitchMidi, soundingMidi } from './pitch'
import { nextNote, previousNote } from './technique'
import { PPQ, buildTempoMap, measureLength, measureStartTicks } from './timing'
import type { Note, Project, Technique } from './types'

export interface PlayEvent {
  noteId: string
  tick: number
  soundTicks: number
  midi: number
  stringIndex: number
  velocity: number
  bendStart: number
  bendEnd: number
  /** When set, pitch rises to this many semitones and comes back down. */
  bendPeak: number | null
  glideToMidi: number | null
  vibrato: boolean
  palmMute: boolean
  dead: boolean
  harmonic: boolean
  letRing: boolean
  soft: boolean
  tap: boolean
  graceMidi: number | null
}

function has(note: Note, type: Technique['type']): boolean {
  return note.techniques.some((technique) => technique.type === type)
}

export function buildPlayEvents(project: Project): PlayEvent[] {
  const starts = measureStartTicks(project)
  const located: { note: Note; abs: number; stringIndex: number }[] = []
  project.measures.forEach((measure, measureIndex) => {
    const length = measureLength(project, measure)
    for (const note of measure.notes) {
      if (note.rest || note.fret == null || !note.stringId) continue
      if (note.tick < 0 || note.tick >= length) continue
      const stringIndex = project.instrument.strings.findIndex((string) => string.id === note.stringId)
      if (stringIndex < 0) continue
      located.push({ note, abs: starts[measureIndex] + note.tick, stringIndex })
    }
  })
  const chordCount = new Map<number, number>()
  for (const item of located) chordCount.set(item.abs, (chordCount.get(item.abs) ?? 0) + 1)

  return located.map((item) => {
    const string = project.instrument.strings[item.stringIndex]
    const midi = soundingMidi(pitchMidi(string.pitch), item.note.fret ?? 0, project.instrument.capo)
    const next = nextNote(project, item.note)
    const prev = previousNote(project, item.note)
    const nextAbs = next ? absOf(project, next.id) : null
    let soundTicks = item.note.durationTicks
    if (has(item.note, 'let-ring')) soundTicks = Math.round(item.note.durationTicks * 1.75)
    if (has(item.note, 'palm-mute')) soundTicks = Math.min(soundTicks, Math.round(item.note.durationTicks * 0.45))
    if (nextAbs != null) soundTicks = Math.min(soundTicks, Math.max(1, nextAbs - item.abs))
    const bend = item.note.techniques.find((technique) => technique.type === 'bend')
    const prevBend = prev?.techniques.find((technique) => technique.type === 'bend')
    const bendAmount = bend && bend.type === 'bend' ? bend.semitones : 0
    const prevAmount = prevBend && prevBend.type === 'bend' ? prevBend.semitones : 0
    let bendStart = 0
    let bendEnd = 0
    let bendPeak: number | null = null
    if (bend && has(item.note, 'release')) bendPeak = bendAmount
    else if (bend) bendEnd = bendAmount
    else if (has(item.note, 'release')) {
      bendStart = prevAmount || 1
      bendEnd = 0
    }
    const grace = item.note.techniques.find((technique) => technique.type === 'grace')
    const graceMidi = grace && grace.type === 'grace'
      ? soundingMidi(pitchMidi(string.pitch), grace.fret, project.instrument.capo)
      : null
    let glideToMidi: number | null = null
    if ((has(item.note, 'slide-up') || has(item.note, 'slide-down')) && next?.fret != null && next.stringId) {
      const nextString = project.instrument.strings.find((candidate) => candidate.id === next.stringId)
      if (nextString) glideToMidi = soundingMidi(pitchMidi(nextString.pitch), next.fret, project.instrument.capo)
    }
    const voices = chordCount.get(item.abs) ?? 1
    return {
      noteId: item.note.id,
      tick: item.abs,
      soundTicks,
      midi,
      stringIndex: item.stringIndex,
      velocity: 0.82 / Math.sqrt(voices),
      bendStart,
      bendEnd,
      bendPeak,
      glideToMidi,
      vibrato: has(item.note, 'vibrato'),
      palmMute: has(item.note, 'palm-mute'),
      dead: has(item.note, 'dead'),
      harmonic: has(item.note, 'harmonic'),
      letRing: has(item.note, 'let-ring'),
      soft: has(item.note, 'hammer-on') || has(item.note, 'pull-off'),
      tap: has(item.note, 'tap'),
      graceMidi,
    }
  })
}

function absOf(project: Project, noteId: string): number | null {
  const starts = measureStartTicks(project)
  for (let index = 0; index < project.measures.length; index += 1) {
    const note = project.measures[index].notes.find((item) => item.id === noteId)
    if (note) return starts[index] + note.tick
  }
  return null
}

export function songDurationSeconds(project: Project, speed = 1): number {
  const map = buildTempoMap(project)
  return map.totalTicks === 0 ? 0 : (map.spans.reduce((seconds, span) => {
    return seconds + ((span.endTick - span.startTick) / PPQ) * (60 / span.bpm)
  }, 0)) / Math.max(0.25, speed)
}
