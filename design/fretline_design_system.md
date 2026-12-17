---
name: "Tabloom"
description: "Precision light-mode desktop workstation for composing, editing, organizing, and playing guitar tablature."
---

## Overview

Tabloom is a professional desktop music composition workstation for guitarists and bassists. Its visual language combines the spatial precision and restraint of Linear, the focused studio clarity of modern DAWs, the inspector rigor of Figma, and the typeset authority of engraved sheet music.

The interface uses a warm, light-first palette of crisp white, soft cream, and light beige surfaces separated by subtle hairline borders rather than drop shadows, while rich cobalt and royal blue accents mark active musical elements, playback position, and primary actions.

## Colors

The palette is light-only and restrained: warm cream (`#FEF9F0`) and pure white (`#FFFFFF`) grounds keep fret numbers razor-sharp, light beige panels (`#F8F3EA`, `#F2EDE4`) organize sidebars and toolbars, and cobalt/royal blue (`#1D4ED8` / `#0037B0`) highlights active notes, playback cursors, and primary actions.

- **Primary & Accent:** Royal blue (`primary` `#0037B0`, `primary-container` `#1D4ED8`) reserved for active musical elements, selected fret cells, playback cursor, and the primary Export PDF action.
- **Surfaces:** Warm cream (`surface` `#FEF9F0`) and crisp white (`surface-container-lowest` `#FFFFFF`) for the tablature canvas, stepping gently through light beige (`surface-container-low` `#F8F3EA`, `surface-container` `#F2EDE4`, `surface-container-high` `#EDE8DF`) for sidebars, toolbars, and interactive controls.
- **Borders & Text:** Warm ink (`on-surface` `#1D1C16`) for primary text and fret numbers, muted charcoal-taupe (`on-surface-variant` `#494740`) for labels and metadata, and subtle `outline-variant` (`#D6D0C4`) for 1px structural dividers.

```yaml
colors:
  primary: "#0037B0"
  on-primary: "#FFFFFF"
  primary-container: "#1D4ED8"
  on-primary-container: "#FFFFFF"
  secondary: "#4D5B94"
  on-secondary: "#FFFFFF"
  secondary-container: "#DCE1FF"
  on-secondary-container: "#002682"
  tertiary: "#004966"
  on-tertiary: "#FFFFFF"
  error: "#BA1A1A"
  on-error: "#FFFFFF"
  error-container: "#FFDAD6"
  on-error-container: "#93000A"
  success: "#15803D"
  on-success: "#FFFFFF"
  background: "#FEF9F0"
  on-background: "#1D1C16"
  surface: "#FEF9F0"
  surface-container-lowest: "#FFFFFF"
  surface-container-low: "#F8F3EA"
  surface-container: "#F2EDE4"
  surface-container-high: "#EDE8DF"
  surface-container-highest: "#E7E2D9"
  on-surface: "#1D1C16"
  on-surface-variant: "#494740"
  outline: "#7A776F"
  outline-variant: "#D6D0C4"
  inverse-surface: "#32302A"
  inverse-on-surface: "#F5F0E7"
  paper-light: "#FFFFFF"
  on-paper-light: "#1D1C16"
  paper-dark: "#1D1C16"
  on-paper-dark: "#FEF9F0"
```

## Typography

Interface headings use **Schibsted Grotesk** for sharp editorial precision, body and UI labels use **Commissioner** for effortless legibility at compact sizes, and all musical data—fret numbers, tuning pitches, measure indices, BPM, timestamps, and time signatures—uses **Source Code Pro** with tabular figures.

```yaml
typography:
  headline-md:
    fontFamily: "Schibsted Grotesk"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.2px
  title-md:
    fontFamily: "Schibsted Grotesk"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: -0.1px
  title-sm:
    fontFamily: "Schibsted Grotesk"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  body-md:
    fontFamily: "Commissioner"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.4px
  mono-lg:
    fontFamily: "Source Code Pro"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
```

## Layout & Spacing

The workstation uses a full-bleed **three-panel desktop grid** (`1280px+` primary target) with a compact `48px` top header, collapsible `240px` left library sidebar, `280px` right inspector, and `52px` bottom transport bar—leaving 65–75% of the viewport for the tablature canvas. On smaller screens, sidebars collapse into accessible slide-over drawers while preserving horizontal scroll and full readability of the tablature notation.

A strict `4px` base grid keeps controls dense and aligned without wasting vertical editing space. Tablature supports both **Compact** (`24px` string row height) and **Comfortable** (`32px` string row height) display densities.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
```

## Elevation & Depth

Hierarchy relies on **tonal surface stepping and 1px hairline borders** (`outline-variant` `#2C2C30`) rather than heavy drop shadows. Floating contextual toolbars and modal dialogs use `surface-container-high` with a crisp `1px` border (`outline` / `outline-variant`) and subtle dark scrims (`bg-surface-container-lowest/80`) to stay grounded.

## Shapes

Restrained, precision-tooled radii: `4px` (`sm`) for fret cells, tool buttons, and badges; `6px` (`DEFAULT`) for inputs, dropdowns, and inspector sections; `8px` (`md`) for floating contextual toolbars and modal dialogs. Avoid pill-shaped cards or oversized rounded containers.

```yaml
rounded:
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 12px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are immediate and mechanical. Button presses, note selection, and tool switches complete within `100ms` with zero hover lift or bounce. Panel collapses and modal transitions use crisp `150ms–200ms` ease-out curves, and the playback cursor glides smoothly across measures without layout thrash.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 120ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

Copy is concise, technical, and musician-focused. Sentence case is used for all panel headers, tooltips, and menu items; uppercase micro-labels (`11px`) are reserved sparingly for inspector group headers. Musical terms follow standard guitar notation: *Measure*, *Beat*, *Fret*, *Capo*, *BPM*, *Time Signature*, *Hammer-on*, *Pull-off*, *Slide*, *Bend*, *Vibrato*, *Palm Mute*. Actions name their outcome directly (*Export PDF*, *Add Measure*, *Apply Tuning*).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
