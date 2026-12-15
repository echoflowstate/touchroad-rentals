import '@testing-library/jest-dom/vitest'

// jsdom has no matchMedia. Width queries answer against window.innerWidth;
// everything else (reduced motion, hover) answers false unless a test stubs it.
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = ((query: string) => {
    const evaluate = () => {
      const min = /\(min-width:\s*(\d+)px\)/.exec(query)
      if (min) return window.innerWidth >= Number(min[1])
      const max = /\(max-width:\s*(\d+)px\)/.exec(query)
      if (max) return window.innerWidth <= Number(max[1])
      return false
    }
    return {
      get matches() {
        return evaluate()
      },
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }
  }) as unknown as typeof window.matchMedia
}

if (typeof window !== 'undefined') {
  window.scrollTo = (() => {}) as typeof window.scrollTo
}
