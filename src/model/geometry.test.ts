import { describe, expect, it } from 'vitest'
import { buildEditorLayout, tickBox } from './geometry'
import { createBlankProject } from './project'
import { setSection } from './score'

describe('editor layout', () => {
  it('wraps onto the next line instead of running off the right edge', () => {
    const project = createBlankProject()
    const wide = buildEditorLayout(project, 1, 'comfortable', false, 2800)
    expect(new Set(wide.measures.map((measure) => measure.systemTop)).size).toBe(1)
    const narrow = buildEditorLayout(project, 1, 'comfortable', false, 360)
    const rows = new Set(narrow.measures.map((measure) => measure.systemTop))
    expect(rows.size).toBeGreaterThan(1)
    expect(narrow.measures[1].systemTop).toBeGreaterThan(narrow.measures[0].systemTop)
    for (const measure of narrow.measures) {
      expect(measure.x + measure.width).toBeLessThanOrEqual(narrow.width + 1)
    }
    const later = tickBox(narrow, narrow.measures[narrow.measures.length - 1].startTick)
    expect(later?.top).toBeGreaterThan(narrow.measures[0].systemTop)
    expect(later?.x).toBeLessThan(narrow.width)
  })

  it('starts a section on its own line', () => {
    const project = setSection(createBlankProject(), 2, 'Verse')
    const layout = buildEditorLayout(project, 1, 'comfortable', false, 2800)
    expect(layout.measures[0].systemTop).toBe(layout.measures[1].systemTop)
    expect(layout.measures[2].systemTop).toBeGreaterThan(layout.measures[1].systemTop)
    expect(layout.measures[2].x).toBe(layout.labelW)
    expect(layout.measures[2].banner).toBeGreaterThan(0)
    expect(layout.measures[1].banner).toBe(0)
    expect(layout.blocks).toHaveLength(2)
    expect(layout.blocks[0].end).toBe(2)
    expect(layout.blocks[1].name).toBe('Verse')
    expect(layout.blocks[1].top).toBeGreaterThan(layout.blocks[0].bottom)
  })
})
