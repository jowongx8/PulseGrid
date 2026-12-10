import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ThemeProvider } from '@/ThemeProvider'
import { mockThemeEnvironment, resetThemeTestState } from '@/test/theme'
import { Navbar } from './Navbar'
import type { ConnectionStatus } from './live-presentation'

beforeEach(() => {
  mockThemeEnvironment()
})

afterEach(() => {
  vi.useRealTimers()
  resetThemeTestState()
})

interface RenderNavbarOptions {
  activeIncidentCount?: number | null
  searchEnabled?: boolean
  connectionStatus?: ConnectionStatus
}

function renderNavbar({ activeIncidentCount = 0, searchEnabled = true, connectionStatus = 'live' }: RenderNavbarOptions = {}) {
  const onSearch = vi.fn()
  const onIncidents = vi.fn()
  const { unmount } = render(
    <ThemeProvider>
      <Navbar
        onSearch={onSearch}
        onIncidents={onIncidents}
        activeIncidentCount={activeIncidentCount}
        searchEnabled={searchEnabled}
        connectionStatus={connectionStatus}
      />
    </ThemeProvider>,
  )
  return { unmount, onSearch, onIncidents }
}

describe('Navbar', () => {
  it('shows only the decorative PulseGrid logo beside the heading', () => {
    renderNavbar()
    const heading = screen.getByRole('heading', { level: 1, name: 'PulseGrid' })
    const logo = within(screen.getByRole('banner')).getByAltText('')

    expect(logo).toHaveAttribute('src', '/brand/logo.svg')
    expect(logo.nextElementSibling).toBe(heading)
    expect(heading.parentElement?.children).toHaveLength(2)
  })

  it('renders accessible controls without a demo indicator', async () => {
    const user = userEvent.setup()
    const { onSearch, onIncidents } = renderNavbar({ activeIncidentCount: 2 })
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Dashboard controls' })).toBeInTheDocument()
    const search = screen.getByRole('button', { name: 'Search services' })
    const incidents = screen.getByRole('button', { name: 'Incidents (2 active)' })
    expect(search).toBeEnabled()
    expect(incidents).toBeEnabled()
    expect(within(incidents).getByText('2')).toBeInTheDocument()
    expect(screen.queryByText(/Demo|development fixtures/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()

    await user.click(search)
    await user.click(incidents)
    expect(onSearch).toHaveBeenCalledWith(search)
    expect(onIncidents).toHaveBeenCalledWith(incidents)
  })

  it.each([null, 0])('shows a normal enabled bell for an active count of %s', count => {
    renderNavbar({ activeIncidentCount: count })
    const incidents = screen.getByRole('button', { name: 'Incidents' })
    expect(within(incidents).queryByText('0')).not.toBeInTheDocument()
    expect(incidents).toBeEnabled()
  })

  it('disables only search before catalogue availability and explains why', async () => {
    const user = userEvent.setup()
    const { onSearch, onIncidents } = renderNavbar({ activeIncidentCount: null, searchEnabled: false })
    const search = screen.getByRole('button', { name: 'Search services' })
    expect(search).toBeDisabled()
    expect(search).toHaveAccessibleDescription('Search will be available when service statuses load.')
    await user.click(search)
    expect(onSearch).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Incidents' }))
    expect(onIncidents).toHaveBeenCalledOnce()
  })

  it.each(['light', 'dark'] as const)('switches from %s by keyboard and persists the choice', async (initial) => {
    localStorage.setItem('pulsegrid-theme', initial)
    const next = initial === 'light' ? 'dark' : 'light'
    const user = userEvent.setup()
    renderNavbar()

    await user.tab()
    await user.tab()
    await user.tab()
    const toggle = screen.getByRole('button', { name: `Switch to ${next} theme` })
    expect(toggle).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(document.documentElement).toHaveClass(next)
    expect(localStorage.getItem('pulsegrid-theme')).toBe(next)
    expect(screen.getByRole('button', { name: `Switch to ${initial} theme` })).toHaveFocus()
  })

  it.each([
    ['connecting', 'Connecting', ['motion-safe:animate-spin']],
    ['live', 'Live', ['motion-safe:animate-live-pulse']],
    ['reconnecting', 'Reconnecting', ['motion-safe:animate-spin']],
    ['offline', 'Offline', []],
  ] as const)('shows an accessible %s connection icon beside the clock', (status, label, animationClasses) => {
    renderNavbar({ connectionStatus: status })
    const indicator = within(screen.getByRole('banner')).getByRole('status', { name: 'Dashboard connection' })
    const icon = indicator.querySelector('svg')

    expect(indicator.nextElementSibling).toBe(screen.getByRole('timer', { name: 'Current local time' }))
    expect(indicator).toHaveAttribute('aria-live', 'polite')
    expect(indicator).toHaveAttribute('aria-atomic', 'true')
    expect(indicator).toHaveAttribute('title', label)
    expect(indicator).toHaveClass(status === 'live' ? 'text-live' : 'text-muted-foreground')
    expect(icon).toHaveAttribute('aria-hidden', 'true')
    expect(Array.from(icon?.classList ?? []).filter((className) => className.includes('animate-'))).toEqual(animationClasses)
    expect(within(indicator).getByText(label)).toHaveClass('sr-only')
    expect(indicator.textContent).toBe(label)
  })

  it('ticks an independent wall clock and clears its interval on unmount', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-07T12:34:56Z'))
    const { unmount } = renderNavbar()
    const clock = screen.getByRole('timer', { name: 'Current local time' })
    const previousText = clock.textContent
    expect(clock).toHaveAttribute('datetime', '2026-11-07T12:34:56.000Z')
    expect(clock).toHaveAttribute('aria-live', 'off')

    act(() => vi.advanceTimersByTime(1000))
    expect(clock).toHaveAttribute('datetime', '2026-11-07T12:34:57.000Z')
    expect(clock.textContent).not.toBe(previousText)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
