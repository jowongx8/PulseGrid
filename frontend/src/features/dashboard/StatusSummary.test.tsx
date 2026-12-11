import { StrictMode } from 'react'
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { ServiceState } from '@/data/contracts'
import { makeService } from '@/test/services'
import { StatusSummary } from './StatusSummary'

describe('StatusSummary', () => {
  it('renders derived totals and informational counts in the specified order', () => {
    render(<StatusSummary services={[
      makeService('a', 'up'), makeService('b', 'up'),
      makeService('c', 'down'), makeService('d', 'unknown'),
    ]} />)

    expect(screen.getByRole('heading', { name: '1 service down' })).toBeInTheDocument()
    expect(screen.getByText('50% healthy · 4 services monitored')).toBeInTheDocument()
    const chips = within(screen.getByRole('list', { name: 'Service counts' })).getAllByRole('listitem')
    expect(chips.map((chip) => chip.textContent)).toEqual(['1Down', '2Operational', '1Unknown'])
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it.each<[ServiceState[], string, string, string]>([
    [['up'], 'All monitored services operational', 'text-op-text', 'bg-op'],
    [['unknown'], '1 service status unknown', 'text-unknown', 'bg-unknown'],
    [['up', 'unknown', 'unknown'], '2 service statuses unknown', 'text-unknown', 'bg-unknown'],
    [['unknown', 'down', 'down'], '2 services down', 'text-down', 'bg-down'],
  ])('uses the appropriate headline and accent for %j', (states, headline, textColor, dotColor) => {
    render(<StatusSummary services={states.map((state, i) => makeService(`${i}`, state))} />)
    const heading = screen.getByRole('heading', { name: headline })
    expect(heading).toHaveClass(textColor)
    expect(heading.previousElementSibling).toHaveClass(dotColor)
  })

  it('renders an empty collection without an invented health percentage or check time', () => {
    render(<StatusSummary services={[]} />)
    expect(screen.getByRole('heading', { name: 'No services monitored' })).toHaveClass('text-muted-foreground')
    expect(screen.getByText('0 services monitored')).toBeInTheDocument()
    expect(screen.queryByText('No service checks recorded')).not.toBeInTheDocument()
    expect(screen.queryByText(/% healthy/)).not.toBeInTheDocument()
    expect(screen.getAllByRole('listitem').every((chip) => chip.textContent?.startsWith('0'))).toBe(true)
  })

  it('does not display check timestamps or modify their raw API values', () => {
    const latest = '2026-09-24T20:00:00.123456789+08:00'
    const services = [
      makeService('older', 'up', '2026-09-24T12:00:00.123456788Z'),
      makeService('unobserved', 'unknown'),
      makeService('observed', 'unknown', latest),
    ]
    const { container } = render(<StatusSummary services={services} />)

    expect(screen.queryByText(/Latest service check|Last updated|No service checks/)).not.toBeInTheDocument()
    expect(container.querySelector('time')).toBeNull()
    expect(services[2].status.lastCheckedAt).toBe(latest)
  })

  it.each([false, true])('shows unknown count placeholders when services are missing (unavailable: %s)', unavailable => {
    render(<StatusSummary services={null} unavailable={unavailable} />)
    const counts = within(screen.getByRole('list', { name: 'Service counts' }))
    expect(counts.getAllByRole('listitem').map(chip => chip.textContent)).toEqual(['—Down', '—Operational', '—Unknown'])
    expect(counts.getByLabelText('Down count unavailable')).toBeInTheDocument()
    expect(screen.queryByText(/0 services monitored|% healthy/)).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: unavailable ? 'Service statuses unavailable' : 'Loading service statuses…' })).toHaveClass('text-muted-foreground')
  })

  it.each<[ServiceState[]]>([[['up']], [['down']], [['unknown']], [[]]])('does not announce the initial health of %j under Strict Mode', states => {
    render(<StrictMode><StatusSummary services={states.map((state, i) => makeService(`${i}`, state))} /></StrictMode>)
    expect(screen.getByRole('status', { name: 'Service health updates' })).toBeEmptyDOMElement()
  })

  it('updates the persistent polite region for meaningful health transitions and recovery', () => {
    const { rerender } = render(<StrictMode><StatusSummary services={[makeService('a', 'up')]} /></StrictMode>)
    const announcement = screen.getByRole('status', { name: 'Service health updates' })
    expect(announcement).toHaveClass('sr-only')
    expect(announcement).toHaveAttribute('aria-live', 'polite')
    expect(announcement).toHaveAttribute('aria-atomic', 'true')

    const transitions: [ServiceState[], string][] = [
      [['down'], 'Some monitored services are down'],
      [['unknown'], 'Some monitored service statuses are unknown'],
      [['up'], 'All monitored services operational'],
      [[], 'No services monitored'],
    ]
    for (const [states, message] of transitions) {
      rerender(<StrictMode><StatusSummary services={states.map((state, i) => makeService(`${i}`, state))} /></StrictMode>)
      expect(screen.getByRole('status', { name: 'Service health updates' })).toBe(announcement)
      expect(announcement).toHaveTextContent(message)
    }
  })

  it('does not rewrite the health announcement for counts, successful checks or unrelated rerenders', () => {
    const { rerender } = render(<StatusSummary services={[makeService('a', 'up')]} />)
    const announcement = screen.getByRole('status', { name: 'Service health updates' })

    for (const state of ['down', 'unknown', 'up'] as const) {
      rerender(<StatusSummary services={[makeService('a', state)]} />)
      const announcementText = announcement.firstChild
      expect(announcementText).not.toBeNull()

      const services = [makeService('a', state, '2026-11-10T12:00:00.123456789Z'), makeService('b', state)]
      rerender(<StatusSummary services={services} />)
      rerender(<StatusSummary services={services} unavailable />)
      expect(announcement.firstChild).toBe(announcementText)
    }
  })

  it('keeps initial loading, unavailable and first loaded data silent', () => {
    const { rerender } = render(<StatusSummary services={null} />)
    const announcement = screen.getByRole('status', { name: 'Service health updates' })
    expect(announcement).toBeEmptyDOMElement()

    rerender(<StatusSummary services={null} unavailable />)
    expect(announcement).toBeEmptyDOMElement()
    rerender(<StatusSummary services={[makeService('a', 'down')]} />)
    expect(announcement).toBeEmptyDOMElement()
    rerender(<StatusSummary services={[makeService('a', 'up')]} />)
    expect(announcement).toHaveTextContent('All monitored services operational')
  })
})
