import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { folderColor } from '../library/folders'
import type { LibraryFileMeta, SongSummary } from '../persistence/db'
import { askDeleteSong, assignSong, downloadLibraryFile, openSong, playLibraryFile, removeFolder, removeLibraryFile, renameSong, selectFolder, setDialog, uploadIntoFolder, useStore, type Folder } from '../store/useStore'
import { Icon } from './Icons'
import { Button } from './ui'

interface MenuState {
  kind: 'song' | 'file'
  id: string
  x: number
  y: number
}

function isAudio(file: LibraryFileMeta): boolean {
  return file.mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac)$/i.test(file.name)
}

export function LibraryView() {
  const library = useStore((state) => state.library)
  const folders = useStore((state) => state.folders)
  const files = useStore((state) => state.files)
  const songFolders = useStore((state) => state.songFolders)
  const activeFolderId = useStore((state) => state.activeFolderId)
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [renaming, setRenaming] = useState(false)
  const [renameDraft, setRenameDraft] = useState('')
  const menuRef = useRef<HTMLDivElement>(null)
  const uploadRef = useRef<HTMLInputElement>(null)
  const uploadFolderId = useRef<string | null>(null)
  const folder = folders.find((item) => item.id === activeFolderId) ?? null
  const known = new Set(folders.map((item) => item.id))

  function songsIn(folderId: string | null): SongSummary[] {
    return library.filter((song) => {
      const placed = songFolders[song.id]
      const home = placed && known.has(placed) ? placed : null
      return home === folderId
    })
  }

  function openMenu(kind: 'song' | 'file', id: string, anchor: HTMLButtonElement) {
    const rect = anchor.getBoundingClientRect()
    const width = 232
    const height = 280
    let x = rect.right - width
    if (x < 8) x = 8
    if (x + width > window.innerWidth - 8) x = window.innerWidth - width - 8
    let y = rect.bottom + 8
    if (y + height > window.innerHeight - 8) y = Math.max(8, rect.top - height - 8)
    setRenaming(false)
    setMenu({ kind, id, x, y })
  }

  function pickUpload(folderId: string) {
    uploadFolderId.current = folderId
    uploadRef.current?.click()
  }

  useEffect(() => {
    if (!menu) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenu(null)
    }
    function onPointer(event: PointerEvent) {
      const target = event.target
      if (target instanceof Node && menuRef.current?.contains(target)) return
      setMenu(null)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onPointer)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPointer)
    }
  }, [menu])

  const loose = songsIn(null)

  return (
    <div className="flex min-h-0 flex-1">
      <aside className="flex w-52 shrink-0 flex-col gap-1 overflow-y-auto border-r border-line bg-bg p-3" aria-label="Folders">
        <button type="button" className={`h-8 rounded-full px-3 text-left text-[13px] ${folder ? 'text-ink hover:bg-surface-3' : 'bg-on text-on-ink'}`} onClick={() => selectFolder(null)}>
          All
        </button>
        {folders.map((item) => {
          const color = folderColor(item.color)
          return (
            <button key={item.id} type="button" className={`flex h-8 items-center gap-2 truncate rounded-full px-3 text-left text-[13px] ${item.id === folder?.id ? 'bg-on text-on-ink' : 'text-ink hover:bg-surface-3'}`} onClick={() => selectFolder(item.id)}>
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color.bg, boxShadow: `inset 0 0 0 1px ${color.ink}` }} />
              <span className="truncate">{item.name}</span>
            </button>
          )
        })}
        <Button type="button" className="mt-3" onClick={() => setDialog({ type: 'new-folder' })}>
          <Icon name="plus" size={14} />
          New folder
        </Button>
      </aside>
      <section className="min-w-0 flex-1 overflow-y-auto px-6 py-6" aria-label="Library">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-[24px] font-medium tracking-tight">{folder ? folder.name : 'All'}</h1>
            {folder?.description && <p className="mt-1 max-w-xl text-[13px] text-muted">{folder.description}</p>}
          </div>
          {folder && (
            <div className="flex gap-2">
              <Button onClick={() => pickUpload(folder.id)}>Upload</Button>
              <Button onClick={() => void removeFolder(folder.id)}>Delete folder</Button>
            </div>
          )}
        </div>
        <input
          ref={uploadRef}
          className="sr-only"
          type="file"
          aria-label="Upload into this folder"
          onChange={(event) => {
            const file = event.target.files?.[0]
            const folderId = uploadFolderId.current
            if (file && folderId) void uploadIntoFolder(folderId, file)
            event.target.value = ''
          }}
        />
        {folder ? (
          <CardGrid
            className="mt-6"
            songs={songsIn(folder.id)}
            files={files.filter((file) => file.folderId === folder.id)}
            songFolders={songFolders}
            folders={folders}
            onOpenMenu={openMenu}
            empty="This folder is empty. Upload a tab or a file."
          />
        ) : (
          <div className="mt-6 flex flex-col gap-8">
            {loose.length > 0 && (
              <CardGrid songs={loose} files={[]} songFolders={songFolders} folders={folders} onOpenMenu={openMenu} empty="" />
            )}
            {folders.map((item) => (
              <section key={item.id} className="rounded-[32px] bg-surface p-5" aria-label={item.name}>
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-[22px] font-medium tracking-tight">{item.name}</h2>
                    {item.description && <p className="mt-1 text-[13px] text-muted">{item.description}</p>}
                  </div>
                  <Button onClick={() => pickUpload(item.id)}>Upload</Button>
                </div>
                <CardGrid
                  songs={songsIn(item.id)}
                  files={files.filter((file) => file.folderId === item.id)}
                  songFolders={songFolders}
                  folders={folders}
                  onOpenMenu={openMenu}
                  empty="Nothing in this folder yet."
                />
              </section>
            ))}
            {loose.length === 0 && folders.length === 0 && <p className="text-[13px] text-muted">No songs yet. New starts a tab, or make a folder and upload into it.</p>}
          </div>
        )}
      </section>
      {menu && (
        <CardMenu
          menu={menu}
          menuRef={menuRef}
          renaming={renaming}
          renameDraft={renameDraft}
          library={library}
          files={files}
          folders={folders}
          songFolders={songFolders}
          onRenameDraft={setRenameDraft}
          onStartRename={(title) => {
            setRenameDraft(title)
            setRenaming(true)
          }}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  )
}

function CardGrid({
  songs,
  files,
  songFolders,
  folders,
  onOpenMenu,
  empty,
  className = '',
}: {
  songs: SongSummary[]
  files: LibraryFileMeta[]
  songFolders: Record<string, string>
  folders: Folder[]
  onOpenMenu: (kind: 'song' | 'file', id: string, anchor: HTMLButtonElement) => void
  empty: string
  className?: string
}) {
  if (songs.length === 0 && files.length === 0) {
    return empty ? <p className={`text-[13px] text-muted ${className}`}>{empty}</p> : null
  }
  return (
    <div className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-3 ${className}`}>
      {songs.map((song) => (
        <SongCard key={song.id} song={song} folder={folders.find((item) => item.id === songFolders[song.id])} onOpenMenu={onOpenMenu} />
      ))}
      {files.map((file) => (
        <FileCard key={file.id} file={file} folder={folders.find((item) => item.id === file.folderId)} onOpenMenu={onOpenMenu} />
      ))}
    </div>
  )
}

function cardPaint(folder: Folder | undefined): { className: string; style?: CSSProperties } {
  if (!folder) return { className: 'bg-surface text-ink' }
  const color = folderColor(folder.color)
  return { className: '', style: { background: color.bg, color: color.ink } }
}

function SongCard({ song, folder, onOpenMenu }: { song: SongSummary; folder?: Folder; onOpenMenu: (kind: 'song' | 'file', id: string, anchor: HTMLButtonElement) => void }) {
  const paint = cardPaint(folder)
  const details = [
    folder?.type,
    song.measureCount ? `${song.measureCount} bars` : '',
    `${song.stringCount} strings`,
    `${song.tempo} bpm`,
  ].filter(Boolean).join(' · ')
  return (
    <article className={`rounded-[20px] px-4 py-3 ${paint.className}`} style={paint.style}>
      <div className="flex items-center gap-2">
        <button type="button" className="min-w-0 flex-1 truncate text-left text-[16px] font-medium" onClick={() => void openSong(song.id)}>
          {song.title}
        </button>
        <button
          type="button"
          aria-label={`Settings for ${song.title}`}
          aria-haspopup="menu"
          className="grid h-7 w-7 shrink-0 place-items-center rounded-full hover:bg-black/5"
          onClick={(event) => onOpenMenu('song', song.id, event.currentTarget)}
        >
          <Icon name="more" size={16} />
        </button>
      </div>
      {song.subtitle?.trim() && <p className="mt-1 truncate text-[12px]">{song.subtitle}</p>}
      <p className="mt-1 text-[12px] leading-snug">{details}</p>
    </article>
  )
}

function FileCard({ file, folder, onOpenMenu }: { file: LibraryFileMeta; folder?: Folder; onOpenMenu: (kind: 'song' | 'file', id: string, anchor: HTMLButtonElement) => void }) {
  const paint = cardPaint(folder)
  return (
    <article className={`rounded-[20px] px-4 py-3 ${paint.className}`} style={paint.style}>
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate text-[16px] font-medium">{file.name}</h2>
        <button
          type="button"
          aria-label={`Settings for ${file.name}`}
          aria-haspopup="menu"
          className="grid h-7 w-7 shrink-0 place-items-center rounded-full hover:bg-black/5"
          onClick={(event) => onOpenMenu('file', file.id, event.currentTarget)}
        >
          <Icon name="more" size={16} />
        </button>
      </div>
      {folder?.description && <p className="mt-1 truncate text-[12px]">{folder.description}</p>}
      <p className="mt-1 text-[12px] leading-snug">{[folder?.type, file.mime || 'File'].filter(Boolean).join(' · ')}</p>
    </article>
  )
}

function CardMenu({
  menu,
  menuRef,
  renaming,
  renameDraft,
  library,
  files,
  folders,
  songFolders,
  onRenameDraft,
  onStartRename,
  onClose,
}: {
  menu: MenuState
  menuRef: RefObject<HTMLDivElement>
  renaming: boolean
  renameDraft: string
  library: SongSummary[]
  files: LibraryFileMeta[]
  folders: Folder[]
  songFolders: Record<string, string>
  onRenameDraft: (value: string) => void
  onStartRename: (title: string) => void
  onClose: () => void
}) {
  const song = library.find((item) => item.id === menu.id)
  const file = files.find((item) => item.id === menu.id)
  const placed = song ? songFolders[song.id] : undefined
  const currentFolder = folders.find((item) => item.id === placed)

  return (
    <div ref={menuRef} role="menu" aria-label={song ? `Settings for ${song.title}` : `Settings for ${file?.name ?? 'file'}`} style={{ top: menu.y, left: menu.x }} className="fixed z-50 w-[232px] rounded-[20px] bg-surface p-2 text-ink shadow-[var(--shadow)]">
      {menu.kind === 'song' && song && renaming && (
        <form
          className="flex flex-col gap-2 p-1"
          onSubmit={(event) => {
            event.preventDefault()
            void renameSong(song.id, renameDraft)
            onClose()
          }}
        >
          <input aria-label="Song name" autoFocus value={renameDraft} onChange={(event) => onRenameDraft(event.target.value)} className="h-9 rounded-full bg-surface-3 px-3 text-[13px] outline-none" />
          <button type="submit" className="h-8 rounded-full bg-on px-3 text-left text-[13px] font-medium text-on-ink">Save name</button>
        </form>
      )}
      {menu.kind === 'song' && song && !renaming && (
        <>
          <MenuItem onClick={() => onStartRename(song.title)}>Rename</MenuItem>
          {folders.filter((item) => item.id !== placed).map((item) => (
            <MenuItem key={item.id} onClick={() => { void assignSong(song.id, item.id); onClose() }}>Move to {item.name}</MenuItem>
          ))}
          {currentFolder && <MenuItem onClick={() => { void assignSong(song.id, null); onClose() }}>Move out of {currentFolder.name}</MenuItem>}
          <MenuItem onClick={() => { askDeleteSong(song.id); onClose() }}>Delete</MenuItem>
        </>
      )}
      {menu.kind === 'file' && file && (
        <>
          {isAudio(file) && <MenuItem onClick={() => { void playLibraryFile(file.id); onClose() }}>Play</MenuItem>}
          <MenuItem onClick={() => { void downloadLibraryFile(file.id); onClose() }}>Download</MenuItem>
          <MenuItem onClick={() => { void removeLibraryFile(file.id); onClose() }}>Delete</MenuItem>
        </>
      )}
    </div>
  )
}

function MenuItem({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" role="menuitem" className="block h-8 w-full truncate rounded-full px-3 text-left text-[13px] hover:bg-surface-3" onClick={onClick}>
      {children}
    </button>
  )
}
