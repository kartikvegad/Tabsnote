import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { defaultPdfOptions, type PdfOptions } from '../pdf/layout'
import { exportProjectPdf } from '../pdf/render'
import { FOLDER_COLORS, FOLDER_TYPES, isFolderColor, type FolderColorId, type FolderType } from '../library/folders'
import { TUNING_PRESETS } from '../model/presets'
import { containerRange, sectionAt, sectionStartsAt } from '../model/score'
import {
  confirmDeleteBar,
  confirmDeleteSong,
  confirmMeter,
  confirmPreset,
  confirmRemoveString,
  createFolder,
  createSong,
  savePreset,
  deleteSectionBars,
  removeSection,
  saveSection,
  setDialog,
  slug,
  useStore,
} from '../store/useStore'
import { Button, Field, NumberField, SelectInput, TextInput } from './ui'

export function Dialogs() {
  const dialog = useStore((state) => state.dialog)
  if (!dialog) return null
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[var(--scrim)] p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null) }}>
      {dialog.type === 'pdf' && <PdfDialog />}
      {dialog.type === 'shortcuts' && <ShortcutDialog />}
      {dialog.type === 'new' && <NewDialog />}
      {dialog.type === 'section' && <SectionDialog />}
      {dialog.type === 'new-folder' && <FolderDialog />}
      {dialog.type === 'save-preset' && <PresetDialog />}
      {dialog.type === 'message' && <MessageDialog title={dialog.title} body={dialog.body} />}
      {dialog.type === 'confirm-delete-song' && (
        <Confirm title={`Delete “${dialog.title}”?`} body="This removes the song from this browser. Export JSON first if you want a backup." confirm="Delete song" danger onConfirm={() => void confirmDeleteSong()} />
      )}
      {dialog.type === 'confirm-remove-string' && (
        <Confirm title={`Remove the ${dialog.name} string?`} body={`This deletes ${dialog.noteCount} ${dialog.noteCount === 1 ? 'note' : 'notes'} on that string. You can undo it afterward.`} confirm="Remove string" danger onConfirm={confirmRemoveString} />
      )}
      {dialog.type === 'confirm-preset' && (
        <Confirm title={`Apply ${dialog.name}?`} body={`${dialog.noteCount} ${dialog.noteCount === 1 ? 'note' : 'notes'} on strings that will not exist afterward will be deleted. Frets on the remaining strings stay as written.`} confirm="Apply tuning" danger onConfirm={confirmPreset} />
      )}
      {dialog.type === 'confirm-delete-measure' && (
        <Confirm title="Delete this measure?" body="The notes in it will be removed. You can undo the deletion." confirm="Delete measure" danger onConfirm={confirmDeleteBar} />
      )}
      {dialog.type === 'confirm-meter' && (
        <Confirm title="Change the time signature?" body={dialog.message} confirm="Drop notes and change meter" danger onConfirm={confirmMeter} />
      )}
    </div>
  )
}

function Frame({ title, children, wide = false }: { title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useEffect(() => {
    const root = ref.current
    if (!root) return
    const previous = document.activeElement as HTMLElement | null
    const items = () => [...root.querySelectorAll<HTMLElement>('button, input, select, textarea, a')].filter((item) => !item.hasAttribute('disabled'))
    items()[0]?.focus()
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Tab') return
      const list = items()
      if (!list.length) return
      const first = list[0]
      const last = list[list.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    root.addEventListener('keydown', onKey)
    return () => {
      root.removeEventListener('keydown', onKey)
      previous?.focus()
    }
  }, [])
  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} className={`max-h-[90vh] overflow-y-auto rounded-[28px] border border-line bg-surface p-5 shadow-[var(--shadow)] ${wide ? 'w-[min(960px,100%)]' : 'w-[min(440px,100%)]'}`}>
      <h2 id={titleId} className="font-display text-[18px] font-medium tracking-tight text-ink">{title}</h2>
      <div className="mt-3">{children}</div>
    </div>
  )
}

function Confirm({ title, body, confirm, danger, onConfirm }: { title: string; body: string; confirm: string; danger?: boolean; onConfirm: () => void }) {
  return (
    <Frame title={title}>
      <p className="text-[13px] leading-relaxed text-muted">{body}</p>
      <div className="mt-4 flex justify-end gap-2">
        <Button onClick={() => setDialog(null)}>Cancel</Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>{confirm}</Button>
      </div>
    </Frame>
  )
}

function MessageDialog({ title, body }: { title: string; body: string }) {
  return (
    <Frame title={title}>
      <p className="text-[13px] leading-relaxed text-muted">{body}</p>
      <div className="mt-4 flex justify-end">
        <Button variant="primary" onClick={() => setDialog(null)}>Close</Button>
      </div>
    </Frame>
  )
}

function ShortcutDialog() {
  const rows = [
    ['Arrow keys', 'Move the cursor'],
    ['Shift + arrows', 'Extend the selection'],
    ['0–9', 'Enter a fret'],
    ['h / p', 'Hammer-on, pull-off'],
    ['/ \\ s', 'Slide up, slide down, or slide to the next note'],
    ['b / r / ~', 'Bend a whole step, release, vibrato'],
    ['x / m / *', 'Dead note, palm mute, harmonic'],
    ['t / l', 'Tap, let ring'],
    ['Enter', 'Commit the fret and advance'],
    ['Delete / Backspace', 'Remove the selected note'],
    ['Space', 'Play or pause'],
    ['Ctrl/Cmd + Z', 'Undo'],
    ['Ctrl/Cmd + Shift + Z', 'Redo'],
    ['Ctrl/Cmd + C / X / V', 'Copy, cut, paste'],
    ['Ctrl/Cmd + S', 'Save'],
    ['Escape', 'Clear the selection or close a dialog'],
    ['?', 'Open this list'],
  ]
  return (
    <Frame title="Keyboard shortcuts">
      <table className="w-full text-left text-[13px]">
        <tbody>
          {rows.map(([key, action]) => (
            <tr key={key} className="border-b border-line">
              <th scope="row" className="py-1.5 pr-3 font-mono text-[12px] font-medium text-ink">{key}</th>
              <td className="py-1.5 text-muted">{action}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 flex justify-end">
        <Button variant="primary" onClick={() => setDialog(null)}>Close</Button>
      </div>
    </Frame>
  )
}

function NewDialog() {
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const [subtitle, setSubtitle] = useState('')
  const [presetId, setPresetId] = useState('guitar-standard')
  const [tempo, setTempo] = useState(100)
  return (
    <Frame title="New composition">
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (!title.trim()) return
          void createSong({ title, artist, subtitle, presetId, tempo })
        }}
      >
        <Field label="Title">
          <TextInput aria-label="New composition title" value={title} autoFocus required onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Artist">
          <TextInput aria-label="Artist" value={artist} onChange={(event) => setArtist(event.target.value)} />
        </Field>
        <Field label="Description">
          <TextInput aria-label="Description" value={subtitle} onChange={(event) => setSubtitle(event.target.value)} />
        </Field>
        <Field label="Instrument">
          <SelectInput aria-label="Starting instrument" value={presetId} onChange={(event) => setPresetId(event.target.value)}>
            {TUNING_PRESETS.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
          </SelectInput>
        </Field>
        <Field label="Tempo">
          <NumberField aria-label="Tempo" min={40} max={280} value={tempo} onValue={(value) => { if (value != null) setTempo(value) }} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={() => setDialog(null)}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!title.trim()}>Create</Button>
        </div>
      </form>
    </Frame>
  )
}

function SectionDialog() {
  const project = useStore((state) => state.history.present)
  const index = useStore((state) => state.cursor.measureIndex)
  const dialog = useStore((state) => state.dialog)
  const record = sectionAt(project, index)
  const existing = record?.name ?? ''
  const inPlace = dialog?.type === 'section' && Boolean(dialog.inPlace)
  let order = 0
  for (let cursor = 0; cursor < index; cursor += 1) if (sectionStartsAt(project, cursor)) order += 1
  const shown = isFolderColor(record?.color) ? record.color : FOLDER_COLORS[order % FOLDER_COLORS.length].id
  const range = containerRange(project, index)
  const bars = range ? range.end - range.start : 0
  const canDropBars = bars > 0 && project.measures.length - bars >= 1
  const [name, setName] = useState(existing)
  const [color, setColor] = useState<FolderColorId>(shown)
  const colorLabel = useId()
  const unchanged = Boolean(existing) && name.trim() === existing && color === shown
  return (
    <Frame title={existing || `Section at measure ${index + 1}`}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (!name.trim() || unchanged) return
          saveSection(name, color, inPlace)
        }}
      >
        <Field label="Name">
          <TextInput aria-label="Section name" value={name} placeholder="Intro" autoFocus onChange={(event) => setName(event.target.value)} />
        </Field>
        <div className="flex flex-col gap-1 text-[12px] text-muted">
          <span id={colorLabel}>Color</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby={colorLabel}>
            {FOLDER_COLORS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={color === item.id}
                aria-label={item.name}
                className={`h-8 w-8 rounded-full ${color === item.id ? 'outline outline-2 outline-offset-2 outline-on' : ''}`}
                style={{ background: item.bg, boxShadow: `inset 0 0 0 1px ${item.ink}` }}
                onClick={() => setColor(item.id)}
              />
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={() => setDialog(null)}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!name.trim() || unchanged}>Save</Button>
        </div>
      </form>
      {(existing || inPlace) && (
        <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
          {existing && <Button type="button" className="w-full justify-start" onClick={() => removeSection()}>Delete section</Button>}
          <Button type="button" className="w-full justify-start" variant="danger" disabled={!canDropBars} onClick={() => deleteSectionBars()}>
            {bars === 1 ? 'Delete the bar in this section' : `Delete all ${bars} bars in this section`}
          </Button>
          <p className="text-[12px] leading-relaxed text-muted">
            {existing
              ? canDropBars
                ? 'Delete section removes the name. The bars stay. Deleting the bars removes this part of the song, up to the next section.'
                : 'Delete section removes the name. These bars are the whole song, so they stay.'
              : 'Name this card to keep the section. Deleting the bars removes this part of the song.'}
          </p>
        </div>
      )}
    </Frame>
  )
}

function FolderDialog() {
  const [name, setName] = useState('')
  const [type, setType] = useState<FolderType>(FOLDER_TYPES[0])
  const [description, setDescription] = useState('')
  const [color, setColor] = useState<FolderColorId>(FOLDER_COLORS[0].id)
  return (
    <Frame title="New folder">
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (!name.trim()) return
          void createFolder({ name, type, description, color })
        }}
      >
        <Field label="Name">
          <TextInput aria-label="Folder name" value={name} autoFocus required onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Type">
          <SelectInput aria-label="Folder type" value={type} onChange={(event) => setType(event.target.value as FolderType)}>
            {FOLDER_TYPES.map((item) => <option key={item} value={item}>{item}</option>)}
          </SelectInput>
        </Field>
        <Field label="Description">
          <TextInput aria-label="Folder description" value={description} onChange={(event) => setDescription(event.target.value)} />
        </Field>
        <div className="flex flex-col gap-1 text-[12px] text-muted">
          <span id="folder-color-label">Color</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="folder-color-label">
            {FOLDER_COLORS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={color === item.id}
                aria-label={item.name}
                className={`h-8 w-8 rounded-full ${color === item.id ? 'outline outline-2 outline-offset-2 outline-on' : ''}`}
                style={{ background: item.bg, boxShadow: `inset 0 0 0 1px ${item.ink}` }}
                onClick={() => setColor(item.id)}
              />
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={() => setDialog(null)}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!name.trim()}>Create folder</Button>
        </div>
      </form>
    </Frame>
  )
}

function PresetDialog() {
  const [name, setName] = useState('')
  return (
    <Frame title="Save tuning">
      <Field label="Preset name">
        <TextInput aria-label="Tuning preset name" value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
      <div className="mt-4 flex justify-end gap-2">
        <Button onClick={() => setDialog(null)}>Cancel</Button>
        <Button variant="primary" onClick={() => void savePreset(name)}>Save tuning</Button>
      </div>
    </Frame>
  )
}

function PdfDialog() {
  const project = useStore((state) => state.history.present)
  const [options, setOptions] = useState<PdfOptions>(defaultPdfOptions())
  const [url, setUrl] = useState<string | null>(null)
  const [bytes, setBytes] = useState<Uint8Array | null>(null)
  const [pages, setPages] = useState(0)
  const [warnings, setWarnings] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  function patch(partial: Partial<PdfOptions>) {
    setOptions((current) => ({ ...current, ...partial }))
    setBytes(null)
    if (url) URL.revokeObjectURL(url)
    setUrl(null)
  }

  async function preview() {
    setBusy(true)
    setError(null)
    try {
      const result = await exportProjectPdf(project, options)
      const copy = new Uint8Array(result.bytes)
      const next = URL.createObjectURL(new Blob([copy], { type: 'application/pdf' }))
      if (url) URL.revokeObjectURL(url)
      setUrl(next)
      setBytes(result.bytes)
      setPages(result.layout.pages.length)
      setWarnings(result.layout.warnings)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The PDF could not be built.')
    } finally {
      setBusy(false)
    }
  }

  function download() {
    if (!bytes) return
    const copy = new Uint8Array(bytes)
    const href = URL.createObjectURL(new Blob([copy], { type: 'application/pdf' }))
    const link = document.createElement('a')
    link.href = href
    link.download = `${slug(project.title)}.pdf`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(href), 1500)
  }

  return (
    <Frame title="Export PDF" wide>
      <p className="text-[13px] text-muted">The file is drawn from the whole score, including measures that are scrolled out of view.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Field label="Page">
          <SelectInput aria-label="Page size" value={options.pageSize} onChange={(event) => patch({ pageSize: event.target.value as PdfOptions['pageSize'] })}>
            <option value="letter">US Letter</option>
            <option value="a4">A4</option>
          </SelectInput>
        </Field>
        <Field label="Orientation">
          <SelectInput aria-label="Orientation" value={options.orientation} onChange={(event) => patch({ orientation: event.target.value as PdfOptions['orientation'] })}>
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </SelectInput>
        </Field>
        <Field label="Measures per system">
          <NumberField aria-label="Measures per system" min={1} max={8} value={options.measuresPerSystem} onValue={(value) => { if (value != null) patch({ measuresPerSystem: value }) }} />
        </Field>
        <Field label="Text size">
          <NumberField aria-label="Fret text size" min={8} max={18} value={options.fontSize} onValue={(value) => { if (value != null) patch({ fontSize: value }) }} />
        </Field>
        <label className="flex items-end gap-2 pb-2 text-[13px] text-ink">
          <input type="checkbox" checked={options.showRhythm} onChange={(event) => patch({ showRhythm: event.target.checked })} />
          Print rhythm
        </label>
        <label className="flex items-end gap-2 pb-2 text-[13px] text-ink">
          <input type="checkbox" checked={options.dark} onChange={(event) => patch({ dark: event.target.checked })} />
          Dark styled export
        </label>
      </div>
      {error && <p className="mt-2 text-[13px] text-danger">{error}</p>}
      {warnings.map((warning) => <p key={warning} className="mt-2 text-[13px] text-muted">{warning}</p>)}
      <div className="mt-3 h-[420px] overflow-hidden rounded-[20px] border border-line bg-bg">
        {url ? <iframe title="PDF preview" src={url} className="h-full w-full" /> : <p className="p-4 text-[13px] text-muted">Preview the score before downloading. {pages > 0 ? `${pages} pages ready.` : ''}</p>}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="font-mono text-[12px] text-faint">{pages > 0 ? `${pages} ${pages === 1 ? 'page' : 'pages'}` : 'Not previewed'}</span>
        <div className="flex gap-2">
          <Button onClick={() => setDialog(null)}>Close</Button>
          <Button onClick={() => void preview()} disabled={busy}>{busy ? 'Building…' : 'Preview'}</Button>
          <Button variant="primary" disabled={!bytes} onClick={download}>Download PDF</Button>
        </div>
      </div>
    </Frame>
  )
}
