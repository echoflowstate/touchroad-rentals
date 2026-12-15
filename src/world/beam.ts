/**
 * The beam: the visitor's touch is the headlight. This module is the light
 * contract, and it runs without WebGL (it is small and in the main bundle).
 * Owner: WORLD.
 *
 * - Follows pointer and touch with a little lag; drifts slowly when nobody
 *   touches; on phones it works while the page scrolls (passive listeners).
 * - Writes on <html>:
 *     --beam-x   viewport x in px, e.g. '540px'
 *     --beam-y   viewport y in px
 *     --beam-s   strength 0..1 (0 when the beam is off)
 *   Signs, plates, silver type and focus rings read them (see src/system/light.ts).
 * - Reduced motion: the beam holds still at a resting point at a calm strength.
 * - The WebGL road (src/world/scene/*) reads getBeam() every frame.
 */

export interface BeamState {
  /** Viewport px. */
  x: number
  y: number
  /** 0..1. */
  strength: number
}

const beam: BeamState = { x: 0, y: 0, strength: 0 }
const listeners = new Set<(b: BeamState) => void>()

export function getBeam(): Readonly<BeamState> {
  return beam
}

export function subscribeBeam(fn: (b: BeamState) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Start tracking. Idempotent. Returns a stop function. */
export function startBeam(): () => void {
  return () => {}
}
