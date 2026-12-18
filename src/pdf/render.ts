import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { layoutPdf, type PdfLayout, type PdfOptions, type TextMetrics } from './layout'
import type { Project } from '../model/types'

const ACCENT = rgb(29 / 255, 78 / 255, 216 / 255)

const LIGHT = {
  ink: rgb(0.08, 0.07, 0.05),
  muted: rgb(0.32, 0.3, 0.26),
  paper: rgb(1, 1, 1),
  accent: ACCENT,
}

const DARK = {
  ink: rgb(0.96, 0.94, 0.9),
  muted: rgb(0.76, 0.71, 0.64),
  paper: rgb(0.08, 0.075, 0.065),
  accent: ACCENT,
}

export async function loadMetrics(): Promise<TextMetrics> {
  const doc = await PDFDocument.create()
  const mono = await doc.embedFont(StandardFonts.Courier)
  const sans = await doc.embedFont(StandardFonts.Helvetica)
  return {
    mono: (text, size) => mono.widthOfTextAtSize(text, size),
    sans: (text, size) => sans.widthOfTextAtSize(text, size),
  }
}

export async function exportProjectPdf(project: Project, options: PdfOptions): Promise<{ bytes: Uint8Array; layout: PdfLayout }> {
  const metrics = await loadMetrics()
  const layout = layoutPdf(project, options, metrics)
  const bytes = await renderPdf(layout, options)
  return { bytes, layout }
}

export async function renderPdf(layout: PdfLayout, options: PdfOptions): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const sans = await doc.embedFont(StandardFonts.Helvetica)
  const sansBold = await doc.embedFont(StandardFonts.HelveticaBold)
  const mono = await doc.embedFont(StandardFonts.Courier)
  const palette = options.dark ? DARK : LIGHT
  doc.setTitle(layout.title)
  doc.setAuthor(layout.artist || 'Tabsnote')
  doc.setCreator('Tabsnote')
  doc.setProducer('Tabsnote')
  for (const source of layout.pages) {
    const page = doc.addPage([source.width, source.height])
    if (options.dark) {
      page.drawRectangle({ x: 0, y: 0, width: source.width, height: source.height, color: palette.paper })
    }
    for (const op of source.ops) {
      const ink = options.dark && op.surface !== 'card' ? DARK : LIGHT
      const color = op.op === 'rect' && op.fill ? hexRgb(op.fill) : ink[op.color]
      if (op.op === 'rect') {
        page.drawRectangle({
          x: op.x,
          y: source.height - op.y - op.h,
          width: op.w,
          height: op.h,
          color,
        })
      } else if (op.op === 'line') {
        page.drawLine({
          start: { x: op.x1, y: source.height - op.y1 },
          end: { x: op.x2, y: source.height - op.y2 },
          thickness: op.weight,
          color,
        })
      } else {
        const font = op.font === 'mono' ? mono : op.font === 'sans-bold' ? sansBold : sans
        const width = font.widthOfTextAtSize(op.text, op.size)
        const x = op.align === 'center' ? op.x - width / 2 : op.x
        page.drawText(op.text, {
          x,
          y: source.height - op.baseline,
          size: op.size,
          font,
          color,
        })
      }
    }
  }
  return doc.save()
}

function hexRgb(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16)
  return rgb(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255)
}
