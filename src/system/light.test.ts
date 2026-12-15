import { litCount, reach, registerLit, strengthAt } from './light'

const beamState = vi.hoisted(() => ({ x: 0, y: 0, strength: 0 }))
const beamListeners = vi.hoisted(() => new Set<() => void>())

vi.mock('../world/beam', () => ({
  getBeam: () => beamState,
  subscribeBeam: (fn: () => void) => {
    beamListeners.add(fn)
    return () => {
      beamListeners.delete(fn)
    }
  },
}))

function moveBeam(x: number, y: number, strength: number) {
  Object.assign(beamState, { x, y, strength })
  beamListeners.forEach((fn) => fn())
}

function placed(rect: { left: number; top: number; width: number; height: number }) {
  const el = document.createElement('div')
  el.getBoundingClientRect = () =>
    ({
      ...rect,
      x: rect.left,
      y: rect.top,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
      toJSON: () => ({}),
    }) as DOMRect
  document.body.append(el)
  return el
}

describe('strengthAt', () => {
  const rect = { left: 100, top: 100, right: 300, bottom: 200 }
  const beam = { x: 200, y: 150, strength: 0.8 }

  it('gives the full beam strength over the element', () => {
    expect(strengthAt(beam, rect, 400)).toBe(0.8)
  })

  it('fades with distance and is 0 at the edge of the range', () => {
    const near = strengthAt({ ...beam, x: 350 }, rect, 400)
    const far = strengthAt({ ...beam, x: 600 }, rect, 400)
    expect(near).toBeLessThan(0.8)
    expect(far).toBeLessThan(near)
    expect(far).toBeGreaterThan(0)
    expect(strengthAt({ ...beam, x: 700 }, rect, 400)).toBe(0)
  })

  it('is 0 when the beam is off', () => {
    expect(strengthAt({ ...beam, strength: 0 }, rect, 400)).toBe(0)
  })
})

describe('reach', () => {
  it('scales with the viewport and stays inside its bounds', () => {
    expect(reach(390, 844)).toBe(Math.max(240, 0.4 * Math.hypot(390, 844)))
    expect(reach(100, 100)).toBe(240)
    expect(reach(5000, 3000)).toBe(680)
  })
})

describe('registerLit', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0)
      return 0
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
    moveBeam(0, 0, 0)
  })

  it('adds and removes elements, and lets go of the beam when none are left', () => {
    const a = placed({ left: 0, top: 0, width: 10, height: 10 })
    const b = placed({ left: 0, top: 0, width: 10, height: 10 })
    const offA = registerLit(a)
    const offB = registerLit(b)
    expect(litCount()).toBe(2)
    expect(beamListeners.size).toBe(1)
    offA()
    expect(litCount()).toBe(1)
    offB()
    expect(litCount()).toBe(0)
    expect(beamListeners.size).toBe(0)
  })

  it('writes the beam position and strength on the element as the beam moves', () => {
    const el = placed({ left: 100, top: 50, width: 200, height: 100 })
    const off = registerLit(el)
    moveBeam(150, 80, 1)
    expect(el.style.getPropertyValue('--lx')).toBe('50px')
    expect(el.style.getPropertyValue('--ly')).toBe('30px')
    expect(el.style.getPropertyValue('--ls')).toBe('1')

    moveBeam(150, 80, 0.5)
    expect(el.style.getPropertyValue('--ls')).toBe('0.5')

    moveBeam(5000, 5000, 1)
    expect(el.style.getPropertyValue('--ls')).toBe('0')
    off()
  })
})
