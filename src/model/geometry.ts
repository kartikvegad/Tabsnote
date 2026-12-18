import { sectionStartsAt } from './score'
import { measureLength, snapTick } from './timing'
import type { Note, Project } from './types'

export interface MeasureBox {
  index: number
  id: string
  x: number
  width: number
  ticks: number
  startTick: number
  systemTop: number
  staffTop: number
  systemHeight: number
  banner: number
}

export interface SectionBox {
  start: number
  end: number
  name: string | null
  color: string | null
  top: number
  bottom: number
}

export interface EditorLayout {
  rowH: number
  pxPerTick: number
  labelW: number
  sectionH: number
  numberH: number
  lyricH: number
  width: number
  height: number
  stringCount: number
  measures: MeasureBox[]
  blocks: SectionBox[]
}

export function quarterPixels(zoom: number): number {
  return 128 * zoom
}

const LABEL = 56
const NUMBER_H = 18
const LYRIC_H = 18
const RHYTHM_H = 14
const BANNER = 26
const GAP = 28
const EDGE = 12
const BLOCK_PAD_TOP = 8
const BLOCK_PAD_BOTTOM = 16
const BLOCK_GAP = 20

export function buildEditorLayout(
  project: Project,
  zoom: number,
  density: 'compact' | 'comfortable',
  showRhythm: boolean,
  viewportWidth: number,
): EditorLayout {
  const rowH = density === 'compact' ? 22 : 26
  const pxPerTick = quarterPixels(zoom) / 960
  const stringCount = project.instrument.strings.length
  const head = NUMBER_H + (showRhythm ? RHYTHM_H : 0) + LYRIC_H
  const systemHeight = head + stringCount * rowH
  const width = Math.max(LABEL + 140, viewportWidth)
  const usable = width - LABEL
  const measures: MeasureBox[] = []
  let x = LABEL
  let systemTop = EDGE + BLOCK_PAD_TOP
  let startTick = 0
  let banner = 0
  let lineHeight = systemHeight
  for (let index = 0; index < project.measures.length; index += 1) {
    const measure = project.measures[index]
    const ticks = measureLength(project, measure)
    let barWidth = Math.max(160, ticks * pxPerTick)
    if (barWidth > usable) barWidth = usable
    const section = Boolean(sectionStartsAt(project, index))
    if (x > LABEL && (x + barWidth > width - 4 || (section && index > 0))) {
      const nextSection = section && index > 0
      systemTop += lineHeight + (nextSection ? BLOCK_PAD_BOTTOM + BLOCK_GAP + BLOCK_PAD_TOP : GAP)
      x = LABEL
    }
    if (x === LABEL) {
      banner = section ? BANNER : 0
      lineHeight = systemHeight + banner
    }
    measures.push({
      index,
      id: measure.id,
      x,
      width: barWidth,
      ticks,
      startTick,
      systemTop,
      staffTop: systemTop + banner + head,
      systemHeight: lineHeight,
      banner,
    })
    x += barWidth
    startTick += ticks
  }
  const blocks = sectionBlocks(project, measures)
  const last = measures[measures.length - 1]
  const height = last ? last.systemTop + last.systemHeight + BLOCK_PAD_BOTTOM + EDGE : 220
  return {
    rowH,
    pxPerTick,
    labelW: LABEL,
    sectionH: 0,
    numberH: NUMBER_H,
    lyricH: LYRIC_H,
    width,
    height,
    stringCount,
    measures,
    blocks,
  }
}

function sectionBlocks(project: Project, measures: MeasureBox[]): SectionBox[] {
  if (measures.length === 0) return []
  const blocks: SectionBox[] = []
  let start = 0
  for (let index = 1; index <= measures.length; index += 1) {
    if (index < measures.length && !sectionStartsAt(project, index)) continue
    const first = measures[start]
    const last = measures[index - 1]
    const section = (project.sections ?? []).find((item) => item.measureId === project.measures[start]?.id)
    blocks.push({
      start,
      end: index,
      name: section?.name ?? null,
      color: section?.color ?? null,
      top: first.systemTop - BLOCK_PAD_TOP,
      bottom: last.systemTop + last.systemHeight + BLOCK_PAD_BOTTOM,
    })
    start = index
  }
  return blocks
}

export interface Hit {
  kind: 'staff' | 'measure-number' | 'lyric' | 'section'
  measureIndex: number
  stringIndex: number
  tick: number
  noteId: string | null
}

export function hitTest(
  project: Project,
  layout: EditorLayout,
  x: number,
  y: number,
  grid: number,
  preferredString = 0,
): Hit | null {
  if (layout.measures.length === 0) return null
  const blockAt = (measureIndex: number) => layout.blocks.find((block) => measureIndex >= block.start && measureIndex < block.end)
  const row = layout.measures.filter((item) => y >= item.systemTop && y < item.systemTop + item.systemHeight)
  if (row.length === 0) {
    const block = layout.blocks.find((item) => y >= item.top && y < item.bottom)
    if (!block) return null
    return { kind: 'section', measureIndex: block.start, stringIndex: clamp(preferredString, 0, Math.max(0, layout.stringCount - 1)), tick: 0, noteId: null }
  }
  const stringIndex = clamp(preferredString, 0, Math.max(0, layout.stringCount - 1))
  const spanned = row.find((item) => x >= item.x && x < item.x + item.width)
  if (!spanned) {
    const edge = x < row[0].x ? row[0] : row[row.length - 1]
    const owner = blockAt(edge.index)?.start ?? edge.index
    return { kind: 'section', measureIndex: owner, stringIndex, tick: 0, noteId: null }
  }
  const measure = spanned
  const owner = blockAt(measure.index)?.start ?? measure.index
  const local = Math.max(0, x - measure.x)
  const raw = local / layout.pxPerTick
  const bannerBottom = measure.systemTop + measure.banner
  if (measure.banner > 0 && y < bannerBottom) {
    return { kind: 'section', measureIndex: owner, stringIndex, tick: 0, noteId: null }
  }
  const numberBottom = bannerBottom + layout.numberH
  if (y < numberBottom) {
    return { kind: 'measure-number', measureIndex: measure.index, stringIndex, tick: 0, noteId: null }
  }
  if (y < measure.staffTop) {
    const tick = snapTick(raw, grid, measure.ticks)
    return { kind: 'lyric', measureIndex: measure.index, stringIndex, tick, noteId: null }
  }
  const onString = clamp(Math.floor((y - measure.staffTop) / layout.rowH), 0, Math.max(0, layout.stringCount - 1))
  const stringId = project.instrument.strings[onString]?.id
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
  return { kind: 'staff', measureIndex: measure.index, stringIndex: onString, tick, noteId: note?.id ?? null }
}

export function cursorX(layout: EditorLayout, measureIndex: number, tick: number): number {
  const measure = layout.measures[measureIndex]
  if (!measure) return 0
  return measure.x + tick * layout.pxPerTick
}

export function tickToX(layout: EditorLayout, absoluteTick: number): number {
  return tickBox(layout, absoluteTick)?.x ?? 0
}

export interface TickBox {
  x: number
  top: number
  bottom: number
  staffTop: number
  staffBottom: number
}

export function tickBox(layout: EditorLayout, absoluteTick: number): TickBox | null {
  const measure = layout.measures.find((item) => absoluteTick >= item.startTick && absoluteTick < item.startTick + item.ticks)
    ?? layout.measures[layout.measures.length - 1]
  if (!measure) return null
  return {
    x: measure.x + (absoluteTick - measure.startTick) * layout.pxPerTick,
    top: measure.systemTop,
    bottom: measure.systemTop + measure.systemHeight,
    staffTop: measure.staffTop,
    staffBottom: measure.staffTop + layout.stringCount * layout.rowH,
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
