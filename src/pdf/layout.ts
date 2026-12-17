import { formatPitch } from '../model/pitch'
import { techniqueMark } from '../model/technique'
import { measureLength, effectiveSignature } from '../model/timing'
import type { Measure, Note, Project, WrittenDuration } from '../model/types'

export interface PdfOptions {
  pageSize: 'a4' | 'letter'
  orientation: 'portrait' | 'landscape'
  fontSize: number
  measuresPerSystem: number
  showRhythm: boolean
  dark: boolean
}

export interface TextMetrics {
  mono: (text: string, size: number) => number
  sans: (text: string, size: number) => number
}

export type PdfColor = 'ink' | 'muted' | 'paper'

export type PdfOp =
  | { op: 'text'; x: number; baseline: number; text: string; size: number; font: 'sans' | 'sans-bold' | 'mono'; color: PdfColor; align?: 'left' | 'center' }
  | { op: 'line'; x1: number; y1: number; x2: number; y2: number; weight: number; color: PdfColor }
  | { op: 'rect'; x: number; y: number; w: number; h: number; color: PdfColor }

export interface FretBox {
  page: number
  system: number
  stringIndex: number
  x: number
  w: number
  text: string
}

export interface PdfSystem {
  measureIds: string[]
  stringCount: number
  top: number
  height: number
}

export interface PdfPage {
  width: number
  height: number
  systems: PdfSystem[]
  ops: PdfOp[]
}

export interface PdfLayout {
  title: string
  artist: string
  pages: PdfPage[]
  fretBoxes: FretBox[]
  warnings: string[]
}

const PAGE = {
  a4: { w: 595.28, h: 841.89 },
  letter: { w: 612, h: 792 },
}

export function defaultPdfOptions(): PdfOptions {
  return {
    pageSize: 'letter',
    orientation: 'portrait',
    fontSize: 11,
    measuresPerSystem: 4,
    showRhythm: false,
    dark: false,
  }
}

export function layoutPdf(project: Project, options: PdfOptions, metrics: TextMetrics): PdfLayout {
  const pageSize = PAGE[options.pageSize] ?? PAGE.letter
  const landscape = options.orientation === 'landscape'
  const pageW = landscape ? pageSize.h : pageSize.w
  const pageH = landscape ? pageSize.w : pageSize.h
  const margin = 40
  const footer = 26
  const labelW = 40
  const staffW = pageW - margin * 2 - labelW
  let fontSize = clamp(options.fontSize, 8, 18)
  const maxPer = clamp(Math.round(options.measuresPerSystem), 1, 8)
  const warnings: string[] = []

  const minAt = (size: number) => project.measures.map((measure) => minMeasureWidth(project, measure, size, options.showRhythm, metrics))
  let minimums = minAt(fontSize)
  let packed = packMeasures(project.measures, minimums, maxPer, staffW)
  const tooWide = () => packed.some((group, index) => {
    const start = packed.slice(0, index).reduce((sum, item) => sum + item.measures.length, 0)
    return group.measures.length === 1 && minimums[start] > staffW + 0.5
  })
  if (tooWide()) {
    while (fontSize > 8 && tooWide()) {
      fontSize -= 0.5
      minimums = minAt(fontSize)
      packed = packMeasures(project.measures, minimums, maxPer, staffW)
    }
    warnings.push('Text size was reduced so fret numbers fit on the page.')
  }
  if (packed.some((group) => group.reduced)) {
    warnings.push('Some systems use fewer measures so fret numbers do not collide.')
  }

  const pages: PdfPage[] = []
  const fretBoxes: FretBox[] = []
  let page = blankPage(pageW, pageH)
  let y = margin
  const contentBottom = pageH - margin - footer

  const pushPage = () => {
    pages.push(page)
    page = blankPage(pageW, pageH)
    y = margin
    page.ops.push({
      op: 'text',
      x: margin,
      baseline: y + 11,
      text: project.title || 'Untitled',
      size: 10,
      font: 'sans-bold',
      color: 'ink',
    })
    y += 18
  }

  y = drawHeader(page, project, metrics, margin, y, pageW - margin)
  let systemIndex = 0
  for (const group of packed) {
    const height = systemHeight(project.instrument.strings.length, fontSize, options.showRhythm)
    if (y + height > contentBottom && page.systems.length > 0) pushPage()
    drawSystem(page, project, group.measures, group.offset, y, {
      margin, labelW, staffW, fontSize, showRhythm: options.showRhythm, pageIndex: pages.length, systemIndex, fretBoxes,
    })
    page.systems.push({
      measureIds: group.measures.map((measure) => measure.id),
      stringCount: project.instrument.strings.length,
      top: y,
      height,
    })
    y += height + 12
    systemIndex += 1
  }
  drawLegend(page, project, margin, y, pageW - margin * 2, contentBottom, () => {
    pushPage()
    return y
  })
  pages.push(page)
  pages.forEach((item, index) => {
    item.ops.push({
      op: 'text',
      x: item.width / 2,
      baseline: item.height - 20,
      text: String(index + 1),
      size: 9,
      font: 'sans',
      color: 'muted',
      align: 'center',
    })
  })
  return { title: project.title || 'Untitled', artist: project.artist, pages, fretBoxes, warnings }
}

function drawHeader(
  page: PdfPage,
  project: Project,
  metrics: TextMetrics,
  left: number,
  top: number,
  right: number,
): number {
  let y = top
  const titleSize = 18
  const title = project.title || 'Untitled'
  page.ops.push({ op: 'text', x: left, baseline: y + titleSize, text: title, size: titleSize, font: 'sans-bold', color: 'ink' })
  y += titleSize + 6
  if (project.artist) {
    page.ops.push({ op: 'text', x: left, baseline: y + 11, text: project.artist, size: 11, font: 'sans', color: 'ink' })
    y += 15
  }
  if (project.subtitle) {
    page.ops.push({ op: 'text', x: left, baseline: y + 10, text: project.subtitle, size: 10, font: 'sans', color: 'muted' })
    y += 14
  }
  const tuning = `Tuning (top to bottom) ${project.instrument.strings.map((string) => formatPitch(string.pitch)).join(' ')}`
  const meta = `${tuning}    Capo ${project.instrument.capo}    BPM ${project.tempo}    ${project.timeSignature.beats}/${project.timeSignature.beatValue}`
  const width = right - left
  const lines = wrap(meta, 9, width, metrics.sans)
  for (const line of lines) {
    page.ops.push({ op: 'text', x: left, baseline: y + 9, text: line, size: 9, font: 'sans', color: 'muted' })
    y += 12
  }
  return y + 8
}

function drawSystem(
  page: PdfPage,
  project: Project,
  measures: Measure[],
  offset: number,
  top: number,
  ctx: {
    margin: number
    labelW: number
    staffW: number
    fontSize: number
    showRhythm: boolean
    pageIndex: number
    systemIndex: number
    fretBoxes: FretBox[]
  },
) {
  const gap = ctx.fontSize + 10
  const numH = 12
  const techH = 12
  const rhythmH = ctx.showRhythm ? 12 : 0
  const staffTop = top + numH + techH + rhythmH
  const stringY = (index: number) => staffTop + gap / 2 + index * gap
  project.instrument.strings.forEach((string, index) => {
    page.ops.push({
      op: 'text',
      x: ctx.margin,
      baseline: stringY(index) + ctx.fontSize * 0.3,
      text: formatPitch(string.pitch),
      size: 8,
      font: 'mono',
      color: 'muted',
    })
  })
  const firstY = stringY(0)
  const lastY = stringY(project.instrument.strings.length - 1)
  const mins = measures.map((measure) => minMeasureWidth(project, measure, ctx.fontSize, ctx.showRhythm, monoMetrics(page, ctx.fontSize)))
  const staffW = ctx.staffW
  const ticks = measures.map((measure) => measureLength(project, measure))
  const tickSum = ticks.reduce((sum, value) => sum + value, 0) || 1
  const minSum = mins.reduce((sum, value) => sum + value, 0)
  const extra = Math.max(0, staffW - minSum)
  const widths = measures.map((_measure, index) => mins[index] + extra * (ticks[index] / tickSum))
  let x = ctx.margin + ctx.labelW
  const endOfSong = offset + measures.length === project.measures.length
  measures.forEach((measure, index) => {
    const width = widths[index]
    const number = offset + index + 1
    page.ops.push({ op: 'text', x: x + 2, baseline: top + 9, text: String(number), size: 8, font: 'mono', color: 'muted' })
    const signature = effectiveSignature(project, measure)
    const previous = offset + index === 0 ? null : effectiveSignature(project, project.measures[offset + index - 1])
    if (!previous || previous.beats !== signature.beats || previous.beatValue !== signature.beatValue) {
      page.ops.push({
        op: 'text',
        x: x + 18,
        baseline: top + 9,
        text: `${signature.beats}/${signature.beatValue}`,
        size: 8,
        font: 'mono',
        color: 'ink',
      })
    }
    if (measure.tempo != null) {
      page.ops.push({ op: 'text', x: x + width - 42, baseline: top + 9, text: `BPM ${measure.tempo}`, size: 8, font: 'mono', color: 'ink' })
    }
    page.ops.push({ op: 'line', x1: x, y1: firstY, x2: x, y2: lastY, weight: 1, color: 'ink' })
    const length = ticks[index]
    project.instrument.strings.forEach((string, stringIndex) => {
      const notes = measure.notes.filter((note) => note.stringId === string.id && !note.rest && note.tick < length)
      const boxes = placeLabels(notes, length, width, ctx.fontSize, (text, size) => approxMono(text, size))
      drawBrokenLine(page, x, x + width, stringY(stringIndex), boxes)
      for (const box of boxes) {
        const absX = x + box.x
        page.ops.push({
          op: 'rect',
          x: absX - 0.5,
          y: stringY(stringIndex) - ctx.fontSize * 0.55,
          w: box.w + 1,
          h: ctx.fontSize + 1,
          color: 'paper',
        })
        page.ops.push({
          op: 'text',
          x: absX + box.w / 2,
          baseline: stringY(stringIndex) + ctx.fontSize * 0.32,
          text: box.text,
          size: ctx.fontSize,
          font: 'mono',
          color: 'ink',
          align: 'center',
        })
        if (box.harmonic) drawDiamond(page, absX + box.w / 2, stringY(stringIndex), box.w / 2 + 2, ctx.fontSize * 0.55)
        ctx.fretBoxes.push({
          page: ctx.pageIndex,
          system: ctx.systemIndex,
          stringIndex,
          x: absX,
          w: box.w,
          text: box.text,
        })
      }
    })
    drawLane(page, measure, length, x, width, top + numH + 8, 8)
    if (ctx.showRhythm) drawRhythm(page, measure, length, x, width, top + numH + techH + 8)
    x += width
  })
  page.ops.push({ op: 'line', x1: x, y1: firstY, x2: x, y2: lastY, weight: endOfSong ? 1.4 : 1, color: 'ink' })
  if (endOfSong) page.ops.push({ op: 'line', x1: x + 3, y1: firstY, x2: x + 3, y2: lastY, weight: 0.7, color: 'ink' })
}

function drawLegend(
  page: PdfPage,
  project: Project,
  left: number,
  top: number,
  width: number,
  contentBottom: number,
  nextPage: () => number,
) {
  const used = new Map<string, string>()
  for (const measure of project.measures) {
    for (const note of measure.notes) {
      for (const technique of note.techniques) {
        used.set(technique.type, `${techniqueMark(technique)}  ${labelFor(technique.type)}`)
      }
    }
  }
  if (used.size === 0) return
  let y = top + 4
  if (y + 28 > contentBottom) y = nextPage()
  page.ops.push({ op: 'text', x: left, baseline: y + 10, text: 'Techniques', size: 10, font: 'sans-bold', color: 'ink' })
  y += 16
  const legend = [...used.values()].join('    ')
  const lines = wrap(legend, 8, width, (text, size) => approxMono(text, size))
  for (const line of lines) {
    if (y + 12 > contentBottom) break
    page.ops.push({ op: 'text', x: left, baseline: y + 8, text: line, size: 8, font: 'mono', color: 'muted' })
    y += 11
  }
  page.ops.push({
    op: 'text',
    x: left,
    baseline: y + 10,
    text: 'Playback of these marks is a synthesized approximation.',
    size: 8,
    font: 'sans',
    color: 'muted',
  })
}

function labelFor(type: string): string {
  const names: Record<string, string> = {
    'hammer-on': 'hammer-on',
    'pull-off': 'pull-off',
    'slide-up': 'slide up',
    'slide-down': 'slide down',
    bend: 'bend',
    release: 'release',
    vibrato: 'vibrato',
    'palm-mute': 'palm mute',
    dead: 'dead note',
    harmonic: 'harmonic',
    'let-ring': 'let ring',
    tap: 'tapping',
    grace: 'grace note',
  }
  return names[type] ?? type
}

interface Placed {
  x: number
  w: number
  text: string
  harmonic: boolean
}

function placeLabels(
  notes: Note[],
  measureTicks: number,
  width: number,
  fontSize: number,
  measure: (text: string, size: number) => number,
): Placed[] {
  const sorted = notes.slice().sort((a, b) => a.tick - b.tick || a.id.localeCompare(b.id))
  const gap = 2
  const items = sorted.map((note) => {
    const text = note.techniques.some((technique) => technique.type === 'dead') ? 'X' : String(note.fret ?? 0)
    const w = Math.max(fontSize * 0.7, measure(text, fontSize) + 1)
    const span = Math.max(1, measureTicks)
    const desired = 4 + (note.tick / span) * Math.max(0, width - w - 8)
    return { text, w, desired, harmonic: note.techniques.some((technique) => technique.type === 'harmonic') }
  })
  let cursor = 4
  const placed = items.map((item) => {
    const x = Math.max(cursor, Math.min(item.desired, width - item.w - 2))
    cursor = x + item.w + gap
    return { x, w: item.w, text: item.text, harmonic: item.harmonic }
  })
  if (placed.length && placed[placed.length - 1].x + placed[placed.length - 1].w > width - 2) {
    let pack = 4
    for (const item of placed) {
      item.x = pack
      pack += item.w + gap
    }
  }
  return placed
}

function drawBrokenLine(page: PdfPage, x0: number, x1: number, y: number, boxes: Placed[]) {
  const cuts = boxes.map((box) => [x0 + box.x - 1, x0 + box.x + box.w + 1] as const).sort((a, b) => a[0] - b[0])
  let cursor = x0
  for (const [start, end] of cuts) {
    if (start > cursor + 0.4) page.ops.push({ op: 'line', x1: cursor, y1: y, x2: start, y2: y, weight: 0.7, color: 'ink' })
    cursor = Math.max(cursor, end)
  }
  if (x1 > cursor + 0.4) page.ops.push({ op: 'line', x1: cursor, y1: y, x2: x1, y2: y, weight: 0.7, color: 'ink' })
}

function drawDiamond(page: PdfPage, cx: number, cy: number, rx: number, ry: number) {
  page.ops.push({ op: 'line', x1: cx, y1: cy - ry, x2: cx + rx, y2: cy, weight: 0.6, color: 'ink' })
  page.ops.push({ op: 'line', x1: cx + rx, y1: cy, x2: cx, y2: cy + ry, weight: 0.6, color: 'ink' })
  page.ops.push({ op: 'line', x1: cx, y1: cy + ry, x2: cx - rx, y2: cy, weight: 0.6, color: 'ink' })
  page.ops.push({ op: 'line', x1: cx - rx, y1: cy, x2: cx, y2: cy - ry, weight: 0.6, color: 'ink' })
}

function drawLane(page: PdfPage, measure: Measure, length: number, x: number, width: number, baseline: number, size: number) {
  const groups = new Map<number, Note[]>()
  for (const note of measure.notes) {
    if (note.tick < 0 || note.tick >= length) continue
    const list = groups.get(note.tick) ?? []
    list.push(note)
    groups.set(note.tick, list)
  }
  for (const [tick, notes] of groups) {
    const marks = new Set<string>()
    for (const note of notes) {
      if (note.rest) marks.add('rest')
      for (const technique of note.techniques) {
        if (technique.type === 'dead') continue
        marks.add(techniqueMark(technique))
      }
    }
    const text = [...marks].join(' ')
    if (!text) continue
    const left = x + 4 + (tick / Math.max(1, length)) * Math.max(0, width - 8)
    page.ops.push({ op: 'text', x: left, baseline, text, size, font: 'mono', color: 'muted' })
  }
}

function drawRhythm(page: PdfPage, measure: Measure, length: number, x: number, width: number, baseline: number) {
  const seen = new Set<string>()
  for (const note of measure.notes) {
    if (note.tick < 0 || note.tick >= length) continue
    const key = `${note.tick}:${rhythmToken(note.written)}`
    if (seen.has(key)) continue
    seen.add(key)
    const left = x + 4 + (note.tick / Math.max(1, length)) * Math.max(0, width - 8)
    page.ops.push({ op: 'text', x: left, baseline, text: rhythmToken(note.written), size: 7, font: 'mono', color: 'muted' })
  }
}

function rhythmToken(written: WrittenDuration): string {
  return `1/${written.value}${written.dotted ? '.' : ''}${written.triplet ? 't' : ''}`
}

function minMeasureWidth(project: Project, measure: Measure, fontSize: number, showRhythm: boolean, metrics: TextMetrics): number {
  const length = measureLength(project, measure)
  let required = 78
  for (const string of project.instrument.strings) {
    const notes = measure.notes.filter((note) => note.stringId === string.id && !note.rest && note.tick < length)
    const widths = notes.map((note) => {
      const text = note.techniques.some((technique) => technique.type === 'dead') ? 'X' : String(note.fret ?? 0)
      return Math.max(fontSize * 0.7, metrics.mono(text, fontSize) + 1)
    })
    const need = 8 + widths.reduce((sum, value) => sum + value, 0) + Math.max(0, widths.length - 1) * 2
    required = Math.max(required, need)
  }
  if (showRhythm) required = Math.max(required, 84)
  return required
}

function packMeasures(measures: Measure[], minimums: number[], maxPer: number, staffW: number): { measures: Measure[]; offset: number; reduced: boolean }[] {
  const groups: { measures: Measure[]; offset: number; reduced: boolean }[] = []
  let index = 0
  while (index < measures.length) {
    let count = Math.min(maxPer, measures.length - index)
    let reduced = false
    while (count > 1 && sum(minimums.slice(index, index + count)) > staffW) {
      count -= 1
      reduced = true
    }
    groups.push({ measures: measures.slice(index, index + count), offset: index, reduced })
    index += count
  }
  return groups
}

function systemHeight(stringCount: number, fontSize: number, showRhythm: boolean): number {
  const gap = fontSize + 10
  return 12 + 12 + (showRhythm ? 12 : 0) + stringCount * gap + 6
}

function blankPage(width: number, height: number): PdfPage {
  return { width, height, systems: [], ops: [] }
}

function wrap(text: string, size: number, width: number, measure: (text: string, size: number) => number): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (measure(next, size) > width && current) {
      lines.push(current)
      current = word
    } else current = next
  }
  if (current) lines.push(current)
  return lines.length ? lines : ['']
}

function approxMono(text: string, size: number): number {
  return text.length * size * 0.6
}

function monoMetrics(_page: PdfPage, _fontSize: number): TextMetrics {
  return { mono: approxMono, sans: approxMono }
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
