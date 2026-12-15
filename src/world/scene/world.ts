/**
 * The world: a coast road at dusk seen from low over its surface. One ground
 * mesh (road, paint, reflectors and sand are all one procedural surface), the
 * sky behind it, the reflector flares on top, and the dusk prefiltered into an
 * environment so the asphalt and paint carry the sky in their sheen.
 * No objects: road, paint, reflectors, sand, sky, light. Owner: WORLD.
 */
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Mesh,
  PMREMGenerator,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  AdditiveBlending,
  type IUniform,
  type WebGLCubeRenderTarget,
  type WebGLRenderer,
} from 'three'
import {
  ENV_FRAG,
  ENV_VERT,
  GLINT_FRAG,
  GLINT_VERT,
  GROUND_FRAG,
  GROUND_VERT,
  SKY_FRAG,
  SKY_VERT,
} from './shaders'

/** Camera height over the road, metres: low, a little under a driver's eye. */
export const EYE = 1.15
/** The lamp sits just above the eye, so paint and reflectors return its light to the viewer. */
const LAMP_RISE = 0.22
/** The viewer drives in the right lane. */
const EYE_X = 1.75
/** The road bends gently left far ahead (centre at bend * d^2). */
const BEND = -2.6e-4
/** Reflectors: one every dash cycle, in the middle of the gap. */
const CYCLE = 12
const RPM_PHASE = 7.1
const RPM_COUNT = 26
const RPM_LANES: Array<[number, number]> = [
  [3.4, 0],
  [-3.4, 0],
  [0, 1],
]
/** The light direction of the last glow: ahead and a little left (the sun went down over the gulf). */
const GLOW = new Vector3(-0.1, 0, -1).normalize()
/** Where the beam may land: never at the viewer's feet, never past the far road. */
const NEAR_D = 3.2
const FAR_D = 58
/** Half-angle spreads of the lamp (tangent), across and up. */
const SPREAD = new Vector2(Math.tan((10 * Math.PI) / 180), Math.tan((2.8 * Math.PI) / 180))
/** Irradiance at the centre of the pool at full strength. */
const POOL = 7.5
/** Aims nearer than this keep the full spill; further aims keep the spill this distance would give. */
const SPILL_D = 11
/** Nothing is lit brighter than this many times the pool: the light rolls off instead of clipping. */
const CAP = 1.2

export interface Framing {
  vFov: number
  /** Fraction of the height, from the top, where the horizon sits. */
  horizon: number
  /** Fraction of the width, from the left, of the vanishing point. */
  vanish: number
}

/** Phones: the road is seen through a band between the words and the trip sign (the windshield). */
const BAND_HFOV = 70
const BAND_VANISH = 0.5
/** Phones: the last glow breathes, slowly and a little (period s, depth). Wide screens keep it still. */
const BREATH_S = 11
const BREATH = 0.07

/**
 * Framing by aspect. Wide screens: the road breathes on the right (the
 * headline sits left). Tall screens: the road runs up the middle.
 * With `horizon` (phones: a quarter of the way down the ROAD band, as a
 * fraction of the canvas height) the view widens so the near lane fills the
 * band, and the horizon sits where it is asked to.
 */
export function framingFor(aspect: number, horizon: number | null = null): Framing {
  if (horizon !== null) {
    const hFov = BAND_HFOV * (Math.PI / 180)
    return {
      vFov: (2 * Math.atan(Math.tan(hFov / 2) / aspect) * 180) / Math.PI,
      horizon: Math.min(0.9, Math.max(0.1, horizon)),
      vanish: BAND_VANISH,
    }
  }
  const t = smooth(0.6, 1.6, aspect)
  const hFov = (46 + 18 * t) * (Math.PI / 180)
  return {
    vFov: (2 * Math.atan(Math.tan(hFov / 2) / aspect) * 180) / Math.PI,
    horizon: 0.37 + 0.03 * t,
    vanish: 0.53 + 0.13 * t,
  }
}

function smooth(a: number, b: number, x: number): number {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}

export interface Frame {
  /** The beam in viewport px and its strength 0..1. */
  beamX: number
  beamY: number
  strength: number
  /** The canvas box in viewport px. */
  left: number
  top: number
  width: number
  height: number
  /** Road travelled, metres. */
  offset: number
  /** Seconds, for the slow life of the sky (phones). */
  time?: number
}

export interface World {
  setSize(width: number, height: number, pixelRatio: number): void
  /** Phones: the horizon as a fraction of the canvas height (null: frame by aspect). */
  setHorizon(horizon: number | null): void
  /** The framing in use. */
  framing(): Framing
  setDetail(detail: number): void
  update(frame: Frame): void
  render(renderer: WebGLRenderer): void
  /** Compile every shader ahead of the first frame (in parallel where the browser can). */
  compile(renderer: WebGLRenderer): Promise<void>
  /** (Re)build the prefiltered sky; needed again after a lost context is restored. */
  buildEnv(renderer: WebGLRenderer): void
  dispose(): void
}

type Uniforms = Record<string, IUniform>

export function createWorld(): World {
  const camera = new PerspectiveCamera(50, 1, 0.1, 4200)
  camera.position.set(EYE_X, EYE, 0)

  const shared: Uniforms = {
    uOffset: { value: 0 },
    uBend: { value: BEND },
    uLightPos: { value: new Vector3(EYE_X, EYE + LAMP_RISE, 0) },
    uBeamDir: { value: new Vector3(0, -0.1, -1).normalize() },
    uBeamRight: { value: new Vector3(1, 0, 0) },
    uBeamUp: { value: new Vector3(0, 1, 0) },
    uBeamSpread: { value: SPREAD.clone() },
    uBeamI: { value: 0 },
    uSpill: { value: 1 },
    uBeamCap: { value: POOL },
    uBeamColor: { value: new Vector3(1.0, 0.92, 0.8) },
    uGlowDir: { value: GLOW.clone() },
    uGlow: { value: 1 },
    uCam: { value: camera.position },
    uRes: { value: new Vector2(1, 1) },
    uCycle: { value: CYCLE },
    uPhase: { value: RPM_PHASE },
  }

  const groundMat = new ShaderMaterial({
    uniforms: {
      ...shared,
      uEnv: { value: null },
      uEnvMaxLod: { value: 0 },
      uDetail: { value: 2 },
    },
    vertexShader: GROUND_VERT,
    fragmentShader: GROUND_FRAG,
  })
  const ground = new Mesh(groundGeometry(), groundMat)
  ground.frustumCulled = false
  ground.renderOrder = 0

  const skyMat = new ShaderMaterial({
    uniforms: shared,
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    depthWrite: false,
  })
  const skyGeo = new BufferGeometry()
  skyGeo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  const sky = new Mesh(skyGeo, skyMat)
  sky.frustumCulled = false
  sky.renderOrder = 1

  const glintMat = new ShaderMaterial({
    uniforms: {
      ...shared,
      uPR: { value: 1 },
    },
    vertexShader: GLINT_VERT,
    fragmentShader: GLINT_FRAG,
    blending: AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  })
  const glints = new Points(glintGeometry(), glintMat)
  glints.frustumCulled = false
  glints.renderOrder = 2

  const scene = new Scene()
  scene.add(ground, sky, glints)

  let env: WebGLCubeRenderTarget | null = null
  const ray = new Vector3()
  const target = new Vector3()
  const dir = new Vector3()
  const right = new Vector3()
  const up = new Vector3(0, 1, 0)
  let aspect = 1
  let horizonAt: number | null = null
  let framed: Framing = framingFor(aspect)

  const frameCamera = () => {
    const f = framingFor(aspect, horizonAt)
    framed = f
    camera.fov = f.vFov
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    // Lens shift, not tilt: the camera stays level and the horizon stays straight.
    camera.projectionMatrix.elements[8] = -(2 * f.vanish - 1)
    camera.projectionMatrix.elements[9] = -(1 - 2 * f.horizon)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    camera.updateMatrixWorld()
  }

  return {
    setSize(width, height, pixelRatio) {
      aspect = Math.max(0.2, width / Math.max(1, height))
      frameCamera()
      ;(shared.uRes.value as Vector2).set(width * pixelRatio, height * pixelRatio)
      glintMat.uniforms.uPR.value = pixelRatio
    },
    setHorizon(horizon) {
      if (horizon === horizonAt) return
      horizonAt = horizon
      frameCamera()
    },
    framing() {
      return framed
    },
    setDetail(detail) {
      groundMat.uniforms.uDetail.value = detail
    },
    update(f) {
      shared.uOffset.value = f.offset
      shared.uGlow.value = horizonAt === null ? 1 : 1 + BREATH * Math.sin((2 * Math.PI * (f.time ?? 0)) / BREATH_S)
      // Where the beam meets the road: a ray from the eye through the pointer.
      const nx = ((f.beamX - f.left) / Math.max(1, f.width)) * 2 - 1
      const ny = 1 - ((f.beamY - f.top) / Math.max(1, f.height)) * 2
      ray.set(nx, ny, 0.5).unproject(camera).sub(camera.position)
      const flat = Math.max(1e-4, Math.hypot(ray.x, ray.z))
      const depress = Math.max(-ray.y / flat, EYE / FAR_D)
      const reach = Math.min(FAR_D, Math.max(NEAR_D, EYE / depress))
      target.set(camera.position.x + (ray.x / flat) * reach, 0, camera.position.z + (ray.z / flat) * reach)
      const d = -target.z
      const centre = BEND * d * d
      target.x = Math.min(centre + 7.5, Math.max(centre - 7.5, target.x))

      const lamp = shared.uLightPos.value as Vector3
      dir.subVectors(target, lamp)
      const r = dir.length()
      dir.divideScalar(r)
      right.crossVectors(dir, up).normalize()
      ;(shared.uBeamDir.value as Vector3).copy(dir)
      ;(shared.uBeamRight.value as Vector3).copy(right)
      ;(shared.uBeamUp.value as Vector3).crossVectors(right, dir)
      // Aim-normalised: the pool is about as bright wherever it lands, a little hotter near.
      const cosAtTarget = lamp.y / r
      const strength = Math.min(1, Math.max(0, f.strength))
      shared.uBeamI.value = (POOL * strength * Math.pow(12 / r, 0.35) * r * r) / cosAtTarget
      // The spill does not grow with the aim: far aims keep a dark, believable foreground.
      shared.uSpill.value = Math.min(1, Math.pow(SPILL_D / r, 1.7))
      shared.uBeamCap.value = POOL * CAP * Math.max(0.05, strength)
    },
    render(renderer) {
      renderer.render(scene, camera)
    },
    async compile(renderer) {
      // Without the parallel extension three only warns and compiles in one go anyway.
      if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, camera)
      else renderer.compile(scene, camera)
    },
    buildEnv(renderer) {
      env?.dispose()
      const envScene = new Scene()
      const envGeo = new SphereGeometry(50, 48, 24)
      const envMat = new ShaderMaterial({
        uniforms: shared,
        vertexShader: ENV_VERT,
        fragmentShader: ENV_FRAG,
        side: BackSide,
        depthWrite: false,
      })
      envScene.add(new Mesh(envGeo, envMat))
      const pmrem = new PMREMGenerator(renderer)
      env = pmrem.fromScene(envScene, 0, 0.1, 100, { size: 256 })
      pmrem.dispose()
      envGeo.dispose()
      envMat.dispose()
      groundMat.uniforms.uEnv.value = env.texture
      groundMat.uniforms.uEnvMaxLod.value = Math.max(0, env.texture.mipmaps.length - 1)
    },
    dispose() {
      env?.dispose()
      env = null
      ground.geometry.dispose()
      groundMat.dispose()
      skyGeo.dispose()
      skyMat.dispose()
      glints.geometry.dispose()
      glintMat.dispose()
    },
  }
}

/** Spacing that starts fine near the road and grows geometrically out to `limit`. */
function spread(fine: number, until: number, grow: number, limit: number): number[] {
  const out: number[] = []
  let v = 0
  let step = fine
  while (v < limit) {
    out.push(v)
    if (v >= until) step *= grow
    v += step
  }
  out.push(limit)
  return out
}

/**
 * The ground: a grid that is dense where sand piles near the viewer and
 * sparse toward the horizon. Flat; the vertex shader lifts the sand.
 */
function groundGeometry(): BufferGeometry {
  const side = spread(0.18, 9, 1.09, 3000)
  const xs = [...side.slice(1).reverse().map((x) => -x), ...side].map((x) => x + EYE_X)
  const ds = spread(0.18, 12, 1.07, 3600).map((d) => d + 0.25)
  const cols = xs.length
  const rows = ds.length
  const pos = new Float32Array(cols * rows * 3)
  let k = 0
  for (const d of ds) {
    for (const x of xs) {
      pos[k++] = x
      pos[k++] = 0
      pos[k++] = -d
    }
  }
  const index = new Uint32Array((cols - 1) * (rows - 1) * 6)
  k = 0
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i
      const b = a + 1
      const c = a + cols
      const e = c + 1
      index[k++] = a
      index[k++] = b
      index[k++] = c
      index[k++] = b
      index[k++] = e
      index[k++] = c
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(pos, 3))
  geo.setIndex(new BufferAttribute(index, 1))
  return geo
}

function glintGeometry(): BufferGeometry {
  const n = RPM_COUNT * RPM_LANES.length
  const index = new Float32Array(n)
  const lane = new Float32Array(n)
  const blue = new Float32Array(n)
  const pos = new Float32Array(n * 3)
  let k = 0
  for (const [u, isBlue] of RPM_LANES) {
    for (let i = 0; i < RPM_COUNT; i++) {
      index[k] = i
      lane[k] = u
      blue[k] = isBlue
      k++
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(pos, 3))
  geo.setAttribute('aIndex', new BufferAttribute(index, 1))
  geo.setAttribute('aLane', new BufferAttribute(lane, 1))
  geo.setAttribute('aBlue', new BufferAttribute(blue, 1))
  return geo
}
