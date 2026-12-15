/**
 * RoadStage: the hero's world. Owner: WORLD. SHOP places it behind the hero.
 * Paints the committed poster first; after first paint, when WebGL works and
 * motion is allowed, lazy-loads the three.js scene (its own chunk) and fades
 * the canvas in over the poster. One WebGL context for the whole site.
 */
export interface RoadStageProps {
  className?: string
}

export function RoadStage({ className = '' }: RoadStageProps) {
  return <div className={`absolute inset-0 bg-asphalt ${className}`} aria-hidden="true" />
}
