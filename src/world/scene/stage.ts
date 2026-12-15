/**
 * The stage: the one WebGL context of the site, the render loop, quality
 * stepping, pausing, and surviving a lost context. Lazy chunk (three.js lives
 * only here and below). Owner: WORLD.
 *
 * mountStage(host) puts the canvas in `host` and returns an unmount. There is
 * one renderer for the whole site: a second mount waits until the first
 * unmounts, then takes the canvas over. After the last unmount the context is
 * kept for a few seconds (so a remount reuses it), then freed.
 */
import { ACESFilmicToneMapping, WebGLRenderer } from 'three'
import { getBeam, IDLE_STRENGTH, REST } from '../beam'
import { basePixelRatio, createQualityStepper, type QualityStepper } from './quality'
import { createWorld, type World } from './world'

/**
 * Render scale per quality step, and the shader detail at that step (2 full, 1 no glints, 0 plain).
 * Detail goes first and resolution last: a softer surface reads as distance, a low-resolution
 * canvas reads as pixels.
 */
export const STEPS: ReadonlyArray<{ scale: number; detail: number }> = [
  { scale: 1, detail: 2 },
  { scale: 1, detail: 1 },
  { scale: 0.88, detail: 0 },
  { scale: 0.76, detail: 0 },
  { scale: 0.66, detail: 0 },
]

/** Metres of road per px of page scroll, and how softly the road comes to a stop. */
const ROAD_PER_PX = 0.032
const ROAD_EASE = 0.45
/** The drive: once the road is up it rolls toward the viewer at an easy pace (m/s), reached over CRUISE_RAMP s. */
const CRUISE = 2.6
const CRUISE_RAMP = 5
/**
 * Metres of drive before the road starts over, out of sight: the canvas dips to the
 * poster underneath (the same road at the start) and comes back from there, so the
 * surface noise never runs into float precision far down the road.
 */
const CRUISE_LIMIT = 450
const RESTART_MS = 340
const EXPOSURE = 1.0
const KEEP_MS = 4000

export interface StageStats {
  step: number
  /** Mean frame interval of the last judged window, ms. */
  average: number
  /** Mean main-thread time per frame (update and draw submission), ms. */
  cpu: number
  frames: number
}

/**
 * Where the stage aims, written by the page and read each frame (a field read,
 * no layout): on phones the horizon as a fraction of the host's height.
 */
export interface StageAim {
  horizon: number | null
}

export interface MountOptions {
  /** Phones: the horizon the page measured from its ROAD band. Null or absent: frame by aspect. */
  aim?: StageAim
  /** Called once the first frame is on screen (the canvas then fades in). */
  onFirstFrame?: () => void
  /** For the measurement page: frame statistics every judged window. */
  onStats?: (s: StageStats) => void
  /** Start at this quality step. */
  startStep?: number
  /** Measurement only: hold the starting step. */
  lockStep?: boolean
}

interface Core {
  renderer: WebGLRenderer
  canvas: HTMLCanvasElement
  world: World
  lost: boolean
  /** Shaders compiled (in parallel where the browser can), so the first frame never blocks a tap. */
  ready: Promise<void>
}

interface Lease {
  host: HTMLElement
  opts: MountOptions
  stop: (() => void) | null
}

let core: Core | null = null
let releaseTimer = 0
const queue: Lease[] = []

function makeRenderer(canvas: HTMLCanvasElement): WebGLRenderer {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    depth: true,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  })
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = EXPOSURE
  renderer.setClearColor(0x0b0b0c, 1)
  return renderer
}

function getCore(): Core {
  if (releaseTimer) {
    window.clearTimeout(releaseTimer)
    releaseTimer = 0
  }
  if (core) return core
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.setAttribute('role', 'presentation')
  Object.assign(canvas.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    display: 'block',
    pointerEvents: 'none',
    opacity: '0',
    transition: 'opacity 300ms cubic-bezier(0.2, 0.8, 0.2, 1)',
  })
  const renderer = makeRenderer(canvas)
  const world = createWorld()
  world.buildEnv(renderer)
  const ready = world.compile(renderer).catch(() => undefined)
  core = { renderer, canvas, world, lost: false, ready }
  return core
}

function freeCore() {
  if (!core) return
  core.world.dispose()
  core.renderer.dispose()
  core.renderer.forceContextLoss()
  core.canvas.remove()
  core = null
}

/** Give the canvas to the first waiting mount that can start; a mount that cannot is dropped. */
function handOver() {
  while (queue.length > 0 && !queue[0].stop) {
    const next = queue[0]
    try {
      next.stop = run(next)
    } catch {
      queue.shift()
    }
  }
}

/** Put the road in `host`. Returns the unmount. Throws if WebGL cannot start. */
export function mountStage(host: HTMLElement, opts: MountOptions = {}): () => void {
  const lease: Lease = { host, opts, stop: null }
  queue.push(lease)
  if (queue.length === 1) {
    try {
      lease.stop = run(lease)
    } catch (error) {
      queue.pop()
      throw error
    }
  }
  return () => {
    const at = queue.indexOf(lease)
    if (at === -1) return
    queue.splice(at, 1)
    if (lease.stop) {
      lease.stop()
      lease.stop = null
      handOver()
    }
    if (queue.length === 0 && core && !releaseTimer) {
      releaseTimer = window.setTimeout(() => {
        releaseTimer = 0
        if (queue.length === 0) freeCore()
      }, KEEP_MS)
    }
  }
}

function run(lease: Lease): () => void {
  const c = getCore()
  const { renderer, canvas, world } = c
  const { host, opts } = lease
  host.appendChild(canvas)
  canvas.style.opacity = '0'

  const coarse = !!window.matchMedia?.('(pointer: coarse)').matches
  const quality: QualityStepper = createQualityStepper({
    steps: STEPS.length,
    targetMs: coarse ? 1000 / 45 : 1000 / 60,
    start: opts.startStep ?? 0,
  })
  let step = -1
  let width = 0
  let height = 0
  let raf = 0
  let last = 0
  let frames = 0
  let shown = false
  let onScreen = true
  let offset = 0
  let offsetVel = 0
  let cpu = 0
  let compiled = false
  let drive = 0
  let driveTime = 0
  let restartAt = 0
  let aimed: number | null | undefined

  /** The horizon the scene frames, for the hero check (data-scene-horizon on the host). */
  const markFraming = () => {
    host.dataset.sceneHorizon = world.framing().horizon.toFixed(4)
  }
  const syncAim = () => {
    const h = opts.aim?.horizon ?? null
    if (h === aimed) return
    aimed = h
    world.setHorizon(h)
    markFraming()
  }

  const applySize = () => {
    const w = Math.max(1, host.clientWidth)
    const h = Math.max(1, host.clientHeight)
    const s = quality.step
    if (w === width && h === height && s === step) return
    width = w
    height = h
    step = s
    const pr = basePixelRatio(window.devicePixelRatio || 1, coarse, w, h) * STEPS[s].scale
    renderer.setPixelRatio(pr)
    renderer.setSize(w, h, false)
    world.setSize(w, h, pr)
    world.setDetail(STEPS[s].detail)
    markFraming()
  }

  const frame = (now: number) => {
    raf = 0
    if (!running()) return
    raf = requestAnimationFrame(frame)
    const began = performance.now()
    const dt = last ? now - last : 0
    last = now
    if (dt > 0 && !opts.lockStep) quality.push(dt, now)
    syncAim()
    applySize()

    const rect = canvas.getBoundingClientRect()
    const goal = Math.min(Math.max(0, window.scrollY), height * 1.5) * ROAD_PER_PX
    const ease = easeTo(offset, goal, offsetVel, ROAD_EASE, dt / 1000)
    offset = ease[0]
    offsetVel = ease[1]
    if (shown && !opts.lockStep) {
      driveTime += dt / 1000
      const k = Math.min(1, driveTime / CRUISE_RAMP)
      drive += CRUISE * k * k * (3 - 2 * k) * (dt / 1000)
      if (drive > CRUISE_LIMIT && !restartAt) {
        restartAt = now + RESTART_MS
        canvas.style.opacity = '0'
      } else if (restartAt && now >= restartAt) {
        restartAt = 0
        drive = 0
        canvas.style.opacity = '1'
      }
    }
    const b = getBeam()
    world.update({
      beamX: b.x,
      beamY: b.y,
      strength: b.strength || IDLE_STRENGTH,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      offset: offset + drive,
      time: now / 1000,
    })
    world.render(renderer)
    cpu += (performance.now() - began - cpu) * 0.05
    frames += 1
    if (!shown) {
      shown = true
      canvas.style.opacity = '1'
      opts.onFirstFrame?.()
    }
    if (opts.onStats && frames % 30 === 0) opts.onStats({ step: quality.step, average: quality.average, cpu, frames })
  }

  const running = () => compiled && onScreen && !document.hidden && !c.lost
  const wake = () => {
    if (!raf && running()) {
      last = 0
      raf = requestAnimationFrame(frame)
    }
  }
  const sleep = () => {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
  }

  const io = new IntersectionObserver(
    (entries) => {
      onScreen = entries.some((e) => e.isIntersecting)
      if (onScreen) wake()
      else sleep()
    },
    { rootMargin: '64px' },
  )
  io.observe(host)
  const ro = new ResizeObserver(() => {
    applySize()
    wake()
  })
  ro.observe(host)
  const onVisibility = () => (document.hidden ? sleep() : wake())
  document.addEventListener('visibilitychange', onVisibility)

  const onLost = (e: Event) => {
    e.preventDefault()
    c.lost = true
    sleep()
    canvas.style.opacity = '0'
  }
  const onRestored = () => {
    c.lost = false
    world.buildEnv(renderer)
    width = 0
    shown = false
    wake()
  }
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)

  let live = true
  syncAim()
  applySize()
  c.ready.then(() => {
    compiled = true
    if (live) wake()
  })

  return () => {
    live = false
    sleep()
    io.disconnect()
    ro.disconnect()
    document.removeEventListener('visibilitychange', onVisibility)
    canvas.removeEventListener('webglcontextlost', onLost)
    canvas.removeEventListener('webglcontextrestored', onRestored)
    canvas.style.opacity = '0'
    canvas.remove()
    delete host.dataset.sceneHorizon
  }
}

/** Critically damped ease of the road offset (seconds). */
function easeTo(current: number, goal: number, vel: number, smoothTime: number, dt: number): [number, number] {
  if (dt <= 0) return [current, vel]
  const omega = 2 / smoothTime
  const x = omega * dt
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
  const change = current - goal
  const temp = (vel + omega * change) * dt
  return [goal + (change + temp) * decay, (vel - omega * temp) * decay]
}

/**
 * Render one still of the scene into a fresh canvas. By default the beam sits
 * at its resting point at its idle strength, exactly where the live scene
 * starts (that is the poster). `beam` (fractions of the frame) places it
 * elsewhere for proof stills. `horizon` frames it as on a phone (the ROAD
 * band), as the phone poster is. Returns a PNG data URL.
 */
export function renderStill(
  width: number,
  height: number,
  supersample = 1,
  beam: { x: number; y: number; strength: number } = { x: REST.x, y: REST.y, strength: IDLE_STRENGTH },
  step = 0,
  horizon: number | null = null,
): string {
  const canvas = document.createElement('canvas')
  const renderer = makeRenderer(canvas)
  const world = createWorld()
  try {
    world.buildEnv(renderer)
    world.setHorizon(horizon)
    renderer.setPixelRatio(supersample)
    renderer.setSize(width, height, false)
    world.setSize(width, height, supersample)
    world.setDetail(STEPS[step].detail)
    world.update({
      beamX: width * beam.x,
      beamY: height * beam.y,
      strength: beam.strength,
      left: 0,
      top: 0,
      width,
      height,
      offset: 0,
    })
    world.render(renderer)
    return canvas.toDataURL('image/png')
  } finally {
    world.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
}
