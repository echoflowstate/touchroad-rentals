import {
  ACTIVE_STRENGTH,
  IDLE_AFTER,
  IDLE_STRENGTH,
  REST,
  STILL_STRENGTH,
  createBeamModel,
  driftPoint,
  getBeam,
  smoothDamp,
  startBeam,
  subscribeBeam,
  writeBeamVars,
} from './beam'

const W = 1440
const H = 900

describe('smoothDamp: the lag', () => {
  it('closes about half the gap in 150 ms and settles by 600 ms, at 60 fps', () => {
    let x = 0
    let v = 0
    const at: Record<number, number> = {}
    for (let i = 1; i <= 60; i++) {
      ;[x, v] = smoothDamp(x, 100, v, 0.18, 1 / 60)
      at[i] = x
    }
    expect(at[9]).toBeGreaterThan(35)
    expect(at[9]).toBeLessThan(65)
    expect(at[36]).toBeGreaterThan(98)
    expect(at[60]).toBeCloseTo(100, 1)
  })

  it('never passes a still target and only moves toward it, at any frame rate', () => {
    for (const start of [-400, 0, 50, 800]) {
      let x = start
      let v = start < 100 ? 4000 : -4000
      let gap = Math.abs(100 - x)
      let seed = 7
      for (let i = 0; i < 400; i++) {
        seed = (seed * 16807) % 2147483647
        const dt = 0.004 + (seed / 2147483647) * 0.09
        ;[x, v] = smoothDamp(x, 100, v, 0.18, dt)
        if (start < 100) expect(x).toBeLessThanOrEqual(100)
        else expect(x).toBeGreaterThanOrEqual(100)
        expect(Math.abs(100 - x)).toBeLessThanOrEqual(gap + 1e-9)
        gap = Math.abs(100 - x)
      }
      expect(x).toBeCloseTo(100, 3)
    }
  })

  it('does nothing over no time', () => {
    expect(smoothDamp(3, 10, 2, 0.18, 0)).toEqual([3, 2])
  })
})

describe('the beam model', () => {
  it('starts at rest, at idle strength', () => {
    const m = createBeamModel(W, H, false, 0)
    expect(m.state.x).toBeCloseTo(W * REST.x)
    expect(m.state.y).toBeCloseTo(H * REST.y)
    expect(m.state.strength).toBe(IDLE_STRENGTH)
  })

  it('follows a pointer with a lag, rises to full strength, and settles on it', () => {
    const m = createBeamModel(W, H, false, 0)
    m.point(200, 700, 0, false)
    m.step(1 / 60)
    expect(m.state.x).toBeGreaterThan(200)
    expect(m.state.x).toBeLessThan(W * REST.x)
    for (let t = 2; t <= 60; t++) m.step(t / 60)
    expect(m.state.x).toBeCloseTo(200, 0)
    expect(m.state.y).toBeCloseTo(700, 0)
    expect(m.state.strength).toBeGreaterThan(0.99 * ACTIVE_STRENGTH)
  })

  it('drifts on its own once nobody touches, from where the light was, and dims but stays on', () => {
    const m = createBeamModel(W, H, false, 0)
    m.point(300, 600, 0, false)
    let t = 0
    for (; t < IDLE_AFTER; t += 1 / 60) m.step(t)
    const before = { x: m.state.x, y: m.state.y }
    m.step(t + 1 / 60)
    expect(Math.hypot(m.state.x - before.x, m.state.y - before.y)).toBeLessThan(2)
    const seen = new Set<number>()
    let lowest = 1
    for (; t < IDLE_AFTER + 30; t += 1 / 60) {
      m.step(t)
      seen.add(Math.round(m.state.x / 20))
      lowest = Math.min(lowest, m.state.strength)
    }
    expect(m.idle).toBe(true)
    expect(seen.size).toBeGreaterThan(10)
    expect(m.state.strength).toBeCloseTo(IDLE_STRENGTH, 2)
    expect(lowest).toBeGreaterThan(IDLE_STRENGTH - 0.01)
  })

  it('drifts across the road around the resting point, starting exactly on it', () => {
    expect(driftPoint(0, W, H)).toEqual({ x: W * REST.x, y: H * REST.y })
    for (let t = 0; t < 60; t += 0.5) {
      const p = driftPoint(t, W, H)
      expect(p.x).toBeGreaterThan(0)
      expect(p.x).toBeLessThan(W)
      expect(p.y).toBeGreaterThan(H * 0.4)
      expect(p.y).toBeLessThan(H * 0.7)
    }
  })

  it('holds still under reduced motion: moves are ignored, a tap jumps there at once', () => {
    const m = createBeamModel(W, H, true, 0)
    expect(m.state.strength).toBe(STILL_STRENGTH)
    m.point(100, 100, 0.1, false)
    expect(m.step(0.2)).toBe(false)
    expect(m.state.x).toBeCloseTo(W * REST.x)
    expect(m.state.y).toBeCloseTo(H * REST.y)
    m.point(400, 500, 0.3, true)
    expect(m.state.x).toBe(400)
    expect(m.state.y).toBe(500)
    for (let t = 0.3; t < 10; t += 1 / 60) expect(m.step(t)).toBe(false)
    expect(m.state.x).toBe(400)
    expect(m.state.y).toBe(500)
    expect(m.state.strength).toBe(STILL_STRENGTH)
  })

  it('keeps the resting point on screen when the viewport changes', () => {
    const m = createBeamModel(W, H, false, 0)
    m.resize(390, 844)
    expect(m.state.x).toBeCloseTo(390 * REST.x)
    expect(m.state.y).toBeCloseTo(844 * REST.y)
  })
})

describe('the light contract on the page', () => {
  it('writes px for the position and a 0..1 strength', () => {
    const style = document.createElement('div').style
    writeBeamVars(style, { x: 540.26, y: 300, strength: 0.6234 })
    expect(style.getPropertyValue('--beam-x')).toBe('540.3px')
    expect(style.getPropertyValue('--beam-y')).toBe('300px')
    expect(style.getPropertyValue('--beam-s')).toBe('0.623')
    writeBeamVars(style, { x: 0, y: 0, strength: 1.7 })
    expect(style.getPropertyValue('--beam-s')).toBe('1')
    writeBeamVars(style, { x: 0, y: 0, strength: -0.2 })
    expect(style.getPropertyValue('--beam-s')).toBe('0')
    writeBeamVars(style, { x: Number.NaN, y: 0, strength: Number.NaN })
    expect(style.getPropertyValue('--beam-x')).toBe('0px')
    expect(style.getPropertyValue('--beam-s')).toBe('0')
  })

  it('starts once however often it is started, writes on <html> at once, and stops with the last caller', () => {
    const root = document.documentElement.style
    const stopA = startBeam()
    const stopB = startBeam()
    expect(root.getPropertyValue('--beam-x')).toMatch(/^\d+(\.\d)?px$/)
    expect(root.getPropertyValue('--beam-y')).toMatch(/^\d+(\.\d)?px$/)
    const s = Number(root.getPropertyValue('--beam-s'))
    expect(s).toBeGreaterThan(0)
    expect(s).toBeLessThanOrEqual(1)
    expect(getBeam().x).toBeCloseTo(window.innerWidth * REST.x, 0)
    stopA()
    stopA()
    stopB()
    root.removeProperty('--beam-x')
    root.removeProperty('--beam-y')
    root.removeProperty('--beam-s')
  })

  it('under reduced motion jumps to a click without animating, and tells subscribers', () => {
    const real = window.matchMedia
    window.matchMedia = ((query: string) => ({
      matches: query.includes('reduce'),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia
    const heard: number[] = []
    const off = subscribeBeam((b) => heard.push(b.x))
    const stop = startBeam()
    try {
      expect(getBeam().strength).toBe(STILL_STRENGTH)
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: 10, clientY: 10 }))
      expect(getBeam().x).toBeCloseTo(window.innerWidth * REST.x, 0)
      window.dispatchEvent(new MouseEvent('pointerdown', { clientX: 120, clientY: 340 }))
      expect(getBeam().x).toBe(120)
      expect(getBeam().y).toBe(340)
      expect(document.documentElement.style.getPropertyValue('--beam-x')).toBe('120px')
      expect(heard).toContain(120)
    } finally {
      stop()
      off()
      window.matchMedia = real
    }
  })
})
