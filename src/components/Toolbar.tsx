import { buildEditorLayout } from '../model/geometry'
import type { DurationValue, WrittenDuration } from '../model/types'
import { addBar, duplicateBar, insertRest, nudgeBar, requestDeleteBar, setDialog, setEntry, setZoom, toggleDensity, toggleRhythm, useStore } from '../store/useStore'

const DURATIONS: { value: DurationValue; label: string }[] = [
  { value: 1, label: 'Whole' },
  { value: 2, label: 'Half' },
  { value: 4, label: 'Quarter' },
  { value: 8, label: 'Eighth' },
  { value: 16, label: '16th' },
  { value: 32, label: '32nd' },
]

export function Toolbar() {
  const entry = useStore((state) => state.entry)
  const showRhythm = useStore((state) => state.showRhythm)
  const density = useStore((state) => state.density)
  const zoom = useStore((state) => state.zoom)

  function write(next: Partial<WrittenDuration>) {
    setEntry({ ...entry, ...next }, true)
  }

  return (
    <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-line bg-bg px-3 py-2">
      <label className="flex items-center gap-1 text-[12px] text-muted">
        Note
        <select
          aria-label="Note length"
          value={entry.value}
          onChange={(event) => write({ value: Number(event.target.value) as DurationValue })}
          className="h-8 rounded-full border-0 bg-surface-3 px-3 text-ink"
        >
          {DURATIONS.map((item) => (
            <option key={item.value} value={item.value}>{item.label}</option>
          ))}
        </select>
      </label>
      <button type="button" aria-pressed={entry.dotted} title="Dotted" className={`h-8 rounded-full px-3 font-mono text-[12px] ${entry.dotted ? 'bg-on text-on-ink' : 'bg-surface-3 text-ink hover:bg-surface-2'}`} onClick={() => write({ dotted: !entry.dotted })}>.</button>
      <button type="button" aria-pressed={entry.triplet} title="Triplet" className={`h-8 rounded-full px-3 font-mono text-[12px] ${entry.triplet ? 'bg-on text-on-ink' : 'bg-surface-3 text-ink hover:bg-surface-2'}`} onClick={() => write({ triplet: !entry.triplet })}>3</button>
      <button type="button" title="Insert a rest at the cursor" className="h-8 rounded-full bg-surface-3 px-3 text-[12px] text-ink hover:bg-surface-2" onClick={() => insertRest()}>Rest</button>
      <div className="flex items-center rounded-full bg-surface-3 p-1" role="group" aria-label="Measures">
        <button type="button" title="Add an empty measure after this one" className="h-8 rounded-full px-2.5 text-[12px] text-ink hover:bg-surface-2" onClick={() => addBar()}>Add</button>
        <button type="button" title="Duplicate this measure" className="h-8 rounded-full px-2.5 text-[12px] text-ink hover:bg-surface-2" onClick={() => duplicateBar()}>Duplicate</button>
        <button type="button" title="Delete this measure" className="h-8 rounded-full px-2.5 text-[12px] text-ink hover:bg-surface-2" onClick={() => requestDeleteBar()}>Delete</button>
        <button type="button" title="Move this measure left" className="h-8 rounded-full px-2.5 text-[12px] text-ink hover:bg-surface-2" onClick={() => nudgeBar(-1)}>Left</button>
        <button type="button" title="Move this measure right" className="h-8 rounded-full px-2.5 text-[12px] text-ink hover:bg-surface-2" onClick={() => nudgeBar(1)}>Right</button>
        <button type="button" title="Name the section that starts on this measure" className="h-8 rounded-full px-2.5 text-[12px] text-ink hover:bg-surface-2" onClick={() => setDialog({ type: 'section' })}>Section</button>
      </div>
      <button type="button" aria-pressed={showRhythm} className={`h-8 rounded-full px-3 text-[12px] ${showRhythm ? 'bg-on text-on-ink' : 'bg-surface-3 text-ink hover:bg-surface-2'}`} onClick={() => toggleRhythm()}>
        Rhythm
      </button>
      <button type="button" className="h-8 rounded-full bg-surface-3 px-3 text-[12px] text-ink hover:bg-surface-2" onClick={() => toggleDensity()}>
        {density === 'compact' ? 'Comfortable' : 'Compact'}
      </button>
      <label className="flex items-center gap-1 text-[12px] text-muted">
        Zoom
        <input aria-label="Score zoom" type="range" min={0.8} max={2} step={0.05} value={zoom} onChange={(event) => setZoom(Number(event.target.value))} />
      </label>
      <button type="button" title="Fit two measures on each line" className="h-8 rounded-full bg-surface-3 px-3 text-[12px] text-ink hover:bg-surface-2" onClick={() => fitWidth()}>
        Fit
      </button>
    </div>
  )
}

function fitWidth() {
  const state = useStore.getState()
  const scroller = document.querySelector('[aria-label="Tablature score"]')?.parentElement
  const width = scroller instanceof HTMLElement ? scroller.clientWidth : 960
  const target = Math.min(2, state.history.present.measures.length)
  let low = 0.8
  let high = 2
  for (let step = 0; step < 14; step += 1) {
    const mid = (low + high) / 2
    const layout = buildEditorLayout(state.history.present, mid, state.density, state.showRhythm, width)
    const firstTop = layout.measures[0]?.systemTop
    const count = layout.measures.filter((item) => item.systemTop === firstTop).length
    if (count >= target) low = mid
    else high = mid
  }
  setZoom(low)
}
