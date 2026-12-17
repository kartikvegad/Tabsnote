# Tabsnote

Tabsnote is a personal guitar and bass tablature editor. You write notes on a staff, change the instrument and tuning, hear a synthesized playback, keep songs in the browser, and export a print-ready PDF of the whole score.

There is no account and no server. Everything stays on this machine.

## Install

```bash
npm install
```

## Develop

```bash
npm run dev
```

Open the URL Vite prints, usually `http://localhost:5173`.

## Test and build

```bash
npm test
npm run typecheck
npm run build
```

`npm run build` writes the static app to `dist/`. Preview it with `npm run preview`.

## Use

The demo song **Lantern Study** opens the first time the library is empty. **New composition** starts a blank score or another copy of the demo.

- Click a string at a beat, then type a fret. A second digit, Enter, or a short pause commits it. Enter also moves to the next position.
- Notes on different strings at the same tick are a chord.
- Durations run from a whole note through a thirty-second note. The dot and the `3` make the next note dotted or a triplet.
- The inspector sets techniques, capo, maximum fret, and each string’s name and pitch. String 1 is the top line. Low-to-high pitch is shown separately.
- Built-in tunings: Standard, Drop D, D Standard, Half Step Down, Open G, Open D, 5/7/8-string guitar, and 4/5/6-string bass. Save the current tuning to reuse it.
- Removing a string that has notes asks first. Changing tuning keeps the written frets.
- Play, pause, stop, and loop use the Web Audio clock. The metronome accents beat 1. Tempo and playback speed are separate. Audio starts after you press Play or Space.
- Songs autosave to IndexedDB. The header shows Saving, Saved, or Save failed. Export JSON for a backup and ASCII for a plain-text tab. ASCII without a rhythm row is imported as eighth notes, and Tabsnote says so.
- **Export PDF** previews the entire score, then downloads a `.pdf` named after the song. Choose A4 or US Letter, portrait or landscape, text size, measures per system, optional rhythm, and an optional dark page.

### Shortcuts

Arrows move. Shift-arrows extend a selection. Digits enter a fret. Enter commits. Delete removes. Space plays or pauses. Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z redoes, Ctrl/Cmd+C/X/V copy, cut, and paste, Ctrl/Cmd+S saves, Escape clears or closes, and `?` opens the shortcut list. Shortcuts stay out of the way while a text field is focused, except Save.

On a phone or tablet, a fret pad sits over the score.

## Data

Songs use schema version 1. Time is an integer number of ticks, 960 per quarter note. Playback, the editor, and the PDF all read that score. A JSON backup looks like:

```json
{ "format": "tabsnote-project", "version": 1, "project": {} }
```

## Limits

Playback is a plucked-string synthesizer. Hammer-ons, slides, bends, vibrato, palm mutes, harmonics, taps, and grace notes are approximations, and the inspector says so. ASCII import can recover fret numbers; it cannot recover rhythm unless the file has Tabsnote’s rhythm row.
