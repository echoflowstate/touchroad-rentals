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
 * - Phones: the hero hands over its ROAD band (setBeamArea); the light rests
 *   and drifts inside it, and may sweep across it once (sweepBeam). Without a
 *   band (md and up) it rests where it always has.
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

/** A rest area in viewport px with the page at the top (phones: the hero's ROAD band). */
export interface RestArea {
  x: number
  y: number
  width: number
  height: number
}
/** Where the light rests inside a rest area, as fractions of it: on the near lane, a little right of centre. */
export const AREA_REST = { x: 0.56, y: 0.7 } as const
/** The sweep across the band and back, seconds. */
export const SWEEP_S = 1.2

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

/** The resting point: in the rest area when there is one, else at REST of the viewport. */
export function restPoint(width: number, height: number, area: RestArea | null = null): { x: number; y: number } {
  if (area) return { x: area.x + area.width * AREA_REST.x, y: area.y + area.height * AREA_REST.y }
  return { x: width * REST.x, y: height * REST.y }
}

/**
 * The idle drift: a slow figure across the road around the resting point.
 * `t` is seconds since the drift began; at t = 0 it sits exactly on the rest point.
 * In a rest area it stays inside the area.
 */
export function driftPoint(t: number, width: number, height: number, area: RestArea | null = null): { x: number; y: number } {
  if (area) {
    return {
      x: area.x + area.width * (AREA_REST.x + 0.18 * Math.sin((2 * Math.PI * t) / 17)),
      y: area.y + area.height * (AREA_REST.y + 0.12 * Math.sin((2 * Math.PI * t) / 11.3)),
    }
  }
  return {
    x: width * (REST.x + 0.2 * Math.sin((2 * Math.PI * t) / 17)),
    y: height * (REST.y + 0.08 * Math.sin((2 * Math.PI * t) / 11.3)),
  }
}

/**
 * The sweep: from the rest point across the band to the left, over to the
 * right, and back to rest, reaching a little further up the road on the way.
 * `k` runs 0..1; it starts and ends on the rest point, still.
 */
export function sweepPoint(k: number, area: RestArea): { x: number; y: number } {
  const e = easeInOut(Math.min(1, Math.max(0, k)))
  const s = -Math.sin(2 * Math.PI * e)
  // The ends sit near the edges: the follow's lag rounds them in by about a tenth of the band.
  const fx = s < 0 ? AREA_REST.x + s * (AREA_REST.x - 0.03) : AREA_REST.x + s * (0.97 - AREA_REST.x)
  const fy = AREA_REST.y - 0.14 * Math.sin(Math.PI * e)
  return { x: area.x + area.width * fx, y: area.y + area.height * fy }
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
  /** Phones: rest and drift inside this area (null: the viewport rest point). */
  setArea(area: RestArea | null): void
  /** One sweep across the rest area and back. False (and nothing happens) without an area, under reduced motion, or once touched. */
  sweep(now: number): boolean
  setReduced(reduced: boolean, now: number): void
  /** Advance to `now` (seconds). Returns true while the light is moving on its own or following. */
  step(now: number): boolean
  readonly idle: boolean
}

/**
 * The beam as a pure state machine (times in seconds), so the follow, the
 * drift and the still mode can be tested without a DOM.
 */
export function createBeamModel(
  width: number,
  height: number,
  reduced: boolean,
  now: number,
  restArea: RestArea | null = null,
): BeamModel {
  let area = restArea
  const start = restPoint(width, height, area)
  const state: BeamState = {
    x: start.x,
    y: start.y,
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
  let sweepFrom: number | null = null

  const toRest = () => {
    const r = restPoint(w, h, area)
    state.x = target.x = r.x
    state.y = target.y = r.y
  }

  const model: BeamModel = {
    state,
    get idle() {
      return still || (sweepFrom === null && lastStep - lastInput >= IDLE_AFTER)
    },
    point(x, y, t, tap) {
      sweepFrom = null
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
        w = nw
        h = nh
        if (sweepFrom === null) toRest()
        idleFrom = null
        return
      }
      if (w > 0 && h > 0) {
        state.x = target.x = (state.x / w) * nw
        state.y = target.y = (state.y / h) * nh
      }
      w = nw
      h = nh
    },
    setArea(a) {
      area = a
      idleFrom = null
      if (!touched && sweepFrom === null) {
        toRest()
        vel = { x: 0, y: 0 }
      }
    },
    sweep(t) {
      if (still || touched || !area) return false
      sweepFrom = t
      idleFrom = null
      return true
    },
    setReduced(r, t) {
      still = r
      vel = { x: 0, y: 0 }
      lastInput = lastStep = t
      idleFrom = null
      sweepFrom = null
      if (r) {
        touched = false
        toRest()
        state.strength = STILL_STRENGTH
      }
    },
    step(t) {
      const dt = Math.min(0.1, Math.max(0, t - lastStep))
      lastStep = t
      if (still) {
        state.strength = STILL_STRENGTH
        return false
      }
      let sweeping = false
      if (sweepFrom !== null && area) {
        const k = (t - sweepFrom) / SWEEP_S
        if (k >= 1) {
          // Back at rest: straight into the idle drift (which starts on the rest point) and its dimmer light.
          sweepFrom = null
          lastInput = t - IDLE_AFTER
        } else {
          sweeping = true
          target = sweepPoint(k, area)
        }
      }
      const idleFor = sweeping ? -1 : t - lastInput - IDLE_AFTER
      if (idleFor >= 0) {
        if (!idleFrom) idleFrom = { x: state.x, y: state.y }
        const drift = driftPoint(idleFor, w, h, area)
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
let restArea: RestArea | null = null
let live: { model: BeamModel; kick: () => void } | null = null

/**
 * Phones: the hero's ROAD band in viewport px with the page at the top; the
 * light rests and drifts inside it. Null (md and up, or no hero): the viewport
 * rest point. Kept for the next start when the beam is not running.
 */
export function setBeamArea(area: RestArea | null): void {
  const same =
    area === restArea ||
    (!!area &&
      !!restArea &&
      Math.abs(area.x - restArea.x) < 0.5 &&
      Math.abs(area.y - restArea.y) < 0.5 &&
      Math.abs(area.width - restArea.width) < 0.5 &&
      Math.abs(area.height - restArea.height) < 0.5)
  if (same) return
  restArea = area
  if (live) {
    live.model.setArea(area)
    live.kick()
  }
}

/**
 * One sweep of the light across the rest area and back (SWEEP_S). Does
 * nothing without a rest area, under reduced motion, once the visitor has
 * touched, or when the beam is not running. Returns whether it started.
 */
export function sweepBeam(): boolean {
  if (!live) return false
  const started = live.model.sweep(performance.now() / 1000)
  if (started) live.kick()
  return started
}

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
  const model = createBeamModel(window.innerWidth, window.innerHeight, prefersReducedMotion(), seconds(), restArea)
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
  live = {
    model,
    kick: () => {
      model.step(seconds())
      publish(true)
      schedule()
    },
  }

  return () => {
    live = null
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
