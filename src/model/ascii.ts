import { uid } from './ids'
import { formatPitch } from './pitch'
import { emptyMeasure } from './score'
import { measureLength, ticksOf } from './timing'
import type { DurationValue, Note, Project, WrittenDuration } from './types'

const EIGHTH: WrittenDuration = { value: 8, dotted: false, triplet: false }

export function exportAscii(project: Project): string {
  const lines: string[] = [
    project.title || 'Untitled',
    project.artist ? `Artist: ${project.artist}` : '',
    project.subtitle ? `Subtitle: ${project.subtitle}` : '',
    `Tuning (top to bottom): ${project.instrument.strings.map((string) => formatPitch(string.pitch)).join(' ')}`,
    `Capo: ${project.instrument.capo}`,
    `BPM: ${project.tempo}`,
    `Time: ${project.timeSignature.beats}/${project.timeSignature.beatValue}`,
    '# Rhythm row uses 1, 2, 4, 8, 16, 32 with . for dotted and t for triplet.',
    '# Tabs without a rhythm row are read as even eighth notes.',
    '',
  ].filter((line, index) => line !== '' || index === 0)
  project.measures.forEach((measure, index) => {
    const signature = measure.timeSignature ?? project.timeSignature
    const length = measureLength(project, measure)
    const ticks = uniqueTicks(measure.notes, length)
    lines.push(`M${index + 1}${measure.tempo ? ` BPM ${measure.tempo}` : ''} ${signature.beats}/${signature.beatValue}`)
    const columns = ticks.map((tick) => {
      const note = measure.notes.find((item) => item.tick === tick && !item.rest)
      return note ? writtenToken(note.written) : '-'
    })
    lines.push(padRow('R', columns))
    project.instrument.strings.forEach((string) => {
      const cells = ticks.map((tick) => {
        const note = measure.notes.find((item) => item.stringId === string.id && item.tick === tick && !item.rest)
        if (!note) return '--'
        if (note.techniques.some((technique) => technique.type === 'dead')) return 'x'
        return String(note.fret ?? 0)
      })
      lines.push(padRow(formatPitch(string.pitch), cells))
    })
    lines.push('')
  })
  return `${lines.join('\n').trim()}\n`
}

function uniqueTicks(notes: Note[], length: number): number[] {
  const ticks = [...new Set(notes.filter((note) => !note.rest && note.tick < length).map((note) => note.tick))]
  ticks.sort((a, b) => a - b)
  return ticks.length ? ticks : [0]
}

function writtenToken(written: WrittenDuration): string {
  return `${written.value}${written.dotted ? '.' : ''}${written.triplet ? 't' : ''}`
}

function padRow(label: string, cells: string[]): string {
  const width = Math.max(3, ...cells.map((cell) => cell.length + 1))
  const body = cells.map((cell) => cell.padStart(width, '-')).join('')
  return `${label.padEnd(4, ' ')}|${body}|`
}

export interface AsciiImport {
  ok: true
  measures: Project['measures']
  warnings: string[]
}

export function importAscii(text: string, project: Project): AsciiImport | { ok: false; error: string } {
  const blocks = text.replace(/\r\n/g, '\n').split(/\n\s*\n/)
  const parsed: { rhythm: string[]; rows: string[][] }[] = []
  for (const block of blocks) {
    const lines = block.split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('#'))
    const tabLines = lines.filter((line) => line.includes('|') && !/^M\d+/i.test(line))
    if (!tabLines.length) continue
    const rhythmLine = tabLines.find((line) => /^R\s*\|/.test(line))
    const stringLines = tabLines.filter((line) => line !== rhythmLine)
    if (!stringLines.length) continue
    const rowCells = stringLines.map(splitBars)
    const rhythmCells = rhythmLine ? splitBars(rhythmLine) : []
    const bars = Math.max(...rowCells.map((row) => row.length), rhythmCells.length)
    for (let bar = 0; bar < bars; bar += 1) {
      parsed.push({
        rhythm: rhythmCells[bar] ? tokenize(rhythmCells[bar]) : [],
        rows: rowCells.map((row) => tokenize(row[bar] ?? '')),
      })
    }
  }
  if (!parsed.length) {
    return { ok: false, error: 'No tablature lines were found. Use a label, a bar, fret numbers, and a closing bar, like E4|---0---3---|' }
  }
  const width = parsed[0].rows.length
  if (parsed.some((bar) => bar.rows.length !== width)) {
    return { ok: false, error: 'Every measure in the file needs the same number of string lines.' }
  }
  if (width !== project.instrument.strings.length) {
    return {
      ok: false,
      error: `This tab has ${width} strings and the current instrument has ${project.instrument.strings.length}. Change the instrument, then import again.`,
    }
  }
  let inferred = false
  const measures = parsed.map((bar) => {
    const measure = emptyMeasure()
    const count = Math.max(...bar.rows.map((row) => row.length), bar.rhythm.length, 0)
    let tick = 0
    for (let column = 0; column < count; column += 1) {
      const written = bar.rhythm[column] ? parseWritten(bar.rhythm[column]) : null
      const duration = written ?? EIGHTH
      if (!written) inferred = true
      bar.rows.forEach((row, stringIndex) => {
        const token = row[column]
        if (!token || token === '-' || token === '--') return
        const dead = token.toLowerCase() === 'x'
        const fret = dead ? 0 : Number(token)
        if (!dead && (!Number.isInteger(fret) || fret < 0 || fret > 36)) return
        const string = project.instrument.strings[stringIndex]
        measure.notes.push({
          id: uid('note'),
          stringId: string.id,
          tick,
          durationTicks: ticksOf(duration),
          written: duration,
          fret: dead ? 0 : fret,
          rest: false,
          techniques: dead ? [{ type: 'dead' }] : [],
        })
      })
      tick += ticksOf(duration)
    }
    return measure
  })
  if (!measures.length) return { ok: false, error: 'The tab did not contain any measures.' }
  const warnings = inferred
    ? ['Timing was inferred as even eighth notes. ASCII tabs without a rhythm row do not record duration.']
    : []
  const overflow = measures.some((measure) => {
    const length = measureLength({ ...project, measures }, measure)
    return measure.notes.some((note) => note.tick >= length)
  })
  if (overflow) {
    warnings.push('Some notes ran past the end of a measure and were kept. Shorten the rhythm or the meter if they should not sound.')
  }
  return { ok: true, measures, warnings }
}

function splitBars(line: string): string[] {
  const parts = line.split('|')
  return parts.slice(1, parts[parts.length - 1] === '' ? -1 : undefined).filter((_, index, list) => !(index === list.length - 1 && list[index] === ''))
}

function tokenize(section: string): string[] {
  return section.match(/x{1,2}|\d{1,2}|-(?=-|$)/gi)?.filter((token) => token !== '-') ?? section.match(/x|\d{1,2}/gi) ?? []
}

function parseWritten(token: string): WrittenDuration | null {
  const match = token.match(/^(1|2|4|8|16|32)(\.)?(t)?$/i)
  if (!match) return null
  return {
    value: Number(match[1]) as DurationValue,
    dotted: Boolean(match[2]),
    triplet: Boolean(match[3]),
  }
}
