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
    expect(types).toEqual(['image/avif', 'image/webp', 'image/avif', 'image/webp'])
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
