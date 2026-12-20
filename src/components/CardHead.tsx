import type { ReactNode } from 'react'
import { IconBars, IconBody, IconCalendar, IconClock, IconDumbbell, IconFlame, IconInfo, IconTrend, IconTrophy } from './Icons'

const ICONS = { bars: IconBars, body: IconBody, calendar: IconCalendar, clock: IconClock, dumbbell: IconDumbbell, flame: IconFlame, info: IconInfo, trend: IconTrend, trophy: IconTrophy }
export type IconName = keyof typeof ICONS

/** Card title row: icon in a circle, title, optional action on the right. */
export function CardHead({ icon = 'bars', children, action, tone }: { icon?: IconName; children: ReactNode; action?: ReactNode; tone?: 'accent' | 'sun' }) {
  const I = ICONS[icon]
  return (
    <div className="card-head">
      <span className={`icon-circle${tone ? ' ' + tone : ''}`}><I /></span>
      <h3>{children}</h3>
      {action}
    </div>
  )
}
