/**
 * Simple line glyphs, drawn on a 24 grid with round caps, in currentColor.
 * Owner: SYSTEM.
 *
 * Only abstract marks: phone, message, mail, arrows, chevrons, check, close,
 * external, and the three tab marks (lane: the road ahead; steps: plates on a
 * line; route: a trip from one point to another). No car or object icons.
 *
 * Decorative by default (aria-hidden). Pass `title` when the glyph is the only
 * label of something.
 */
import type { SVGProps } from 'react'

const PATHS = {
  phone:
    'M6.2 3.75h2.6c.4 0 .75.27.86.66l.95 3.4a.9.9 0 0 1-.3.94L8.6 10.1a11.6 11.6 0 0 0 5.3 5.3l1.35-1.7a.9.9 0 0 1 .94-.3l3.4.95c.39.1.66.46.66.86v2.6c0 .97-.8 1.75-1.77 1.7A15.6 15.6 0 0 1 4.5 5.52c-.05-.97.73-1.77 1.7-1.77Z',
  message:
    'M5.5 4.5h13A1.5 1.5 0 0 1 20 6v8.5a1.5 1.5 0 0 1-1.5 1.5H11l-4.25 3.6c-.33.28-.75.04-.75-.38V16h-.5A1.5 1.5 0 0 1 4 14.5V6a1.5 1.5 0 0 1 1.5-1.5Z',
  mail: 'M5 5.5h14A1.5 1.5 0 0 1 20.5 7v10a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17V7A1.5 1.5 0 0 1 5 5.5ZM4 7l8 6 8-6',
  'arrow-right': 'M4.5 12h15M13.5 6l6 6-6 6',
  'arrow-left': 'M19.5 12h-15M10.5 6l-6 6 6 6',
  'arrow-up': 'M12 19.5v-15M6 10.5l6-6 6 6',
  'arrow-down': 'M12 4.5v15M6 13.5l6 6 6-6',
  'arrow-up-right': 'M6.5 17.5l11-11M8.5 6.5h9v9',
  'chevron-right': 'M9.5 5.5 16 12l-6.5 6.5',
  'chevron-left': 'M14.5 5.5 8 12l6.5 6.5',
  'chevron-down': 'M5.5 9.5 12 16l6.5-6.5',
  'chevron-up': 'M5.5 14.5 12 8l6.5 6.5',
  check: 'M4.75 12.75 9.5 17.5 19.25 6.75',
  close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  external: 'M14 4.5h5.5V10M19.5 4.5 11 13M17.5 13.5v4.5A1.5 1.5 0 0 1 16 19.5H6A1.5 1.5 0 0 1 4.5 18V8A1.5 1.5 0 0 1 6 6.5h4.5',
  lane: 'M8.5 20.5 10.75 3.5M15.5 20.5 13.25 3.5M12 20v-3M12 13.5v-2.25M12 8.25V6.5',
  steps: 'M4.5 4h4v4h-4ZM4.5 10h4v4h-4ZM4.5 16h4v4h-4ZM12 6h7.5M12 12h7.5M12 18h5',
  route:
    'M6 20.25a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5ZM18 8.25a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5ZM8.25 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.75',
} as const

export type IconName = keyof typeof PATHS

export const ICON_NAMES = Object.keys(PATHS) as IconName[]

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name' | 'children'> {
  name: IconName
  /** Size in px. Default 20. */
  size?: number
  /** Accessible name. Without it the glyph is decorative. */
  title?: string
  strokeWidth?: number
}

export function Icon({ name, size = 20, title, strokeWidth = 1.75, className = '', ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      focusable="false"
      {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}
      {...rest}
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
