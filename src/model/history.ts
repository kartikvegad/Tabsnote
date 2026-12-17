export interface History<T> {
  past: T[]
  present: T
  future: T[]
  limit: number
}

export function createHistory<T>(present: T, limit = 100): History<T> {
  return { past: [], present, future: [], limit }
}

export function commitHistory<T>(history: History<T>, next: T, coalesce: boolean): History<T> {
  if (next === history.present) return history
  if (coalesce && history.past.length > 0) {
    return { ...history, present: next, future: [] }
  }
  const past = [...history.past, history.present]
  const trimmed = past.length > history.limit ? past.slice(past.length - history.limit) : past
  return { past: trimmed, present: next, future: [], limit: history.limit }
}

export function undoHistory<T>(history: History<T>): History<T> {
  if (history.past.length === 0) return history
  const present = history.past[history.past.length - 1]
  return {
    ...history,
    past: history.past.slice(0, -1),
    present,
    future: [history.present, ...history.future],
  }
}

export function redoHistory<T>(history: History<T>): History<T> {
  if (history.future.length === 0) return history
  const [present, ...future] = history.future
  return {
    ...history,
    past: [...history.past, history.present],
    present,
    future,
  }
}
