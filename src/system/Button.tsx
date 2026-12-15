/**
 * Buttons: Button (<button>), ButtonLink (react-router <Link>) and
 * ExternalButton (<a> for tel:, sms:, mailto:, https:).
 * Owner: SYSTEM.
 *
 * Variants:
 *  - primary:   the logo blue fill, white text. The one action colour.
 *  - secondary: an outline in the surface ink (line white on dark, asphalt on sand).
 *  - ghost:     text only, a quiet wash on hover.
 *  - sign:      highway green with a white legend line, for directions.
 * Sizes sm (44 px), md (48 px), lg (56 px): every size meets the 44 px target.
 * Focus: a 2 px ring 2 px off, blue tint on dark and blue on sand (index.css).
 * Press: a 1 px settle within 80 ms, no scale, no bounce.
 *
 * Secondary and ghost read the surface they sit on (bg-asphalt, bg-black,
 * bg-sand ... set --ink). Pass `tone` to force one.
 */
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { Icon, type IconName } from './icons'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'sign'
export type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonLook {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Stretch to the container's width. */
  full?: boolean
  /** Force the surface: 'dark' (line ink) or 'light' (asphalt ink). Default: read from the surface. */
  tone?: 'dark' | 'light'
  /** Glyph before the label. */
  icon?: IconName
  /** Glyph after the label. */
  iconEnd?: IconName
  className?: string
  children?: ReactNode
}

const ICON_PX: Record<ButtonSize, number> = { sm: 18, md: 20, lg: 22 }

// Whole class names, so the stylesheet keeps every variant and size.
const VARIANT: Record<ButtonVariant, string> = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  ghost: 'btn-ghost',
  sign: 'btn-sign',
}
const SIZE: Record<ButtonSize, string> = { sm: 'btn-sm', md: 'btn-md', lg: 'btn-lg' }

/** Surface tones live in index.css next to bg-asphalt and bg-sand. */
const TONE = { dark: 'tone-dark', light: 'tone-light' } as const

/** The class list for a button look, for elements that are not one of the three components. */
export function buttonClass({ variant = 'primary', size = 'md', full = false, tone, className = '' }: ButtonLook = {}): string {
  return ['btn', VARIANT[variant], SIZE[size], full ? 'btn-full' : '', tone ? TONE[tone] : '', className]
    .filter(Boolean)
    .join(' ')
}

function Inner({ icon, iconEnd, size = 'md', children }: Pick<ButtonLook, 'icon' | 'iconEnd' | 'size' | 'children'>) {
  return (
    <>
      {icon ? <Icon name={icon} size={ICON_PX[size]} /> : null}
      {children}
      {iconEnd ? <Icon name={iconEnd} size={ICON_PX[size]} /> : null}
    </>
  )
}

export interface ButtonProps extends ButtonLook, Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> {
  /** Working: disables the button, sets aria-busy and runs a thin light along its edge. */
  busy?: boolean
}

export function Button({
  variant,
  size,
  full,
  tone,
  icon,
  iconEnd,
  className,
  children,
  busy = false,
  type = 'button',
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass({ variant, size, full, tone, className })}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      <Inner icon={icon} iconEnd={iconEnd} size={size}>
        {children}
      </Inner>
    </button>
  )
}

export interface ButtonLinkProps extends ButtonLook, Omit<LinkProps, 'className' | 'children'> {}

export function ButtonLink({ variant, size, full, tone, icon, iconEnd, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link className={buttonClass({ variant, size, full, tone, className })} {...rest}>
      <Inner icon={icon} iconEnd={iconEnd} size={size}>
        {children}
      </Inner>
    </Link>
  )
}

export interface ExternalButtonProps extends ButtonLook, Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'className' | 'children'> {
  href: string
  /** Open in a new tab (https links). Adds rel="noopener noreferrer". */
  newTab?: boolean
}

export function ExternalButton({
  variant,
  size,
  full,
  tone,
  icon,
  iconEnd,
  className,
  children,
  newTab = false,
  ...rest
}: ExternalButtonProps) {
  return (
    <a
      className={buttonClass({ variant, size, full, tone, className })}
      {...(newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      {...rest}
    >
      <Inner icon={icon} iconEnd={iconEnd} size={size}>
        {children}
      </Inner>
    </a>
  )
}
