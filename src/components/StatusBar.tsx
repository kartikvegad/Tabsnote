import { formatPitch } from '../model/pitch'
import { beatLabel, effectiveSignature } from '../model/timing'
import { tuningTopToBottom } from '../model/score'
import { setDialog, useStore } from '../store/useStore'

export function StatusBar() {
  const project = useStore((state) => state.history.present)
  const cursor = useStore((state) => state.cursor)
  const banner = useStore((state) => state.banner)
  const storage = useStore((state) => state.storageNote)
  const measure = project.measures[cursor.measureIndex]
  const signature = measure ? effectiveSignature(project, measure) : project.timeSignature
  const beat = measure ? beatLabel(cursor.tick, signature) : { beat: 1, pulse: 0 }
  const string = project.instrument.strings[cursor.stringIndex]
  const message = banner?.text ?? storage

  return (
    <footer className="z-40 flex h-10 shrink-0 items-center gap-3 border-t border-line bg-bg px-4 text-[12px] text-muted">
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
