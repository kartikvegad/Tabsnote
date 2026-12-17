import { tuningLowToHigh } from '../model/score'
import type { TuningPreset } from '../model/presets'
import type { Project } from '../model/types'

export interface SongSummary {
  id: string
  title: string
  artist: string
  updatedAt: number
  tempo: number
  stringCount: number
  tuning: string
  family: string
  subtitle: string
  measureCount: number
  /** Top string first, matching the staff. */
  stringNames: string[]
  /** Each column is one beat, top string first. Empty cells are blank. */
  columns: string[][]
}

const PREVIEW_COLUMNS = 6

export function summarize(project: Project): SongSummary {
  const strings = project.instrument.strings
  const columns: string[][] = []
  for (const measure of project.measures) {
    const ticks = [...new Set(measure.notes.map((note) => note.tick))].sort((a, b) => a - b)
    for (const tick of ticks) {
      const at = measure.notes.filter((note) => note.tick === tick)
      if (at.every((note) => note.rest || !note.stringId)) continue
      const column = strings.map((string) => {
        const note = at.find((item) => item.stringId === string.id && !item.rest)
        if (!note) return ''
        if (note.techniques.some((technique) => technique.type === 'dead')) return 'x'
        return note.fret == null ? '' : String(note.fret)
      })
      if (column.every((cell) => cell === '')) continue
      columns.push(column)
      if (columns.length >= PREVIEW_COLUMNS) break
    }
    if (columns.length >= PREVIEW_COLUMNS) break
  }
  return {
    id: project.id,
    title: project.title || 'Untitled',
    artist: project.artist,
    updatedAt: project.updatedAt,
    tempo: project.tempo,
    stringCount: strings.length,
    tuning: tuningLowToHigh(project),
    family: project.instrument.family,
    subtitle: project.subtitle,
    measureCount: project.measures.length,
    stringNames: strings.map((string) => string.name),
    columns,
  }
}

export interface LibraryFileMeta {
  id: string
  folderId: string
  name: string
  mime: string
  createdAt: number
}

export interface StoredFile extends LibraryFileMeta {
  bytes: ArrayBuffer
}

export interface SongRepository {
  kind: 'indexeddb' | 'memory'
  list(): Promise<SongSummary[]>
  get(id: string): Promise<Project | null>
  put(project: Project): Promise<void>
  delete(id: string): Promise<void>
  listPresets(): Promise<TuningPreset[]>
  putPreset(preset: TuningPreset): Promise<void>
  deletePreset(id: string): Promise<void>
  listFiles(): Promise<LibraryFileMeta[]>
  getFile(id: string): Promise<StoredFile | null>
  putFile(file: StoredFile): Promise<void>
  deleteFile(id: string): Promise<void>
  getKv(key: string): Promise<unknown>
  setKv(key: string, value: unknown): Promise<void>
}

export function memoryRepository(): SongRepository {
  const songs = new Map<string, Project>()
  const presets = new Map<string, TuningPreset>()
  const files = new Map<string, StoredFile>()
  const kv = new Map<string, unknown>()
  return {
    kind: 'memory',
    async list() {
      return [...songs.values()].map(summarize).sort((a, b) => b.updatedAt - a.updatedAt)
    },
    async get(id) {
      const song = songs.get(id)
      return song ? structuredClone(song) : null
    },
    async put(project) {
      songs.set(project.id, structuredClone(project))
    },
    async delete(id) {
      songs.delete(id)
    },
    async listPresets() {
      return [...presets.values()].map((preset) => structuredClone(preset))
    },
    async putPreset(preset) {
      presets.set(preset.id, structuredClone(preset))
    },
    async deletePreset(id) {
      presets.delete(id)
    },
    async listFiles() {
      return [...files.values()].map((file) => ({ id: file.id, folderId: file.folderId, name: file.name, mime: file.mime, createdAt: file.createdAt })).sort((a, b) => b.createdAt - a.createdAt)
    },
    async getFile(id) {
      const file = files.get(id)
      return file ? { ...file, bytes: file.bytes.slice(0) } : null
    },
    async putFile(file) {
      files.set(file.id, { ...file, bytes: file.bytes.slice(0) })
    },
    async deleteFile(id) {
      files.delete(id)
    },
    async getKv(key) {
      return kv.get(key) ?? null
    },
    async setKv(key, value) {
      kv.set(key, value)
    },
  }
}

export function indexedDbRepository(): Promise<SongRepository> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('tabsnote', 2)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('songs')) db.createObjectStore('songs', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('presets')) db.createObjectStore('presets', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'key' })
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'id' })
    }
    request.onerror = () => reject(request.error ?? new Error('IndexedDB did not open.'))
    request.onsuccess = () => {
      const db = request.result
      resolve({
        kind: 'indexeddb',
        list: async () => (await all<Project>(db, 'songs')).map(summarize).sort((a, b) => b.updatedAt - a.updatedAt),
        get: (id) => one<Project>(db, 'songs', id),
        put: (project) => write(db, 'songs', project),
        delete: (id) => remove(db, 'songs', id),
        listPresets: () => all<TuningPreset>(db, 'presets'),
        putPreset: (preset) => write(db, 'presets', preset),
        deletePreset: (id) => remove(db, 'presets', id),
        listFiles: async () => (await all<StoredFile>(db, 'files')).map((file) => ({ id: file.id, folderId: file.folderId, name: file.name, mime: file.mime, createdAt: file.createdAt })).sort((a, b) => b.createdAt - a.createdAt),
        getFile: (id) => one<StoredFile>(db, 'files', id),
        putFile: (file) => write(db, 'files', file),
        deleteFile: (id) => remove(db, 'files', id),
        getKv: async (key) => {
          const row = await one<{ key: string; value: unknown }>(db, 'kv', key)
          return row?.value ?? null
        },
        setKv: (key, value) => write(db, 'kv', { key, value }),
      })
    }
  })
}

function tx(db: IDBDatabase, store: string, mode: IDBTransactionMode): IDBObjectStore {
  return db.transaction(store, mode).objectStore(store)
}

function all<T>(db: IDBDatabase, store: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const request = tx(db, store, 'readonly').getAll()
    request.onsuccess = () => resolve(request.result as T[])
    request.onerror = () => reject(request.error)
  })
}

function one<T>(db: IDBDatabase, store: string, key: string): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const request = tx(db, store, 'readonly').get(key)
    request.onsuccess = () => resolve((request.result as T | undefined) ?? null)
    request.onerror = () => reject(request.error)
  })
}

function write(db: IDBDatabase, store: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = tx(db, store, 'readwrite').put(value)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
  })
}

function remove(db: IDBDatabase, store: string, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = tx(db, store, 'readwrite').delete(key)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
  })
}
