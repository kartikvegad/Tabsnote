import { PDFDocument, StandardFonts } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { createBlankProject } from '../model/project'
import { emptyMeasure, placeNote } from '../model/score'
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
