/**
 * The sign system. DOM components, built once, used everywhere.
 * Owner: SYSTEM. These props are the contract; SHOP, BOOKING and OWNER build
 * against them. Phase 0 ships plain working versions; SYSTEM gives them real
 * sign proportions, sheeting, the beam flare and motion.
 *
 * Signs guide; they never decorate. If a sign does not tell the customer where
 * to go or what something costs, it does not belong.
 */
import type { ElementType, ReactNode } from 'react'
import { money } from '../shared/format'

export type Arrow = 'none' | 'up' | 'right' | 'left' | 'down' | 'up-right'

/** Green guide sign: directions and section heads. */
export interface GuideSignProps {
  title: ReactNode
  /** Smaller second line, e.g. 'Pick your dates'. */
  sub?: ReactNode
  arrow?: Arrow
  /** Heading element for the title. Default 'h2'. */
  as?: ElementType
  size?: 'sm' | 'md' | 'lg'
  /** Optional link: the whole sign becomes a link (react-router path). */
  to?: string
  className?: string
  id?: string
}

export function GuideSign({ title, sub, as: Tag = 'h2', className = '', id }: GuideSignProps) {
  return (
    <div className={`sign-green ${className}`} id={id}>
      <Tag className="font-display font-bold tracking-sign">{title}</Tag>
      {sub ? <p className="font-display text-sm">{sub}</p> : null}
    </div>
  )
}

/** One exit sign in the row of areas. No exit numbers. */
export interface ExitSignProps {
  name: string
  className?: string
}

export function ExitSign({ name, className = '' }: ExitSignProps) {
  return <li className={`sign-green ${className}`}>{name}</li>
}

/** White regulatory plate with a black border, set like a speed limit sign. */
export interface PricePlateProps {
  /** Top label, e.g. 'PER DAY' or 'TOTAL'. */
  label: string
  /** Cents. */
  amount: number
  /** Optional crossed-out old amount, cents. */
  was?: number
  /** Small line under the amount, e.g. '3 days'. */
  foot?: ReactNode
  size?: 'xs' | 'sm' | 'md' | 'lg'
  /** Roll the digits like an odometer when the amount changes. */
  roll?: boolean
  className?: string
}

export function PricePlate({ label, amount, was, foot, className = '' }: PricePlateProps) {
  return (
    <div className={`plate-white ${className}`}>
      <span className="block text-xs font-display tracking-plate">{label}</span>
      {was !== undefined ? <s className="block">{money(was)}</s> : null}
      <span className="block font-display font-black">{money(amount)}</span>
      {foot ? <span className="block text-xs">{foot}</span> : null}
    </div>
  )
}

/** BOOKING FEE $0, as a plate. Reads siteConfig.copy.feePlate. */
export function FeePlate({ size = 'md', className = '' }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  return <div className={`plate-white plate-${size} ${className}`}>BOOKING FEE $0</div>
}

/** Yellow diamond: DEAL. Only real deals get one. */
export interface DealDiamondProps {
  size?: 'xs' | 'sm' | 'md'
  /** Accessible label, e.g. 'Gap deal'. The visible word is DEAL. */
  label?: string
  className?: string
}

export function DealDiamond({ label = 'Deal', className = '' }: DealDiamondProps) {
  return (
    <span className={`diamond-yellow ${className}`} role="img" aria-label={label}>
      DEAL
    </span>
  )
}

/** Small marker plate that numbers a section, like a route marker. */
export function MarkerPlate({ n, className = '' }: { n: number; className?: string }) {
  return (
    <span className={`plate-marker ${className}`} aria-hidden="true">
      {n}
    </span>
  )
}

/** Small fact plate: SEATS 6, BAGS 2, MPG 24. */
export interface FactPlateProps {
  label: string
  value: string | number
  tone?: 'light' | 'dark'
  className?: string
}

export function FactPlate({ label, value, className = '' }: FactPlateProps) {
  return (
    <span className={`plate-fact ${className}`}>
      <span className="text-[10px] tracking-plate">{label}</span> <span className="font-bold">{value}</span>
    </span>
  )
}
