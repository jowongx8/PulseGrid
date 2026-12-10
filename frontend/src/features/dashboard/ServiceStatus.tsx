import type { ServiceState } from '@/data/contracts'
import { servicePresentation } from './service-presentation'

export function ServiceStatus({ state }: { state: ServiceState }) {
  const { label, Icon, badge } = servicePresentation[state]
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-xs ${badge}`}>
      <Icon size={12} aria-hidden="true" />
      {label}
    </span>
  )
}
