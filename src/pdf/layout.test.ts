import { PDFDocument, StandardFonts } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { createBlankProject } from '../model/project'
import { emptyMeasure, placeNote, setSection, setTechniques } from '../model/score'
import { builtinPreset, instrumentFromPreset } from '../model/presets'
import { exportProjectPdf } from './render'
import { defaultPdfOptions, layoutPdf, type TextMetrics } from './layout'

async function metrics(): Promise<TextMetrics> {
  const doc = await PDFDocument.create()
  const mono = await doc.embedFont(StandardFonts.Courier)
  const sans = await doc.embedFont(StandardFonts.Helvetica)
  return {
    mono: (text, size) => mono.widthOfTextAtSize(text, size),
    sans: (text, size) => sans.widthOfTextAtSize(text, size),
  }
}

describe('pdf layout', () => {
  it('paginates a long score without splitting a system or overlapping frets', async () => {
    const project = createBlankProject()
    project.measures = Array.from({ length: 40 }, () => emptyMeasure())
    const eighth = { value: 8 as const, dotted: false, triplet: false }
    for (let index = 0; index < project.measures.length; index += 1) {
      const placed = placeNote(project, { measureIndex: index, stringIndex: index % 6, tick: (index % 4) * 480, fret: index % 2 === 0 ? 12 : 15, written: eighth })
      if (placed.ok) project.measures = placed.project.measures
    }
    const layout = layoutPdf(project, { ...defaultPdfOptions(), measuresPerSystem: 4 }, await metrics())
    expect(layout.pages.length).toBeGreaterThan(1)
    const seen = layout.pages.flatMap((page) => page.systems.flatMap((system) => system.measureIds))
    expect(seen).toEqual(project.measures.map((measure) => measure.id))
    for (const page of layout.pages) {
      for (const system of page.systems) {
        expect(system.top).toBeGreaterThanOrEqual(36)
        expect(system.top + system.height).toBeLessThanOrEqual(page.height - 60)
        expect(system.stringCount).toBe(6)
      }
    }
    expect(overlaps(layout.fretBoxes)).toBe(false)
    expect(layout.pages[0].ops.some((op) => op.op === 'text' && op.text === project.title)).toBe(true)
  })

  it('prints every string of a seven-string score and returns a real PDF', async () => {
    const preset = builtinPreset('guitar-7')!
    let project = createBlankProject()
    project = { ...project, title: 'Seven', instrument: instrumentFromPreset(preset, project.instrument) }
    project.measures = Array.from({ length: 28 }, () => emptyMeasure())
    const eighth = { value: 8 as const, dotted: false, triplet: false }
    for (let index = 0; index < 28; index += 1) {
      const placed = placeNote(project, { measureIndex: index, stringIndex: 6, tick: 0, fret: 12, written: eighth })
      if (placed.ok) project = placed.project
    }
    const options = { ...defaultPdfOptions(), measuresPerSystem: 4 }
    const { bytes, layout } = await exportProjectPdf(project, options)
    expect(layout.pages.length).toBeGreaterThan(1)
    expect(layout.pages[0].systems[0].stringCount).toBe(7)
    expect(layout.fretBoxes.some((box) => box.stringIndex === 6 && box.text === '12')).toBe(true)
    expect(overlaps(layout.fretBoxes)).toBe(false)
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('%PDF')
  })

  it('prints a pull-off on the string between the two frets', async () => {
    let project = createBlankProject()
    project.measures = [emptyMeasure()]
    const eighth = { value: 8 as const, dotted: false, triplet: false }
    const low = project.instrument.strings.length - 1
    const first = placeNote(project, { measureIndex: 0, stringIndex: low, tick: 0, fret: 5, written: eighth })
    if (!first.ok) throw new Error(first.error)
    project = first.project
    const second = placeNote(project, { measureIndex: 0, stringIndex: low, tick: 480, fret: 4, written: eighth })
    if (!second.ok) throw new Error(second.error)
    project = second.project
    const target = project.measures[0].notes.find((note) => note.fret === 4)
    if (!target) throw new Error('missing fret')
    const marked = setTechniques(project, target.id, [{ type: 'pull-off' }])
    if (!marked.ok) throw new Error(marked.error)
    const layout = layoutPdf(marked.project, defaultPdfOptions(), await metrics())
    const texts = layout.pages.flatMap((page) => page.ops).filter((op) => op.op === 'text' && (op.text === '5' || op.text === '4' || op.text === 'p'))
    const five = texts.find((op) => op.op === 'text' && op.text === '5')
    const four = texts.find((op) => op.op === 'text' && op.text === '4')
    const pull = texts.find((op) => op.op === 'text' && op.text === 'p')
    expect(five && five.op === 'text' && four && four.op === 'text' && pull && pull.op === 'text').toBe(true)
    if (five?.op !== 'text' || four?.op !== 'text' || pull?.op !== 'text') return
    expect(Math.abs(pull.baseline - five.baseline)).toBeLessThan(1)
    expect(pull.x).toBeGreaterThan(five.x)
    expect(pull.x).toBeLessThan(four.x)
  })

  it('prints each section in its pastel card', async () => {
    let project = setSection(createBlankProject(), 0, 'Intro', 'sage')
    project = setSection(project, 2, 'Verse', 'rose')
    const layout = layoutPdf(project, defaultPdfOptions(), await metrics())
    const cards = layout.pages.flatMap((page) => page.ops).filter((op) => op.op === 'rect' && op.fill && op.h > 40)
    expect(cards.map((op) => op.op === 'rect' && op.fill)).toEqual(['#e7f5ee', '#fde8ee'])
    const intro = cards[0]
    const verse = cards[1]
    if (intro?.op !== 'rect' || verse?.op !== 'rect') return
    expect(verse.y).toBeGreaterThan(intro.y + intro.h - 1)
    const names = layout.pages.flatMap((page) => page.ops).filter((op) => op.op === 'text' && (op.text === 'Intro' || op.text === 'Verse'))
    expect(names.map((op) => op.op === 'text' && op.text)).toEqual(['Intro', 'Verse'])
  })
})

function overlaps(boxes: { page: number; system: number; stringIndex: number; x: number; w: number }[]): boolean {
  const groups = new Map<string, typeof boxes>()
  for (const box of boxes) {
    const key = `${box.page}:${box.system}:${box.stringIndex}`
    groups.set(key, [...(groups.get(key) ?? []), box])
  }
  for (const group of groups.values()) {
    const ordered = group.slice().sort((a, b) => a.x - b.x)
    for (let index = 1; index < ordered.length; index += 1) {
      if (ordered[index].x < ordered[index - 1].x + ordered[index - 1].w - 0.4) return true
    }
  }
  return false
}
