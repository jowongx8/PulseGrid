import { useEffect, useRef } from 'react'
import type { ServiceDTO } from '@/data/contracts'
import { deriveStatusSummary } from './status-summary'

interface StatusSummaryProps {
  services: readonly ServiceDTO[] | null
  unavailable?: boolean
}

export function StatusSummary({ services, unavailable = false }: StatusSummaryProps) {
  const summary = services === null ? null : deriveStatusSummary(services)
  const { total, up, down, unknown, healthyPercentage } = summary ?? { total: null, up: null, down: null, unknown: null, healthyPercentage: null }
  const headline = total === null
    ? unavailable ? 'Service statuses unavailable' : 'Loading service statuses…'
    : total === 0
    ? 'No services monitored'
    : down !== null && down > 0
      ? `${down} ${down === 1 ? 'service' : 'services'} down`
      : unknown !== null && unknown > 0
        ? `${unknown} service ${unknown === 1 ? 'status' : 'statuses'} unknown`
        : 'All monitored services operational'
  const healthHeadline = total === null ? null
    : down !== null && down > 0 ? 'Some monitored services are down'
    : unknown !== null && unknown > 0 ? 'Some monitored service statuses are unknown'
    : headline
  const healthAnnouncement = useRef<HTMLSpanElement>(null)
  const previousHealthHeadline = useRef(healthHeadline)

  useEffect(() => {
    const previous = previousHealthHeadline.current
    previousHealthHeadline.current = healthHeadline
    if (healthAnnouncement.current && healthHeadline !== previous) {
      // The empty React-owned region receives only changes after a loaded baseline.
      healthAnnouncement.current.textContent = previous !== null && healthHeadline !== null ? healthHeadline : ''
    }
  }, [healthHeadline])

  const [emphasis, dot] = down !== null && down > 0 ? ['text-down', 'bg-down']
    : unknown !== null && unknown > 0 ? ['text-unknown', 'bg-unknown']
      : total !== null && total > 0 ? ['text-op-text', 'bg-op']
        : ['text-muted-foreground', 'bg-muted-foreground']
  const chips = [
    { label: 'Down', count: down, dot: 'bg-down' },
    { label: 'Operational', count: up, dot: 'bg-op' },
    { label: 'Unknown', count: unknown, dot: 'bg-unknown' },
  ]

  return (
    <section
      aria-label="Service status summary"
      className="flex shrink-0 flex-col justify-between gap-2 border-b bg-card/40 px-3 py-2 sm:flex-row sm:items-center sm:gap-3 sm:px-5 sm:py-3"
    >
      <span ref={healthAnnouncement} role="status" aria-label="Service health updates" aria-live="polite" aria-atomic="true" className="sr-only" />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${dot}`} />
          <h2 className={`text-base/5 font-[650] tracking-[-0.015em] text-balance tabular-nums ${emphasis}`}>{headline}</h2>
        </div>
        <p className="mt-1 text-xs text-muted-foreground tabular-nums">
          {healthyPercentage !== null && <>{healthyPercentage}% healthy · </>}
          {total === null ? unavailable ? 'Monitoring summary unavailable' : 'Loading monitoring summary…' : <>{total} {total === 1 ? 'service' : 'services'} monitored</>}
        </p>
      </div>
      <ul aria-label="Service counts" className="flex min-w-0 flex-wrap gap-1.5 font-sans">
        {chips.map(({ label, count, dot: chipDot }) => (
          <li
            key={label}
            className="flex items-center gap-1 rounded-full border bg-background px-1.5 py-1 text-xs font-medium sm:gap-1.5 sm:px-2.5"
          >
            <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${count === null ? 'bg-muted-foreground' : chipDot}`} />
            <span aria-label={count === null ? `${label} count unavailable` : undefined} className="font-semibold tabular-nums">{count ?? '—'}</span>
            <span>{label}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
