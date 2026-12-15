/**
 * The sign system. DOM components, built once, used everywhere.
 * Owner: SYSTEM. These props are the contract; SHOP, BOOKING and OWNER build
 * against them (additions only).
 *
 * Every sign is sheet metal: real proportions, rounded corners, a legend line
 * set in from the edge, Overpass with open spacing, a faint microprismatic
 * sheeting lattice, and a flare where the beam falls (src/system/light.ts).
 * Plates settle like metal when they appear; signs swing in like hung signs
 * and marker plates turn in on their posts the first time they come on screen
 * (src/system/reveal.ts). Still under reduced motion.
 *
 * Signs guide; they never decorate. If a sign does not tell the customer where
 * to go or what something costs, it does not belong.
 */
import { useRef, type CSSProperties, type ElementType, type ReactNode, type Ref } from 'react'
import { Link } from 'react-router-dom'
import { money } from '../shared/format'
import { siteConfig } from '../site.config'
import { lit, useLit } from './light'
import { Odometer } from './Odometer'

export type Arrow = 'none' | 'up' | 'right' | 'left' | 'down' | 'up-right'

// Whole class names, so the stylesheet keeps every size.
const SIGN_SIZE = { sm: 'sign-sm', md: 'sign-md', lg: 'sign-lg' } as const
const PLATE_SIZE = { xs: 'plate-xs', sm: 'plate-sm', md: 'plate-md', lg: 'plate-lg' } as const
const MARKER_SIZE = { sm: 'marker-sm', md: 'marker-md', lg: 'marker-lg' } as const

const ARROW_TURN: Record<Exclude<Arrow, 'none'>, number> = {
  up: 0,
  'up-right': 45,
  right: 90,
  down: 180,
  left: 270,
}

/** A guide-sign arrow: a straight shaft and a broad head, as painted on the road's signs. */
export function SignArrow({ dir, className = '' }: { dir: Exclude<Arrow, 'none'>; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`sign-arrow ${className}`} aria-hidden="true" focusable="false">
      <path d="M12 1.25 21.75 11h-6.4v11.75h-6.7V11h-6.4Z" transform={`rotate(${ARROW_TURN[dir]} 12 12)`} />
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* Guide sign                                                           */
/* ------------------------------------------------------------------ */

/** Green guide sign: directions and section heads. */
export interface GuideSignProps {
  title: ReactNode
  /** Smaller second line, e.g. 'Pick your dates'. */
  sub?: ReactNode
  arrow?: Arrow
  /** Heading element for the title. Default 'h2'. Use 'span' or 'p' when the sign is not a heading. */
  as?: ElementType
  size?: 'sm' | 'md' | 'lg'
  /** Optional link: the whole sign becomes a link (react-router path). */
  to?: string
  className?: string
  id?: string
  /** Addition: content mounted on the sign under the legend (e.g. a trip form). */
  children?: ReactNode
  /** Addition: stretch to the container's width instead of fitting the legend. */
  wide?: boolean
  /** Addition: swing in like a hung sign the first time it is on screen. Default: yes, unless it holds children. */
  reveal?: boolean
  /** Addition: inline style (an entrance delay). */
  style?: CSSProperties
}

export function GuideSign({
  title,
  sub,
  arrow = 'none',
  as: Tag = 'h2',
  size = 'md',
  to,
  className = '',
  id,
  children,
  wide = false,
  reveal = !children,
  style,
}: GuideSignProps) {
  const ref = useRef<HTMLElement>(null)
  useLit(ref)
  const swing = reveal ? 'sign' : undefined
  const arrowEl = arrow === 'none' ? null : <SignArrow dir={arrow} />
  const classes = `sign sign-green ${lit} ${SIGN_SIZE[size]} ${wide ? 'flex w-full' : 'inline-flex max-w-full'} items-center gap-x-[0.75em] text-left ${className}`
  const body = (
    <>
      {arrow === 'left' ? arrowEl : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <Tag className="sign-title">{title}</Tag>
        {sub ? <p className="sign-sub">{sub}</p> : null}
        {children}
      </div>
      {arrow === 'left' ? null : arrowEl}
    </>
  )
  if (to) {
    return (
      <Link ref={ref as Ref<HTMLAnchorElement>} to={to} className={classes} id={id} style={style} data-reveal={swing}>
        {body}
      </Link>
    )
  }
  return (
    <div ref={ref as Ref<HTMLDivElement>} className={classes} id={id} style={style} data-reveal={swing}>
      {body}
    </div>
  )
}

/** Addition: a small supplemental plaque hung under a guide sign (a note, a detail). */
export function Plaque({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  useLit(ref)
  return (
    <p ref={ref} data-reveal="sign" className={`sign sign-green plaque ${lit} px-3.5 py-2 text-[0.8125rem] font-semibold leading-snug tracking-[0.02em] ${className}`}>
      {children}
    </p>
  )
}

/* ------------------------------------------------------------------ */
/* Exit sign                                                            */
/* ------------------------------------------------------------------ */

/** One exit sign in the row of areas. No exit numbers. */
export interface ExitSignProps {
  name: string
  className?: string
  /** Addition: an arrow after the name. Default none. */
  arrow?: Arrow
  /** Addition: element. Default 'li' (inside AreaExits' list). */
  as?: 'li' | 'div'
}

export function ExitSign({ name, className = '', arrow = 'none', as: Tag = 'li' }: ExitSignProps) {
  const tab = useRef<HTMLSpanElement>(null)
  const panel = useRef<HTMLSpanElement>(null)
  useLit(tab)
  useLit(panel)
  return (
    <Tag className={`exit ${className}`} data-reveal="sign">
      <span ref={tab} className={`exit-tab sign sign-green ${lit}`} aria-hidden="true">
        EXIT
      </span>
      <span ref={panel} className={`exit-panel sign sign-green ${lit} sign-sm inline-flex items-center gap-2`}>
        <span className="sign-title whitespace-nowrap">{name}</span>
        {arrow === 'none' ? null : <SignArrow dir={arrow} />}
      </span>
    </Tag>
  )
}

/* ------------------------------------------------------------------ */
/* Plates                                                               */
/* ------------------------------------------------------------------ */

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

export function PricePlate({ label, amount, was, foot, size = 'md', roll = false, className = '' }: PricePlateProps) {
  const ref = useRef<HTMLDivElement>(null)
  useLit(ref)
  return (
    <div ref={ref} className={`plate plate-white ${lit} ${PLATE_SIZE[size]} motion-safe:animate-settle ${className}`}>
      <span className="plate-label order-1">{label}</span>
      <span className="plate-amount order-3">
        <Odometer cents={amount} animate={roll} />
      </span>
      {was !== undefined ? (
        <span className="plate-was order-2">
          <span className="sr-only">Was </span>
          <s>{money(was)}</s>
        </span>
      ) : null}
      {foot ? <span className="plate-foot order-4">{foot}</span> : null}
    </div>
  )
}

/** Split the fee plate text ('BOOKING FEE $0') into its label and its amount. */
export function splitPlate(text: string): { label: string; amount: string } {
  const m = /^(.*?)\s*(\$[\d,.]+)$/.exec(text.trim())
  return m ? { label: m[1], amount: m[2] } : { label: text, amount: '' }
}

/** BOOKING FEE $0, as a plate. Reads siteConfig.copy.feePlate. */
export function FeePlate({ size = 'md', className = '' }: { size?: 'xs' | 'sm' | 'md' | 'lg'; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  useLit(ref)
  const text = siteConfig.copy.feePlate
  const { label, amount } = splitPlate(text)
  return (
    <p ref={ref} className={`plate plate-white ${lit} ${PLATE_SIZE[size]} motion-safe:animate-settle ${className}`}>
      <span className="sr-only">{text}</span>
      <span className="plate-label max-w-[7.5em]" aria-hidden="true">
        {label}
      </span>
      {amount ? (
        <span className="plate-amount" aria-hidden="true">
          <span className="odo-face">
            <span className="odo-sym-dollar">$</span>
            {amount.slice(1)}
          </span>
        </span>
      ) : null}
    </p>
  )
}

/** Yellow diamond: DEAL. Only real deals get one. */
export interface DealDiamondProps {
  size?: 'xs' | 'sm' | 'md'
  /** Accessible label, e.g. 'Gap deal'. The visible word is DEAL. */
  label?: string
  className?: string
}

const DIAMOND_PX = { xs: 18, sm: 46, md: 76 } as const

export function DealDiamond({ size = 'sm', label = 'Deal', className = '' }: DealDiamondProps) {
  const ref = useRef<HTMLSpanElement>(null)
  useLit(ref)
  const px = DIAMOND_PX[size]
  return (
    <span
      ref={ref}
      className={`diamond ${lit} motion-safe:animate-settle ${className}`}
      style={{ width: px, height: px }}
      role="img"
      aria-label={label}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <path d="M50 3.5 96.5 50 50 96.5 3.5 50Z" fill="#FFCD00" stroke="#FFCD00" strokeWidth="7" strokeLinejoin="round" />
        <path
          d={size === 'xs' ? 'M50 16 84 50 50 84 16 50Z' : 'M50 10.5 89.5 50 50 89.5 10.5 50Z'}
          fill="none"
          stroke="#0B0B0C"
          strokeWidth={size === 'xs' ? 7 : 3.6}
          strokeLinejoin="round"
        />
        {size === 'xs' ? null : (
          <text
            x="50"
            y="51"
            textAnchor="middle"
            dominantBaseline="central"
            fill="#0B0B0C"
            fontFamily="'Overpass Variable', Overpass, ui-sans-serif, sans-serif"
            fontWeight="900"
            fontSize="18.5"
            letterSpacing="0.8"
          >
            DEAL
          </text>
        )}
      </svg>
    </span>
  )
}

/** Small marker plate that numbers a section, like a route marker. */
export function MarkerPlate({
  n,
  className = '',
  size = 'md',
  tone = 'light',
}: {
  n: number
  className?: string
  /** Addition. Default 'md'. */
  size?: 'sm' | 'md' | 'lg'
  /** Addition: 'light' is a white plate, 'dark' a black plate with a white legend. */
  tone?: 'light' | 'dark'
}) {
  const ref = useRef<HTMLSpanElement>(null)
  useLit(ref)
  return (
    <span
      ref={ref}
      className={`plate ${tone === 'dark' ? 'plate-black' : 'plate-white'} plate-marker ${MARKER_SIZE[size]} ${lit} ${className}`}
      aria-hidden="true"
      data-reveal="flip"
    >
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

export function FactPlate({ label, value, tone = 'light', className = '' }: FactPlateProps) {
  const ref = useRef<HTMLSpanElement>(null)
  useLit(ref)
  return (
    <span
      ref={ref}
      className={`plate ${tone === 'dark' ? 'plate-black' : 'plate-white'} plate-fact ${lit} motion-safe:animate-settle ${className}`}
    >
      <span className="plate-label">{label}</span> <span className="plate-amount">{value}</span>
    </span>
  )
}
