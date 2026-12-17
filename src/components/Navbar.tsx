import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { goScreen, setDialog, setTheme, useStore, type Screen } from '../store/useStore'
import { Icon, Logo } from './Icons'
import { cx } from './ui'

const PLACES: { id: Screen; label: string }[] = [
  { id: 'library', label: 'Library' },
  { id: 'editor', label: 'Editor' },
  { id: 'player', label: 'Player' },
]

export function Navbar() {
  const screen = useStore((state) => state.screen)
  const theme = useStore((state) => state.theme)

  return (
    <header className="z-40 flex shrink-0 flex-wrap items-center gap-3 border-b border-line bg-bg px-3 py-2 text-ink">
      <button type="button" className="flex shrink-0 items-center gap-2 text-ink" aria-label="Tabsnote library" onClick={() => goScreen('library')}>
        <span className="text-accent">
          <Logo size={22} />
        </span>
        <span className="font-display text-[15px] font-medium tracking-tight">Tabsnote</span>
      </button>

      <Cluster>
        {PLACES.map((place) => (
          <Seg
            key={place.id}
            active={screen === place.id}
            aria-current={screen === place.id ? 'page' : undefined}
            onClick={() => goScreen(place.id)}
          >
            {place.label}
          </Seg>
        ))}
      </Cluster>

      <Cluster>
        <IconSeg label="Light theme" active={theme === 'light'} onClick={() => void setTheme('light')}>
          <Icon name="sun" size={15} />
        </IconSeg>
        <IconSeg label="Dark theme" active={theme === 'dark'} onClick={() => void setTheme('dark')}>
          <Icon name="moon" size={15} />
        </IconSeg>
      </Cluster>

      <button type="button" className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-full bg-on px-4 text-[13px] font-medium text-on-ink hover:opacity-90" onClick={() => setDialog({ type: 'new' })}>
        <Icon name="plus" size={15} />
        New
      </button>
    </header>
  )
}

function Cluster({ children }: { children: ReactNode }) {
  return <div className="flex items-center rounded-full bg-surface-3 p-1">{children}</div>
}

function Seg({ active, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      className={cx('h-8 rounded-full px-3 text-[13px] font-medium', active ? 'bg-on text-on-ink' : 'text-ink hover:bg-surface-2', className)}
      {...props}
    />
  )
}

function IconSeg({ active, label, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      className={cx('grid h-8 w-8 place-items-center rounded-full', active ? 'bg-on text-on-ink' : 'text-ink hover:bg-surface-2')}
      {...props}
    >
      {children}
    </button>
  )
}
