import { render, screen } from '@testing-library/react'
import { money } from '../shared/format'
import { glyphs, Odometer } from './Odometer'

/** Make (prefers-reduced-motion: reduce) answer `on` for this test. */
function reducedMotion(on: boolean) {
  const original = window.matchMedia
  window.matchMedia = ((query: string) => {
    const base = original(query)
    return {
      ...base,
      media: query,
      matches: query.includes('prefers-reduced-motion') ? on : base.matches,
      addEventListener: () => {},
      removeEventListener: () => {},
    }
  }) as typeof window.matchMedia
  return () => {
    window.matchMedia = original
  }
}

describe('Odometer', () => {
  it('gives assistive tech the final value as text, and hides the rolling strips', () => {
    const { container } = render(<Odometer cents={16200} />)
    expect(screen.getByText(money(16200))).toHaveClass('sr-only')
    const face = container.querySelector('.odo-face')
    expect(face).toHaveAttribute('aria-hidden', 'true')
    expect(face?.querySelectorAll('.odo-strip').length).toBe(3)
  })

  it('prefixes the label for assistive tech when one is given', () => {
    render(<Odometer cents={16200} label="Total" />)
    expect(screen.getByLabelText(`Total ${money(16200)}`)).toBeInTheDocument()
    expect(screen.getByText('Total')).toHaveClass('sr-only')
  })

  it('reads the new value at once when the amount changes, not the digits on the way', () => {
    const { rerender } = render(<Odometer cents={16200} label="Total" />)
    rerender(<Odometer cents={98870} label="Total" />)
    expect(screen.getByText(money(98870))).toBeInTheDocument()
    expect(screen.queryByText(money(16200))).toBeNull()
    expect(screen.getByLabelText(`Total ${money(98870)}`)).toBeInTheDocument()
  })

  it('sets each digit strip to its digit', () => {
    const { container } = render(<Odometer cents={40500} />)
    const strips = Array.from(container.querySelectorAll<HTMLElement>('.odo-strip'))
    expect(strips.map((s) => s.style.transform)).toEqual(['translateY(-40%)', 'translateY(0%)', 'translateY(-50%)'])
  })

  it('rolls when motion is allowed', () => {
    const restore = reducedMotion(false)
    const { container } = render(<Odometer cents={5400} />)
    expect(container.querySelector('.odo')).not.toHaveClass('odo-still')
    restore()
  })

  it('does not animate under reduced motion', () => {
    const restore = reducedMotion(true)
    const { container, rerender } = render(<Odometer cents={5400} />)
    expect(container.querySelector('.odo')).toHaveClass('odo-still')
    rerender(<Odometer cents={105400} />)
    expect(container.querySelector('.odo')).toHaveClass('odo-still')
    expect(container.querySelector('.odo-new')).toBeNull()
    restore()
  })

  it('stays still when animate is off', () => {
    const { container } = render(<Odometer cents={5400} animate={false} />)
    expect(container.querySelector('.odo')).toHaveClass('odo-still')
  })

  it('lets a new comma settle in when the amount grows past a thousand', () => {
    const restore = reducedMotion(false)
    const { container, rerender } = render(<Odometer cents={99900} />)
    expect(container.querySelector('.odo-new')).toBeNull()
    rerender(<Odometer cents={100000} />)
    expect(Array.from(container.querySelectorAll('.odo-new')).map((el) => el.textContent)).toEqual([','])
    restore()
  })

  it('keys digits by place from the right, so units keep their cell', () => {
    const a = glyphs('$99')
    const b = glyphs('$1,099')
    expect(a.whole.slice(-2).map((g) => g.key)).toEqual(b.whole.slice(-2).map((g) => g.key))
    expect(glyphs('$48.60').cents.map((g) => g.ch).join('')).toBe('.60')
    expect(glyphs('$48').cents).toEqual([])
  })
})
