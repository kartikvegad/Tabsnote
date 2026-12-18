import { useEffect, useState } from 'react'
import { commitFret, eraseSelection, toggleTechniqueFromKey, typeDigit } from '../store/useStore'

export function FretPad() {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(pointer: coarse), (max-width: 640px)')
    const update = () => setVisible(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  if (!visible) return null
  return (
    <div className="absolute bottom-3 left-1/2 z-30 grid w-[min(360px,calc(100%-16px))] -translate-x-1/2 grid-cols-6 gap-1 rounded-[28px] border border-line bg-surface p-2 shadow-[var(--shadow)]" role="group" aria-label="Fret pad">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((digit) => (
        <button key={digit} type="button" className="h-10 rounded-full bg-surface-3 font-mono text-[16px] text-ink" onClick={() => typeDigit(digit)}>
          {digit}
        </button>
      ))}
      {['h', 'p', '/', '\\', 's', 'b', 'r', '~', 'x', 'm', '*', 't', 'l'].map((key) => (
        <button key={key} type="button" title={key} className="h-10 rounded-full bg-surface-3 font-mono text-[14px] text-ink" onClick={() => toggleTechniqueFromKey(key)}>
          {key}
        </button>
      ))}
      <button type="button" className="col-span-3 h-10 rounded-full bg-surface-3 text-[12px] text-ink" onClick={() => eraseSelection()}>Delete</button>
      <button type="button" className="col-span-3 h-10 rounded-full bg-on font-medium text-on-ink" onClick={() => commitFret(true)}>Enter</button>
    </div>
  )
}
