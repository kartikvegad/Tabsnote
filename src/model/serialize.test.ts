import { describe, expect, it } from 'vitest'
import { exportAscii, importAscii } from './ascii'
import { memoryRepository } from '../persistence/db'
import { createBlankProject, createDemoProject } from './project'
import { setLyric, setSection } from './score'
import { exportEnvelope, parseProjectFile } from './validate'

describe('persistence', () => {
  it('round-trips a project file and rejects a bad version', () => {
    const project = createDemoProject()
    const parsed = parseProjectFile(exportEnvelope(project))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.project.title).toBe('Lantern Study')
    expect(parsed.project.measures.length).toBe(project.measures.length)
    expect(parsed.project.measures[0].notes.length).toBeGreaterThan(0)
    const withWords = setSection(setLyric(parsed.project, 0, 0, 'Lantern'), 0, 'Intro')
    const again = parseProjectFile(exportEnvelope(withWords))
    expect(again.ok).toBe(true)
    if (!again.ok) return
    expect(again.project.sections?.[0]?.name).toBe('Intro')
    expect(again.project.measures[0].lyrics?.[0]?.text).toBe('Lantern')
    const bad = parseProjectFile({ format: 'tabsnote-project', version: 9, project: {} })
    expect(bad.ok).toBe(false)
    if (!bad.ok) expect(bad.error).toMatch(/version/i)
  })

  it('explains a missing string reference', () => {
    const project = createBlankProject()
    const file = exportEnvelope(project)
    file.project.measures[0].notes.push({
      id: 'note_orphan',
      stringId: 'missing',
      tick: 0,
      durationTicks: 480,
      written: { value: 8, dotted: false, triplet: false },
      fret: 1,
      rest: false,
      techniques: [],
    })
    const parsed = parseProjectFile(file)
    expect(parsed.ok).toBe(false)
    if (!parsed.ok) expect(parsed.error).toMatch(/string/i)
  })

  it('stores and reopens a song in the repository', async () => {
    const repo = memoryRepository()
    const project = createBlankProject()
    project.title = 'Night window'
    await repo.put(project)
    await repo.setKv('lastProjectId', project.id)
    expect(await repo.getKv('lastProjectId')).toBe(project.id)
    const loaded = await repo.get(project.id)
    expect(loaded?.title).toBe('Night window')
    await repo.delete(project.id)
    expect(await repo.get(project.id)).toBeNull()
  })

  it('exports frets and warns when ASCII timing is ambiguous', () => {
    const project = createDemoProject()
    const text = exportAscii(project)
    expect(text).toContain('Lantern Study')
    expect(text).toMatch(/\d/)
    const imported = importAscii('E4|--0--3--|\nB3|--0--0--|\nG3|--0--0--|\nD3|--2--0--|\nA2|--2--2--|\nE2|--0--3--|\n', project)
    expect(imported.ok).toBe(true)
    if (!imported.ok) return
    expect(imported.warnings[0]).toMatch(/eighth/i)
    expect(imported.measures[0].notes.some((note) => note.fret === 3)).toBe(true)
  })
})
