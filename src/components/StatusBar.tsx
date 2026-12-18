import { formatPitch } from '../model/pitch'
import { tuningTopToBottom } from '../model/score'
import { beatLabel, effectiveSignature } from '../model/timing'
import { editTempo, playToggle, setDialog, setSpeed, setVolume, stopPlayback, toggleMute, useStore } from '../store/useStore'
import { Icon } from './Icons'
import { IconButton, NumberField } from './ui'

export function StatusBar() {
  const project = useStore((state) => state.history.present)
  const cursor = useStore((state) => state.cursor)
  const banner = useStore((state) => state.banner)
  const storage = useStore((state) => state.storageNote)
  const status = useStore((state) => state.playback.status)
  const speed = useStore((state) => state.playback.speed)
  const volume = useStore((state) => state.playback.volume)
  const muted = useStore((state) => state.playback.muted)
  const measure = project.measures[cursor.measureIndex]
  const signature = measure ? effectiveSignature(project, measure) : project.timeSignature
  const beat = measure ? beatLabel(cursor.tick, signature) : { beat: 1, pulse: 0 }
  const string = project.instrument.strings[cursor.stringIndex]
  const message = banner?.text ?? storage

  return (
    <footer className="z-40 flex h-12 shrink-0 items-center gap-3 border-t border-line bg-bg px-3 text-[12px] text-muted">
      <div className="flex items-center rounded-full bg-surface-3 p-0.5" role="group" aria-label="Playback">
        <IconButton aria-label={status === 'playing' ? 'Pause' : 'Play'} aria-pressed={status === 'playing'} title="Play or pause (Space)" active={status === 'playing'} onClick={() => playToggle()}>
          <Icon name={status === 'playing' ? 'pause' : 'play'} />
        </IconButton>
        <IconButton aria-label="Stop" title="Stop" onClick={() => stopPlayback()}>
          <Icon name="stop" />
        </IconButton>
      </div>
      <label className="flex items-center gap-1 font-mono tabular-nums text-muted">
        BPM
        <NumberField aria-label="Tempo" min={40} max={280} value={project.tempo} onValue={(value) => { if (value != null) editTempo(value, false) }} className="h-8 w-16 px-3" />
      </label>
      <label className="flex items-center gap-1">
        Speed
        <select aria-label="Playback speed" value={speed} onChange={(event) => setSpeed(Number(event.target.value))} className="h-8 rounded-full border-0 bg-surface-3 px-3 text-ink">
          {[0.5, 0.75, 1, 1.25, 1.5].map((value) => <option key={value} value={value}>{value}×</option>)}
        </select>
      </label>
      <label className="flex items-center gap-1" title="Master volume">
        Volume
        <input aria-label="Master volume" type="range" min={0} max={1} step={0.01} value={muted ? 0 : volume} onChange={(event) => setVolume(Number(event.target.value))} />
      </label>
      <IconButton aria-label={muted ? 'Unmute' : 'Mute'} aria-pressed={muted} active={muted} onClick={() => toggleMute()}>
        <span className="font-mono text-[11px]">M</span>
      </IconButton>
      <span className="font-mono tabular-nums text-ink">M{cursor.measureIndex + 1} · Beat {beat.beat}</span>
      <span className="hidden font-mono tabular-nums md:inline">{signature.beats}/{signature.beatValue}</span>
      <span className="hidden font-mono tabular-nums lg:inline">{string ? formatPitch(string.pitch) : ''}</span>
      <span className="hidden min-w-0 truncate font-mono text-[11px] text-faint xl:inline" title="Top of the tab to bottom">
        Top→bottom {tuningTopToBottom(project)}
      </span>
      <span className={`min-w-0 flex-1 truncate ${banner?.tone === 'error' ? 'text-danger' : ''}`} role="status">{message}</span>
      <button type="button" className="h-7 shrink-0 rounded-full bg-surface-3 px-3 text-ink hover:bg-surface-2" onClick={() => setDialog({ type: 'shortcuts' })}>
        Shortcuts
      </button>
    </footer>
  )
}
