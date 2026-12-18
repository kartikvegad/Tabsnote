import { uid } from './ids'
import { clampMidi, formatPitch, midiToPitch, pitchClass, pitchMidi } from './pitch'
import type { TuningPreset } from './presets'
import { instrumentFromPreset } from './presets'
import { validateTechniques } from './technique'
import { clampBpm, measureLength, measureStartTicks, ticksOf } from './timing'
import type {
  Clipboard,
  Cursor,
  EditResult,
  GuitarString,
  Measure,
  Note,
  Pitch,
  Project,
  Technique,
  Section,
  TimeSignature,
  WrittenDuration,
} from './types'

export function emptyMeasure(): Measure {
  return { id: uid('bar'), notes: [], timeSignature: null, tempo: null, lyrics: [] }
}

export function fail(project: Project, error: string): EditResult {
  return { ok: false, project, error }
}

export function ok(project: Project, warning?: string): EditResult {
  return warning ? { ok: true, project, warning } : { ok: true, project }
}

function replaceMeasure(project: Project, index: number, measure: Measure): Project {
  const measures = project.measures.slice()
  measures[index] = measure
  return { ...project, measures }
}

export function placeNote(
  project: Project,
  input: {
    measureIndex: number
    stringIndex: number
    tick: number
    fret: number
    written: WrittenDuration
  },
): EditResult {
  const measure = project.measures[input.measureIndex]
  const string = project.instrument.strings[input.stringIndex]
  if (!measure || !string) return fail(project, 'That position is outside the score.')
  if (!Number.isInteger(input.tick) || input.tick < 0) return fail(project, 'Note timing has to land on a grid tick.')
  if (!Number.isInteger(input.fret) || input.fret < 0) return fail(project, 'Fret numbers are whole numbers starting at 0.')
  if (input.fret > project.instrument.maxFret) {
    return fail(project, `Fret ${input.fret} is above the ${project.instrument.maxFret}-fret limit.`)
  }
  const length = measureLength(project, measure)
  if (input.tick >= length) return fail(project, 'That tick is past the end of the measure.')
  const requested = ticksOf(input.written)
  const durationTicks = Math.min(requested, length - input.tick)
  const existing = measure.notes.find((note) => note.stringId === string.id && note.tick === input.tick && !note.rest)
  const note: Note = {
    id: existing?.id ?? uid('note'),
    stringId: string.id,
    tick: input.tick,
    durationTicks,
    written: input.written,
    fret: input.fret,
    rest: false,
    techniques: existing?.techniques ?? [],
  }
  const notes = measure.notes.filter((item) => item.id !== note.id)
  const trimmed = trimOverlaps(notes, note)
  const warning = durationTicks < requested ? 'Duration was shortened so the note stays inside the measure.' : undefined
  return ok(replaceMeasure(project, input.measureIndex, { ...measure, notes: sortNotes([...trimmed, note]) }), warning)
}

export function placeRest(project: Project, measureIndex: number, tick: number, written: WrittenDuration): EditResult {
  const measure = project.measures[measureIndex]
  if (!measure) return fail(project, 'That measure does not exist.')
  const length = measureLength(project, measure)
  if (tick < 0 || tick >= length) return fail(project, 'That rest sits outside the measure.')
  const durationTicks = Math.min(ticksOf(written), length - tick)
  const existing = measure.notes.find((note) => note.rest && note.tick === tick)
  const note: Note = {
    id: existing?.id ?? uid('note'),
    stringId: null,
    tick,
    durationTicks,
    written,
    fret: null,
    rest: true,
    techniques: [],
  }
  const notes = measure.notes.filter((item) => item.id !== note.id)
  return ok(replaceMeasure(project, measureIndex, { ...measure, notes: sortNotes([...notes, note]) }))
}

function trimOverlaps(notes: Note[], incoming: Note): Note[] {
  return notes.flatMap((note) => {
    if (note.rest || note.stringId !== incoming.stringId) return [note]
    const start = note.tick
    const end = note.tick + note.durationTicks
    const nextStart = incoming.tick
    const nextEnd = incoming.tick + incoming.durationTicks
    if (end <= nextStart || start >= nextEnd) return [note]
    if (start < nextStart) {
      const durationTicks = nextStart - start
      return durationTicks > 0 ? [{ ...note, durationTicks }] : []
    }
    return []
  })
}

function sortNotes(notes: Note[]): Note[] {
  return notes.slice().sort((a, b) => a.tick - b.tick || (a.stringId ?? '').localeCompare(b.stringId ?? ''))
}

export function deleteNotes(project: Project, ids: string[]): Project {
  if (ids.length === 0) return project
  const drop = new Set(ids)
  let changed = false
  const measures = project.measures.map((measure) => {
    const notes = measure.notes.filter((note) => !drop.has(note.id))
    if (notes.length === measure.notes.length) return measure
    changed = true
    return { ...measure, notes }
  })
  return changed ? { ...project, measures } : project
}

export function setTechniques(project: Project, noteId: string, techniques: Technique[]): EditResult {
  const found = findNote(project, noteId)
  if (!found) return fail(project, 'That note is no longer in the score.')
  const error = validateTechniques(project, found.note, techniques)
  if (error) return fail(project, error)
  const note = { ...found.note, techniques }
  return ok(replaceMeasure(project, found.measureIndex, replaceNote(found.measure, note)))
}

export function setNoteFret(project: Project, noteId: string, fret: number): EditResult {
  const found = findNote(project, noteId)
  if (!found || found.note.rest) return fail(project, 'Select a fretted note first.')
  if (!Number.isInteger(fret) || fret < 0 || fret > project.instrument.maxFret) {
    return fail(project, `Fret must be a whole number from 0 to ${project.instrument.maxFret}.`)
  }
  return ok(replaceMeasure(project, found.measureIndex, replaceNote(found.measure, { ...found.note, fret })))
}

export function setWritten(project: Project, ids: string[], written: WrittenDuration): EditResult {
  if (ids.length === 0) return ok(project)
  const wanted = new Set(ids)
  let warning: string | undefined
  const measures = project.measures.map((measure) => {
    const length = measureLength(project, measure)
    let changed = false
    const notes = measure.notes.map((note) => {
      if (!wanted.has(note.id)) return note
      const requested = ticksOf(written)
      const room = length - note.tick
      if (room <= 0) return note
      const durationTicks = Math.min(requested, room)
      if (durationTicks < requested) warning = 'Duration was shortened so the note stays inside the measure.'
      changed = true
      return { ...note, written, durationTicks }
    })
    return changed ? { ...measure, notes } : measure
  })
  return ok({ ...project, measures }, warning)
}

export function addMeasure(project: Project, afterIndex: number): Project {
  const measures = project.measures.slice()
  const index = Math.max(-1, Math.min(afterIndex, measures.length - 1))
  measures.splice(index + 1, 0, emptyMeasure())
  return { ...project, measures }
}

export function duplicateMeasure(project: Project, index: number): EditResult {
  const measure = project.measures[index]
  if (!measure) return fail(project, 'That measure does not exist.')
  const copy: Measure = {
    ...structuredClone(measure),
    id: uid('bar'),
    notes: measure.notes.map((note) => ({ ...note, id: uid('note') })),
    lyrics: (measure.lyrics ?? []).map((lyric) => ({ ...lyric, id: uid('lyr') })),
  }
  const measures = project.measures.slice()
  measures.splice(index + 1, 0, copy)
  return ok({ ...project, measures })
}

export function deleteMeasure(project: Project, index: number): EditResult {
  if (project.measures.length <= 1) return fail(project, 'A score needs at least one measure.')
  const removed = project.measures[index]
  if (!removed) return fail(project, 'That measure does not exist.')
  const measures = project.measures.filter((_, item) => item !== index)
  const sections = (project.sections ?? []).filter((section) => section.measureId !== removed.id)
  return ok({ ...project, measures, sections })
}

export function setSection(project: Project, measureIndex: number, name: string, color?: string): Project {
  const measure = project.measures[measureIndex]
  if (!measure) return project
  const trimmed = name.trim().slice(0, 40)
  const existing = (project.sections ?? []).find((section) => section.measureId === measure.id)
  const rest = (project.sections ?? []).filter((section) => section.measureId !== measure.id)
  if (!trimmed) return { ...project, sections: rest }
  const chosen = color?.trim() || existing?.color
  const section: Section = {
    id: existing?.id ?? uid('sec'),
    name: trimmed,
    measureId: measure.id,
    ...(chosen ? { color: chosen } : {}),
  }
  return { ...project, sections: [...rest, section] }
}

export function sectionAt(project: Project, measureIndex: number): Section | null {
  const measure = project.measures[measureIndex]
  if (!measure) return null
  return (project.sections ?? []).find((section) => section.measureId === measure.id) ?? null
}

export function setLyric(project: Project, measureIndex: number, tick: number, text: string): Project {
  const measure = project.measures[measureIndex]
  if (!measure) return project
  const length = measureLength(project, measure)
  if (!Number.isInteger(tick) || tick < 0 || tick >= length) return project
  const clipped = text.slice(0, 24)
  const existing = (measure.lyrics ?? []).find((lyric) => lyric.tick === tick)
  const lyrics = (measure.lyrics ?? []).filter((lyric) => lyric.tick !== tick)
  if (clipped.trim()) lyrics.push({ id: existing?.id ?? uid('lyr'), tick, text: clipped })
  lyrics.sort((left, right) => left.tick - right.tick)
  return replaceMeasure(project, measureIndex, { ...measure, lyrics })
}

export function sectionStartsAt(project: Project, measureIndex: number): string | null {
  return sectionAt(project, measureIndex)?.name ?? null
}

export function sectionRange(project: Project, measureIndex: number): { start: number; end: number } | null {
  if (!sectionStartsAt(project, measureIndex)) return null
  return containerRange(project, measureIndex)
}

export function containerRange(project: Project, measureIndex: number): { start: number; end: number } | null {
  if (measureIndex < 0 || measureIndex >= project.measures.length) return null
  let start = measureIndex
  while (start > 0 && !sectionStartsAt(project, start)) start -= 1
  let end = project.measures.length
  for (let index = start + 1; index < project.measures.length; index += 1) {
    if (sectionStartsAt(project, index)) {
      end = index
      break
    }
  }
  return { start, end }
}

export function sectionNameAt(project: Project, measureIndex: number): string | null {
  let name: string | null = null
  const last = Math.min(measureIndex, project.measures.length - 1)
  for (let index = 0; index <= last; index += 1) {
    const started = sectionStartsAt(project, index)
    if (started) name = started
  }
  return name
}

export function moveMeasure(project: Project, index: number, direction: -1 | 1): Project {
  const target = index + direction
  if (target < 0 || target >= project.measures.length) return project
  const measures = project.measures.slice()
  const [item] = measures.splice(index, 1)
  measures.splice(target, 0, item)
  return { ...project, measures }
}

export function updateMeta(project: Project, patch: Partial<Pick<Project, 'title' | 'artist' | 'subtitle'>>): Project {
  return { ...project, ...patch, title: patch.title !== undefined ? patch.title.slice(0, 120) : project.title }
}

export function setTempo(project: Project, tempo: number, measureIndex: number | null): EditResult {
  const bpm = clampBpm(tempo)
  if (measureIndex == null) return ok({ ...project, tempo: bpm })
  const measure = project.measures[measureIndex]
  if (!measure) return fail(project, 'That measure does not exist.')
  return ok(replaceMeasure(project, measureIndex, { ...measure, tempo: bpm }))
}

export function clearMeasureTempo(project: Project, measureIndex: number): Project {
  const measure = project.measures[measureIndex]
  if (!measure) return project
  return replaceMeasure(project, measureIndex, { ...measure, tempo: null })
}

export function setTimeSignature(
  project: Project,
  signature: TimeSignature,
  measureIndex: number | null,
  force: boolean,
): EditResult {
  if (signature.beats < 1 || signature.beats > 16) return fail(project, 'Beats per measure must be from 1 to 16.')
  if (measureIndex != null && !project.measures[measureIndex]) return fail(project, 'That measure does not exist.')
  const draft = measureIndex == null
    ? { ...project, timeSignature: signature }
    : replaceMeasure(project, measureIndex, { ...project.measures[measureIndex], timeSignature: signature })
  const stranded = notesOutside(draft)
  if (stranded > 0 && !force) {
    return fail(
      project,
      `${stranded} ${stranded === 1 ? 'note sits' : 'notes sit'} past the new measure length. Confirm to drop ${stranded === 1 ? 'it' : 'them'}, or cancel and keep the current meter.`,
    )
  }
  const measures = draft.measures.map((measure) => {
    const length = measureLength(draft, measure)
    const notes = measure.notes
      .filter((note) => note.tick < length)
      .map((note) => ({ ...note, durationTicks: Math.min(note.durationTicks, length - note.tick) }))
    return notes.length === measure.notes.length && notes.every((note, index) => note.durationTicks === measure.notes[index]?.durationTicks)
      ? measure
      : { ...measure, notes }
  })
  const changed = measures.some((measure, index) => measure !== draft.measures[index])
  const projectOut = changed ? { ...draft, measures } : draft
  return ok(projectOut, stranded ? `Removed ${stranded} ${stranded === 1 ? 'note' : 'notes'} that no longer fit the measure.` : undefined)
}

function notesOutside(project: Project): number {
  return project.measures.reduce((sum, measure) => {
    const length = measureLength(project, measure)
    return sum + measure.notes.filter((note) => note.tick >= length).length
  }, 0)
}

export function setCapo(project: Project, capo: number): EditResult {
  if (!Number.isInteger(capo) || capo < 0 || capo > project.instrument.maxFret) {
    return fail(project, `Capo must be a whole fret from 0 to ${project.instrument.maxFret}.`)
  }
  return ok({ ...project, instrument: { ...project.instrument, capo } })
}

export function setMaxFret(project: Project, maxFret: number): EditResult {
  if (!Number.isInteger(maxFret) || maxFret < 12 || maxFret > 36) {
    return fail(project, 'Maximum fret must be a whole number from 12 to 36.')
  }
  const capo = Math.min(project.instrument.capo, maxFret)
  const above = project.measures.reduce(
    (sum, measure) => sum + measure.notes.filter((note) => note.fret != null && note.fret > maxFret).length,
    0,
  )
  const warning = above
    ? `${above} existing ${above === 1 ? 'note is' : 'notes are'} above fret ${maxFret}. They were kept and still print. New notes cannot go past the limit.`
    : undefined
  return ok({ ...project, instrument: { ...project.instrument, maxFret, capo } }, warning)
}

export function renameString(project: Project, stringId: string, name: string): EditResult {
  const trimmed = name.trim().slice(0, 12)
  if (!trimmed) return fail(project, 'A string needs a name.')
  return ok(mapStrings(project, (string) => (string.id === stringId ? { ...string, name: trimmed } : string)))
}

export function setStringPitch(project: Project, stringId: string, pitch: Pitch): EditResult {
  if (pitch.semitone < 0 || pitch.semitone > 11 || pitch.octave < 0 || pitch.octave > 8) {
    return fail(project, 'Pick a pitch from C0 through B8.')
  }
  return ok(
    mapStrings(project, (string) => {
      if (string.id !== stringId) return string
      const name = string.name === pitchClass(string.pitch) ? pitchClass(pitch) : string.name
      return { ...string, name, pitch: { ...pitch } }
    }),
  )
}

export function addString(project: Project, edge: 'top' | 'bottom'): EditResult {
  if (project.instrument.strings.length >= 8) return fail(project, 'Tabsnote stops at 8 strings.')
  const edgeString = edge === 'top' ? project.instrument.strings[0] : project.instrument.strings[project.instrument.strings.length - 1]
  const midi = clampMidi(pitchMidi(edgeString.pitch) + (edge === 'top' ? 5 : -5))
  const pitch = midiToPitch(midi, edgeString.pitch.spelling)
  const created: GuitarString = { id: uid('str'), name: pitchClass(pitch), pitch }
  const strings = edge === 'top' ? [created, ...project.instrument.strings] : [...project.instrument.strings, created]
  return ok({
    ...project,
    instrument: { ...project.instrument, family: 'custom', name: 'Custom', strings },
  })
}

export function removeString(project: Project, stringId: string, force: boolean): EditResult {
  if (project.instrument.strings.length <= 4) return fail(project, 'Keep at least 4 strings. Guitar and bass presets start there.')
  const noteCount = countNotesOnString(project, stringId)
  if (noteCount > 0 && !force) {
    return fail(project, `This string has ${noteCount} ${noteCount === 1 ? 'note' : 'notes'}. Remove it only if those notes should be deleted.`)
  }
  const strings = project.instrument.strings.filter((string) => string.id !== stringId)
  const measures = project.measures.map((measure) => ({
    ...measure,
    notes: measure.notes.filter((note) => note.stringId !== stringId),
  }))
  return ok({
    ...project,
    measures,
    instrument: { ...project.instrument, family: 'custom', name: 'Custom', strings },
  })
}

export function countNotesOnString(project: Project, stringId: string): number {
  return project.measures.reduce((sum, measure) => sum + measure.notes.filter((note) => note.stringId === stringId).length, 0)
}

export function notesLostForPreset(project: Project, presetDef: TuningPreset): number {
  if (presetDef.strings.length >= project.instrument.strings.length) return 0
  const kept = new Set(project.instrument.strings.slice(0, presetDef.strings.length).map((string) => string.id))
  return project.measures.reduce(
    (sum, measure) => sum + measure.notes.filter((note) => note.stringId != null && !kept.has(note.stringId)).length,
    0,
  )
}

export function applyTuning(project: Project, presetDef: TuningPreset, force: boolean): EditResult {
  const lost = notesLostForPreset(project, presetDef)
  if (lost > 0 && !force) {
    return fail(
      project,
      `${presetDef.name} has ${presetDef.strings.length} strings. ${lost} ${lost === 1 ? 'note' : 'notes'} on the extra strings will be deleted. Fret numbers on the remaining strings stay as written.`,
    )
  }
  const instrument = instrumentFromPreset(presetDef, project.instrument)
  const kept = new Set(instrument.strings.map((string) => string.id))
  const measures = project.measures.map((measure) => ({
    ...measure,
    notes: measure.notes.filter((note) => note.rest || (note.stringId != null && kept.has(note.stringId))),
  }))
  return ok({ ...project, instrument, measures })
}

export function moveString(project: Project, index: number, direction: -1 | 1): Project {
  const target = index + direction
  if (target < 0 || target >= project.instrument.strings.length) return project
  const strings = project.instrument.strings.slice()
  const [item] = strings.splice(index, 1)
  strings.splice(target, 0, item)
  return { ...project, instrument: { ...project.instrument, family: 'custom', name: 'Custom', strings } }
}

export function copyNotes(project: Project, ids: string[]): Clipboard | null {
  const starts = measureStartTicks(project)
  const picked: { measureIndex: number; stringIndex: number; note: Note; abs: number }[] = []
  project.measures.forEach((measure, measureIndex) => {
    measure.notes.forEach((note) => {
      if (!ids.includes(note.id)) return
      const stringIndex = note.stringId ? project.instrument.strings.findIndex((string) => string.id === note.stringId) : 0
      picked.push({ measureIndex, stringIndex, note, abs: starts[measureIndex] + note.tick })
    })
  })
  if (picked.length === 0) return null
  const origin = picked.reduce((best, item) => (item.abs < best.abs ? item : best))
  return {
    notes: picked.map((item) => ({
      dMeasure: item.measureIndex - origin.measureIndex,
      dString: item.stringIndex - origin.stringIndex,
      dTick: item.measureIndex === origin.measureIndex ? item.note.tick - origin.note.tick : item.note.tick,
      written: item.note.written,
      fret: item.note.fret,
      rest: item.note.rest,
      techniques: item.note.techniques.map((technique) => ({ ...technique })),
    })),
  }
}

export function pasteClipboard(project: Project, clipboard: Clipboard, cursor: Cursor): EditResult {
  let next = project
  let skipped = 0
  const originTick = cursor.tick
  for (const item of clipboard.notes) {
    const measureIndex = cursor.measureIndex + item.dMeasure
    const measure = next.measures[measureIndex]
    if (!measure) {
      skipped += 1
      continue
    }
    const tick = item.dMeasure === 0 ? originTick + item.dTick : item.dTick
    if (item.rest) {
      const result = placeRest(next, measureIndex, tick, item.written)
      if (!result.ok) skipped += 1
      else next = result.project
      continue
    }
    const stringIndex = cursor.stringIndex + item.dString
    if (item.fret == null) {
      skipped += 1
      continue
    }
    const result = placeNote(next, { measureIndex, stringIndex, tick, fret: item.fret, written: item.written })
    if (!result.ok) {
      skipped += 1
      continue
    }
    next = result.project
    const placed = next.measures[measureIndex].notes.find((note) => {
      const string = next.instrument.strings[stringIndex]
      return string && note.stringId === string.id && note.tick === tick && note.fret === item.fret
    })
    if (placed && item.techniques.length) {
      const withTech = setTechniques(next, placed.id, item.techniques)
      if (withTech.ok) next = withTech.project
    }
  }
  if (next === project) return fail(project, 'Nothing from the clipboard fit at this position.')
  return ok(next, skipped ? `${skipped} ${skipped === 1 ? 'note was' : 'notes were'} left out because they fell outside the instrument or the score.` : undefined)
}

export function duplicateProject(project: Project): Project {
  const copy = structuredClone(project)
  const now = Date.now()
  copy.id = uid('song')
  copy.title = `${project.title} copy`.slice(0, 120)
  copy.createdAt = now
  copy.updatedAt = now
  const stringIds = new Map<string, string>()
  copy.instrument = {
    ...copy.instrument,
    id: uid('inst'),
    strings: copy.instrument.strings.map((string) => {
      const id = uid('str')
      stringIds.set(string.id, id)
      return { ...string, id }
    }),
  }
  const measureIds = new Map<string, string>()
  copy.measures = copy.measures.map((measure) => {
    const id = uid('bar')
    measureIds.set(measure.id, id)
    return {
      ...measure,
      id,
      notes: measure.notes.map((note) => ({
        ...note,
        id: uid('note'),
        stringId: note.stringId ? stringIds.get(note.stringId) ?? null : null,
      })),
      lyrics: (measure.lyrics ?? []).map((lyric) => ({ ...lyric, id: uid('lyr') })),
    }
  })
  copy.sections = (copy.sections ?? []).flatMap((section) => {
    const measureId = measureIds.get(section.measureId)
    if (!measureId) return []
    return [{ ...section, id: uid('sec'), measureId }]
  })
  return copy
}

export function findNote(project: Project, noteId: string): { measure: Measure; measureIndex: number; note: Note } | null {
  for (let measureIndex = 0; measureIndex < project.measures.length; measureIndex += 1) {
    const measure = project.measures[measureIndex]
    const note = measure.notes.find((item) => item.id === noteId)
    if (note) return { measure, measureIndex, note }
  }
  return null
}

function replaceNote(measure: Measure, note: Note): Measure {
  return { ...measure, notes: sortNotes(measure.notes.map((item) => (item.id === note.id ? note : item))) }
}

function mapStrings(project: Project, mapper: (string: GuitarString) => GuitarString): Project {
  return { ...project, instrument: { ...project.instrument, strings: project.instrument.strings.map(mapper) } }
}

export function noteAtCell(project: Project, measureIndex: number, stringIndex: number, tick: number): Note | null {
  const measure = project.measures[measureIndex]
  const string = project.instrument.strings[stringIndex]
  if (!measure || !string) return null
  return measure.notes.find((note) => note.stringId === string.id && note.tick === tick && !note.rest) ?? null
}

export function shiftCursor(project: Project, cursor: Cursor, direction: 'left' | 'right' | 'up' | 'down', grid: number): Cursor {
  if (direction === 'up') {
    return { ...cursor, stringIndex: Math.max(0, cursor.stringIndex - 1) }
  }
  if (direction === 'down') {
    return { ...cursor, stringIndex: Math.min(project.instrument.strings.length - 1, cursor.stringIndex + 1) }
  }
  let measureIndex = cursor.measureIndex
  let tick = cursor.tick + (direction === 'right' ? grid : -grid)
  while (tick < 0 && measureIndex > 0) {
    measureIndex -= 1
    tick += measureLength(project, project.measures[measureIndex])
  }
  while (measureIndex < project.measures.length - 1 && tick >= measureLength(project, project.measures[measureIndex])) {
    tick -= measureLength(project, project.measures[measureIndex])
    measureIndex += 1
  }
  const length = measureLength(project, project.measures[measureIndex])
  if (tick < 0) tick = 0
  if (tick >= length) tick = Math.max(0, length - grid)
  const snapped = Math.round(tick / grid) * grid
  return { measureIndex, stringIndex: cursor.stringIndex, tick: Math.max(0, Math.min(snapped, Math.max(0, length - 1))) }
}

export function tuningTopToBottom(project: Project): string {
  return project.instrument.strings.map((string) => formatPitch(string.pitch)).join(' ')
}

export function tuningLowToHigh(project: Project): string {
  return [...project.instrument.strings].reverse().map((string) => formatPitch(string.pitch)).join(' ')
}

export function absoluteTick(project: Project, measureIndex: number, tick: number): number {
  const starts = measureStartTicks(project)
  return (starts[measureIndex] ?? 0) + tick
}
