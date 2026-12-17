import { useEffect } from 'react'
import { Dialogs } from './components/Dialogs'
import { EditorBar } from './components/EditorBar'
import { FretPad } from './components/FretPad'
import { Inspector } from './components/Inspector'
import { LibraryView } from './components/LibraryView'
import { Navbar } from './components/Navbar'
import { PlayerView } from './components/PlayerView'
import { SongSidebar } from './components/SongSidebar'
import { StatusBar } from './components/StatusBar'
import { TabCanvas } from './components/TabCanvas'
import { Toolbar } from './components/Toolbar'
import { useHotkeys } from './hooks/useHotkeys'
import { attachPlayback, boot, setDialog, useStore } from './store/useStore'

export function App() {
  const booted = useStore((state) => state.booted)
  const bootError = useStore((state) => state.bootError)
  const screen = useStore((state) => state.screen)
  const inspector = useStore((state) => state.inspector)
  const hasSong = useStore((state) => state.library.some((song) => song.id === state.history.present.id))
  useHotkeys()

  useEffect(() => {
    attachPlayback()
    void boot()
  }, [])

  if (!booted) {
    return <main className="grid h-dvh place-items-center bg-bg text-muted">Opening your library…</main>
  }
  if (bootError) {
    return (
      <main className="grid h-dvh place-items-center bg-bg px-6 text-center">
        <div>
          <h1 className="font-display text-[20px] text-ink">Tabsnote could not open the library</h1>
          <p className="mt-2 max-w-md text-[13px] text-muted">{bootError}</p>
          <button type="button" className="mt-4 h-9 rounded-full bg-on px-4 text-on-ink" onClick={() => window.location.reload()}>Try again</button>
        </div>
      </main>
    )
  }

  return (
    <div className="flex h-dvh flex-col bg-bg text-ink">
      <Navbar />
      <div className="flex min-h-0 flex-1 flex-col">
        {screen === 'library' && <LibraryView />}
        {screen === 'player' && <PlayerView />}
        {screen === 'editor' && !hasSong && (
          <main className="grid flex-1 place-items-center px-6 text-center">
            <div>
              <h1 className="font-display text-[24px] font-medium tracking-tight">No song open</h1>
              <p className="mt-2 text-[13px] text-muted">New asks for the details, then opens the editor.</p>
              <button type="button" className="mt-4 h-9 rounded-full bg-on px-4 text-[13px] font-medium text-on-ink" onClick={() => setDialog({ type: 'new' })}>New</button>
            </div>
          </main>
        )}
        {screen === 'editor' && hasSong && (
          <>
            <h1 className="sr-only">Tabsnote</h1>
            <div className="relative flex min-h-0 flex-1">
              {inspector && (
                <button
                  type="button"
                  className="absolute inset-0 z-20 bg-[var(--scrim)] lg:hidden"
                  aria-label="Close panels"
                  onClick={() => useStore.setState({ inspector: false })}
                />
              )}
              <SongSidebar />
              <div className="flex min-w-0 flex-1 flex-col">
                <EditorBar />
                <Toolbar />
                <div className="relative min-h-0 flex-1">
                  <TabCanvas />
                  <FretPad />
                </div>
              </div>
              <Inspector />
            </div>
            <StatusBar />
          </>
        )}
      </div>
      <Dialogs />
    </div>
  )
}
