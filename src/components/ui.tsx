import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'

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
