/**
 * Quality stepping by measured frame time. Pure and DOM free, so it is tested
 * on its own. Owner: WORLD.
 *
 * Frames are judged in windows of `window` samples (or one second of frames,
 * whichever ends first, so a very slow device is judged quickly). A window
 * that runs long steps quality down at once. Stepping back up is careful: the frames must hit
 * the display rate (no dropped frames) for `upAfterMs` in a row, and a step up
 * that soon runs long again counts as a failed probe: the wait for that level
 * doubles, and after two failures the level is never tried again.
 */

export interface QualityOptions {
  /** Number of steps; 0 is the best, `steps - 1` the lightest. */
  steps: number
  /** The frame time to hold, ms (16.7 for 60 fps, 22.2 for 45 fps). */
  targetMs: number
  /** Samples per decision. */
  window?: number
  /** Time after a change during which frames are not judged (the resize hitch). */
  settleMs?: number
  /** Sustained headroom needed before trying one step up. */
  upAfterMs?: number
  /** A step down within this long after a step up marks the probe as failed. */
  probeMs?: number
  start?: number
}

export interface QualityStepper {
  /** Feed one frame interval; returns the step to render at. */
  push(frameMs: number, nowMs: number): number
  readonly step: number
  /** Mean of the last judged window, ms (0 before the first). */
  readonly average: number
}

/** Gaps longer than this are pauses (a debugger, a frozen tab), not load. */
const PAUSE_MS = 1000
/** One hitch (a collection, a compile) must not outweigh a window. */
const CLAMP_MS = 120
const WINDOW_MS = 1000
const MIN_SAMPLES = 4
const LONG = 1.12
const HEADROOM = 1.08

export function createQualityStepper(o: QualityOptions): QualityStepper {
  const size = o.window ?? 40
  const settleMs = o.settleMs ?? 600
  const upAfterMs = o.upAfterMs ?? 5000
  const probeMs = o.probeMs ?? 4000
  const last = o.steps - 1
  let step = Math.min(last, Math.max(0, o.start ?? 0))
  let average = 0
  const samples: number[] = []
  let windowMs = 0
  let settleUntil = -Infinity
  let headroomSince: number | null = null
  let probe: { level: number; at: number } | null = null
  const hold = new Array<number>(o.steps).fill(upAfterMs)
  const failures = new Array<number>(o.steps).fill(0)

  const change = (to: number, now: number) => {
    step = to
    samples.length = 0
    windowMs = 0
    settleUntil = now + settleMs
    headroomSince = null
  }

  return {
    get step() {
      return step
    },
    get average() {
      return average
    },
    push(frameMs, now) {
      if (!(frameMs > 0) || frameMs > PAUSE_MS) {
        samples.length = 0
        windowMs = 0
        headroomSince = null
        return step
      }
      if (now < settleUntil) return step
      samples.push(Math.min(CLAMP_MS, frameMs))
      windowMs += frameMs
      if (samples.length < size && (windowMs < WINDOW_MS || samples.length < MIN_SAMPLES)) return step
      windowMs = 0

      const sorted = samples.slice().sort((a, b) => a - b)
      average = samples.reduce((a, b) => a + b, 0) / samples.length
      const display = sorted[Math.floor(sorted.length * 0.2)]
      samples.length = 0

      if (average > o.targetMs * LONG) {
        headroomSince = null
        if (probe && probe.level === step && now - probe.at < probeMs) {
          failures[step] += 1
          hold[step] *= 2
        }
        probe = null
        if (step < last) change(step + 1, now)
        return step
      }

      const headroom = average <= display * HEADROOM && average <= o.targetMs * 1.02
      if (!headroom) {
        headroomSince = null
        return step
      }
      headroomSince ??= now
      const up = step - 1
      if (up >= 0 && failures[up] < 2 && now - headroomSince >= hold[up]) {
        change(up, now)
        probe = { level: up, at: now }
      }
      return step
    },
  }
}

/**
 * The pixel ratio to render at before quality scaling: capped at 1.5 on phones
 * (coarse pointer) and 2 on desktop, and kept under a pixel budget so a very
 * large screen does not cost more than a laptop.
 */
export function basePixelRatio(dpr: number, coarse: boolean, width: number, height: number): number {
  const cap = coarse ? 1.5 : 2
  const area = Math.max(1, width * height)
  const budget = Math.sqrt(4_600_000 / area)
  return Math.max(0.5, Math.min(dpr || 1, cap, budget))
}
