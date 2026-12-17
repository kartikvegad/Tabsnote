import { FLAT_NAMES, SHARP_NAMES, formatPitch, pitchMidi, soundingMidi } from '../model/pitch'
import { findNote } from '../model/score'
import { SYNTHESIS_NOTE, TECHNIQUE_LABEL, previousNote, validateTechniques } from '../model/technique'
import { beatLabel, effectiveSignature } from '../model/timing'
import { TUNING_PRESETS } from '../model/presets'
import type { Technique } from '../model/types'
import {
  applyTechnique,
  clearTechnique,
  clearTempoHere,
  deletePreset,
  editCapo,
  editMaxFret,
  editMeta,
  editMeter,
  editStringName,
  editStringPitch,
  editTempo,
  requestAddString,
  requestMoveString,
  requestPreset,
  requestRemoveString,
  setDialog,
  updateSelectedFret,
  useStore,
} from '../store/useStore'
import { Field, PanelTitle, SelectInput, TextInput } from './ui'

export function Inspector() {
  const open = useStore((state) => state.inspector)
  const project = useStore((state) => state.history.present)
  const cursor = useStore((state) => state.cursor)
  const selectedId = useStore((state) => state.selectedNoteIds[0] ?? null)
  const presets = useStore((state) => state.customPresets)
  const found = selectedId ? findNote(project, selectedId) : null
  const measure = project.measures[cursor.measureIndex]
  const signature = measure ? effectiveSignature(project, measure) : project.timeSignature
  const position = measure ? beatLabel(cursor.tick, signature) : { beat: 1, pulse: 0 }
  const string = project.instrument.strings[cursor.stringIndex]
  const sounding = found?.note && !found.note.rest && found.note.fret != null && string
    ? soundingMidi(pitchMidi(project.instrument.strings.find((item) => item.id === found.note.stringId)?.pitch ?? string.pitch), found.note.fret, project.instrument.capo)
    : null

  return (
    <aside className={`${open ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'} ${open ? 'lg:w-[280px]' : 'lg:w-0'} absolute inset-y-0 right-0 z-30 w-[min(100%,320px)] overflow-hidden border-l border-line bg-bg transition-[width,transform] duration-panel lg:static`} aria-label="Inspector">
      <div className="flex h-full w-[280px] flex-col gap-4 overflow-y-auto p-3">
        <section className="flex flex-col gap-2">
          <PanelTitle>Selection</PanelTitle>
          <p className="px-1 font-mono text-[12px] tabular-nums text-ink">
            Measure {cursor.measureIndex + 1} · Beat {position.beat} · {string ? formatPitch(string.pitch) : '—'}
          </p>
          {found?.note && !found.note.rest ? (
            <Field label="Fret">
              <TextInput
                aria-label="Selected fret"
                type="number"
                min={0}
                max={project.instrument.maxFret}
                value={found.note.fret ?? 0}
                onChange={(event) => updateSelectedFret(Number(event.target.value))}
              />
            </Field>
          ) : (
            <p className="px-1 text-[12px] text-muted">No note on this cell. Type a fret to write one.</p>
          )}
          {sounding != null && <p className="px-1 text-[12px] text-muted">Sounds MIDI {sounding}, capo {project.instrument.capo} included.</p>}
        </section>
        {found?.note && !found.note.rest && (
          <section className="flex flex-col gap-2">
            <PanelTitle>Techniques</PanelTitle>
            <div className="grid grid-cols-2 gap-1">
              {(['hammer-on', 'pull-off', 'slide-up', 'slide-down', 'vibrato', 'palm-mute', 'dead', 'harmonic', 'let-ring', 'tap', 'release'] as const).map((type) => {
                const on = found.note.techniques.some((item) => item.type === type)
                return (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={on}
                    className={`h-8 rounded-full px-3 text-left text-[12px] ${on ? 'bg-on text-on-ink' : 'bg-surface-3 text-ink hover:bg-surface-2'}`}
                    onClick={() => (on ? clearTechnique(type) : applyTechnique({ type }))}
                  >
                    {TECHNIQUE_LABEL[type]}
                  </button>
                )
              })}
            </div>
            <Field label="Bend amount">
              <SelectInput
                aria-label="Bend amount"
                value={bendValue(found.note.techniques)}
                onChange={(event) => {
                  const amount = Number(event.target.value)
                  if (amount === 0) clearTechnique('bend')
                  else applyTechnique({ type: 'bend', semitones: amount })
                }}
              >
                <option value={0}>None</option>
                {[0.5, 1, 1.5, 2, 3].map((amount) => <option key={amount} value={amount}>{amount} semitone{amount === 1 ? '' : 's'}</option>)}
              </SelectInput>
            </Field>
            <Field label="Grace fret">
              <TextInput
                aria-label="Grace fret"
                type="number"
                min={0}
                max={project.instrument.maxFret}
                value={graceValue(found.note.techniques)}
                onChange={(event) => applyTechnique({ type: 'grace', fret: Number(event.target.value) })}
              />
            </Field>
            <p className="px-1 text-[12px] leading-snug text-muted">{techniqueHint(project, found.note)}</p>
          </section>
        )}
        <section className="flex flex-col gap-2">
          <PanelTitle>Score</PanelTitle>
          <Field label="Artist">
            <TextInput aria-label="Artist" value={project.artist} onChange={(event) => editMeta({ artist: event.target.value })} />
          </Field>
          <Field label="Subtitle">
            <TextInput aria-label="Subtitle" value={project.subtitle} onChange={(event) => editMeta({ subtitle: event.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Beats">
              <TextInput aria-label="Beats per measure" type="number" min={1} max={16} value={project.timeSignature.beats} onChange={(event) => editMeter({ ...project.timeSignature, beats: Number(event.target.value) }, false)} />
            </Field>
            <Field label="Beat value">
              <SelectInput aria-label="Beat value" value={project.timeSignature.beatValue} onChange={(event) => editMeter({ beats: project.timeSignature.beats, beatValue: Number(event.target.value) as 1 | 2 | 4 | 8 | 16 }, false)}>
                {[1, 2, 4, 8, 16].map((value) => <option key={value} value={value}>{value}</option>)}
              </SelectInput>
            </Field>
          </div>
          <Field label="Tempo at this measure">
            <TextInput
              aria-label="Measure tempo"
              type="number"
              min={40}
              max={280}
              placeholder="Inherits song tempo"
              value={measure?.tempo ?? ''}
              onChange={(event) => {
                if (event.target.value === '') clearTempoHere()
                else editTempo(Number(event.target.value), true)
              }}
            />
          </Field>
        </section>
        <section className="flex flex-col gap-2">
          <PanelTitle>Instrument</PanelTitle>
          <p className="px-1 text-[12px] leading-snug text-muted">The first string is the top line. Pitch is separate from that order, so the lowest note usually sits at the bottom.</p>
          <Field label="Tuning preset">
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
          <div className="grid grid-cols-2 gap-2">
            <Field label="Capo">
              <TextInput aria-label="Capo" type="number" min={0} max={project.instrument.maxFret} value={project.instrument.capo} onChange={(event) => editCapo(Number(event.target.value))} />
            </Field>
            <Field label="Max fret">
              <TextInput aria-label="Maximum fret" type="number" min={12} max={36} value={project.instrument.maxFret} onChange={(event) => editMaxFret(Number(event.target.value))} />
            </Field>
          </div>
          <p className="px-1 font-mono text-[11px] leading-relaxed text-faint">Low → high {project.instrument.strings.slice().reverse().map((item) => formatPitch(item.pitch)).join(' ')}</p>
          <ul className="flex flex-col gap-2">
            {project.instrument.strings.map((item, index) => (
              <li key={item.id} className="border-b border-line py-3">
                <div className="mb-2 flex items-center justify-between text-[12px] text-muted">
                  <span>String {index + 1} · {index === 0 ? 'top' : index === project.instrument.strings.length - 1 ? 'bottom' : 'middle'}</span>
                  <span className="font-mono normal-case tracking-normal text-ink">{formatPitch(item.pitch)}</span>
                </div>
                <TextInput aria-label={`Name of string ${index + 1}`} value={item.name} onChange={(event) => editStringName(item.id, event.target.value)} />
                <div className="mt-1 grid grid-cols-[1fr_72px] gap-1">
                  <SelectInput aria-label={`Pitch of string ${index + 1}`} value={item.pitch.semitone} onChange={(event) => editStringPitch(item.id, { ...item.pitch, semitone: Number(event.target.value) })}>
                    {(item.pitch.spelling === 'flat' ? FLAT_NAMES : SHARP_NAMES).map((name, semitone) => <option key={name} value={semitone}>{name}</option>)}
                  </SelectInput>
                  <TextInput aria-label={`Octave of string ${index + 1}`} type="number" min={0} max={8} value={item.pitch.octave} onChange={(event) => editStringPitch(item.id, { ...item.pitch, octave: Number(event.target.value) })} />
                </div>
                <div className="mt-1 flex gap-1">
                  <button type="button" className="text-[12px] text-muted hover:text-ink" onClick={() => requestMoveString(index, -1)}>Up</button>
                  <button type="button" className="text-[12px] text-muted hover:text-ink" onClick={() => requestMoveString(index, 1)}>Down</button>
                  <button type="button" className="ml-auto text-[12px] text-danger" onClick={() => requestRemoveString(item.id)}>Remove</button>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <button type="button" className="h-9 flex-1 rounded-full bg-surface-3 text-[12px] text-ink hover:bg-surface-2" onClick={() => requestAddString('top')}>Add high string</button>
            <button type="button" className="h-9 flex-1 rounded-full bg-surface-3 text-[12px] text-ink hover:bg-surface-2" onClick={() => requestAddString('bottom')}>Add low string</button>
          </div>
        </section>
      </div>
    </aside>
  )
}

function bendValue(techniques: Technique[]): number {
  const bend = techniques.find((item) => item.type === 'bend')
  return bend && bend.type === 'bend' ? bend.semitones : 0
}

function graceValue(techniques: Technique[]): number | '' {
  const grace = techniques.find((item) => item.type === 'grace')
  return grace && grace.type === 'grace' ? grace.fret : ''
}

function techniqueHint(project: ReturnType<typeof useStore.getState>['history']['present'], note: NonNullable<ReturnType<typeof findNote>>['note']): string {
  const error = validateTechniques(project, note, note.techniques)
  if (error) return error
  if (note.techniques.length === 0) return 'Choose a technique. Relationships such as hammer-on and slide are checked against neighboring notes.'
  const prev = previousNote(project, note)
  const relation = prev?.fret != null && note.fret != null ? ` Previous fret on this string is ${prev.fret}.` : ''
  return `${SYNTHESIS_NOTE}${relation}`
}
