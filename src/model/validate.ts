import { isFolderColor } from '../library/folders'
import type { Lyric, Note, Pitch, Project, Section, Technique, TimeSignature, WrittenDuration } from './types'
import { PROJECT_VERSION } from './types'

export interface ProjectFile {
  format: 'tabsnote-project'
  version: 1
  exportedAt: string
  project: Project
}

export function exportEnvelope(project: Project): ProjectFile {
  return {
    format: 'tabsnote-project',
    version: 1,
    exportedAt: new Date().toISOString(),
    project,
  }
}

export type ParseResult =
  | { ok: true; project: Project; warnings: string[] }
  | { ok: false; error: string }

const BEAT_VALUES = new Set([1, 2, 4, 8, 16])
const DURATION_VALUES = new Set([1, 2, 4, 8, 16, 32])
const TECHNIQUE_TYPES = new Set([
  'hammer-on', 'pull-off', 'slide-up', 'slide-down', 'bend', 'release', 'vibrato',
  'palm-mute', 'dead', 'harmonic', 'let-ring', 'tap', 'grace',
])

export function parseProjectFile(raw: unknown): ParseResult {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'That file is not a Tabsnote project.' }
  const body = raw as Record<string, unknown>
  const source = body.format === 'tabsnote-project' ? body.project : raw
  if (!source || typeof source !== 'object') return { ok: false, error: 'The project payload is missing.' }
  const record = source as Record<string, unknown>
  if (record.version !== PROJECT_VERSION) {
    return { ok: false, error: 'This file uses an unsupported project version. Tabsnote reads version 1.' }
  }
  if (typeof record.title !== 'string' || !record.title.trim()) {
    return { ok: false, error: 'The song needs a title.' }
  }
  if (typeof record.tempo !== 'number' || record.tempo < 40 || record.tempo > 280) {
    return { ok: false, error: 'Tempo must be a number from 40 to 280 BPM.' }
  }
  const signature = readSignature(record.timeSignature)
  if (!signature) return { ok: false, error: 'The time signature is missing or not one Tabsnote can play.' }
  const instrument = record.instrument
  if (!instrument || typeof instrument !== 'object') return { ok: false, error: 'The instrument is missing.' }
  const inst = instrument as Record<string, unknown>
  if (!Array.isArray(inst.strings) || inst.strings.length < 4 || inst.strings.length > 8) {
    return { ok: false, error: 'Tabsnote songs use 4 to 8 strings.' }
  }
  const warnings: string[] = []
  const strings = []
  const stringIds = new Set<string>()
  for (const item of inst.strings) {
    if (!item || typeof item !== 'object') return { ok: false, error: 'A string in this file is incomplete.' }
    const string = item as Record<string, unknown>
    if (typeof string.id !== 'string' || typeof string.name !== 'string') {
      return { ok: false, error: 'Each string needs an id and a name.' }
    }
    if (stringIds.has(string.id)) return { ok: false, error: `String id “${string.id}” is duplicated.` }
    stringIds.add(string.id)
    const pitch = readPitch(string.pitch)
    if (!pitch) return { ok: false, error: `String “${string.name}” has a pitch Tabsnote cannot read.` }
    strings.push({ id: string.id, name: string.name.slice(0, 12), pitch })
  }
  const maxFret = typeof inst.maxFret === 'number' ? Math.round(inst.maxFret) : 24
  if (maxFret < 12 || maxFret > 36) return { ok: false, error: 'Maximum fret must be from 12 to 36.' }
  const capo = typeof inst.capo === 'number' ? Math.round(inst.capo) : 0
  if (capo < 0 || capo > maxFret) return { ok: false, error: 'Capo is outside the fretboard.' }
  if (!Array.isArray(record.measures) || record.measures.length === 0) {
    return { ok: false, error: 'The score has no measures.' }
  }
  const measures = []
  const noteIds = new Set<string>()
  let highFrets = 0
  for (let index = 0; index < record.measures.length; index += 1) {
    const measure = record.measures[index]
    if (!measure || typeof measure !== 'object') return { ok: false, error: `Measure ${index + 1} is not an object.` }
    const bar = measure as Record<string, unknown>
    if (typeof bar.id !== 'string') return { ok: false, error: `Measure ${index + 1} is missing an id.` }
    if (!Array.isArray(bar.notes)) return { ok: false, error: `Measure ${index + 1} has no note list.` }
    const notes: Note[] = []
    for (const item of bar.notes) {
      const parsed = readNote(item, stringIds, maxFret, index)
      if (!parsed.ok) return parsed
      if (noteIds.has(parsed.note.id)) return { ok: false, error: `Note id “${parsed.note.id}” is duplicated.` }
      noteIds.add(parsed.note.id)
      if (parsed.high) highFrets += 1
      notes.push(parsed.note)
    }
    const barSignature = bar.timeSignature == null ? null : readSignature(bar.timeSignature)
    if (bar.timeSignature != null && !barSignature) {
      return { ok: false, error: `Measure ${index + 1} has a time signature Tabsnote cannot read.` }
    }
    const tempo = bar.tempo == null ? null : bar.tempo
    if (tempo != null && (typeof tempo !== 'number' || tempo < 40 || tempo > 280)) {
      return { ok: false, error: `Measure ${index + 1} has a tempo outside 40–280 BPM.` }
    }
    const lyrics = readLyrics(bar.lyrics, index)
    if (!lyrics.ok) return lyrics
    measures.push({
      id: bar.id,
      notes,
      timeSignature: barSignature,
      tempo: tempo == null ? null : Math.round(tempo),
      lyrics: lyrics.lyrics,
    })
  }
  const sections = readSections(record.sections, new Set(measures.map((measure) => measure.id)), warnings)
  if (!sections.ok) return sections
  if (highFrets) warnings.push(`${highFrets} ${highFrets === 1 ? 'note is' : 'notes are'} above the fret limit. They were kept.`)
  const family = inst.family === 'guitar' || inst.family === 'bass' || inst.family === 'custom' ? inst.family : 'custom'
  const project: Project = {
    version: 1,
    id: typeof record.id === 'string' ? record.id : 'song_imported',
    title: record.title.trim().slice(0, 120),
    artist: typeof record.artist === 'string' ? record.artist.slice(0, 120) : '',
    subtitle: typeof record.subtitle === 'string' ? record.subtitle.slice(0, 160) : '',
    tempo: Math.round(record.tempo),
    timeSignature: signature,
    instrument: {
      id: typeof inst.id === 'string' ? inst.id : 'inst_imported',
      name: typeof inst.name === 'string' ? inst.name.slice(0, 60) : 'Custom',
      family,
      capo,
      maxFret,
      strings,
    },
    measures,
    sections: sections.sections,
    createdAt: typeof record.createdAt === 'number' ? record.createdAt : Date.now(),
    updatedAt: Date.now(),
  }
  return { ok: true, project, warnings }
}

function readLyrics(value: unknown, measureIndex: number): { ok: true; lyrics: Lyric[] } | { ok: false; error: string } {
  if (value == null) return { ok: true, lyrics: [] }
  if (!Array.isArray(value)) return { ok: false, error: `Measure ${measureIndex + 1} lyrics are not a list.` }
  const lyrics: Lyric[] = []
  const ticks = new Set<number>()
  for (const item of value) {
    if (!item || typeof item !== 'object') return { ok: false, error: `A lyric in measure ${measureIndex + 1} is incomplete.` }
    const lyric = item as Record<string, unknown>
    if (typeof lyric.id !== 'string' || typeof lyric.text !== 'string') {
      return { ok: false, error: `A lyric in measure ${measureIndex + 1} needs an id and text.` }
    }
    if (typeof lyric.tick !== 'number' || !Number.isInteger(lyric.tick) || lyric.tick < 0) {
      return { ok: false, error: `A lyric in measure ${measureIndex + 1} is not on a whole tick.` }
    }
    if (ticks.has(lyric.tick)) return { ok: false, error: `Measure ${measureIndex + 1} has two lyrics on the same beat.` }
    ticks.add(lyric.tick)
    const text = lyric.text.trim().slice(0, 24)
    if (!text) continue
    lyrics.push({ id: lyric.id, tick: lyric.tick, text })
  }
  lyrics.sort((left, right) => left.tick - right.tick)
  return { ok: true, lyrics }
}

function readSections(
  value: unknown,
  measureIds: Set<string>,
  warnings: string[],
): { ok: true; sections: Section[] } | { ok: false; error: string } {
  if (value == null) return { ok: true, sections: [] }
  if (!Array.isArray(value)) return { ok: false, error: 'Sections are not a list.' }
  const sections: Section[] = []
  const used = new Set<string>()
  for (const item of value) {
    if (!item || typeof item !== 'object') return { ok: false, error: 'A section in this file is incomplete.' }
    const section = item as Record<string, unknown>
    if (typeof section.id !== 'string' || typeof section.name !== 'string' || typeof section.measureId !== 'string') {
      return { ok: false, error: 'A section needs an id, a name, and the measure it starts on.' }
    }
    const name = section.name.trim().slice(0, 40)
    if (!name) continue
    if (!measureIds.has(section.measureId)) {
      warnings.push(`A section named “${name}” pointed at a missing measure and was dropped.`)
      continue
    }
    if (used.has(section.measureId)) return { ok: false, error: 'Two sections start on the same measure.' }
    used.add(section.measureId)
    const color = typeof section.color === 'string' && isFolderColor(section.color) ? section.color : undefined
    sections.push({ id: section.id, name, measureId: section.measureId, ...(color ? { color } : {}) })
  }
  return { ok: true, sections }
}

function readSignature(value: unknown): TimeSignature | null {
  if (!value || typeof value !== 'object') return null
  const signature = value as Record<string, unknown>
  if (typeof signature.beats !== 'number' || typeof signature.beatValue !== 'number') return null
  if (signature.beats < 1 || signature.beats > 16 || !BEAT_VALUES.has(signature.beatValue)) return null
  return { beats: signature.beats, beatValue: signature.beatValue as TimeSignature['beatValue'] }
}

function readPitch(value: unknown): Pitch | null {
  if (!value || typeof value !== 'object') return null
  const pitch = value as Record<string, unknown>
  if (typeof pitch.semitone !== 'number' || typeof pitch.octave !== 'number') return null
  if (pitch.semitone < 0 || pitch.semitone > 11 || pitch.octave < 0 || pitch.octave > 8) return null
  const spelling = pitch.spelling === 'flat' ? 'flat' : 'sharp'
  return { semitone: pitch.semitone, octave: pitch.octave, spelling }
}

function readNote(
  value: unknown,
  stringIds: Set<string>,
  maxFret: number,
  measureIndex: number,
): { ok: true; note: Note; high: boolean } | { ok: false; error: string } {
  if (!value || typeof value !== 'object') {
    return { ok: false, error: `A note in measure ${measureIndex + 1} is not an object.` }
  }
  const note = value as Record<string, unknown>
  if (typeof note.id !== 'string') return { ok: false, error: `A note in measure ${measureIndex + 1} is missing an id.` }
  if (typeof note.tick !== 'number' || !Number.isInteger(note.tick) || note.tick < 0) {
    return { ok: false, error: `A note in measure ${measureIndex + 1} uses timing Tabsnote cannot place. Timing must be whole ticks.` }
  }
  if (typeof note.durationTicks !== 'number' || !Number.isInteger(note.durationTicks) || note.durationTicks <= 0) {
    return { ok: false, error: `A note in measure ${measureIndex + 1} has a duration that is not a positive number of ticks.` }
  }
  const written = readWritten(note.written)
  if (!written) return { ok: false, error: `A note in measure ${measureIndex + 1} has an unknown rhythm.` }
  const rest = note.rest === true
  const stringId = note.stringId == null ? null : note.stringId
  if (!rest && (typeof stringId !== 'string' || !stringIds.has(stringId))) {
    return { ok: false, error: `A note in measure ${measureIndex + 1} points at a string that is not on the instrument.` }
  }
  let fret: number | null = null
  let high = false
  if (!rest) {
    if (typeof note.fret !== 'number' || !Number.isInteger(note.fret) || note.fret < 0 || note.fret > 36) {
      return { ok: false, error: `A fret in measure ${measureIndex + 1} is not a whole number from 0 to 36.` }
    }
    fret = note.fret
    if (fret > maxFret) high = true
  }
  if (!Array.isArray(note.techniques)) {
    return { ok: false, error: `A note in measure ${measureIndex + 1} is missing its technique list.` }
  }
  const techniques: Technique[] = []
  for (const item of note.techniques) {
    const technique = readTechnique(item, maxFret, measureIndex)
    if (!technique.ok) return technique
    techniques.push(technique.technique)
  }
  return {
    ok: true,
    high,
    note: {
      id: note.id,
      stringId: rest ? null : stringId as string,
      tick: note.tick,
      durationTicks: note.durationTicks,
      written,
      fret,
      rest,
      techniques,
    },
  }
}

function readWritten(value: unknown): WrittenDuration | null {
  if (!value || typeof value !== 'object') return null
  const written = value as Record<string, unknown>
  if (typeof written.value !== 'number' || !DURATION_VALUES.has(written.value)) return null
  return {
    value: written.value as WrittenDuration['value'],
    dotted: written.dotted === true,
    triplet: written.triplet === true,
  }
}

function readTechnique(
  value: unknown,
  maxFret: number,
  measureIndex: number,
): { ok: true; technique: Technique } | { ok: false; error: string } {
  if (!value || typeof value !== 'object') {
    return { ok: false, error: `A technique in measure ${measureIndex + 1} is incomplete.` }
  }
  const technique = value as Record<string, unknown>
  if (typeof technique.type !== 'string' || !TECHNIQUE_TYPES.has(technique.type)) {
    return { ok: false, error: `Measure ${measureIndex + 1} uses a technique Tabsnote does not know.` }
  }
  if (technique.type === 'bend') {
    if (typeof technique.semitones !== 'number' || technique.semitones <= 0 || technique.semitones > 3) {
      return { ok: false, error: `A bend in measure ${measureIndex + 1} needs an amount from a half step to 3 semitones.` }
    }
    return { ok: true, technique: { type: 'bend', semitones: technique.semitones } }
  }
  if (technique.type === 'grace') {
    if (typeof technique.fret !== 'number' || !Number.isInteger(technique.fret) || technique.fret < 0 || technique.fret > maxFret) {
      return { ok: false, error: `A grace note in measure ${measureIndex + 1} is outside the fretboard.` }
    }
    return { ok: true, technique: { type: 'grace', fret: technique.fret } }
  }
  return { ok: true, technique: { type: technique.type } as Technique }
}
