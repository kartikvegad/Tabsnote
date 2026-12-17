import { buildEditorLayout } from '../model/geometry'
import type { DurationValue, WrittenDuration } from '../model/types'
import { addBar, duplicateBar, insertRest, nudgeBar, playFrom, playToggle, requestDeleteBar, setEntry, setLoopBound, setSpeed, setVolume, setZoom, stopPlayback, toggleDensity, toggleLoop, toggleMetronome, toggleMute, toggleRhythm, useStore, editTempo } from '../store/useStore'
import { Icon } from './Icons'
import { IconButton } from './ui'

const DURATIONS: { value: DurationValue; label: string; name: string }[] = [
  { value: 1, label: '1', name: 'Whole note' },
  { value: 2, label: '1/2', name: 'Half note' },
  { value: 4, label: '1/4', name: 'Quarter note' },
  { value: 8, label: '1/8', name: 'Eighth note' },
  { value: 16, label: '1/16', name: 'Sixteenth note' },
  { value: 32, label: '1/32', name: 'Thirty-second note' },
]

export function Toolbar() {
  const entry = useStore((state) => state.entry)
  const status = useStore((state) => state.playback.status)
  const loop = useStore((state) => state.playback.loop)
  const loopStart = useStore((state) => state.playback.loopStart)
  const loopEnd = useStore((state) => state.playback.loopEnd)
  const tempo = useStore((state) => state.history.present.tempo)
  const measures = useStore((state) => state.history.present.measures.length)
  const speed = useStore((state) => state.playback.speed)
  const volume = useStore((state) => state.playback.volume)
  const muted = useStore((state) => state.playback.muted)
  const metronome = useStore((state) => state.playback.metronome)
  const showRhythm = useStore((state) => state.showRhythm)
  const density = useStore((state) => state.density)
  const zoom = useStore((state) => state.zoom)
  const cursor = useStore((state) => state.cursor.measureIndex)

  function write(next: Partial<WrittenDuration>) {
    setEntry({ ...entry, ...next }, true)
  }

  return (
    <div className="flex shrink-0 flex-col gap-2 border-b border-line bg-bg px-3 py-2">
      <div className="flex items-center gap-2 overflow-x-auto">
      <div className="flex items-center rounded-full bg-surface-3 p-1" role="group" aria-label="Transport">
        <IconButton aria-label={status === 'playing' ? 'Pause' : 'Play'} aria-pressed={status === 'playing'} title="Play or pause (Space)" active={status === 'playing'} onClick={() => playToggle()}>
          <Icon name={status === 'playing' ? 'pause' : 'play'} />
        </IconButton>
        <IconButton aria-label="Stop" title="Stop" onClick={() => stopPlayback()}>
          <Icon name="stop" />
        </IconButton>
        <IconButton aria-label="Play from the current measure" title="Play from this measure" onClick={() => playFrom(cursor)}>
          <Icon name="chevron" />
        </IconButton>
        <IconButton aria-label="Toggle loop" aria-pressed={loop} title="Loop" active={loop} onClick={() => toggleLoop()}>
          <Icon name="loop" />
        </IconButton>
        <IconButton aria-label="Toggle metronome" aria-pressed={metronome} title="Metronome" active={metronome} onClick={() => toggleMetronome()}>
          <Icon name="metro" />
        </IconButton>
      </div>
      <label className="flex items-center gap-1 font-mono text-[12px] tabular-nums text-muted">
        BPM
        <input aria-label="Tempo" type="number" min={40} max={280} value={tempo} onChange={(event) => editTempo(Number(event.target.value), false)} className="h-8 w-16 rounded-full border-0 bg-surface-3 px-3 text-ink" />
      </label>
      <label className="flex items-center gap-1 text-[12px] text-muted">
        Speed
        <select aria-label="Playback speed" value={speed} onChange={(event) => setSpeed(Number(event.target.value))} className="h-8 rounded-full border-0 bg-surface-3 px-3 text-ink">
          {[0.5, 0.75, 1, 1.25, 1.5].map((value) => <option key={value} value={value}>{value}×</option>)}
        </select>
      </label>
      <label className="flex items-center gap-1 text-[12px] text-muted" title="Master volume. Playback speed is separate from tempo.">
        Volume
        <input aria-label="Master volume" type="range" min={0} max={1} step={0.01} value={muted ? 0 : volume} onChange={(event) => setVolume(Number(event.target.value))} />
      </label>
      <IconButton aria-label={muted ? 'Unmute' : 'Mute'} aria-pressed={muted} active={muted} onClick={() => toggleMute()}>
        <span className="font-mono text-[11px]">M</span>
      </IconButton>
      </div>
      <div className="flex items-center gap-2 overflow-x-auto">
      <div className="flex items-center rounded-full bg-surface-3 p-1" role="group" aria-label="Note duration">
        {DURATIONS.map((item) => (
          <button key={item.value} type="button" aria-pressed={entry.value === item.value} title={item.name} className={`h-8 rounded-full px-2.5 font-mono text-[12px] tabular-nums ${entry.value === item.value ? 'bg-on text-on-ink' : 'text-ink hover:bg-surface-2'}`} onClick={() => write({ value: item.value })}>
            {item.label}
          </button>
        ))}
        <button type="button" aria-pressed={entry.dotted} title="Dotted note, one and a half times as long" className={`h-8 rounded-full px-2.5 font-mono ${entry.dotted ? 'bg-on text-on-ink' : 'text-ink hover:bg-surface-2'}`} onClick={() => write({ dotted: !entry.dotted })}>
          .
        </button>
        <button type="button" aria-pressed={entry.triplet} title="Triplet, three notes in the time of two" className={`h-8 rounded-full px-2.5 font-mono ${entry.triplet ? 'bg-on text-on-ink' : 'text-ink hover:bg-surface-2'}`} onClick={() => write({ triplet: !entry.triplet })}>
          3
        </button>
        <button type="button" title="Insert a rest at the cursor" className="h-8 rounded-full px-2.5 text-[12px] text-ink hover:bg-surface-2" onClick={() => insertRest()}>
          Rest
        </button>
      </div>
      <div className="flex items-center rounded-full bg-surface-3 p-1" role="group" aria-label="Measures">
        <button type="button" title="Add an empty measure after this one" className="h-8 rounded-full px-2.5 text-[12px] text-ink hover:bg-surface-2" onClick={() => addBar()}>Add</button>
        <button type="button" title="Duplicate this measure" className="h-8 rounded-full px-2.5 text-[12px] text-ink hover:bg-surface-2" onClick={() => duplicateBar()}>Duplicate</button>
        <button type="button" title="Delete this measure" className="h-8 rounded-full px-2.5 text-[12px] text-ink hover:bg-surface-2" onClick={() => requestDeleteBar()}>Delete</button>
        <button type="button" title="Move this measure left" className="h-8 rounded-full px-2.5 text-[12px] text-ink hover:bg-surface-2" onClick={() => nudgeBar(-1)}>Left</button>
        <button type="button" title="Move this measure right" className="h-8 rounded-full px-2.5 text-[12px] text-ink hover:bg-surface-2" onClick={() => nudgeBar(1)}>Right</button>
      </div>
      <label className="flex items-center gap-1 font-mono text-[12px] text-muted">
        Loop
        <input aria-label="Loop start measure" type="number" min={1} max={measures} value={loopStart + 1} onChange={(event) => setLoopBound('start', Number(event.target.value))} className="h-8 w-12 rounded-full border-0 bg-surface-3 px-2 text-center text-ink" />
        <input aria-label="Loop end measure" type="number" min={1} max={measures} value={loopEnd + 1} onChange={(event) => setLoopBound('end', Number(event.target.value))} className="h-8 w-12 rounded-full border-0 bg-surface-3 px-2 text-center text-ink" />
      </label>
      <button type="button" aria-pressed={showRhythm} className={`h-8 rounded-full px-3 text-[12px] ${showRhythm ? 'bg-on text-on-ink' : 'bg-surface-3 text-ink hover:bg-surface-2'}`} onClick={() => toggleRhythm()}>
        Rhythm
      </button>
      <button type="button" className="h-8 rounded-full bg-surface-3 px-3 text-[12px] text-ink hover:bg-surface-2" onClick={() => toggleDensity()}>
        {density === 'compact' ? 'Comfortable' : 'Compact'}
      </button>
      <label className="flex items-center gap-1 text-[12px] text-muted">
        Zoom
        <input aria-label="Score zoom" type="range" min={0.45} max={2.4} step={0.05} value={zoom} onChange={(event) => setZoom(Number(event.target.value))} />
      </label>
      <button type="button" title="Fit the whole song to the width of the score" className="h-8 rounded-full bg-surface-3 px-3 text-[12px] text-ink hover:bg-surface-2" onClick={() => fitWidth()}>
        Fit
      </button>
      </div>
    </div>
  )
}

function fitWidth() {
  const state = useStore.getState()
  const base = buildEditorLayout(state.history.present, 1, state.density, state.showRhythm)
  const scroller = document.querySelector('[aria-label="Tablature score"]')?.parentElement?.parentElement
  const width = scroller instanceof HTMLElement ? scroller.clientWidth - 80 : 1000
  setZoom(width / Math.max(1, base.width))
}
