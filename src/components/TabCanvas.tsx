import { useEffect, useMemo, useRef, useState } from 'react'
import { buildEditorLayout, cursorX, hitTest, tickToX } from '../model/geometry'
import { formatPitch, pitchClass } from '../model/pitch'
import { techniqueMark } from '../model/technique'
import { effectiveSignature, ticksOf } from '../model/timing'
import { PPQ } from '../model/timing'
import { playFrom, selectCell, setLoopFromMeasure, useStore } from '../store/useStore'

export function TabCanvas() {
  const project = useStore((state) => state.history.present)
  const cursor = useStore((state) => state.cursor)
  const selectedNoteIds = useStore((state) => state.selectedNoteIds)
  const zoom = useStore((state) => state.zoom)
  const density = useStore((state) => state.density)
  const showRhythm = useStore((state) => state.showRhythm)
  const fretBuffer = useStore((state) => state.fretBuffer)
  const playTick = useStore((state) => state.playback.tick)
  const playStatus = useStore((state) => state.playback.status)
  const entry = useStore((state) => state.entry)
  const scroller = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ left: 0, width: 900 })
  const layout = useMemo(() => buildEditorLayout(project, zoom, density, showRhythm), [project, zoom, density, showRhythm])
  const selected = useMemo(() => new Set(selectedNoteIds), [selectedNoteIds])
  const grid = ticksOf(entry)
  const hasNotes = project.measures.some((measure) => measure.notes.length > 0)

  useEffect(() => {
    const element = scroller.current
    if (!element) return
    const watch = new ResizeObserver(() => setView((current) => ({ ...current, width: element.clientWidth })))
    watch.observe(element)
    setView({ left: element.scrollLeft, width: element.clientWidth })
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    const element = scroller.current
    if (!element) return
    const x = cursorX(layout, cursor.measureIndex, cursor.tick) + 72
    if (x < element.scrollLeft + 90 || x > element.scrollLeft + element.clientWidth - 80) {
      element.scrollLeft = Math.max(0, x - element.clientWidth * 0.35)
    }
  }, [cursor, layout])

  useEffect(() => {
    if (playStatus !== 'playing') return
    const element = scroller.current
    if (!element) return
    const x = tickToX(layout, playTick) + 72
    if (x < element.scrollLeft + 100 || x > element.scrollLeft + element.clientWidth - 90) {
      element.scrollLeft = Math.max(0, x - element.clientWidth * 0.3)
    }
  }, [playTick, playStatus, layout])

  const visible = layout.measures.filter((measure) => measure.x + measure.width >= view.left - 240 && measure.x <= view.left + view.width + 240)

  function pointer(event: React.PointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    return hitTest(project, layout, x, y, grid)
  }

  return (
    <div className="relative min-h-0 flex-1 bg-bg">
      <div
        ref={scroller}
        className="h-full overflow-auto"
        onScroll={(event) => setView({ left: event.currentTarget.scrollLeft, width: event.currentTarget.clientWidth })}
      >
        <div className="relative flex min-h-full" style={{ width: layout.width + 72 }}>
          <div className="sticky left-0 z-10 w-[72px] shrink-0 border-r border-line bg-bg">
            <div style={{ height: layout.top }} />
            {project.instrument.strings.map((string) => (
              <div key={string.id} className="flex items-center justify-between px-2" style={{ height: layout.rowH }}>
                <span className="font-display text-[13px] font-medium text-paper-ink">{string.name || pitchClass(string.pitch)}</span>
                <span className="font-mono text-[11px] tabular-nums text-faint">{formatPitch(string.pitch)}</span>
              </div>
            ))}
          </div>
          <svg
            tabIndex={0}
            width={layout.width}
            height={Math.max(layout.height, 280)}
            className="block text-paper-ink outline-none"
            role="application"
            aria-label="Tablature score. Arrow keys move the cursor. Number keys enter a fret."
            onPointerDown={(event) => {
              const hit = pointer(event)
              if (!hit) return
              if (hit.kind === 'measure-number') {
                if (event.shiftKey) {
                  setLoopFromMeasure(hit.measureIndex, event.altKey ? 'start' : 'end')
                  return
                }
                playFrom(hit.measureIndex)
                return
              }
              selectCell(
                { measureIndex: hit.measureIndex, stringIndex: hit.stringIndex, tick: hit.tick },
                hit.noteId,
                event.shiftKey ? 'range' : event.metaKey || event.ctrlKey ? 'add' : 'replace',
              )
              event.currentTarget.focus()
            }}
          >
            {visible.map((measure) => {
              const bar = project.measures[measure.index]
              const signature = effectiveSignature(project, bar)
              const beat = (PPQ * 4) / signature.beatValue
              const lines = []
              for (let tick = beat; tick < measure.ticks; tick += beat) {
                lines.push(tick)
              }
              return (
                <g key={measure.id}>
                  <text x={measure.x + 6} y={14} className="fill-faint" style={{ font: '500 11px "Fragment Mono"' }}>
                    {measure.index + 1}
                  </text>
                  {bar.tempo != null && (
                    <text x={measure.x + 28} y={14} className="fill-paper-ink" style={{ font: '500 11px "Fragment Mono"' }}>
                      {bar.tempo}
                    </text>
                  )}
                  <line x1={measure.x} y1={layout.top} x2={measure.x} y2={layout.top + project.instrument.strings.length * layout.rowH} stroke="currentColor" strokeWidth="1.2" />
                  {lines.map((tick) => (
                    <line
                      key={tick}
                      x1={measure.x + tick * layout.pxPerTick}
                      y1={layout.top}
                      x2={measure.x + tick * layout.pxPerTick}
                      y2={layout.top + project.instrument.strings.length * layout.rowH}
                      stroke="var(--grid)"
                      strokeWidth="1"
                    />
                  ))}
                  {project.instrument.strings.map((string, stringIndex) => {
                    const y = layout.top + stringIndex * layout.rowH + layout.rowH / 2
                    return <line key={string.id} x1={measure.x} y1={y} x2={measure.x + measure.width} y2={y} stroke="var(--staff)" strokeWidth="1" />
                  })}
                  {bar.notes.map((note) => {
                    if (note.rest || note.tick >= measure.ticks) {
                      if (!note.rest) return null
                      return (
                        <text key={note.id} x={measure.x + note.tick * layout.pxPerTick} y={layout.top - 4} className="fill-faint" style={{ font: '500 10px "Fragment Mono"' }}>
                          rest
                        </text>
                      )
                    }
                    const stringIndex = project.instrument.strings.findIndex((string) => string.id === note.stringId)
                    if (stringIndex < 0) return null
                    const x = measure.x + note.tick * layout.pxPerTick
                    const y = layout.top + stringIndex * layout.rowH + layout.rowH / 2
                    const active = selected.has(note.id)
                    const playing = playStatus === 'playing' && playTick >= measure.startTick + note.tick && playTick < measure.startTick + note.tick + note.durationTicks
                    const dead = note.techniques.some((technique) => technique.type === 'dead')
                    const label = dead ? 'X' : String(note.fret ?? '')
                    const marks = note.techniques.filter((technique) => technique.type !== 'dead').map(techniqueMark).join(' ')
                    const width = Math.max(16, label.length * 9 + 6)
                    return (
                      <g key={note.id}>
                        <rect x={x - 2} y={y - 9} width={width} height={18} fill="var(--paper)" />
                        {active && <rect x={x - 3} y={y - 10} width={width + 2} height={20} rx="3" fill="var(--accent)" />}
                        <text
                          x={x + width / 2 - 2}
                          y={y + 4}
                          textAnchor="middle"
                          fill={active ? 'var(--accent-ink)' : 'var(--paper-ink)'}
                          style={{ font: '600 13px "Fragment Mono"' }}
                        >
                          {label}
                        </text>
                        {note.techniques.some((technique) => technique.type === 'harmonic') && (
                          <rect x={x - 4} y={y - 11} width={width + 4} height={22} fill="none" stroke="currentColor" strokeWidth="1" />
                        )}
                        {marks && (
                          <text x={x} y={y - 14} className="fill-accent" style={{ font: '500 10px "Fragment Mono"' }}>
                            {marks}
                          </text>
                        )}
                        {playing && <circle cx={x + width / 2} cy={y} r="2" fill="var(--accent)" />}
                        {showRhythm && (
                          <text x={x} y={layout.top - 6} className="fill-faint" style={{ font: '500 9px "Fragment Mono"' }}>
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
              const x = cursorX(layout, cursor.measureIndex, cursor.tick)
              const y = layout.top + cursor.stringIndex * layout.rowH
              const span = Math.max(10, grid * layout.pxPerTick)
              return (
                <g>
                  <rect x={x} y={y + 2} width={span} height={layout.rowH - 4} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.25" rx="2" />
                  {fretBuffer && (
                    <text x={x + 4} y={y + layout.rowH / 2 + 4} fill="var(--accent)" style={{ font: '600 13px "Fragment Mono"' }}>
                      {fretBuffer}
                    </text>
                  )}
                </g>
              )
            })()}
            <line
              x1={tickToX(layout, playTick)}
              y1={16}
              x2={tickToX(layout, playTick)}
              y2={layout.top + project.instrument.strings.length * layout.rowH}
              stroke="var(--accent)"
              strokeWidth="1.5"
            />
            <line
              x1={layout.width - 1}
              y1={layout.top}
              x2={layout.width - 1}
              y2={layout.top + project.instrument.strings.length * layout.rowH}
              stroke="currentColor"
              strokeWidth="1.4"
            />
          </svg>
        </div>
      </div>
      {!hasNotes && (
        <p className="pointer-events-none absolute bottom-4 left-24 max-w-sm text-[13px] text-muted">
          Select a string and type a fret. Enter commits the number and moves ahead. Chords are notes on different strings at the same tick.
        </p>
      )}
    </div>
  )
}
