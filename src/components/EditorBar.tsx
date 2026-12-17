import { editMeta, redo, saveNow, setDialog, undo, useStore } from '../store/useStore'
import { Icon } from './Icons'
import { IconButton } from './ui'

export function EditorBar() {
  const title = useStore((state) => state.history.present.title)
  const saveStatus = useStore((state) => state.saveStatus)
  const saveError = useStore((state) => state.saveError)
  const past = useStore((state) => state.history.past.length)
  const future = useStore((state) => state.history.future.length)
  const label = saveStatus === 'saving' ? 'Saving' : saveStatus === 'dirty' ? 'Unsaved' : saveStatus === 'error' ? 'Save failed' : 'Saved'

  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-line bg-bg px-3 py-2">
      <input
        aria-label="Composition title"
        value={title}
        onChange={(event) => editMeta({ title: event.target.value })}
        className="h-8 min-w-0 flex-1 rounded-full bg-surface-3 px-3 text-[13px] outline-none sm:max-w-xs"
      />
      <IconButton aria-label="Undo" title="Undo" disabled={!past} onClick={() => undo()}>
        <Icon name="undo" size={15} />
      </IconButton>
      <IconButton aria-label="Redo" title="Redo" disabled={!future} onClick={() => redo()}>
        <Icon name="redo" size={15} />
      </IconButton>
      <span className="hidden text-[12px] text-muted sm:inline" role="status">{label}{saveError ? `: ${saveError}` : ''}</span>
      <button type="button" className="h-8 rounded-full bg-surface-3 px-3 text-[13px]" onClick={() => void saveNow()}>Save</button>
      <button type="button" className="inline-flex h-8 items-center gap-1.5 rounded-full bg-on px-3 text-[13px] text-on-ink" onClick={() => setDialog({ type: 'pdf' })}>
        <Icon name="pdf" size={14} />
        Export PDF
      </button>
    </div>
  )
}
