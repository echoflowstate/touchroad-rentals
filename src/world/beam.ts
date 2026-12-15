/**
 * The beam: the visitor's touch is the headlight. This module is the light
 * contract, and it runs without WebGL (it is small and in the main bundle).
 * Owner: WORLD.
 *
 * - Follows pointer and touch with a little lag (critically damped); drifts
 *   slowly when nobody touches for a few seconds; on phones it follows the
 *   finger while the page scrolls (passive listeners, never preventDefault).
 * - Writes on <html> every animation frame it moves:
 *     --beam-x   viewport x in px, e.g. '540.5px'
 *     --beam-y   viewport y in px
 *     --beam-s   strength 0..1 (never 0 while running: the light is always on)
 *   Signs, plates, silver type and focus rings read them (see src/system/light.ts).
 * - Reduced motion: no lag and no drift. The beam rests at a calm point and
 *   only jumps, without animation, to a tapped or clicked point.
 * - The WebGL road (src/world/scene/*) reads getBeam() every frame.
 * - Stops its animation loop while the page is hidden.
 */
import { prefersReducedMotion } from '../system/motion'

export interface BeamState {
  /** Viewport px. */
  x: number
  y: number
  /** 0..1. */
  strength: number
}

/** Where the light rests: fractions of the viewport (on the road, right of the headline). */
export const REST = { x: 0.64, y: 0.56 } as const
/** Strength while someone is touching or pointing. */
export const ACTIVE_STRENGTH = 1
/** Strength the light eases down to when nobody touches. */
export const IDLE_STRENGTH = 0.62
/** Strength under reduced motion. */
export const STILL_STRENGTH = 0.55
/** Smooth time of the follow, seconds: about half the way in 150 ms, settled by 500 ms. */
export const LAG = 0.18
/** Seconds without input before the light starts to drift on its own. */
export const IDLE_AFTER = 3

const DRIFT_BLEND = 2.5
const RISE = 0.12
const FALL = 1.4

/**
 * One axis of a critically damped follow (the classic smooth-damp). Stable for
 * any dt and never passes a still target: if a step would cross it, it lands
 * on it with zero velocity. Returns [position, velocity].
 */
export function smoothDamp(
  current: number,
  target: number,
  velocity: number,
  smoothTime: number,
  dt: number,
): [number, number] {
  if (dt <= 0) return [current, velocity]
  const omega = 2 / Math.max(1e-4, smoothTime)
  const x = omega * dt
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
  const change = current - target
  const temp = (velocity + omega * change) * dt
  let next = target + (change + temp) * decay
  let vel = (velocity - omega * temp) * decay
  if (target - current > 0 === next > target) {
    next = target
    vel = 0
  }
  return [next, vel]
}

/**
 * The idle drift: a slow figure across the road around the resting point.
 * `t` is seconds since the drift began; at t = 0 it sits exactly on REST.
 */
export function driftPoint(t: number, width: number, height: number): { x: number; y: number } {
  return {
    x: width * (REST.x + 0.2 * Math.sin((2 * Math.PI * t) / 17)),
    y: height * (REST.y + 0.08 * Math.sin((2 * Math.PI * t) / 11.3)),
  }
}

/** Writes the light contract on a style declaration (normally <html>). */
export function writeBeamVars(style: CSSStyleDeclaration, b: BeamState): void {
  const s = Math.min(1, Math.max(0, Number.isFinite(b.strength) ? b.strength : 0))
  style.setProperty('--beam-x', `${round1(b.x)}px`)
  style.setProperty('--beam-y', `${round1(b.y)}px`)
  style.setProperty('--beam-s', `${Math.round(s * 1000) / 1000}`)
}

function round1(v: number): string {
  return `${Math.round((Number.isFinite(v) ? v : 0) * 10) / 10}`
}

export interface BeamModel {
  readonly state: BeamState
  /** A pointer or finger at viewport px. `tap` is a press (the only input that moves a still beam). */
  point(x: number, y: number, now: number, tap: boolean): void
  resize(width: number, height: number): void
  setReduced(reduced: boolean, now: number): void
  /** Advance to `now` (seconds). Returns true while the light is moving on its own or following. */
  step(now: number): boolean
  readonly idle: boolean
}

/**
 * The beam as a pure state machine (times in seconds), so the follow, the
 * drift and the still mode can be tested without a DOM.
 */
export function createBeamModel(width: number, height: number, reduced: boolean, now: number): BeamModel {
  const state: BeamState = {
    x: width * REST.x,
    y: height * REST.y,
    strength: reduced ? STILL_STRENGTH : IDLE_STRENGTH,
  }
  let w = width
  let h = height
  let still = reduced
  let target = { x: state.x, y: state.y }
  let vel = { x: 0, y: 0 }
  let lastInput = now
  let lastStep = now
  let touched = false
  let idleFrom: { x: number; y: number } | null = null

  const model: BeamModel = {
    state,
    get idle() {
      return still || lastStep - lastInput >= IDLE_AFTER
    },
    point(x, y, t, tap) {
      if (still) {
        if (!tap) return
        state.x = target.x = x
        state.y = target.y = y
        touched = true
        return
      }
      target = { x, y }
      lastInput = t
      touched = true
      idleFrom = null
    },
    resize(nw, nh) {
      if (!touched) {
        state.x = target.x = nw * REST.x
        state.y = target.y = nh * REST.y
      } else if (w > 0 && h > 0) {
        state.x = target.x = (state.x / w) * nw
        state.y = target.y = (state.y / h) * nh
      }
      w = nw
      h = nh
    },
    setReduced(r, t) {
      still = r
      vel = { x: 0, y: 0 }
      lastInput = lastStep = t
      idleFrom = null
      if (r) {
        state.x = target.x = w * REST.x
        state.y = target.y = h * REST.y
        state.strength = STILL_STRENGTH
        touched = false
      }
    },
    step(t) {
      const dt = Math.min(0.1, Math.max(0, t - lastStep))
      lastStep = t
      if (still) {
        state.strength = STILL_STRENGTH
        return false
      }
      const idleFor = t - lastInput - IDLE_AFTER
      if (idleFor >= 0) {
        if (!idleFrom) idleFrom = { x: state.x, y: state.y }
        const drift = driftPoint(idleFor, w, h)
        const k = easeInOut(Math.min(1, idleFor / DRIFT_BLEND))
        target = { x: idleFrom.x + (drift.x - idleFrom.x) * k, y: idleFrom.y + (drift.y - idleFrom.y) * k }
      }
      ;[state.x, vel.x] = smoothDamp(state.x, target.x, vel.x, LAG, dt)
      ;[state.y, vel.y] = smoothDamp(state.y, target.y, vel.y, LAG, dt)
      const goal = idleFor >= 0 ? IDLE_STRENGTH : ACTIVE_STRENGTH
      const tau = goal > state.strength ? RISE : FALL
      state.strength += (goal - state.strength) * (1 - Math.exp(-dt / tau))
      return true
    },
  }
  return model
}

function easeInOut(k: number): number {
  return k * k * (3 - 2 * k)
}

const beam: BeamState = { x: 0, y: 0, strength: 0 }
const listeners = new Set<(b: BeamState) => void>()

export function getBeam(): Readonly<BeamState> {
  return beam
}

export function subscribeBeam(fn: (b: BeamState) => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

let users = 0
let teardown: (() => void) | null = null

/**
 * Start tracking. Idempotent: every caller shares one loop, and the loop ends
 * when the last caller stops. Returns a stop function.
 */
export function startBeam(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {}
  users += 1
  if (users === 1) teardown = run()
  let stopped = false
  return () => {
    if (stopped) return
    stopped = true
    users -= 1
    if (users === 0 && teardown) {
      teardown()
      teardown = null
    }
  }
}

/** Idle writes to the page are capped at about 30 per second; following writes every frame. */
const IDLE_WRITE_GAP = 1 / 30

function run(): () => void {
  const root = document.documentElement
  const seconds = () => performance.now() / 1000
  const model = createBeamModel(window.innerWidth, window.innerHeight, prefersReducedMotion(), seconds())
  let raf = 0
  let lastWrite = -Infinity
  let written = ''

  const publish = (force: boolean) => {
    const s = model.state
    beam.x = s.x
    beam.y = s.y
    beam.strength = s.strength
    const key = `${Math.round(s.x * 2)}|${Math.round(s.y * 2)}|${Math.round(s.strength * 400)}`
    const now = seconds()
    if (force || (key !== written && (!model.idle || now - lastWrite >= IDLE_WRITE_GAP))) {
      writeBeamVars(root.style, beam)
      written = key
      lastWrite = now
    }
    listeners.forEach((fn) => fn(beam))
  }

  const frame = () => {
    raf = 0
    if (model.step(seconds())) {
      publish(false)
      schedule()
    }
  }
  const schedule = () => {
    if (!raf && !document.hidden) raf = requestAnimationFrame(frame)
  }
  const nudge = (x: number, y: number, tap: boolean) => {
    model.point(x, y, seconds(), tap)
    if (model.step(seconds())) schedule()
    else if (tap) publish(true)
  }

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') nudge(e.clientX, e.clientY, false)
  }
  const onPointerDown = (e: PointerEvent) => nudge(e.clientX, e.clientY, true)
  const onTouch = (e: TouchEvent) => {
    const t = e.touches[0]
    if (t) nudge(t.clientX, t.clientY, e.type === 'touchstart')
  }
  const onResize = () => {
    model.resize(window.innerWidth, window.innerHeight)
    publish(true)
    schedule()
  }
  const onVisibility = () => {
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf)
      raf = 0
    } else {
      model.step(seconds())
      schedule()
    }
  }
  const media = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
  const onMotionPref = () => {
    model.setReduced(!!media?.matches, seconds())
    publish(true)
    schedule()
  }

  const passive: AddEventListenerOptions = { passive: true }
  window.addEventListener('pointermove', onPointerMove, passive)
  window.addEventListener('pointerdown', onPointerDown, passive)
  window.addEventListener('touchstart', onTouch, passive)
  window.addEventListener('touchmove', onTouch, passive)
  window.addEventListener('resize', onResize, passive)
  document.addEventListener('visibilitychange', onVisibility)
  media?.addEventListener?.('change', onMotionPref)

  publish(true)
  schedule()

  return () => {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerdown', onPointerDown)
    window.removeEventListener('touchstart', onTouch)
    window.removeEventListener('touchmove', onTouch)
    window.removeEventListener('resize', onResize)
    document.removeEventListener('visibilitychange', onVisibility)
    media?.removeEventListener?.('change', onMotionPref)
  }
}
