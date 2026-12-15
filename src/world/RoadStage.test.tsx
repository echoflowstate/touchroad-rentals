import { render, cleanup } from '@testing-library/react'
import { RoadStage } from './RoadStage'

const mountStage = vi.fn((host: HTMLElement) => {
  host.appendChild(document.createElement('canvas'))
  return () => host.querySelector('canvas')?.remove()
})
vi.mock('./scene/stage', () => ({ mountStage }))

function stubReducedMotion(on: boolean) {
  const real = window.matchMedia
  window.matchMedia = ((query: string) => ({
    matches: on && query.includes('reduce'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
  return () => {
    window.matchMedia = real
  }
}

const g = globalThis as { WebGL2RenderingContext?: unknown }

describe('RoadStage', () => {
  afterEach(() => {
    cleanup()
    mountStage.mockClear()
    delete g.WebGL2RenderingContext
    vi.useRealTimers()
  })

  it('paints the poster first: sized, high priority, never in the way', () => {
    const { container } = render(<RoadStage className="h-96" />)
    const stage = container.firstElementChild as HTMLElement
    expect(stage).toHaveAttribute('aria-hidden', 'true')
    expect(stage.className).toContain('pointer-events-none')
    expect(stage.className).toContain('h-96')
    const img = stage.querySelector('img') as HTMLImageElement
    expect(img).toHaveAttribute('width', '1600')
    expect(img).toHaveAttribute('height', '1000')
    expect(img).toHaveAttribute('fetchpriority', 'high')
    expect(img).toHaveAttribute('decoding', 'async')
    expect(img).toHaveAttribute('alt', '')
    expect(img.className).toContain('object-cover')
    const types = [...stage.querySelectorAll('source')].map((s) => s.getAttribute('type'))
    expect(types).toEqual(['image/avif', 'image/webp', 'image/avif', 'image/webp', 'image/avif', 'image/webp'])
    // Phones first (framed for the ROAD band), then tablets held upright, then wide screens.
    const media = [...stage.querySelectorAll('source')].map((s) => s.getAttribute('media'))
    expect(media.slice(0, 2)).toEqual(['(max-width: 767.98px) and (max-aspect-ratio: 4/5)', '(max-width: 767.98px) and (max-aspect-ratio: 4/5)'])
    expect(media.slice(2, 4)).toEqual(['(max-aspect-ratio: 4/5)', '(max-aspect-ratio: 4/5)'])
  })

  it('without a band (md and up) hands the scene no horizon and leaves the poster centred', () => {
    const { container } = render(<RoadStage band={null} />)
    const stage = container.firstElementChild as HTMLElement
    expect(stage.dataset.horizon).toBeUndefined()
    expect((stage.querySelector('img') as HTMLImageElement).style.objectPosition).toBe('')
  })

  it('measures the ROAD band: the horizon a quarter of the way down it, the poster and the light placed there', async () => {
    vi.useFakeTimers()
    g.WebGL2RenderingContext = class {}
    const band = document.createElement('div')
    document.body.appendChild(band)
    Object.defineProperty(band, 'offsetHeight', { value: 150 })
    band.getBoundingClientRect = () => new DOMRect(0, 220, 390, 150)
    const rect = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        return this.hasAttribute('data-road-stage') ? new DOMRect(0, 88, 390, 620) : new DOMRect(0, 0, 0, 0)
      })
    const told = vi.fn()
    try {
      const { container } = render(<RoadStage band={band} onBand={told} />)
      const stage = container.firstElementChild as HTMLElement
      // (220 - 88 + 150 / 4) / 620
      expect(stage.dataset.horizon).toBe('0.2734')
      expect(told).toHaveBeenLastCalledWith({ top: 132, bottom: 282, height: 150, horizon: 169.5 })
      // jsdom has no media queries: the wide poster (horizon 0.4 of 1000 px at cover scale 0.62).
      const img = stage.querySelector('img') as HTMLImageElement
      expect(img.dataset.horizon).toBe('0.4')
      expect(img.style.objectPosition).toBe('50% 0.0px')
      // The light rests in the band: 56% across, 70% down.
      expect(document.documentElement.style.getPropertyValue('--beam-x')).toBe('218.4px')
      expect(document.documentElement.style.getPropertyValue('--beam-y')).toBe('325px')
      await vi.advanceTimersByTimeAsync(300)
      await vi.waitFor(() => expect(mountStage).toHaveBeenCalledTimes(1))
      const opts = (mountStage.mock.calls[0] as unknown[])[1] as { aim: { horizon: number } }
      expect(opts.aim.horizon).toBeCloseTo(169.5 / 620, 6)
    } finally {
      rect.mockRestore()
      band.remove()
    }
  })

  it('starts the light contract on <html>', () => {
    render(<RoadStage />)
    expect(document.documentElement.style.getPropertyValue('--beam-x')).toMatch(/px$/)
    expect(Number(document.documentElement.style.getPropertyValue('--beam-s'))).toBeGreaterThan(0)
  })

  it('loads the scene after first paint when WebGL exists, and unmounts it with the stage', async () => {
    vi.useFakeTimers()
    g.WebGL2RenderingContext = class {}
    const { container, unmount } = render(<RoadStage />)
    expect(mountStage).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(300)
    await vi.waitFor(() => expect(mountStage).toHaveBeenCalledTimes(1))
    expect(mountStage.mock.calls[0][0]).toBe(container.firstElementChild)
    expect(container.querySelector('canvas')).not.toBeNull()
    unmount()
    expect(container.querySelector('canvas')).toBeNull()
  })

  it('keeps the poster alone under reduced motion', async () => {
    vi.useFakeTimers()
    g.WebGL2RenderingContext = class {}
    const restore = stubReducedMotion(true)
    try {
      render(<RoadStage />)
      await vi.advanceTimersByTimeAsync(2000)
      expect(mountStage).not.toHaveBeenCalled()
    } finally {
      restore()
    }
  })

  it('keeps the poster alone without WebGL', async () => {
    vi.useFakeTimers()
    render(<RoadStage />)
    await vi.advanceTimersByTimeAsync(2000)
    expect(mountStage).not.toHaveBeenCalled()
  })
})
