import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

export function Button({
  variant = 'ghost',
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' }) {
  return (
    <button
      {...props}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 h-9 text-[13px] font-medium transition-colors duration-ui disabled:opacity-40',
        variant === 'primary' && 'bg-on text-on-ink hover:opacity-90',
        variant === 'ghost' && 'bg-surface-3 text-ink hover:bg-surface-2',
        variant === 'danger' && 'bg-danger text-white',
        className,
      )}
    >
      {children}
    </button>
  )
}

export function IconButton({
  active = false,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      {...props}
      className={cx(
        'inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-ui disabled:opacity-35',
        active ? 'bg-on text-on-ink' : 'text-ink hover:bg-surface-2',
        className,
      )}
    />
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-[12px] text-muted">
      <span>{label}</span>
      {children}
    </label>
  )
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cx(
        'h-9 w-full rounded-full border-0 bg-surface-3 px-3 text-[13px] text-ink outline-none',
        props.className,
      )}
    />
  )
}

export function NumberField({
  value,
  min,
  max,
  onValue,
  allowEmpty = false,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'type' | 'onChange' | 'min' | 'max'> & {
  value: number | null
  min: number
  max: number
  onValue: (value: number | null) => void
  allowEmpty?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? (value == null ? '' : String(value))

  function commit(raw: string) {
    if (raw.trim() === '') {
      if (allowEmpty) onValue(null)
      setDraft(null)
      return
    }
    const parsed = Number(raw)
    if (!Number.isFinite(parsed)) {
      setDraft(null)
      return
    }
    onValue(Math.min(max, Math.max(min, Math.round(parsed))))
    setDraft(null)
  }

  return (
    <input
      {...props}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={shown}
      className={cx('rounded-full border-0 bg-surface-3 text-[13px] text-ink outline-none', className ?? 'h-9 w-full px-3')}
      onFocus={(event) => {
        setDraft(event.currentTarget.value)
        event.currentTarget.select()
        props.onFocus?.(event)
      }}
      onChange={(event) => {
        const next = event.target.value
        if (next !== '' && !/^\d+$/.test(next)) return
        setDraft(next)
        if (next === '') return
        const parsed = Number(next)
        if (parsed >= min && parsed <= max) onValue(parsed)
      }}
      onBlur={(event) => {
        commit(draft ?? event.currentTarget.value)
        props.onBlur?.(event)
      }}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Enter') event.currentTarget.blur()
        props.onKeyDown?.(event)
      }}
    />
  )
}

export function SelectInput(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cx(
        'h-9 w-full rounded-full border-0 bg-surface-3 px-3 text-[13px] text-ink outline-none',
        props.className,
      )}
    />
  )
}

export function PanelTitle({ children }: { children: ReactNode }) {
  return <h2 className="px-1 font-display text-[13px] font-medium text-ink">{children}</h2>
}
