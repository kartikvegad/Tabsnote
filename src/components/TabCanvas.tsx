import { useEffect, useMemo, useRef, useState } from 'react'
import { FOLDER_COLORS, folderColor, isFolderColor } from '../library/folders'
import { buildEditorLayout, cursorX, hitTest, tickBox, type SectionBox } from '../model/geometry'
import { pitchClass } from '../model/pitch'
import { findNote, sectionNameAt, sectionStartsAt } from '../model/score'
import { nextNote, previousNote, techniqueMark } from '../model/technique'
import { effectiveSignature, ticksOf } from '../model/timing'
import { PPQ } from '../model/timing'
import { playFrom, playFromTick, selectCell, setDialog, useStore } from '../store/useStore'

export function TabCanvas() {
  const project = useStore((state) => state.history.present)
  const cursor = useStore((state) => state.cursor)
  const selectedNoteIds = useStore((state) => state.selectedNoteIds)
  const rawZoom = useStore((state) => state.zoom)
  const zoom = Math.min(2, Math.max(0.8, rawZoom))
  const density = useStore((state) => state.density)
  const showRhythm = useStore((state) => state.showRhythm)
  const fretBuffer = useStore((state) => state.fretBuffer)
  const playTick = useStore((state) => state.playback.tick)
  const playStatus = useStore((state) => state.playback.status)
  const entry = useStore((state) => state.entry)
  const scroller = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ top: 0, height: 640, width: 900 })
  const layout = useMemo(
    () => buildEditorLayout(project, zoom, density, showRhythm, Math.max(320, view.width)),
    [project, zoom, density, showRhythm, view.width],
  )
  const selected = useMemo(() => new Set(selectedNoteIds), [selectedNoteIds])
  const grid = ticksOf(entry)
  const hasNotes = project.measures.some((measure) => measure.notes.length > 0)
  const play = tickBox(layout, playTick)
  const linked = useMemo(() => linkedMarks(project, layout), [project, layout])

  useEffect(() => {
    const element = scroller.current
    if (!element) return
    const watch = new ResizeObserver(() => {
      setView((current) => ({ ...current, width: element.clientWidth, height: element.clientHeight }))
    })
    watch.observe(element)
    setView({ top: element.scrollTop, width: element.clientWidth, height: element.clientHeight })
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    const element = scroller.current
    const measure = layout.measures[cursor.measureIndex]
    if (!element || !measure) return
    const top = measure.systemTop
    const bottom = measure.systemTop + measure.systemHeight
    if (top < element.scrollTop + 8 || bottom > element.scrollTop + element.clientHeight - 8) {
      element.scrollTop = Math.max(0, top - 16)
    }
  }, [cursor.measureIndex, layout])

  useEffect(() => {
    if (playStatus !== 'playing' || !play) return
    const element = scroller.current
    if (!element) return
    if (play.top < element.scrollTop + 8 || play.bottom > element.scrollTop + element.clientHeight - 8) {
      element.scrollTop = Math.max(0, play.top - 16)
    }
  }, [play, playStatus])

  const visible = layout.measures.filter(
    (measure) => measure.systemTop + measure.systemHeight >= view.top - 40 && measure.systemTop <= view.top + view.height + 40,
  )
  const systems = layout.measures.filter((measure, index, list) => index === 0 || measure.systemTop !== list[index - 1].systemTop)

  function pointer(event: React.PointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    return hitTest(project, layout, x, y, grid, cursor.stringIndex)
  }

  return (
    <div className="absolute inset-0 bg-bg">
      <div
        ref={scroller}
        className="h-full overflow-x-hidden overflow-y-auto"
        onScroll={(event) => setView({
          top: event.currentTarget.scrollTop,
          width: event.currentTarget.clientWidth,
          height: event.currentTarget.clientHeight,
        })}
      >
        <svg
          tabIndex={0}
          width={layout.width}
          height={Math.max(layout.height, view.height)}
          className="block text-paper-ink outline-none"
          role="application"
          aria-label="Tablature score. Arrow keys move the cursor. Number keys enter a fret."
          onPointerDown={(event) => {
            const hit = pointer(event)
            if (!hit) return
            if (hit.kind === 'section') {
              selectCell({ measureIndex: hit.measureIndex, stringIndex: hit.stringIndex, tick: 0 }, null, 'replace')
              setDialog({ type: 'section', inPlace: true })
              return
            }
            if (hit.kind === 'measure-number') {
              selectCell({ measureIndex: hit.measureIndex, stringIndex: hit.stringIndex, tick: 0 }, null, 'replace')
              playFrom(hit.measureIndex)
              return
            }
            selectCell(
              { measureIndex: hit.measureIndex, stringIndex: hit.stringIndex, tick: hit.tick },
              hit.noteId,
              event.shiftKey ? 'range' : event.metaKey || event.ctrlKey ? 'add' : 'replace',
            )
            const box = layout.measures[hit.measureIndex]
            const x = event.clientX - event.currentTarget.getBoundingClientRect().left
            const onPlayhead = playStatus === 'playing' && play != null && Math.abs(x - play.x) < 8
            const lyric = hit.kind === 'lyric'
              ? project.measures[hit.measureIndex]?.lyrics?.some((item) => item.tick === hit.tick)
              : false
            if (!onPlayhead && (hit.noteId || lyric)) playFromTick((box?.startTick ?? 0) + hit.tick)
            event.currentTarget.focus()
          }}
        >
          {layout.blocks.map((block) => {
            const paint = blockPaint(layout.blocks, block.start)
            return (
              <rect
                key={`block-${block.start}`}
                x={12}
                y={block.top}
                width={Math.max(120, layout.width - 24)}
                height={Math.max(1, block.bottom - block.top)}
                rx={22}
                fill={paint.bg}
              />
            )
          })}
          {systems.map((system) => {
            const paint = blockPaint(layout.blocks, system.index)
            const top = system.staffTop + layout.rowH / 2
            const bottom = system.staffTop + (layout.stringCount - 0.5) * layout.rowH
            return (
              <g key={system.systemTop}>
                <circle cx={26} cy={top} r={3.5} fill="var(--accent)" />
                <line x1={26} y1={top} x2={26} y2={bottom} stroke="var(--accent)" strokeWidth="2.5" />
                {project.instrument.strings.map((string, stringIndex) => {
                  const y = system.staffTop + stringIndex * layout.rowH + layout.rowH / 2 + 4
                  return (
                    <text key={string.id} x={36} y={y} fill={paint.ink} style={{ font: '500 13px Sora, sans-serif' }}>
                      {string.name || pitchClass(string.pitch)}
                    </text>
                  )
                })}
              </g>
            )
          })}
          {visible.map((measure) => {
            const bar = project.measures[measure.index]
            const signature = effectiveSignature(project, bar)
            const beat = (PPQ * 4) / signature.beatValue
            const ticks = []
            for (let tick = beat / 2; tick < measure.ticks; tick += beat / 2) ticks.push(tick)
            const next = layout.measures[measure.index + 1]
            const endSystem = !next || next.systemTop !== measure.systemTop
            const endSong = measure.index === project.measures.length - 1
            const staffBottom = measure.staffTop + layout.stringCount * layout.rowH
            const started = sectionStartsAt(project, measure.index)
            const lyrics = bar.lyrics ?? []
            const paint = blockPaint(layout.blocks, measure.index)
            return (
              <g key={measure.id}>
                <text x={measure.x + 4} y={measure.systemTop + measure.banner + 13} className="fill-faint" style={{ font: '500 10px "Fragment Mono"' }}>
                  {measure.index + 1}
                </text>
                {started && measure.banner > 0 && (
                  <text x={measure.x} y={measure.systemTop + 18} fill="var(--accent)" style={{ font: '600 16px Sora, sans-serif', cursor: 'pointer' }}>
                    {started.slice(0, 24)}
                  </text>
                )}
                {bar.tempo != null && (
                  <text x={measure.x + measure.width - 36} y={measure.systemTop + measure.banner + 13} fill={paint.ink} style={{ font: '500 11px "Fragment Mono"' }}>
                    {bar.tempo}
                  </text>
                )}
                {lyrics.map((lyric) => {
                  const nextLyric = lyrics.find((item) => item.tick > lyric.tick)
                  const start = measure.startTick + lyric.tick
                  const end = nextLyric ? measure.startTick + nextLyric.tick : measure.startTick + measure.ticks
                  const active = playStatus === 'playing' && playTick >= start && playTick < end
                  return (
                    <text
                      key={lyric.id}
                      x={measure.x + lyric.tick * layout.pxPerTick}
                      y={measure.staffTop - 6}
                      textAnchor="start"
                      fill={active ? 'var(--accent)' : paint.ink}
                      style={{ font: '500 13px Sora, sans-serif' }}
                    >
                      {lyric.text}
                    </text>
                  )
                })}
                <line x1={measure.x} y1={measure.staffTop} x2={measure.x} y2={staffBottom} stroke={paint.ink} strokeWidth="1.2" />
                {endSystem && !endSong && (
                  <line x1={measure.x + measure.width} y1={measure.staffTop} x2={measure.x + measure.width} y2={staffBottom} stroke={paint.ink} strokeWidth="1.2" />
                )}
                {endSong && (
                  <>
                    <line x1={measure.x + measure.width - 6} y1={measure.staffTop} x2={measure.x + measure.width - 6} y2={staffBottom} stroke={paint.ink} strokeWidth="1" />
                    <line x1={measure.x + measure.width - 2} y1={measure.staffTop} x2={measure.x + measure.width - 2} y2={staffBottom} stroke={paint.ink} strokeWidth="2.4" />
                  </>
                )}
                {ticks.map((tick) => {
                  const onBeat = tick % beat === 0
                  return (
                    <line
                      key={tick}
                      x1={measure.x + tick * layout.pxPerTick}
                      y1={staffBottom + 5}
                      x2={measure.x + tick * layout.pxPerTick}
                      y2={staffBottom + (onBeat ? 13 : 8)}
                      stroke="var(--faint)"
                      strokeWidth="1"
                    />
                  )
                })}
                {project.instrument.strings.map((string, stringIndex) => {
                  const y = measure.staffTop + stringIndex * layout.rowH + layout.rowH / 2
                  const holes = []
                  for (const note of bar.notes) {
                    if (note.rest || note.stringId !== string.id || note.tick >= measure.ticks) continue
                    const label = note.techniques.some((technique) => technique.type === 'dead') ? 'X' : String(note.fret ?? '')
                    const glyph = fretGlyph(label, measure.x + note.tick * layout.pxPerTick)
                    holes.push({ start: glyph.start, end: glyph.end })
                  }
                  for (const mark of linked) {
                    if (mark.stringIndex !== stringIndex || Math.abs(mark.y - y) > 1) continue
                    if (mark.x < measure.x || mark.x > measure.x + measure.width) continue
                    holes.push({ start: mark.x - 5, end: mark.x + 5 })
                  }
                  return <BrokenString key={string.id} x1={measure.x} x2={measure.x + measure.width} y={y} holes={holes} />
                })}
                {linked.filter((mark) => Math.abs(mark.y - (measure.staffTop + mark.stringIndex * layout.rowH + layout.rowH / 2)) < 1 && mark.x >= measure.x && mark.x < measure.x + measure.width).map((mark) => (
                  <text key={`${mark.x}-${mark.y}`} x={mark.x} y={mark.y + 4} textAnchor="middle" fill={paint.ink} style={{ font: '600 13px Sora, sans-serif' }}>
                    {mark.text}
                  </text>
                ))}
                {bar.notes.map((note) => {
                  if (note.rest || note.tick >= measure.ticks) {
                    if (!note.rest) return null
                    return (
                      <text key={note.id} x={measure.x + note.tick * layout.pxPerTick} y={measure.staffTop - 4} className="fill-faint" style={{ font: '500 10px "Fragment Mono"' }}>
                        rest
                      </text>
                    )
                  }
                  const stringIndex = project.instrument.strings.findIndex((string) => string.id === note.stringId)
                  if (stringIndex < 0) return null
                  const x = measure.x + note.tick * layout.pxPerTick
                  const y = measure.staffTop + stringIndex * layout.rowH + layout.rowH / 2
                  const active = selected.has(note.id)
                  const playing = playStatus === 'playing' && playTick >= measure.startTick + note.tick && playTick < measure.startTick + note.tick + note.durationTicks
                  const dead = note.techniques.some((technique) => technique.type === 'dead')
                  const bend = note.techniques.find((technique) => technique.type === 'bend')
                  const label = dead ? 'X' : String(note.fret ?? '')
                  const marks = note.techniques.filter((technique) => technique.type !== 'dead' && !LINKED.has(technique.type) && technique.type !== 'bend').map(techniqueMark).join(' ')
                  const glyph = fretGlyph(label, x)
                  return (
                    <g key={note.id}>
                      <rect x={glyph.start} y={y - 8} width={glyph.end - glyph.start} height={16} fill={paint.bg} />
                      <text
                        x={glyph.center}
                        y={y + 4}
                        textAnchor="middle"
                        fill={active ? 'var(--accent)' : paint.ink}
                        style={{ font: '600 14px "Fragment Mono"' }}
                      >
                        {label}
                      </text>
                      {bend && bend.type === 'bend' && (
                        <g>
                          <rect x={x - 1} y={y - 20} width={28} height={14} rx={4} fill="var(--surface-3)" />
                          <text x={x + 13} y={y - 10} textAnchor="middle" fill={paint.ink} style={{ font: '600 10px Sora, sans-serif' }}>
                            {techniqueMark(bend).slice(1)}
                          </text>
                        </g>
                      )}
                      {note.techniques.some((technique) => technique.type === 'harmonic') && (
                        <rect x={glyph.start - 2} y={y - 9} width={glyph.end - glyph.start + 4} height={18} fill="none" stroke={paint.ink} strokeWidth="1" />
                      )}
                      {marks && (
                        <text x={x} y={y - 12} className="fill-faint" style={{ font: '500 10px Sora, sans-serif' }}>
                          {marks}
                        </text>
                      )}
                      {playing && <circle cx={glyph.center} cy={y} r="2.5" fill="var(--accent)" />}
                      {showRhythm && (
                        <text x={x} y={measure.staffTop - layout.lyricH - 2} className="fill-faint" style={{ font: '500 9px "Fragment Mono"' }}>
                          {`1/${note.written.value}${note.written.dotted ? '.' : ''}${note.written.triplet ? 't' : ''}`}
                        </text>
                      )}
                    </g>
                  )
                })}
              </g>
            )
          })}
          {(() => {
            const measure = layout.measures[cursor.measureIndex]
            if (!measure) return null
            const x = cursorX(layout, cursor.measureIndex, cursor.tick)
            const y = measure.staffTop + cursor.stringIndex * layout.rowH
            const span = Math.min(28, Math.max(12, grid * layout.pxPerTick * 0.45))
            return (
              <g>
                <line x1={x + 1} y1={y + layout.rowH - 3} x2={x + span} y2={y + layout.rowH - 3} stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
                {fretBuffer && (
                  <text x={x + 4} y={y + layout.rowH / 2 + 4} fill="var(--accent)" style={{ font: '600 13px "Fragment Mono"' }}>
                    {fretBuffer}
                  </text>
                )}
              </g>
            )
          })()}
          {play && playStatus === 'playing' && (
            <line x1={play.x} y1={play.staffTop} x2={play.x} y2={play.staffBottom} stroke="var(--accent)" strokeWidth="1.25" />
          )}
        </svg>
      </div>
      {!hasNotes && (
        <p className="pointer-events-none absolute bottom-4 left-6 max-w-md text-[13px] text-muted">
          Type a fret on a string. The staff wraps onto the next line. Section names a part such as Intro, and a lyric sits above the beat you are on.
        </p>
      )}
    </div>
  )
}

function blockPaint(blocks: SectionBox[], measureIndex: number) {
  const block = blocks.find((item) => measureIndex >= item.start && measureIndex < item.end)
  if (!block?.name) return { bg: 'var(--surface)', ink: 'currentColor' }
  const named = blocks.filter((item) => item.name)
  const order = Math.max(0, named.findIndex((item) => item.start === block.start))
  const pastel = isFolderColor(block.color) ? folderColor(block.color) : FOLDER_COLORS[order % FOLDER_COLORS.length]
  return { bg: pastel.bg, ink: '#141414' }
}

const LINKED = new Set(['hammer-on', 'pull-off', 'slide-up', 'slide-down'])

function fretLabel(note: { fret: number | null; techniques: { type: string }[] }) {
  return note.techniques.some((technique) => technique.type === 'dead') ? 'X' : String(note.fret ?? '')
}

function fretGlyph(label: string, origin: number) {
  const width = Math.max(14, label.length * 8 + 6)
  const center = origin + width / 2 - 1
  const half = 4 + label.length * 2
  return { center, start: center - half, end: center + half }
}

function linkedMarks(project: Parameters<typeof sectionNameAt>[0], layout: ReturnType<typeof buildEditorLayout>) {
  const marks: { x: number; y: number; text: string; stringIndex: number }[] = []
  project.measures.forEach((measure, measureIndex) => {
    const box = layout.measures[measureIndex]
    if (!box) return
    for (const note of measure.notes) {
      if (note.rest || note.fret == null || !note.stringId) continue
      const kind = note.techniques.find((technique) => LINKED.has(technique.type))
      if (!kind) continue
      const backward = kind.type === 'hammer-on' || kind.type === 'pull-off'
      const partner = backward ? previousNote(project, note) : nextNote(project, note)
      const placed = partner ? findNote(project, partner.id) : null
      const partnerBox = placed ? layout.measures[placed.measureIndex] : undefined
      const stringIndex = project.instrument.strings.findIndex((string) => string.id === note.stringId)
      if (stringIndex < 0) continue
      const here = box.x + note.tick * layout.pxPerTick
      const y = box.staffTop + stringIndex * layout.rowH + layout.rowH / 2
      const text = techniqueMark(kind)
      if (partnerBox && partner && partnerBox.systemTop === box.systemTop) {
        const there = partnerBox.x + partner.tick * layout.pxPerTick
        const left = fretGlyph(fretLabel(note), here).center
        const right = fretGlyph(fretLabel(partner), there).center
        if (Math.abs(right - left) < 20) continue
        marks.push({ x: (left + right) / 2, y, text, stringIndex })
      } else {
        const x = backward ? here - 16 : here + 22
        if (x > box.x + 6 && x < box.x + box.width - 6) marks.push({ x, y, text, stringIndex })
      }
    }
  })
  return marks
}

function BrokenString({ x1, x2, y, holes }: { x1: number; x2: number; y: number; holes: { start: number; end: number }[] }) {
  const merged: { start: number; end: number }[] = []
  const sorted = holes.filter((hole) => hole.end > x1 && hole.start < x2).sort((a, b) => a.start - b.start)
  for (const hole of sorted) {
    const start = Math.max(x1, hole.start)
    const end = Math.min(x2, hole.end)
    const last = merged[merged.length - 1]
    if (last && start <= last.end + 1) last.end = Math.max(last.end, end)
    else merged.push({ start, end })
  }
  const segments: [number, number][] = []
  let cursor = x1
  for (const hole of merged) {
    if (hole.start > cursor + 0.5) segments.push([cursor, hole.start])
    cursor = Math.max(cursor, hole.end)
  }
  if (cursor < x2 - 0.5) segments.push([cursor, x2])
  return (
    <>
      {segments.map(([from, to]) => (
        <line key={`${from}-${to}`} x1={from} y1={y} x2={to} y2={y} stroke="var(--staff)" strokeWidth="1" />
      ))}
    </>
  )
}
