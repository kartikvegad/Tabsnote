import {
  ChevronRight,
  CircleHelp,
  Ellipsis,
  Copy,
  Download,
  FileDown,
  Metronome,
  Moon,
  Music2,
  PanelLeft,
  Pause,
  Play,
  Plus,
  Redo2,
  Repeat,
  Search,
  SlidersHorizontal,
  Square,
  Sun,
  Trash2,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react'

type IconName =
  | 'play'
  | 'pause'
  | 'stop'
  | 'loop'
  | 'metro'
  | 'undo'
  | 'redo'
  | 'pdf'
  | 'plus'
  | 'trash'
  | 'search'
  | 'close'
  | 'sidebar'
  | 'sliders'
  | 'download'
  | 'copy'
  | 'sun'
  | 'moon'
  | 'help'
  | 'chevron'
  | 'more'
  | 'music'

const ICONS: Record<IconName, LucideIcon> = {
  play: Play,
  pause: Pause,
  stop: Square,
  loop: Repeat,
  metro: Metronome,
  undo: Undo2,
  redo: Redo2,
  pdf: FileDown,
  plus: Plus,
  trash: Trash2,
  search: Search,
  close: X,
  sidebar: PanelLeft,
  sliders: SlidersHorizontal,
  download: Download,
  copy: Copy,
  sun: Sun,
  moon: Moon,
  help: CircleHelp,
  chevron: ChevronRight,
  more: Ellipsis,
  music: Music2,
}

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  const Glyph = ICONS[name]
  const solid = name === 'play' || name === 'pause' || name === 'stop'
  return <Glyph size={size} strokeWidth={solid ? 1.75 : 1.75} fill={solid ? 'currentColor' : 'none'} aria-hidden="true" />
}

export function Logo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 947 868" aria-hidden="true">
      <path fill="currentColor" d="M305.964 115.626C364.535 -38.5421 582.465 -38.5421 641.036 115.626L726.17 339.71C732.99 357.663 742.648 374.403 754.773 389.291L906.122 575.117C1010.25 702.964 901.284 891.84 738.586 865.518L502.104 827.26C483.158 824.195 463.842 824.195 444.896 827.26L208.414 865.518C45.7163 891.84 -63.2485 702.964 40.8782 575.117L192.227 389.291C204.352 374.403 214.01 357.663 220.83 339.71L305.964 115.626Z" />
    </svg>
  )
}
