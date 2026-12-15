import { basePixelRatio, createQualityStepper, type QualityStepper } from './scene/quality'

const VSYNC = 1000 / 60

/** Feed frames of `ms` for `seconds` of wall time; returns the clock after. */
function run(q: QualityStepper, ms: number, seconds: number, clock: number): number {
  const end = clock + seconds * 1000
  let t = clock
  while (t < end) {
    t += ms
    q.push(ms, t)
  }
  return t
}

describe('the quality stepper', () => {
  it('holds the best step while frames hit the display rate', () => {
    const q = createQualityStepper({ steps: 5, targetMs: VSYNC })
    run(q, VSYNC, 30, 0)
    expect(q.step).toBe(0)
  })

  it('steps down when frames run long, one step per judged window, never past the lightest', () => {
    const q = createQualityStepper({ steps: 5, targetMs: VSYNC })
    let t = run(q, 33.3, 40 * 0.0333 + 0.01, 0)
    expect(q.step).toBe(1)
    expect(q.average).toBeCloseTo(33.3, 1)
    t = run(q, 33.3, 2.2, t)
    expect(q.step).toBe(2)
    run(q, 50, 30, t)
    expect(q.step).toBe(4)
  })

  it('does not step down for frames that are only a little slow', () => {
    const q = createQualityStepper({ steps: 5, targetMs: VSYNC })
    run(q, 17.5, 20, 0)
    expect(q.step).toBe(0)
  })

  it('treats long pauses (a debugger, a frozen tab) as pauses, not load', () => {
    const q = createQualityStepper({ steps: 5, targetMs: VSYNC })
    run(q, 1500, 60, 0)
    expect(q.step).toBe(0)
  })

  it('reaches the lightest step within seconds on a very slow device', () => {
    const q = createQualityStepper({ steps: 5, targetMs: VSYNC })
    run(q, 320, 10, 0)
    expect(q.step).toBe(4)
  })

  it('shrugs off a single hitch', () => {
    const q = createQualityStepper({ steps: 5, targetMs: VSYNC })
    let t = run(q, VSYNC, 2, 0)
    q.push(400, (t += 400))
    run(q, VSYNC, 10, t)
    expect(q.step).toBe(0)
  })

  it('steps back up only after sustained headroom', () => {
    const q = createQualityStepper({ steps: 5, targetMs: VSYNC, start: 3, upAfterMs: 5000 })
    let t = run(q, VSYNC, 4.5, 0)
    expect(q.step).toBe(3)
    t = run(q, VSYNC, 1.5, t)
    expect(q.step).toBe(2)
    t = run(q, VSYNC, 3, t)
    expect(q.step).toBe(2)
    run(q, VSYNC, 4.5, t)
    expect(q.step).toBe(1)
  })

  it('restarts the wait when headroom is broken by dropped frames', () => {
    const q = createQualityStepper({ steps: 5, targetMs: VSYNC, start: 2, upAfterMs: 5000 })
    let t = run(q, VSYNC, 3.5, 0)
    t = run(q, 18.2, 0.8, t)
    expect(q.step).toBe(2)
    t = run(q, VSYNC, 3.5, t)
    expect(q.step).toBe(2)
    run(q, VSYNC, 3.5, t)
    expect(q.step).toBe(1)
  })

  it('backs off after a failed probe up, and stops probing a level that failed twice', () => {
    const q = createQualityStepper({ steps: 5, targetMs: VSYNC, start: 1, upAfterMs: 5000 })
    let t = run(q, VSYNC, 6, 0)
    expect(q.step).toBe(0)
    t = run(q, 30, 2, t)
    expect(q.step).toBe(1)
    t = run(q, VSYNC, 7, t)
    expect(q.step).toBe(1)
    t = run(q, VSYNC, 5, t)
    expect(q.step).toBe(0)
    t = run(q, 30, 2, t)
    expect(q.step).toBe(1)
    run(q, VSYNC, 120, t)
    expect(q.step).toBe(1)
  })

  it('works the same on a 120 Hz display', () => {
    const q = createQualityStepper({ steps: 5, targetMs: VSYNC, start: 1, upAfterMs: 5000 })
    run(q, 1000 / 120, 6, 0)
    expect(q.step).toBe(0)
  })
})

describe('the base pixel ratio', () => {
  it('caps phones at 1.5 and desktops at 2', () => {
    expect(basePixelRatio(3, true, 390, 844)).toBe(1.5)
    expect(basePixelRatio(2, false, 1280, 800)).toBe(2)
    expect(basePixelRatio(1, false, 1440, 900)).toBe(1)
  })

  it('keeps a very large screen inside the pixel budget', () => {
    const pr = basePixelRatio(2, false, 2560, 1440)
    expect(pr).toBeLessThan(2)
    expect(2560 * 1440 * pr * pr).toBeLessThanOrEqual(4_600_001)
  })
})
