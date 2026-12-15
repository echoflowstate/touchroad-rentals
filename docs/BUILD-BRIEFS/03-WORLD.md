# WORLD brief

Read `00-COMMON.md` first. You own the world: one WebGL canvas showing a coast road at dusk, the
headlight beam that follows the visitor's touch, and the poster that paints first. This is the signature
moment of the site. It must look photoreal through material and light, never through modelled objects,
and it must be fast.

## You own

- `src/world/**`: `beam.ts` (the light contract; replace the stub, keep its exports), `RoadStage.tsx`
  (keep the export and props; SHOP places it in the hero), the lazy scene under `src/world/scene/`,
  the committed poster images under `src/world/poster/`, tests `src/world/*.test.ts`.
- `scripts/poster.mjs`: renders the poster from this same scene and writes it into `src/world/poster/`.
- Read: `src/system/motion.ts` (`prefersReducedMotion`), `tailwind.config.js` (colours).

## The scene (three 0.187, its own lazy chunk, at most 250 KB gzipped)

- The road: a strip of asphalt seen from low over its surface, running away from the viewer toward a low
  horizon. Photoreal through material and light, not geometry: aggregate with fine stone sparkle (tiny
  glints that catch the beam), worn and patched areas (darker patch rectangles with soft edges, tar
  seams), a painted solid edge line and centre dashes with glass-bead retroreflection (the paint's return
  is strongest when the light sits near the eye: weight the beam's contribution on paint by how close the
  light direction is to the view direction), low raised reflectors (small rectangles of retro response,
  white along the edge line and the logo's blue `#0506DC` down the centre) that flash when the beam
  crosses them, and sand drifts blown across the shoulder with fine ripples (procedural; the sand lifts
  slightly where it piles).
- The sky: a dusk sky made in code (gradient: deep blue overhead to the last orange light low at the
  horizon, `sunset` family), prefiltered with `PMREMGenerator` from a scene or `RoomEnvironment`-style
  generated environment so the asphalt and paint pick up the sky in their reflections. No downloaded HDRI,
  no textures downloaded at all: everything procedural in shaders (or small textures generated at runtime
  on a canvas).
- No objects: no cars, posts, rails, buildings, trees, skyline, sun disc, moon, birds. Road, paint,
  reflectors, sand, sky, light. That is all.
- The beam: a headlight pool on the road surface (soft-edged elliptical spot with a hot centre and a
  slightly warm white), projected from just above the camera toward where the pointer meets the road
  plane. It follows touch and pointer with a little lag (critically damped, ~150-250 ms), and when
  nobody touches for ~3 s it drifts slowly across the road on its own. On phones it follows the finger
  while the page scrolls (passive `touchstart`/`touchmove` listeners; never `preventDefault`).
- Scroll drives: the road streams under the viewer (texture/UV offset forward) through the hero as the
  page scrolls, and eases to a stop. No scroll-jacking: scroll is only read.
- Colour: keep it dark and rich. The paint is `#F4F4F0`-ish worn white, the asphalt `#0B0B0C`-ish with
  lift only where light hits. The orange is low and small. It must look like a real road at night in a
  car's lights, not a game.

## The light contract (`src/world/beam.ts`, small, in the main bundle, runs without WebGL)

- `startBeam()` (idempotent; returns stop): tracks pointer and touch on `window` (passive), applies the
  lag and the idle drift, and every animation frame writes on `<html>`: `--beam-x`, `--beam-y` (viewport
  px, with `px`) and `--beam-s` (0..1). Notifies `subscribeBeam` listeners. Stops its rAF loop when the
  page is hidden.
- Reduced motion: no lag animation and no drift; the beam rests at a calm point (e.g. 62% across, 38%
  down the viewport) at strength ~0.55 and only jumps to a tapped point without animation.
- `getBeam()` is what the scene reads every frame. Strength rises when someone is touching, eases down
  when idle; the beam is never fully off on the hero.
- SYSTEM's `src/system/light.ts` reads these to light signs; you do not touch signs.

## RoadStage (`src/world/RoadStage.tsx`)

- Renders the committed poster `<picture>` (AVIF + WebP, `width`/`height` set, `fetchpriority="high"`,
  `decoding="async"`, `object-fit: cover`) immediately: it is what paints first, and what reduced
  motion and no-WebGL get.
- After first paint (`requestIdleCallback` or a `setTimeout` after `load`), if WebGL works and reduced
  motion is off, `import('./scene/...')` and mount the canvas over the poster, fading in (300 ms) once
  the first frame is drawn. The poster stays underneath.
- Pause rendering when the stage is off screen (IntersectionObserver) and when the document is hidden.
- Cap the device pixel ratio (e.g. 1.5 on phones, 2 on desktop). Step quality down by measured frame
  time: keep a rolling average; if frames run long, lower the render scale (and drop expensive passes)
  in steps until it holds 60 fps on desktop and 45+ on a mid-range phone; step back up carefully.
- Survive a lost context: listen for `webglcontextlost` (preventDefault, stop, show the poster) and
  `webglcontextrestored` (rebuild and resume).
- One context for the whole site: a module-level singleton renderer; if RoadStage mounts twice, the
  second reuses or waits. Dispose on unmount without leaking.
- `aria-hidden="true"`, `pointer-events: none` on the canvas (the beam listens on window), so the stage
  never blocks taps or text selection above it.
- Start `startBeam()` from RoadStage (it is idempotent) so the light contract runs on every page where
  the stage is, and export a tiny `useBeam()` hook if SHOP wants it.

## The poster

`scripts/poster.mjs` (run with `node scripts/poster.mjs`): starts your dev server (or uses a URL arg),
opens a page that renders the scene with a fixed beam (e.g. a small dev-only HTML entry under
`src/world/scene/` that imports the scene, or a query flag handled inside the scene module), waits for a
few frames, grabs the canvas pixels, and writes with sharp: `src/world/poster/road-1600.avif`, `.webp`
and `road-800.avif`, `.webp` (16:10 or the hero aspect you choose; AVIF quality ~50; keep the 800 under
~40 KB). Headless Chromium supports WebGL via SwiftShader. Commit-ready outputs. The poster must look like
the live scene at rest.

## Tests and proof

- `src/world/*.test.ts`: the beam's damping and drift math as pure functions (lag converges, never
  overshoots; reduced motion holds still), the quality stepper (long frames step down, recovery steps up
  only after sustained headroom), the CSS variable writer (writes px and a 0..1 strength).
- Measure: run your dev server on port 5201, open the home page (SHOP's hero may not be ready: use your
  own scratch page under `src/world/scene/` for the measurement) at 1440x900 and at 390x844 with 4x CPU
  throttle (Chrome DevTools Protocol `Emulation.setCPUThrottlingRate`), record average frame time and the
  quality step it settles on. Screenshots of the beam at two positions into `/tmp/tr-world/` so the lead
  can reuse the approach for proof stills.
- Build check: `npx vite build --outDir /tmp/tr-world-dist` and report the gzipped size of the 3D chunk
  and confirm `three` is not in the main entry chunk.

## Done means

Poster committed, scene lazy and under budget, beam contract working without WebGL, tests green, tsc and
eslint clean for your files, audit clean (no "recovered" in comments: say "restored"). Report chunk size,
frame times (desktop and throttled phone), and the quality steps.
