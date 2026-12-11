import { Bell, LoaderCircle, Moon, Radio, RefreshCw, Search, Sun, WifiOff } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import type { Ref } from 'react'
import { useTheme } from '@/theme'
import type { ConnectionStatus } from './live-presentation'

const connections = {
  connecting: { label: 'Connecting', Icon: LoaderCircle, animationClass: 'motion-safe:animate-spin' },
  live: { label: 'Live', Icon: Radio, animationClass: 'motion-safe:animate-live-pulse' },
  reconnecting: { label: 'Reconnecting', Icon: RefreshCw, animationClass: 'motion-safe:animate-spin' },
  offline: { label: 'Offline', Icon: WifiOff, animationClass: undefined },
}

function ConnectionIndicator({ status }: { status: ConnectionStatus }) {
  const { label, Icon, animationClass } = connections[status]
  return (
    <span
      role="status"
      aria-label="Dashboard connection"
      aria-live="polite"
      aria-atomic="true"
      title={label}
      className={`inline-flex shrink-0 items-center ${status === 'live' ? 'text-live' : 'text-muted-foreground'}`}
    >
      <Icon aria-hidden="true" size={14} className={animationClass} />
      <span className="sr-only">{label}</span>
    </span>
  )
}

function Clock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(interval)
  }, [])

  return (
    <time
      role="timer"
      aria-label="Current local time"
      aria-live="off"
      dateTime={now.toISOString()}
      className="hidden translate-y-px font-mono text-[11px] text-muted-foreground tabular-nums md:block"
    >
      {new Intl.DateTimeFormat(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      }).format(now)}
    </time>
  )
}

interface NavbarProps {
  activeIncidentCount: number | null
  connectionStatus: ConnectionStatus
  searchEnabled: boolean
  onSearch: (opener: HTMLButtonElement) => void
  onIncidents: (opener: HTMLButtonElement) => void
  searchButtonRef?: Ref<HTMLButtonElement>
  incidentsButtonRef?: Ref<HTMLButtonElement>
}

export function Navbar({ activeIncidentCount, connectionStatus, searchEnabled, onSearch, onIncidents, searchButtonRef, incidentsButtonRef }: NavbarProps) {
  const { theme, setTheme } = useTheme()
  const searchHint = useId()
  const hasActiveIncidents = activeIncidentCount !== null && activeIncidentCount > 0

  return (
    <header className="flex h-14 min-w-0 shrink-0 items-center gap-2 border-b bg-card/60 px-3 backdrop-blur-md md:gap-3 md:px-5">
      <div className="flex shrink-0 items-center gap-2">
        <img
          src={`${import.meta.env.BASE_URL}brand/logo.svg`}
          alt=""
          width={28}
          height={28}
        />
        <h1 className="text-sm font-semibold tracking-tight">PulseGrid</h1>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <ConnectionIndicator status={connectionStatus} />
        <Clock />
      </div>
      <nav aria-label="Dashboard controls" className="ml-auto flex shrink-0 items-center gap-1 font-sans md:gap-1.5">
        <button
          type="button"
          ref={searchButtonRef}
          disabled={!searchEnabled}
          aria-describedby={!searchEnabled ? searchHint : undefined}
          onClick={(event) => onSearch(event.currentTarget)}
          aria-haspopup="dialog"
          aria-keyshortcuts="Control+K Meta+K"
          aria-label="Search services"
          className="flex size-8 items-center justify-center rounded-md text-xs text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent md:h-7 md:w-auto md:gap-2 md:border md:bg-background md:px-2.5"
        >
          <Search aria-hidden="true" size={14} />
          <span className="hidden md:inline">Search services</span>
          <kbd aria-hidden="true" className="hidden rounded border bg-muted px-1 font-mono text-[10px] md:inline">
            ⌘K
          </kbd>
        </button>
        {!searchEnabled && <span id={searchHint} className="sr-only">Search will be available when service statuses load.</span>}
        <button
          type="button"
          ref={incidentsButtonRef}
          onClick={(event) => onIncidents(event.currentTarget)}
          aria-haspopup="dialog"
          aria-label={hasActiveIncidents ? `Incidents (${activeIncidentCount} active)` : 'Incidents'}
          className="flex h-8 items-center justify-center gap-1.5 rounded-md border bg-background px-2 text-xs text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:h-7"
        >
          <Bell aria-hidden="true" size={14} />
          <span className="hidden md:inline">Incidents</span>
          {hasActiveIncidents && (
            <span className="min-w-4 rounded-full bg-down px-1 text-[10px] font-semibold text-background tabular-nums">
              {activeIncidentCount}
            </span>
          )}
        </button>
        <button
          type="button"
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:size-7"
        >
          {theme === 'dark' ? <Sun aria-hidden="true" size={14} /> : <Moon aria-hidden="true" size={14} />}
        </button>
      </nav>
    </header>
  )
}
