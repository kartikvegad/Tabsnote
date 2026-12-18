import { useEffect } from 'react'
import {
  commitFret,
  copySelection,
  cutSelection,
  eraseSelection,
  escapeEditor,
  moveSelection,
  pasteSelection,
  playToggle,
  redo,
  saveNow,
  setDialog,
  toggleTechniqueFromKey,
  typeDigit,
  undo,
  useStore,
} from '../store/useStore'

function isField(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
}

export function useHotkeys() {
  const dialog = useStore((state) => state.dialog)

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const key = event.key
      const meta = event.ctrlKey || event.metaKey
      if (useStore.getState().screen !== 'editor') {
        if (key === 'Escape') {
          event.preventDefault()
          escapeEditor()
        }
        return
      }
      if (isField(event.target)) {
        if (meta && key.toLowerCase() === 's') {
          event.preventDefault()
          void saveNow()
        }
        if (key === 'Escape') escapeEditor()
        return
      }
      if (dialog && key !== 'Escape') return
      if (key === 'Escape') {
        event.preventDefault()
        escapeEditor()
        return
      }
      if (meta && key.toLowerCase() === 's') {
        event.preventDefault()
        void saveNow()
        return
      }
      if (meta && key.toLowerCase() === 'z' && !event.shiftKey) {
        event.preventDefault()
        undo()
        return
      }
      if (meta && ((key.toLowerCase() === 'z' && event.shiftKey) || key.toLowerCase() === 'y')) {
        event.preventDefault()
        redo()
        return
      }
      if (meta && key.toLowerCase() === 'c') {
        if (window.getSelection()?.toString()) return
        event.preventDefault()
        copySelection()
        return
      }
      if (meta && key.toLowerCase() === 'x') {
        event.preventDefault()
        cutSelection()
        return
      }
      if (meta && key.toLowerCase() === 'v') {
        event.preventDefault()
        pasteSelection()
        return
      }
      if (key === '?' ) {
        event.preventDefault()
        setDialog({ type: 'shortcuts' })
        return
      }
      if (key === ' ' && !(event.target instanceof HTMLElement && event.target.closest('button, a'))) {
        event.preventDefault()
        playToggle()
        return
      }
      if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
        event.preventDefault()
        const direction = key === 'ArrowLeft' ? 'left' : key === 'ArrowRight' ? 'right' : key === 'ArrowUp' ? 'up' : 'down'
        moveSelection(direction, event.shiftKey)
        return
      }
      if (key === 'Enter') {
        event.preventDefault()
        commitFret(true)
        return
      }
      if (key === 'Backspace' || key === 'Delete') {
        event.preventDefault()
        eraseSelection()
        return
      }
      if (!meta && /^[0-9]$/.test(key)) {
        event.preventDefault()
        typeDigit(key)
        return
      }
      if (!meta && toggleTechniqueFromKey(key)) {
        event.preventDefault()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dialog])
}
