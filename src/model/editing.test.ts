import { describe, expect, it } from 'vitest'
import { commitHistory, createHistory, undoHistory } from './history'
import { buildPlayEvents } from './playback'
import { pitchMidi } from './pitch'
import { createBlankProject } from './project'
import { builtinPreset } from './presets'
import {
  applyTuning,
  copyNotes,
  deleteMeasure,
  deleteNotes,
  pasteClipboard,
  placeNote,
  removeString,
  renameString,
  sectionNameAt,
  sectionRange,
  setLyric,
  setSection,
  setStringPitch,
} from './score'

const eighth = { value: 8 as const, dotted: false, triplet: false }

describe('editing', () => {
  it('places a chord and keeps the other note when one is deleted', () => {
    let project = createBlankProject()
    project = placeNote(project, { measureIndex: 0, stringIndex: 5, tick: 0, fret: 0, written: eighth }).project
    project = placeNote(project, { measureIndex: 0, stringIndex: 4, tick: 0, fret: 2, written: eighth }).project
    project = placeNote(project, { measureIndex: 0, stringIndex: 5, tick: 480, fret: 3, written: eighth }).project
    expect(project.measures[0].notes).toHaveLength(3)
    const first = project.measures[0].notes.find((note) => note.tick === 0 && note.fret === 0)
    project = deleteNotes(project, [first!.id])
    expect(project.measures[0].notes.find((note) => note.tick === 480)?.fret).toBe(3)
    expect(project.measures[0].notes.find((note) => note.fret === 2)?.tick).toBe(0)
  })

  it('refuses to drop notes on a string unless removal is confirmed', () => {
    let project = createBlankProject()
    project = placeNote(project, { measureIndex: 0, stringIndex: 5, tick: 0, fret: 3, written: eighth }).project
    const low = project.instrument.strings[5].id
    const blocked = removeString(project, low, false)
    expect(blocked.ok).toBe(false)
    expect(blocked.project.measures[0].notes).toHaveLength(1)
    const removed = removeString(project, low, true)
    expect(removed.ok).toBe(true)
    if (removed.ok) {
      expect(removed.project.instrument.strings).toHaveLength(5)
      expect(removed.project.measures[0].notes).toHaveLength(0)
    }
  })

  it('keeps frets when the tuning changes', () => {
    let project = createBlankProject()
    project = placeNote(project, { measureIndex: 0, stringIndex: 5, tick: 0, fret: 5, written: eighth }).project
    const drop = builtinPreset('guitar-drop-d')!
    const tuned = applyTuning(project, drop, true)
    expect(tuned.ok).toBe(true)
    if (!tuned.ok) return
    expect(tuned.project.measures[0].notes[0].fret).toBe(5)
    expect(pitchMidi(tuned.project.instrument.strings[5].pitch)).toBe(38)
  })

  it('renames a string with its pitch class and keeps a custom name', () => {
    const project = createBlankProject()
    const low = project.instrument.strings[5]
    const retuned = setStringPitch(project, low.id, { semitone: 9, octave: 1, spelling: 'sharp' })
    expect(retuned.ok).toBe(true)
    if (!retuned.ok) return
    expect(retuned.project.instrument.strings[5].name).toBe('A')
    const named = renameString(retuned.project, low.id, 'Low')
    const again = setStringPitch(named.project, low.id, { semitone: 7, octave: 1, spelling: 'sharp' })
    expect(again.project.instrument.strings[5].name).toBe('Low')
    expect(again.project.instrument.strings[5].pitch.semitone).toBe(7)
  })

  it('copies and pastes without moving the source', () => {
    let project = createBlankProject()
    project = placeNote(project, { measureIndex: 0, stringIndex: 0, tick: 0, fret: 7, written: eighth }).project
    const clip = copyNotes(project, [project.measures[0].notes[0].id])
    const pasted = pasteClipboard(project, clip!, { measureIndex: 0, stringIndex: 0, tick: 960 })
    expect(pasted.ok).toBe(true)
    if (!pasted.ok) return
    expect(pasted.project.measures[0].notes.map((note) => note.fret)).toEqual([7, 7])
    expect(pasted.project.measures[0].notes.map((note) => note.tick)).toEqual([0, 960])
  })

  it('undoes a committed edit', () => {
    const project = createBlankProject()
    const next = placeNote(project, { measureIndex: 0, stringIndex: 1, tick: 0, fret: 1, written: eighth }).project
    const history = undoHistory(commitHistory(createHistory(project), next, false))
    expect(history.present.measures[0].notes).toHaveLength(0)
    expect(history.future).toHaveLength(1)
  })

  it('sounds a capo chord and skips rests', () => {
    let project = createBlankProject()
    project = { ...project, instrument: { ...project.instrument, capo: 2 } }
    const low = placeNote(project, { measureIndex: 0, stringIndex: 5, tick: 0, fret: 0, written: eighth })
    const high = placeNote(low.project, { measureIndex: 0, stringIndex: 0, tick: 0, fret: 0, written: eighth })
    const events = buildPlayEvents(high.project)
    expect(events).toHaveLength(2)
    expect(events.map((event) => event.midi).sort((a, b) => a - b)).toEqual([42, 66])
    expect(events.every((event) => event.tick === 0)).toBe(true)
  })

  it('names a section through later measures and drops it when that bar is deleted', () => {
    let project = createBlankProject()
    project = setSection(project, 0, 'Intro')
    project = setSection(project, 2, 'Ending')
    expect(sectionNameAt(project, 1)).toBe('Intro')
    expect(sectionNameAt(project, 2)).toBe('Ending')
    expect(sectionRange(project, 0)).toEqual({ start: 0, end: 2 })
    expect(sectionRange(project, 2)).toEqual({ start: 2, end: 4 })
    project = setSection(project, 0, '  ')
    expect(sectionNameAt(project, 1)).toBeNull()
    project = setSection(project, 0, 'Intro')
    const removed = deleteMeasure(project, 0)
    expect(removed.ok).toBe(true)
    if (!removed.ok) return
    expect(removed.project.sections?.map((section) => section.name)).toEqual(['Ending'])
    expect(sectionNameAt(removed.project, 0)).toBeNull()
    expect(sectionNameAt(removed.project, 1)).toBe('Ending')
  })

  it('keeps one lyric on a beat and clears it when the text is blank', () => {
    let project = createBlankProject()
    project = setLyric(project, 0, 0, 'Cha')
    project = setLyric(project, 0, 0, 'Chahun')
    project = setLyric(project, 0, 480, 'main')
    expect(project.measures[0].lyrics?.map((lyric) => lyric.text)).toEqual(['Chahun', 'main'])
    project = setLyric(project, 0, 0, '   ')
    expect(project.measures[0].lyrics?.map((lyric) => lyric.text)).toEqual(['main'])
  })
})
