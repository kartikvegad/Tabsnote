export const FOLDER_TYPES = ['Practice', 'Songs', 'Lessons', 'Recordings', 'Setlist', 'Ideas'] as const

export type FolderType = (typeof FOLDER_TYPES)[number]

export const FOLDER_COLORS = [
  { id: 'blue', name: 'Blue', bg: '#e7eefc', ink: '#1e3a8a' },
  { id: 'cream', name: 'Cream', bg: '#fff1e6', ink: '#9a3412' },
  { id: 'sage', name: 'Sage', bg: '#e7f5ee', ink: '#14532d' },
  { id: 'lilac', name: 'Lilac', bg: '#eee8ff', ink: '#4c1d95' },
  { id: 'rose', name: 'Rose', bg: '#fde8ee', ink: '#9f1239' },
  { id: 'sand', name: 'Sand', bg: '#f4efe4', ink: '#44403c' },
] as const

export type FolderColorId = (typeof FOLDER_COLORS)[number]['id']

export function folderColor(id: string) {
  return FOLDER_COLORS.find((color) => color.id === id) ?? FOLDER_COLORS[0]
}

export function isFolderColor(value: string | null | undefined): value is FolderColorId {
  return FOLDER_COLORS.some((color) => color.id === value)
}

export function isFolderType(value: string): value is FolderType {
  return (FOLDER_TYPES as readonly string[]).includes(value)
}
