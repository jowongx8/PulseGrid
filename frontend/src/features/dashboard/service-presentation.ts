import { CircleCheck, CircleHelp, OctagonX } from 'lucide-react'

export const servicePresentation = {
  up: { label: 'Operational', Icon: CircleCheck, badge: 'bg-op-surface text-op-text', dot: 'bg-op' },
  down: { label: 'Down', Icon: OctagonX, badge: 'bg-down-surface text-down', dot: 'bg-down' },
  unknown: { label: 'Unknown', Icon: CircleHelp, badge: 'bg-unknown-surface text-unknown', dot: 'bg-unknown' },
}
