import { framingFor } from './world'

const deg = (r: number) => (r * 180) / Math.PI
/** The horizontal field of view, degrees, from a framing's vertical one and the aspect. */
const hFov = (vFov: number, aspect: number) => deg(2 * Math.atan(Math.tan((vFov * Math.PI) / 360) * aspect))

describe('framingFor', () => {
  it('frames wide and tall screens by aspect, as it always has (md and up: no band)', () => {
    const tall = framingFor(768 / 1024)
    const k = (0.75 - 0.6) / 1
    expect(tall.horizon).toBeCloseTo(0.37 + 0.03 * k * k * (3 - 2 * k), 6)
    const wide = framingFor(1440 / 900)
    expect(wide.horizon).toBeCloseTo(0.4, 6)
    expect(wide.vanish).toBeCloseTo(0.66, 6)
    expect(hFov(wide.vFov, 1.6)).toBeCloseTo(64, 6)
    expect(framingFor(0.5625)).toEqual(framingFor(0.5625, null))
  })

  it('on phones puts the horizon where the ROAD band asks, with a wider view and the road up the middle', () => {
    const f = framingFor(390 / 620, 0.27)
    expect(f.horizon).toBe(0.27)
    expect(f.vanish).toBe(0.5)
    expect(hFov(f.vFov, 390 / 620)).toBeCloseTo(70, 6)
    expect(framingFor(0.6, 0.02).horizon).toBe(0.1)
  })
})
