import { create } from 'zustand'
import { engine } from '../audio/engine'
import { exportAscii, importAscii } from '../model/ascii'
import { createHistory, commitHistory, redoHistory, undoHistory, type History } from '../model/history'
import { pitchClass } from '../model/pitch'
import { createBlankProject } from '../model/project'
import { TUNING_PRESETS, type TuningPreset } from '../model/presets'
import {
  addMeasure,
  addString,
  applyTuning,
  clearMeasureTempo,
  copyNotes,
  deleteMeasure,
  deleteNotes,
  duplicateMeasure,
  duplicateProject,
  moveMeasure,
  moveString,
  noteAtCell,
  pasteClipboard,
  placeNote,
  placeRest,
  removeString,
  renameString,
  setCapo,
  setMaxFret,
  setNoteFret,
  setStringPitch,
  setTechniques,
  setTempo,
  setTimeSignature,
  setLyric,
  setSection,
  containerRange,
  sectionStartsAt,
  setWritten,
  shiftCursor,
  updateMeta,
  countNotesOnString,
  notesLostForPreset,
} from '../model/score'
import { nextNote, slideToward, techniqueForKey } from '../model/technique'
import { clampBpm, measureLength, measureStartTicks, ticksOf } from '../model/timing'
import { FOLDER_COLORS, FOLDER_TYPES, isFolderType, type FolderColorId, type FolderType } from '../library/folders'
import type { Clipboard, Cursor, EditResult, Pitch, Project, Technique, TimeSignature, WrittenDuration } from '../model/types'
import { exportEnvelope, parseProjectFile } from '../model/validate'
import { indexedDbRepository, memoryRepository, type LibraryFileMeta, type SongRepository, type SongSummary } from '../persistence/db'
import { uid } from '../model/ids'

export type Screen = 'library' | 'editor'

export interface Folder {
  id: string
  name: string
  type: FolderType
  description: string
  color: FolderColorId
  createdAt: number
}

export type Banner = { tone: 'info' | 'error'; text: string } | null

export type Dialog =
  | null
  | { type: 'shortcuts' }
  | { type: 'pdf' }
  | { type: 'new' }
  | { type: 'new-folder' }
  | { type: 'save-preset' }
  | { type: 'confirm-delete-song'; id: string; title: string }
  | { type: 'confirm-remove-string'; stringId: string; noteCount: number; name: string }
  | { type: 'confirm-preset'; presetId: string; noteCount: number; name: string }
  | { type: 'section'; inPlace?: boolean }
  | { type: 'confirm-delete-measure'; index: number }
  | { type: 'confirm-meter'; signature: TimeSignature; measureIndex: number | null; message: string }
  | { type: 'message'; title: string; body: string }

interface EditorState {
  booted: boolean
  bootError: string | null
  storageNote: string | null
  library: SongSummary[]
  folders: Folder[]
  files: LibraryFileMeta[]
  songFolders: Record<string, string>
  activeFolderId: string | null
  playingFileId: string | null
  customPresets: TuningPreset[]
  history: History<Project>
  coalesceKey: string | null
  coalesceAt: number
  saveStatus: 'saved' | 'saving' | 'error' | 'dirty'
  saveError: string | null
  banner: Banner
  cursor: Cursor
  selectedNoteIds: string[]
  anchor: Cursor | null
  clipboard: Clipboard | null
  entry: WrittenDuration
  fretBuffer: string
  zoom: number
  showRhythm: boolean
  density: 'compact' | 'comfortable'
  screen: Screen
  sidebar: boolean
  inspector: boolean
  theme: 'dark' | 'light'
  playback: {
    status: 'stopped' | 'playing' | 'paused'
    tick: number
    loop: boolean
    loopStart: number
    loopEnd: number
    speed: number
    volume: number
    muted: boolean
    metronome: boolean
  }
  dialog: Dialog
  query: string
}

const emptyProject = createBlankProject()

let repo: SongRepository = memoryRepository()
let saveTimer = 0
const removedSongIds = new Set<string>()
let bufferTimer = 0

function projectOf(state: EditorState): Project {
  return state.history.present
}

function clampCursor(project: Project, cursor: Cursor): Cursor {
  const measureIndex = clamp(cursor.measureIndex, 0, Math.max(0, project.measures.length - 1))
  const stringIndex = clamp(cursor.stringIndex, 0, Math.max(0, project.instrument.strings.length - 1))
  const length = measureLength(project, project.measures[measureIndex])
  return { measureIndex, stringIndex, tick: clamp(cursor.tick, 0, Math.max(0, length - 1)) }
}

function alive(project: Project, ids: string[]): string[] {
  const have = new Set(project.measures.flatMap((measure) => measure.notes.map((note) => note.id)))
  return ids.filter((id) => have.has(id))
}

export const useStore = create<EditorState>(() => ({
  booted: false,
  bootError: null,
  storageNote: null,
  library: [],
  folders: [],
  files: [],
  songFolders: {},
  activeFolderId: null,
  playingFileId: null,
  customPresets: [],
  history: createHistory(emptyProject),
  coalesceKey: null,
  coalesceAt: 0,
  saveStatus: 'saved',
  saveError: null,
  banner: null,
  cursor: { measureIndex: 0, stringIndex: 0, tick: 0 },
  selectedNoteIds: [],
  anchor: null,
  clipboard: null,
  entry: { value: 8, dotted: false, triplet: false },
  fretBuffer: '',
  zoom: 1,
  showRhythm: false,
  density: 'comfortable',
  screen: 'library',
  sidebar: true,
  inspector: true,
  theme: 'light',
  playback: {
    status: 'stopped',
    tick: 0,
    loop: false,
    loopStart: 0,
    loopEnd: 1,
    speed: 1,
    volume: 0.8,
    muted: false,
    metronome: false,
  },
  dialog: null,
  query: '',
}))

export function attachPlayback() {
  engine.attach(
    () => {
      const state = useStore.getState()
      return {
        project: state.history.present,
        speed: state.playback.speed,
        volume: state.playback.volume,
        muted: state.playback.muted,
        metronome: state.playback.metronome,
        loop: state.playback.loop,
        loopStart: state.playback.loopStart,
        loopEnd: state.playback.loopEnd,
      }
    },
    (tick, status) => {
      useStore.setState((state) => ({ playback: { ...state.playback, tick, status } }))
    },
    (message) => useStore.setState({ banner: { tone: 'error', text: message } }),
  )
}

let bootPromise: Promise<void> | null = null

export function boot(): Promise<void> {
  if (!bootPromise) {
    bootPromise = doBoot().catch((error: unknown) => {
      bootPromise = null
      useStore.setState({
        booted: true,
        bootError: error instanceof Error ? error.message : 'The library could not be opened.',
      })
    })
  }
  return bootPromise
}

async function doBoot() {
  let storageNote: string | null = null
  try {
    repo = await indexedDbRepository()
  } catch {
    repo = memoryRepository()
    storageNote = 'Saving in this tab only. Browser storage is unavailable, so songs disappear when you close it.'
  }
  const preference = readTheme()
  const theme = await repo.getKv('theme')
  const initialTheme = preference.migrated ? 'light' : theme === 'light' || theme === 'dark' ? theme : preference.theme
  applyTheme(initialTheme)
  if (preference.migrated) void repo.setKv('theme', 'light')
  await clearGeneratedSongs()
  const library = await repo.list()
  const lastId = await repo.getKv('lastProjectId')
  const preferred = typeof lastId === 'string' && lastId ? await repo.get(lastId) : null
  const stored = preferred ?? (library[0] ? await repo.get(library[0].id) : null)
  const project = stored ?? createBlankProject()
  const customPresets = await repo.listPresets()
  useStore.setState({
    booted: true,
    bootError: null,
    storageNote,
    library,
    customPresets,
    history: createHistory(project),
    saveStatus: 'saved',
    theme: initialTheme,
    screen: 'library',
    sidebar: window.innerWidth >= 1024,
    inspector: window.innerWidth >= 1100,
    cursor: { measureIndex: 0, stringIndex: Math.max(0, project.instrument.strings.length - 1), tick: 0 },
  })
  void refreshShelves()
  window.addEventListener('pagehide', () => {
    void saveNow()
  })
}

async function clearGeneratedSongs() {
  const dropped = ['song_lantern_study']
  await repo.delete(dropped[0])
  for (const song of await repo.list()) {
    if (song.title !== 'Untitled' || song.artist.trim() || song.subtitle.trim()) continue
    const project = await repo.get(song.id)
    if (!project || project.measures.some((measure) => measure.notes.length > 0)) continue
    await repo.delete(song.id)
    dropped.push(song.id)
  }
  const rawMap = await repo.getKv('songFolders')
  if (!isFolderMap(rawMap)) return
  let changed = false
  for (const id of dropped) {
    if (!rawMap[id]) continue
    delete rawMap[id]
    changed = true
  }
  if (changed) await repo.setKv('songFolders', rawMap)
}

function readFolder(item: unknown): Folder | null {
  if (!item || typeof item !== 'object') return null
  const row = item as Partial<Folder>
  if (typeof row.id !== 'string' || typeof row.name !== 'string') return null
  const color = FOLDER_COLORS.find((entry) => entry.id === row.color)?.id ?? FOLDER_COLORS[0].id
  return {
    id: row.id,
    name: row.name,
    type: typeof row.type === 'string' && isFolderType(row.type) ? row.type : 'Songs',
    description: typeof row.description === 'string' ? row.description : '',
    color,
    createdAt: typeof row.createdAt === 'number' ? row.createdAt : Date.now(),
  }
}

function isFolderMap(value: unknown): value is Record<string, string> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Object.values(value as object).every((item) => typeof item === 'string')
}

async function refreshShelves() {
  const rawFolders = await repo.getKv('folders')
  const rawMap = await repo.getKv('songFolders')
  const folders = Array.isArray(rawFolders) ? rawFolders.flatMap((item) => { const folder = readFolder(item); return folder ? [folder] : [] }) : []
  useStore.setState({
    folders,
    files: await repo.listFiles(),
    songFolders: isFolderMap(rawMap) ? rawMap : {},
  })
}

let fileAudio: HTMLAudioElement | null = null
let fileUrl = ''

function stopFileAudio() {
  if (fileAudio) {
    fileAudio.pause()
    fileAudio.src = ''
    fileAudio = null
  }
  if (fileUrl) {
    URL.revokeObjectURL(fileUrl)
    fileUrl = ''
  }
}

function readTheme(): { theme: 'dark' | 'light'; migrated: boolean } {
  try {
    if (localStorage.getItem('tabsnote-look') !== 'manuscript') {
      localStorage.setItem('tabsnote-look', 'manuscript')
      localStorage.setItem('tabsnote-theme', 'light')
      return { theme: 'light', migrated: true }
    }
    return { theme: localStorage.getItem('tabsnote-theme') === 'dark' ? 'dark' : 'light', migrated: false }
  } catch {
    return { theme: 'light', migrated: false }
  }
}

export function applyTheme(theme: 'dark' | 'light') {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem('tabsnote-theme', theme)
  } catch {
    // Storage can be blocked. The open song still keeps the choice for this session.
  }
}

function scheduleSave() {
  useStore.setState({ saveStatus: 'dirty' })
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    void saveNow()
  }, 450)
}

export async function saveNow() {
  const project = useStore.getState().history.present
  if (removedSongIds.has(project.id)) return
  if (!useStore.getState().library.some((song) => song.id === project.id)) {
    useStore.setState({ saveStatus: 'saved' })
    return
  }
  useStore.setState({ saveStatus: 'saving' })
  try {
    await repo.put(project)
    if (removedSongIds.has(project.id)) {
      await repo.delete(project.id)
      return
    }
    await repo.setKv('lastProjectId', project.id)
    const library = (await repo.list()).filter((song) => !removedSongIds.has(song.id))
    for (const id of removedSongIds) await repo.delete(id)
    const current = useStore.getState().history.present
    useStore.setState({
      library,
      saveStatus: current.updatedAt !== project.updatedAt ? 'dirty' : 'saved',
      saveError: null,
    })
    if (current.updatedAt !== project.updatedAt && !removedSongIds.has(current.id)) scheduleSave()
  } catch (error) {
    useStore.setState({
      saveStatus: 'error',
      saveError: error instanceof Error ? error.message : 'The song could not be saved.',
    })
  }
}

function commit(next: Project, coalesce?: string) {
  const state = useStore.getState()
  const now = Date.now()
  const coalesceNow = Boolean(coalesce && coalesce === state.coalesceKey && now - state.coalesceAt < 1000)
  const touched = { ...next, updatedAt: now }
  const history = commitHistory(state.history, touched, coalesceNow)
  useStore.setState({
    history,
    coalesceKey: coalesce ?? null,
    coalesceAt: now,
    cursor: clampCursor(touched, state.cursor),
    selectedNoteIds: alive(touched, state.selectedNoteIds),
    banner: null,
  })
  scheduleSave()
}

function take(result: EditResult, coalesce?: string) {
  if (!result.ok) {
    useStore.setState({ banner: { tone: 'error', text: result.error } })
    return false
  }
  commit(result.project, coalesce)
  if (result.warning) useStore.setState({ banner: { tone: 'info', text: result.warning } })
  return true
}

export function setBanner(banner: Banner) {
  useStore.setState({ banner })
}

export function setDialog(dialog: Dialog) {
  useStore.setState({ dialog })
}

export function setQuery(query: string) {
  useStore.setState({ query })
}

export function toggleSidebar() {
  useStore.setState((state) => ({ sidebar: !state.sidebar }))
}

export function toggleInspector() {
  useStore.setState((state) => ({ inspector: !state.inspector }))
}

export async function setTheme(theme: 'dark' | 'light') {
  applyTheme(theme)
  useStore.setState({ theme })
  try {
    await repo.setKv('theme', theme)
  } catch {
    // The theme still applies for this session.
  }
}

export function undo() {
  window.clearTimeout(bufferTimer)
  const history = undoHistory(useStore.getState().history)
  if (history === useStore.getState().history) return
  useStore.setState({
    history,
    coalesceKey: null,
    fretBuffer: '',
    cursor: clampCursor(history.present, useStore.getState().cursor),
    selectedNoteIds: alive(history.present, useStore.getState().selectedNoteIds),
  })
  scheduleSave()
}

export function redo() {
  const history = redoHistory(useStore.getState().history)
  if (history === useStore.getState().history) return
  useStore.setState({
    history,
    coalesceKey: null,
    fretBuffer: '',
    cursor: clampCursor(history.present, useStore.getState().cursor),
    selectedNoteIds: alive(history.present, useStore.getState().selectedNoteIds),
  })
  scheduleSave()
}

export function selectCell(cursor: Cursor, noteId: string | null, mode: 'replace' | 'add' | 'range') {
  window.clearTimeout(bufferTimer)
  const state = useStore.getState()
  flushBuffer(false)
  const nextCursor = clampCursor(projectOf(state), cursor)
  let selected = state.selectedNoteIds
  if (mode === 'add' && noteId) {
    selected = selected.includes(noteId) ? selected.filter((id) => id !== noteId) : [...selected, noteId]
  } else if (mode === 'range' && state.anchor) {
    selected = idsInRange(projectOf(state), state.anchor, nextCursor)
  } else {
    selected = noteId ? [noteId] : []
  }
  useStore.setState({
    cursor: nextCursor,
    selectedNoteIds: selected,
    anchor: mode === 'range' ? state.anchor : nextCursor,
    fretBuffer: '',
  })
}

export function moveSelection(direction: 'left' | 'right' | 'up' | 'down', extend: boolean) {
  flushBuffer(false)
  const state = useStore.getState()
  const project = projectOf(state)
  const cursor = shiftCursor(project, state.cursor, direction, ticksOf(state.entry))
  const note = noteAtCell(project, cursor.measureIndex, cursor.stringIndex, cursor.tick)
  if (extend && state.anchor) {
    useStore.setState({ cursor, selectedNoteIds: idsInRange(project, state.anchor, cursor) })
    return
  }
  useStore.setState({ cursor, selectedNoteIds: note ? [note.id] : [], anchor: cursor })
}

export function typeDigit(digit: string) {
  const state = useStore.getState()
  const next = `${state.fretBuffer}${digit}`.slice(0, 2)
  useStore.setState({ fretBuffer: next })
  window.clearTimeout(bufferTimer)
  if (next.length === 2) flushBuffer(true)
  else bufferTimer = window.setTimeout(() => flushBuffer(true), 650)
}

export function commitFret(advance: boolean) {
  window.clearTimeout(bufferTimer)
  flushBuffer(advance)
}

function flushBuffer(advance: boolean) {
  const state = useStore.getState()
  const buffer = state.fretBuffer
  if (!buffer) {
    if (advance) moveSelection('right', false)
    return
  }
  const fret = Number(buffer)
  const project = projectOf(state)
  const result = placeNote(project, {
    measureIndex: state.cursor.measureIndex,
    stringIndex: state.cursor.stringIndex,
    tick: state.cursor.tick,
    fret,
    written: state.entry,
  })
  useStore.setState({ fretBuffer: '' })
  if (!result.ok) {
    useStore.setState({ banner: { tone: 'error', text: result.error } })
    return
  }
  commit(result.project)
  const placed = noteAtCell(result.project, state.cursor.measureIndex, state.cursor.stringIndex, state.cursor.tick)
  if (placed) useStore.setState({ selectedNoteIds: [placed.id], anchor: state.cursor })
  if (result.warning) useStore.setState({ banner: { tone: 'info', text: result.warning } })
  if (advance) moveSelection('right', false)
}

export function eraseSelection() {
  window.clearTimeout(bufferTimer)
  const state = useStore.getState()
  if (state.fretBuffer) {
    useStore.setState({ fretBuffer: state.fretBuffer.slice(0, -1) })
    return
  }
  const ids = state.selectedNoteIds.length
    ? state.selectedNoteIds
    : [noteAtCell(projectOf(state), state.cursor.measureIndex, state.cursor.stringIndex, state.cursor.tick)?.id].filter((id): id is string => Boolean(id))
  if (!ids.length) return
  commit(deleteNotes(projectOf(state), ids))
  useStore.setState({ selectedNoteIds: [] })
}

export function setEntry(entry: WrittenDuration, applyToSelection: boolean) {
  useStore.setState({ entry })
  if (!applyToSelection) return
  const ids = useStore.getState().selectedNoteIds
  if (!ids.length) return
  take(setWritten(projectOf(useStore.getState()), ids, entry))
}

export function insertRest() {
  const state = useStore.getState()
  take(placeRest(projectOf(state), state.cursor.measureIndex, state.cursor.tick, state.entry))
}

export function toggleTechniqueFromKey(key: string): boolean {
  const parsed = techniqueForKey(key)
  if (!parsed) return false
  const state = useStore.getState()
  if (state.fretBuffer) return false
  const project = projectOf(state)
  const ids = state.selectedNoteIds.length
    ? state.selectedNoteIds
    : [noteAtCell(project, state.cursor.measureIndex, state.cursor.stringIndex, state.cursor.tick)?.id].filter((id): id is string => Boolean(id))
  if (!ids.length) {
    useStore.setState({ banner: { tone: 'error', text: 'Enter a note before adding a technique.' } })
    return true
  }
  const first = project.measures.flatMap((measure) => measure.notes).find((note) => note.id === ids[0])
  if (!first || first.rest) {
    useStore.setState({ banner: { tone: 'error', text: 'Rests cannot take a guitar technique.' } })
    return true
  }
  let technique: Technique | null = parsed.kind === 'toggle' ? parsed.technique : null
  if (parsed.kind === 'slide') {
    const following = nextNote(project, first)
    technique = slideToward(first.fret, following?.fret ?? null)
    if (!technique) {
      useStore.setState({ banner: { tone: 'error', text: 'Slide needs a following note on the same string at a different fret.' } })
      return true
    }
  }
  if (!technique) return true
  const turningOff = first.techniques.some((item) => item.type === technique.type)
  let next = project
  for (const id of ids) {
    const found = next.measures.flatMap((measure) => measure.notes).find((note) => note.id === id)
    if (!found) continue
    const techniques = turningOff
      ? found.techniques.filter((item) => item.type !== technique.type)
      : mergeTechnique(found.techniques, technique)
    const result = setTechniques(next, id, techniques)
    if (!result.ok) {
      useStore.setState({ banner: { tone: 'error', text: result.error } })
      return true
    }
    next = result.project
  }
  commit(next)
  return true
}

export function applyTechnique(technique: Technique) {
  const state = useStore.getState()
  const project = projectOf(state)
  const ids = state.selectedNoteIds.length
    ? state.selectedNoteIds
    : [noteAtCell(project, state.cursor.measureIndex, state.cursor.stringIndex, state.cursor.tick)?.id].filter((id): id is string => Boolean(id))
  if (!ids.length) {
    useStore.setState({ banner: { tone: 'error', text: 'Enter a note before adding a technique.' } })
    return
  }
  let next = project
  for (const id of ids) {
    const found = next.measures.flatMap((measure) => measure.notes).find((note) => note.id === id)
    if (!found) continue
    const techniques = mergeTechnique(found.techniques, technique)
    const result = setTechniques(next, id, techniques)
    if (!result.ok) {
      useStore.setState({ banner: { tone: 'error', text: result.error } })
      return
    }
    next = result.project
  }
  commit(next)
}

export function clearTechnique(type: Technique['type']) {
  const state = useStore.getState()
  const project = projectOf(state)
  let next = project
  for (const id of state.selectedNoteIds) {
    const found = next.measures.flatMap((measure) => measure.notes).find((note) => note.id === id)
    if (!found) continue
    const result = setTechniques(next, id, found.techniques.filter((item) => item.type !== type))
    if (!result.ok) {
      useStore.setState({ banner: { tone: 'error', text: result.error } })
      return
    }
    next = result.project
  }
  if (next !== project) commit(next)
}

export function updateSelectedFret(fret: number) {
  const id = useStore.getState().selectedNoteIds[0]
  if (!id) return
  take(setNoteFret(projectOf(useStore.getState()), id, fret), `fret:${id}`)
}

function mergeTechnique(current: Technique[], next: Technique): Technique[] {
  const slide = new Set(['slide-up', 'slide-down'])
  const hop = new Set(['hammer-on', 'pull-off'])
  let techniques = current.filter((item) => item.type !== next.type)
  if (slide.has(next.type)) techniques = techniques.filter((item) => !slide.has(item.type))
  if (hop.has(next.type)) techniques = techniques.filter((item) => !hop.has(item.type))
  if (next.type === 'bend') techniques = techniques.filter((item) => item.type !== 'bend')
  if (next.type === 'grace') techniques = techniques.filter((item) => item.type !== 'grace')
  return [...techniques, next]
}

export function copySelection() {
  const state = useStore.getState()
  const ids = state.selectedNoteIds.length
    ? state.selectedNoteIds
    : [noteAtCell(projectOf(state), state.cursor.measureIndex, state.cursor.stringIndex, state.cursor.tick)?.id].filter((id): id is string => Boolean(id))
  const clipboard = copyNotes(projectOf(state), ids)
  if (!clipboard) {
    useStore.setState({ banner: { tone: 'error', text: 'Nothing is selected to copy.' } })
    return
  }
  useStore.setState({ clipboard, banner: { tone: 'info', text: `Copied ${clipboard.notes.length} ${clipboard.notes.length === 1 ? 'note' : 'notes'}.` } })
}

export function cutSelection() {
  const state = useStore.getState()
  const ids = [...state.selectedNoteIds]
  copySelection()
  if (!ids.length || !useStore.getState().clipboard) return
  commit(deleteNotes(projectOf(useStore.getState()), ids))
  useStore.setState({ selectedNoteIds: [] })
}

export function pasteSelection() {
  const state = useStore.getState()
  if (!state.clipboard) {
    useStore.setState({ banner: { tone: 'error', text: 'The clipboard is empty.' } })
    return
  }
  take(pasteClipboard(projectOf(state), state.clipboard, state.cursor))
}

export function addBar() {
  const state = useStore.getState()
  const project = addMeasure(projectOf(state), state.cursor.measureIndex)
  commit(project)
  useStore.setState({ cursor: { ...state.cursor, measureIndex: state.cursor.measureIndex + 1, tick: 0 } })
}

export function duplicateBar() {
  const index = useStore.getState().cursor.measureIndex
  take(duplicateMeasure(projectOf(useStore.getState()), index))
}

export function requestDeleteBar() {
  const state = useStore.getState()
  const measure = projectOf(state).measures[state.cursor.measureIndex]
  if (!measure) return
  if (measure.notes.length === 0) {
    take(deleteMeasure(projectOf(state), state.cursor.measureIndex))
    return
  }
  useStore.setState({ dialog: { type: 'confirm-delete-measure', index: state.cursor.measureIndex } })
}

export function confirmDeleteBar() {
  const dialog = useStore.getState().dialog
  if (!dialog || dialog.type !== 'confirm-delete-measure') return
  take(deleteMeasure(projectOf(useStore.getState()), dialog.index))
  useStore.setState({ dialog: null })
}

export function nudgeBar(direction: -1 | 1) {
  const index = useStore.getState().cursor.measureIndex
  const project = moveMeasure(projectOf(useStore.getState()), index, direction)
  if (project === projectOf(useStore.getState())) return
  commit(project)
  useStore.setState((state) => ({ cursor: { ...state.cursor, measureIndex: index + direction } }))
}

export function setLyricHere(text: string) {
  const state = useStore.getState()
  commit(setLyric(projectOf(state), state.cursor.measureIndex, state.cursor.tick, text), 'lyric')
}

export function removeSection() {
  const state = useStore.getState()
  const index = state.cursor.measureIndex
  if (!sectionStartsAt(projectOf(state), index)) return
  commit(setSection(projectOf(state), index, ''))
  useStore.setState({ dialog: null })
}

export function deleteSectionBars() {
  const state = useStore.getState()
  const project = projectOf(state)
  const range = containerRange(project, state.cursor.measureIndex)
  if (!range) return
  const count = range.end - range.start
  if (project.measures.length - count < 1) {
    useStore.setState({ banner: { tone: 'error', text: 'A score needs at least one measure.' } })
    return
  }
  let next = project
  for (let index = range.end - 1; index >= range.start; index -= 1) {
    const result = deleteMeasure(next, index)
    if (!result.ok) {
      useStore.setState({ banner: { tone: 'error', text: result.error } })
      return
    }
    next = result.project
  }
  commit(next)
  useStore.setState({
    dialog: null,
    cursor: { ...useStore.getState().cursor, measureIndex: Math.min(range.start, next.measures.length - 1), tick: 0 },
  })
}

export function saveSection(name: string, color?: string, inPlace = false) {
  const state = useStore.getState()
  let project = projectOf(state)
  let index = state.cursor.measureIndex
  const naming = name.trim().length > 0
  const here = project.measures[index]
  if (!inPlace && naming && here && !sectionStartsAt(project, index) && here.notes.length > 0) {
    project = addMeasure(project, index)
    index += 1
  }
  commit(setSection(project, index, name, color))
  useStore.setState({
    dialog: null,
    cursor: { ...useStore.getState().cursor, measureIndex: index, tick: 0 },
  })
}

export function editMeta(patch: Partial<Pick<Project, 'title' | 'artist' | 'subtitle'>>) {
  const key = patch.title !== undefined ? 'title' : patch.artist !== undefined ? 'artist' : 'subtitle'
  commit(updateMeta(projectOf(useStore.getState()), patch), key)
}

export function editTempo(tempo: number, measureOnly: boolean) {
  const index = measureOnly ? useStore.getState().cursor.measureIndex : null
  take(setTempo(projectOf(useStore.getState()), tempo, index), measureOnly ? 'measure-tempo' : 'tempo')
}

export function clearTempoHere() {
  const index = useStore.getState().cursor.measureIndex
  commit(clearMeasureTempo(projectOf(useStore.getState()), index))
}

export function editMeter(signature: TimeSignature, measureOnly: boolean) {
  const measureIndex = measureOnly ? useStore.getState().cursor.measureIndex : null
  const result = setTimeSignature(projectOf(useStore.getState()), signature, measureIndex, false)
  if (!result.ok) {
    useStore.setState({ dialog: { type: 'confirm-meter', signature, measureIndex, message: result.error } })
    return
  }
  take(result)
}

export function confirmMeter() {
  const dialog = useStore.getState().dialog
  if (!dialog || dialog.type !== 'confirm-meter') return
  take(setTimeSignature(projectOf(useStore.getState()), dialog.signature, dialog.measureIndex, true))
  useStore.setState({ dialog: null })
}

export function editCapo(capo: number) {
  take(setCapo(projectOf(useStore.getState()), capo), 'capo')
}

export function editMaxFret(maxFret: number) {
  take(setMaxFret(projectOf(useStore.getState()), maxFret), 'max-fret')
}

export function editStringName(stringId: string, name: string) {
  take(renameString(projectOf(useStore.getState()), stringId, name), `name:${stringId}`)
}

export function editStringPitch(stringId: string, pitch: Pitch) {
  take(setStringPitch(projectOf(useStore.getState()), stringId, pitch), `pitch:${stringId}`)
}

export function requestAddString(edge: 'top' | 'bottom') {
  const result = addString(projectOf(useStore.getState()), edge)
  if (!take(result)) return
  if (edge === 'top') {
    useStore.setState((state) => ({ cursor: { ...state.cursor, stringIndex: state.cursor.stringIndex + 1 } }))
  }
}

export function requestRemoveString(stringId: string) {
  const project = projectOf(useStore.getState())
  const count = countNotesOnString(project, stringId)
  const string = project.instrument.strings.find((item) => item.id === stringId)
  if (count > 0) {
    useStore.setState({
      dialog: { type: 'confirm-remove-string', stringId, noteCount: count, name: string ? pitchClass(string.pitch) : 'string' },
    })
    return
  }
  take(removeString(project, stringId, true))
}

export function confirmRemoveString() {
  const dialog = useStore.getState().dialog
  if (!dialog || dialog.type !== 'confirm-remove-string') return
  take(removeString(projectOf(useStore.getState()), dialog.stringId, true))
  useStore.setState({ dialog: null })
}

export function requestMoveString(index: number, direction: -1 | 1) {
  const project = moveString(projectOf(useStore.getState()), index, direction)
  if (project === projectOf(useStore.getState())) return
  commit(project)
}

export function requestPreset(presetId: string) {
  const preset = findPreset(presetId)
  if (!preset) return
  const project = projectOf(useStore.getState())
  const lost = notesLostForPreset(project, preset)
  if (lost > 0) {
    useStore.setState({ dialog: { type: 'confirm-preset', presetId, noteCount: lost, name: preset.name } })
    return
  }
  take(applyTuning(project, preset, true))
}

export function confirmPreset() {
  const dialog = useStore.getState().dialog
  if (!dialog || dialog.type !== 'confirm-preset') return
  const preset = findPreset(dialog.presetId)
  if (!preset) return
  take(applyTuning(projectOf(useStore.getState()), preset, true))
  useStore.setState({ dialog: null })
}

function findPreset(id: string): TuningPreset | undefined {
  return TUNING_PRESETS.find((item) => item.id === id) ?? useStore.getState().customPresets.find((item) => item.id === id)
}

export async function savePreset(name: string) {
  const trimmed = name.trim().slice(0, 40)
  if (!trimmed) {
    useStore.setState({ banner: { tone: 'error', text: 'Give the tuning a name before saving it.' } })
    return
  }
  const project = projectOf(useStore.getState())
  const preset: TuningPreset = {
    id: uid('tune'),
    name: trimmed,
    builtin: false,
    family: project.instrument.family,
    strings: project.instrument.strings.map((string) => ({
      name: string.name,
      pitch: { ...string.pitch },
    })),
  }
  try {
    await repo.putPreset(preset)
    useStore.setState({ customPresets: await repo.listPresets(), dialog: null, banner: { tone: 'info', text: `Saved tuning “${trimmed}”.` } })
  } catch {
    useStore.setState({ banner: { tone: 'error', text: 'The tuning could not be saved.' } })
  }
}

export async function deletePreset(id: string) {
  await repo.deletePreset(id)
  useStore.setState({ customPresets: await repo.listPresets() })
}

export function toggleLoop() {
  useStore.setState((state) => ({ playback: { ...state.playback, loop: !state.playback.loop } }))
}

export function setLoopBound(edge: 'start' | 'end', measureNumber: number) {
  useStore.setState((state) => {
    const max = state.history.present.measures.length
    const value = clamp(measureNumber, 1, max) - 1
    const loopStart = edge === 'start' ? Math.min(value, state.playback.loopEnd) : state.playback.loopStart
    const loopEnd = edge === 'end' ? Math.max(value, state.playback.loopStart) : state.playback.loopEnd
    return { playback: { ...state.playback, loop: true, loopStart, loopEnd } }
  })
}

export function setLoopFromMeasure(index: number, edge: 'start' | 'end') {
  setLoopBound(edge, index + 1)
}

export function setSpeed(speed: number) {
  useStore.setState((state) => ({ playback: { ...state.playback, speed } }))
}

export function setVolume(volume: number) {
  useStore.setState((state) => ({ playback: { ...state.playback, volume: clamp(volume, 0, 1), muted: volume === 0 } }))
}

export function toggleMute() {
  useStore.setState((state) => ({ playback: { ...state.playback, muted: !state.playback.muted } }))
}

export function toggleMetronome() {
  useStore.setState((state) => ({ playback: { ...state.playback, metronome: !state.playback.metronome } }))
}

export function toggleRhythm() {
  useStore.setState((state) => ({ showRhythm: !state.showRhythm }))
}

export function toggleDensity() {
  useStore.setState((state) => ({ density: state.density === 'compact' ? 'comfortable' : 'compact' }))
}

export function setZoom(zoom: number) {
  useStore.setState({ zoom: clamp(zoom, 0.8, 2) })
}

export function playToggle() {
  const state = useStore.getState()
  if (state.playback.status === 'playing') engine.pause()
  else if (state.playback.status === 'paused') engine.play()
  else playFrom(state.cursor.measureIndex)
}

export function playFrom(measureIndex: number) {
  const tick = measureStartTicks(projectOf(useStore.getState()))[measureIndex] ?? 0
  engine.play(tick)
}

export function playFromTick(tick: number) {
  engine.play(Math.max(0, Math.round(tick)))
}

export function stopPlayback() {
  stopFileAudio()
  useStore.setState({ playingFileId: null })
  engine.stop()
}

export function goScreen(screen: Screen) {
  stopFileAudio()
  useStore.setState({ playingFileId: null, screen })
  if (screen !== 'editor') engine.stop()
}

export async function openSong(id: string, screen: Screen = 'editor') {
  await saveNow()
  const project = await repo.get(id)
  if (!project) {
    useStore.setState({ banner: { tone: 'error', text: 'That song is no longer in the library.' } })
    return
  }
  engine.stop()
  useStore.setState({
    history: createHistory(project),
    cursor: { measureIndex: 0, stringIndex: Math.max(0, project.instrument.strings.length - 1), tick: 0 },
    selectedNoteIds: [],
    fretBuffer: '',
    banner: null,
    screen,
    playingFileId: null,
    sidebar: window.innerWidth >= 1024 ? useStore.getState().sidebar : false,
  })
  await repo.setKv('lastProjectId', id)
}

export async function createSong(input: { title: string; artist: string; subtitle: string; presetId: string; tempo: number }) {
  await saveNow()
  const project = createBlankProject(input.presetId, input.title.trim() || 'Untitled')
  project.artist = input.artist.trim().slice(0, 120)
  project.subtitle = input.subtitle.trim().slice(0, 160)
  project.tempo = clampBpm(input.tempo)
  project.updatedAt = Date.now()
  await repo.put(project)
  engine.stop()
  useStore.setState({
    history: createHistory(project),
    library: await repo.list(),
    dialog: null,
    cursor: { measureIndex: 0, stringIndex: Math.max(0, project.instrument.strings.length - 1), tick: 0 },
    selectedNoteIds: [],
    saveStatus: 'saved',
    screen: 'editor',
  })
  await repo.setKv('lastProjectId', project.id)
}

export function selectFolder(id: string | null) {
  useStore.setState({ activeFolderId: id, screen: 'library' })
}

export async function createFolder(input: { name: string; type: string; description: string; color: string }) {
  const color = FOLDER_COLORS.some((entry) => entry.id === input.color) ? input.color as FolderColorId : FOLDER_COLORS[0].id
  const folder: Folder = {
    id: uid('folder'),
    name: input.name.trim() || 'Folder',
    type: isFolderType(input.type) ? input.type : FOLDER_TYPES[0],
    description: input.description.trim().slice(0, 160),
    color,
    createdAt: Date.now(),
  }
  const folders = [...useStore.getState().folders, folder]
  try {
    await repo.setKv('folders', folders)
  } catch {
    useStore.setState({ banner: { tone: 'error', text: 'The folder could not be saved.' } })
    return
  }
  useStore.setState({ folders, activeFolderId: folder.id, screen: 'library', dialog: null })
}

export async function removeFolder(id: string) {
  const state = useStore.getState()
  const folders = state.folders.filter((folder) => folder.id !== id)
  const songFolders = { ...state.songFolders }
  for (const [songId, folderId] of Object.entries(songFolders)) {
    if (folderId === id) delete songFolders[songId]
  }
  for (const file of state.files) {
    if (file.folderId === id) await repo.deleteFile(file.id)
  }
  await repo.setKv('folders', folders)
  await repo.setKv('songFolders', songFolders)
  useStore.setState({
    folders,
    songFolders,
    files: state.files.filter((file) => file.folderId !== id),
    activeFolderId: state.activeFolderId === id ? null : state.activeFolderId,
  })
}

export async function assignSong(songId: string, folderId: string | null) {
  const songFolders = { ...useStore.getState().songFolders }
  if (folderId) songFolders[songId] = folderId
  else delete songFolders[songId]
  await repo.setKv('songFolders', songFolders)
  useStore.setState({ songFolders })
}

export async function renameSong(id: string, title: string) {
  const name = title.trim().slice(0, 120) || 'Untitled'
  const state = useStore.getState()
  useStore.setState({
    library: state.library.map((song) => (song.id === id ? { ...song, title: name } : song)),
  })
  if (state.history.present.id === id) {
    commit(updateMeta(state.history.present, { title: name }), 'title')
    return
  }
  const project = await repo.get(id)
  if (!project) return
  await repo.put({ ...project, title: name, updatedAt: Date.now() })
  useStore.setState({ library: await repo.list() })
}

export async function uploadIntoFolder(folderId: string, file: File) {
  if (file.name.toLowerCase().endsWith('.json')) {
    try {
      const parsed = JSON.parse(await file.text())
      const result = parseProjectFile(parsed)
      if (result.ok) {
        const project = { ...result.project, id: uid('song'), updatedAt: Date.now() }
        await repo.put(project)
        const songFolders = { ...useStore.getState().songFolders, [project.id]: folderId }
        await repo.setKv('songFolders', songFolders)
        useStore.setState({ library: await repo.list(), songFolders, banner: { tone: 'info', text: `Added “${project.title}” to the folder.` } })
        return
      }
    } catch {
      useStore.setState({ banner: { tone: 'error', text: 'That JSON file could not be read.' } })
      return
    }
  }
  const bytes = await file.arrayBuffer()
  await repo.putFile({
    id: uid('file'),
    folderId,
    name: file.name,
    mime: file.type || 'application/octet-stream',
    createdAt: Date.now(),
    bytes,
  })
  useStore.setState({ files: await repo.listFiles(), banner: { tone: 'info', text: `Uploaded “${file.name}”.` } })
}

export async function removeLibraryFile(id: string) {
  if (useStore.getState().playingFileId === id) stopFileAudio()
  await repo.deleteFile(id)
  useStore.setState({ files: await repo.listFiles(), playingFileId: useStore.getState().playingFileId === id ? null : useStore.getState().playingFileId })
}

export async function playLibraryFile(id: string) {
  const file = await repo.getFile(id)
  if (!file) return
  engine.stop()
  stopFileAudio()
  fileUrl = URL.createObjectURL(new Blob([file.bytes], { type: file.mime || 'application/octet-stream' }))
  fileAudio = new Audio(fileUrl)
  fileAudio.onended = () => useStore.setState((state) => ({ playback: { ...state.playback, status: 'stopped' }, playingFileId: null }))
  try {
    await fileAudio.play()
  } catch {
    useStore.setState({ banner: { tone: 'error', text: 'That file could not be played.' } })
    return
  }
  useStore.setState((state) => ({ playingFileId: id, playback: { ...state.playback, status: 'playing' } }))
}

export function toggleHeard() {
  const state = useStore.getState()
  if (state.playingFileId && fileAudio) {
    if (fileAudio.paused) {
      void fileAudio.play()
      useStore.setState({ playback: { ...state.playback, status: 'playing' } })
    } else {
      fileAudio.pause()
      useStore.setState({ playback: { ...state.playback, status: 'paused' } })
    }
    return
  }
  playToggle()
}

export async function downloadLibraryFile(id: string) {
  const file = await repo.getFile(id)
  if (!file) return
  const url = URL.createObjectURL(new Blob([file.bytes], { type: file.mime || 'application/octet-stream' }))
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  URL.revokeObjectURL(url)
}

export function askDeleteSong(id: string) {
  const song = useStore.getState().library.find((item) => item.id === id)
  useStore.setState({ dialog: { type: 'confirm-delete-song', id, title: song?.title ?? 'this song' } })
}

export async function confirmDeleteSong() {
  const dialog = useStore.getState().dialog
  if (!dialog || dialog.type !== 'confirm-delete-song') return
  removedSongIds.add(dialog.id)
  window.clearTimeout(saveTimer)
  await repo.delete(dialog.id)
  let library = await repo.list()
  let project = projectOf(useStore.getState())
  if (library.length === 0) {
    project = createBlankProject()
    useStore.setState({ history: createHistory(project) })
  } else if (project.id === dialog.id) {
    const next = await repo.get(library[0].id)
    if (next) {
      project = next
      useStore.setState({ history: createHistory(next) })
    }
  }
  engine.stop()
  const songFolders = { ...useStore.getState().songFolders }
  delete songFolders[dialog.id]
  await repo.setKv('songFolders', songFolders)
  useStore.setState({ library, songFolders, dialog: null, saveStatus: 'saved' })
  const open = projectOf(useStore.getState())
  await repo.setKv('lastProjectId', library.some((song) => song.id === open.id) ? open.id : '')
}

export async function duplicateSong(id: string) {
  const project = await repo.get(id)
  if (!project) return
  const copy = duplicateProject(project)
  await repo.put(copy)
  useStore.setState({ library: await repo.list(), banner: { tone: 'info', text: `Duplicated “${project.title}”.` } })
}

export function downloadProject() {
  const project = projectOf(useStore.getState())
  downloadText(`${slug(project.title)}.tabsnote.json`, JSON.stringify(exportEnvelope(project), null, 2), 'application/json')
}

export async function downloadSongJson(id: string) {
  const project = await repo.get(id)
  if (!project) return
  downloadText(`${slug(project.title)}.tabsnote.json`, JSON.stringify(exportEnvelope(project), null, 2), 'application/json')
}

export async function downloadSongAscii(id: string) {
  const project = await repo.get(id)
  if (!project) return
  downloadText(`${slug(project.title)}.tab.txt`, exportAscii(project), 'text/plain')
}

export async function importProjectFile(file: File) {
  let parsed: unknown
  try {
    parsed = JSON.parse(await file.text())
  } catch {
    useStore.setState({ dialog: { type: 'message', title: 'Import failed', body: 'That file is not valid JSON.' } })
    return
  }
  const result = parseProjectFile(parsed)
  if (!result.ok) {
    useStore.setState({ dialog: { type: 'message', title: 'Import failed', body: result.error } })
    return
  }
  const project = { ...result.project, id: uid('song'), updatedAt: Date.now() }
  await repo.put(project)
  engine.stop()
  useStore.setState({
    history: createHistory(project),
    library: await repo.list(),
    dialog: null,
    banner: result.warnings.length ? { tone: 'info', text: result.warnings.join(' ') } : { tone: 'info', text: `Opened “${project.title}”.` },
    cursor: { measureIndex: 0, stringIndex: Math.max(0, project.instrument.strings.length - 1), tick: 0 },
    selectedNoteIds: [],
    saveStatus: 'saved',
    screen: 'editor',
  })
  await repo.setKv('lastProjectId', project.id)
}

export function downloadAscii() {
  const project = projectOf(useStore.getState())
  downloadText(`${slug(project.title)}.tab.txt`, exportAscii(project), 'text/plain')
}

export async function importAsciiFile(file: File) {
  const text = await file.text()
  const result = importAscii(text, projectOf(useStore.getState()))
  if (!result.ok) {
    useStore.setState({ dialog: { type: 'message', title: 'ASCII import failed', body: result.error } })
    return
  }
  const project = projectOf(useStore.getState())
  commit({ ...project, measures: result.measures.length ? result.measures : project.measures })
  useStore.setState({
    screen: 'editor',
    banner: {
      tone: 'info',
      text: result.warnings[0] ?? `Imported ${result.measures.length} measures.`,
    },
  })
}

export function escapeEditor() {
  const state = useStore.getState()
  if (state.dialog) {
    useStore.setState({ dialog: null })
    return
  }
  if (state.fretBuffer) {
    window.clearTimeout(bufferTimer)
    useStore.setState({ fretBuffer: '' })
    return
  }
  useStore.setState({ selectedNoteIds: [], anchor: null })
}

function idsInRange(project: Project, a: Cursor, b: Cursor): string[] {
  const starts = measureStartTicks(project)
  const aAbs = (starts[a.measureIndex] ?? 0) + a.tick
  const bAbs = (starts[b.measureIndex] ?? 0) + b.tick
  const lo = Math.min(aAbs, bAbs)
  const hi = Math.max(aAbs, bAbs)
  const s0 = Math.min(a.stringIndex, b.stringIndex)
  const s1 = Math.max(a.stringIndex, b.stringIndex)
  const ids: string[] = []
  project.measures.forEach((measure, index) => {
    for (const note of measure.notes) {
      if (note.rest || !note.stringId) continue
      const stringIndex = project.instrument.strings.findIndex((string) => string.id === note.stringId)
      const abs = starts[index] + note.tick
      if (stringIndex >= s0 && stringIndex <= s1 && abs >= lo && abs <= hi) ids.push(note.id)
    }
  })
  return ids
}

export function downloadText(filename: string, contents: string, mime: string) {
  const blob = new Blob([contents], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export function slug(title: string): string {
  const clean = title.normalize('NFKD').replace(/[^\w\s-]+/g, '').trim().replace(/\s+/g, '-').slice(0, 80)
  return clean || 'tabsnote'
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
