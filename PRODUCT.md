# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React, TypeScript, Vite, Tailwind CSS, Zustand, Web Audio API, IndexedDB, pdf-lib, Vitest. No backend, authentication, or paid APIs. Confirmed by the product request.

## Users

A guitarist or bassist composing and practicing their own tablature at a desk, then continuing on a tablet or phone. The job is to write readable tabs, hear them, keep them on the machine, and export a printable score.

## Product Purpose

Tabsnote is a personal tablature editor and practice studio. Success means a real score: notes and chords can be entered, tuned, played, saved, reopened, and exported as a complete PDF.

## Positioning

The musical score is the only source of truth. Playback, the on-screen tab, and the PDF are three views of the same ticks, strings, and frets. The instrument is part of the composition: string count, name, and pitch are editable, and written frets stay put when tuning changes.

## Operating Context

Local browser app. Songs live in IndexedDB. A versioned JSON file and ASCII tab are the backup formats. Audio starts only after a user gesture. The supplied mark is `Tabsnote.svg`. Layout, density, and type are taken from `design/`. The default look is the light cream studio with cobalt for selected notes, the playhead, and primary actions. A dark ink theme remains available and uses the same cobalt, not orange.

## Capabilities and Constraints

- Interactive tablature for 4–8 strings, guitar and bass presets, custom tunings, capo, and a configurable fret limit.
- Rhythms from whole notes through thirty-second notes, including dotted notes and triplets, stored as integer ticks at 960 per quarter.
- Techniques are written on notes and given a synthesized approximation where the browser can do it.
- Undo and redo cover score edits. Library actions that delete songs or strings ask first. Notes are never dropped silently.
- PDF export is vector text and lines for the whole score, with A4 and US Letter, portrait and landscape, and a preview before download.
- No accounts, no cloud sync, and no external music service.

## Brand Commitments

The product name is Tabsnote. Voice is concise and musician-facing: Measure, Beat, Fret, Capo, BPM, and standard technique names. The mark is the shield in `Tabsnote.svg`.

Binding visual constraints: one pill system in both themes. Neutral gray page, capsule controls, and an inverted pill for the selected or primary action. Cobalt (`#1D4ED8`) is only the logo and the notes on the score. Sora for interface text, Fragment Mono for frets. `Design.md` was empty on disk and was not overwritten.

## Evidence on Hand

- `Tabsnote.svg`
- `design/fretline_design_system.md`
- `design/tablature_workstation/code.html` and the other workstation studies

No testimonials, pricing, or customer lists. Do not invent any.

## Product Principles

- The score model outranks the screen. If playback, editing, and export disagree, they are wrong.
- Timing stays rational. Seconds are only a playback view.
- Tuning changes the sound of a fret. It does not rewrite the tab unless the player edits it.
- Destructive changes stay visible and reversible, or they ask.
- Print the whole piece, not the viewport.

## Accessibility & Inclusion

Keyboard note entry, visible focus, named controls, and a shortcut reference are part of the editor. The staff must stay usable with touch on a tablet or phone, including a fret pad when there is no physical keyboard.
