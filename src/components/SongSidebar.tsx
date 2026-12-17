import { openSong, useStore } from '../store/useStore'

export function SongSidebar() {
  const library = useStore((state) => state.library)
  const currentId = useStore((state) => state.history.present.id)

  return (
    <aside className="flex w-52 shrink-0 flex-col overflow-y-auto border-r border-line bg-bg p-3" aria-label="Songs">
      <h2 className="px-2 pb-2 text-[13px] text-faint">Songs</h2>
      <ul className="flex flex-col gap-1">
        {library.map((song) => (
          <li key={song.id}>
            <button
              type="button"
              className={`flex w-full items-center justify-between gap-2 rounded-full px-3 py-2 text-left text-[13px] ${song.id === currentId ? 'bg-on text-on-ink' : 'text-ink hover:bg-surface-3'}`}
              onClick={() => void openSong(song.id)}
            >
              <span className="truncate">{song.title}</span>
              <span className="font-mono text-[11px] tabular-nums">{song.tempo}</span>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  )
}
