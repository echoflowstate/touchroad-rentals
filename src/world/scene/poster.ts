/**
 * Dev-only entry (poster.html, never in the build): the same scene the site
 * shows, for scripts/poster.mjs and for frame measurement. Owner: WORLD.
 *
 *   ?still=1600x1000&ss=2   one still at rest, supersampled, as window.__still (PNG data URL)
 *   &beam=0.3,0.7,1         the still with the beam at x, y (fractions) and strength
 *   &step=N (with still)     the still with the shader detail of quality step N
 *   &horizon=0.27 (with still)  framed as on a phone: the horizon at that fraction, the wider view
 *   (no query)              the live stage with the real beam; stats on window.__stats
 *   &step=N                 start the live stage at quality step N
 *   &lock=1                 and hold it there (to measure one step)
 */
import { startBeam } from '../beam'
import { mountStage, renderStill, type StageStats } from './stage'

declare global {
  interface Window {
    __still?: string
    __stats?: StageStats & { firstFrame: boolean }
    __stopStage?: () => void
  }
}

const params = new URLSearchParams(window.location.search)
const still = params.get('still')
const host = document.getElementById('stage') as HTMLElement

if (still) {
  const [w, h] = still.split('x').map(Number)
  const beam = params.get('beam')?.split(',').map(Number)
  window.__still = renderStill(
    w,
    h,
    Number(params.get('ss') ?? 1),
    beam ? { x: beam[0], y: beam[1], strength: beam[2] } : undefined,
    Number(params.get('step') ?? 0),
    params.get('horizon') ? Number(params.get('horizon')) : null,
  )
} else {
  const stats: StageStats & { firstFrame: boolean } = { step: 0, average: 0, cpu: 0, frames: 0, firstFrame: false }
  window.__stats = stats
  startBeam()
  window.__stopStage = mountStage(host, {
    startStep: Number(params.get('step') ?? 0),
    lockStep: params.get('lock') === '1',
    onFirstFrame: () => {
      stats.firstFrame = true
    },
    onStats: (s) => Object.assign(stats, s),
  })
}
