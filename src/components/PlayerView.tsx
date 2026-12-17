import { measureLength, measureStartTicks, ticksToSeconds, buildTempoMap } from '../model/timing'
import { playLibraryFile, playSong, stopPlayback, toggleHeard, useStore } from '../store/useStore'
import { Icon } from './Icons'

export function PlayerView() {
  const library = useStore((state) => state.library)
  const files = useStore((state) => state.files)
  const project = useStore((state) => state.history.present)
  const status = useStore((state) => state.playback.status)
  const tick = useStore((state) => state.playback.tick)
  const playingFileId = useStore((state) => state.playingFileId)
  const audioFiles = files.filter((file) => file.mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac)$/i.test(file.name))
  const listed = library.some((song) => song.id === project.id)
  const ends = measureStartTicks(project)
  const last = project.measures[project.measures.length - 1]
  const endTick = last ? (ends[project.measures.length - 1] ?? 0) + measureLength(project, last) : 1
  const progress = playingFileId ? 0 : Math.min(1, tick / Math.max(1, endTick))
  const seconds = playingFileId ? 0 : ticksToSeconds(tick, buildTempoMap(project))

  return (
    <main className="min-h-0 flex-1 overflow-y-auto px-6 py-8 sm:px-10">
      <h1 className="font-display text-[32px] font-medium tracking-tight">Player</h1>
      <p className="mt-1 text-[14px] text-muted">{playingFileId ? 'File' : listed ? project.title : 'Nothing to play yet.'}</p>
      <div className="mt-6 flex max-w-lg items-center gap-3">
        <button type="button" className="grid h-11 w-11 place-items-center rounded-full bg-on text-on-ink disabled:opacity-40" aria-label={status === 'playing' ? 'Pause' : 'Play'} disabled={!listed && !playingFileId} onClick={() => toggleHeard()}>
          <Icon name={status === 'playing' ? 'pause' : 'play'} />
        </button>
        <button type="button" className="grid h-11 w-11 place-items-center rounded-full bg-surface-3" aria-label="Stop" onClick={() => stopPlayback()}>
          <Icon name="stop" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
            <div className="h-full bg-on" style={{ width: `${progress * 100}%` }} />
          </div>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-faint">{playingFileId ? 'Audio file' : formatClock(seconds)}</p>
        </div>
      </div>
      <section className="mt-8 max-w-lg">
        <h2 className="text-[13px] text-faint">Tabs</h2>
        <ul className="mt-2">
          {library.map((song) => (
            <li key={song.id} className="border-b border-line">
              <button type="button" className="flex w-full items-center justify-between gap-3 py-2.5 text-left" onClick={() => void playSong(song.id)}>
                <span className="truncate text-[14px]">{song.title}</span>
                <span className="font-mono text-[12px] text-faint">{song.tempo}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      {audioFiles.length > 0 && (
        <section className="mt-8 max-w-lg">
          <h2 className="text-[13px] text-faint">Uploaded audio</h2>
          <ul className="mt-2">
            {audioFiles.map((file) => (
              <li key={file.id} className="border-b border-line">
                <button type="button" className="flex w-full items-center justify-between gap-3 py-2.5 text-left" onClick={() => void playLibraryFile(file.id)}>
                  <span className="truncate text-[14px]">{file.name}</span>
                  <span className="text-[12px] text-faint">{playingFileId === file.id ? 'Playing' : 'Play'}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}

function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(whole / 60)
  const rest = whole % 60
  return `${minutes}:${String(rest).padStart(2, '0')}`
}
