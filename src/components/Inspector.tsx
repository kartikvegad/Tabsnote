import { TUNING_PRESETS } from '../model/presets'
import { deletePreset, editCapo, editMeta, editMeter, editTempo, requestPreset, setDialog, useStore } from '../store/useStore'
import { Field, NumberField, PanelTitle, SelectInput, TextInput } from './ui'

export function Inspector() {
  const open = useStore((state) => state.inspector)
  const project = useStore((state) => state.history.present)
  const presets = useStore((state) => state.customPresets)
  const signature = project.timeSignature

  return (
    <aside className={`${open ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'} ${open ? 'lg:w-[280px]' : 'lg:w-0'} absolute inset-y-0 right-0 z-30 w-[min(100%,320px)] overflow-hidden border-l border-line bg-bg transition-[width,transform] duration-panel lg:static`} aria-label="Song details">
      <div className="flex h-full w-[280px] flex-col gap-4 overflow-y-auto p-3">
        <section className="flex flex-col gap-2">
          <PanelTitle>Song</PanelTitle>
          <Field label="Artist">
            <TextInput aria-label="Artist" value={project.artist} onChange={(event) => editMeta({ artist: event.target.value })} />
          </Field>
          <Field label="Subtitle">
            <TextInput aria-label="Subtitle" value={project.subtitle} onChange={(event) => editMeta({ subtitle: event.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Beats">
              <NumberField aria-label="Beats per measure" min={1} max={16} value={signature.beats} onValue={(value) => { if (value != null) editMeter({ ...signature, beats: value }, false) }} />
            </Field>
            <Field label="Beat value">
              <SelectInput aria-label="Beat value" value={signature.beatValue} onChange={(event) => editMeter({ beats: signature.beats, beatValue: Number(event.target.value) as 1 | 2 | 4 | 8 | 16 }, false)}>
                {[1, 2, 4, 8, 16].map((value) => <option key={value} value={value}>{value}</option>)}
              </SelectInput>
            </Field>
          </div>
          <Field label="Tempo">
            <NumberField aria-label="Tempo" min={40} max={280} value={project.tempo} onValue={(value) => { if (value != null) editTempo(value, false) }} />
          </Field>
        </section>
        <section className="flex flex-col gap-2">
          <PanelTitle>Instrument</PanelTitle>
          <Field label="Tuning">
            <SelectInput aria-label="Tuning preset" value="" onChange={(event) => { if (event.target.value) requestPreset(event.target.value) }}>
              <option value="">Apply a tuning…</option>
              {TUNING_PRESETS.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
              {presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
            </SelectInput>
          </Field>
          <button type="button" className="h-9 rounded-full bg-surface-3 px-3 text-left text-[12px] text-ink hover:bg-surface-2" onClick={() => setDialog({ type: 'save-preset' })}>
            Save current tuning
          </button>
          {presets.map((preset) => (
            <button key={preset.id} type="button" className="text-left text-[12px] text-danger" onClick={() => void deletePreset(preset.id)}>
              Delete {preset.name}
            </button>
          ))}
          <Field label="Capo">
            <NumberField aria-label="Capo" min={0} max={project.instrument.maxFret} value={project.instrument.capo} onValue={(value) => { if (value != null) editCapo(value) }} />
          </Field>
        </section>
      </div>
    </aside>
  )
}
