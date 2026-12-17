import { measureLength, snapTick } from './timing'
import type { Note, Project } from './types'

export interface EditorLayout {
  rowH: number
  pxPerTick: number
  top: number
  width: number
  height: number
  measures: {
    index: number
    id: string
    x: number
    width: number
    ticks: number
    startTick: number
  }[]
}

export function quarterPixels(zoom: number): number {
  return 72 * zoom
}

export function buildEditorLayout(
  project: Project,
  zoom: number,
  density: 'compact' | 'comfortable',
  showRhythm: boolean,
): EditorLayout {
  const rowH = density === 'compact' ? 24 : 32
  const pxPerTick = quarterPixels(zoom) / 960
  const top = 22 + (showRhythm ? 16 : 0)
  let x = 0
  let startTick = 0
  const measures = project.measures.map((measure, index) => {
    const ticks = measureLength(project, measure)
    const width = Math.max(88, ticks * pxPerTick)
    const item = { index, id: measure.id, x, width, ticks, startTick }
    x += width
    startTick += ticks
    return item
  })
  return {
    rowH,
    pxPerTick,
    top,
    width: Math.max(x, 1),
    height: top + project.instrument.strings.length * rowH + 18,
    measures,
  }
}

export interface Hit {
  kind: 'staff' | 'measure-number'
  measureIndex: number
  stringIndex: number
  tick: number
  noteId: string | null
}

export function hitTest(project: Project, layout: EditorLayout, x: number, y: number, grid: number): Hit | null {
  if (layout.measures.length === 0) return null
  const measure = layout.measures.find((item) => x >= item.x && x < item.x + item.width) ?? layout.measures[layout.measures.length - 1]
  const stringCount = project.instrument.strings.length
  if (y < 18) {
    return { kind: 'measure-number', measureIndex: measure.index, stringIndex: 0, tick: 0, noteId: null }
  }
  const stringIndex = clamp(Math.floor((y - layout.top) / layout.rowH), 0, stringCount - 1)
  const local = Math.max(0, x - measure.x)
  const raw = local / layout.pxPerTick
  const stringId = project.instrument.strings[stringIndex]?.id
  let note: Note | null = null
  let best = 14
  for (const candidate of project.measures[measure.index].notes) {
    if (candidate.rest || candidate.stringId !== stringId) continue
    const dist = Math.abs(candidate.tick * layout.pxPerTick - local)
    if (dist <= best) {
      best = dist
      note = candidate
    }
  }
  const tick = note ? note.tick : snapTick(raw, grid, measure.ticks)
  return { kind: 'staff', measureIndex: measure.index, stringIndex, tick, noteId: note?.id ?? null }
}

export function cursorX(layout: EditorLayout, measureIndex: number, tick: number): number {
  const measure = layout.measures[measureIndex]
  if (!measure) return 0
  return measure.x + tick * layout.pxPerTick
}

export function tickToX(layout: EditorLayout, absoluteTick: number): number {
  const measure = layout.measures.find((item) => absoluteTick >= item.startTick && absoluteTick < item.startTick + item.ticks)
    ?? layout.measures[layout.measures.length - 1]
  if (!measure) return 0
  return measure.x + (absoluteTick - measure.startTick) * layout.pxPerTick
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
