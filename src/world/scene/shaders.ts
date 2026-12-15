/**
 * GLSL for the road at dusk. Everything is procedural: no texture is ever
 * downloaded. Owner: WORLD.
 *
 * Space: y up, the viewer looks down -z. `d` is distance ahead (-z). The road
 * bends gently left far ahead: its centre sits at x = bend * d^2. Road space is
 * (u, s): u metres across from the centre line (right is +), s metres along
 * the road, moved by the scroll offset so the surface streams under the viewer.
 */

/** Shared by every shader: hashing, noise, road space, the sky and the beam. */
export const COMMON = /* glsl */ `
#define PI_ 3.14159265

uniform float uOffset;
uniform float uBend;
uniform vec3 uLightPos;
uniform vec3 uBeamDir;
uniform vec3 uBeamRight;
uniform vec3 uBeamUp;
uniform vec2 uBeamSpread;
uniform float uBeamI;
uniform float uSpill;
uniform float uBeamCap;
uniform vec3 uBeamColor;
uniform vec3 uGlowDir;
uniform float uGlow;

float hash12(vec2 p) {
  p = mod(p, 4096.0);
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  p = mod(p, 4096.0);
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

vec3 hash32(vec2 p) {
  p = mod(p, 4096.0);
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yzz) * p3.zyx);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 w = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float e = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, w.x), mix(c, e, w.x), w.y);
}

/** Three octaves, each faded to its mean once it is finer than the pixel (fp: footprint in units of p). */
float fbm3(vec2 p, float fp) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    float k = 1.0 - smoothstep(0.35, 0.9, fp);
    v += a * mix(0.5, vnoise(p), k);
    p = p * 2.03 + vec2(17.1, 31.7);
    fp *= 2.03;
    a *= 0.5;
  }
  return v / 0.875;
}

vec2 roadSpace(vec3 w) {
  float d = -w.z;
  float slope = 2.0 * uBend * d;
  return vec2((w.x - uBend * d * d) * inversesqrt(1.0 + slope * slope), d + uOffset);
}

/** The dusk sky, linear radiance. Deep blue overhead; the last orange light low and small. */
vec3 skyColor(vec3 dir) {
  float e = dir.y;
  float h = max(e, 0.0);
  vec3 zenith = vec3(0.0022, 0.0048, 0.0185);
  vec3 mid = vec3(0.0060, 0.0135, 0.0420);
  vec3 low = vec3(0.0200, 0.0330, 0.0700);
  vec3 col = mix(low, mid, smoothstep(0.0, 0.18, h));
  col = mix(col, zenith, smoothstep(0.14, 0.9, h));
  float fl = length(dir.xz);
  float facing = fl > 1e-4 ? max(dot(dir.xz / fl, uGlowDir.xz), 0.0) : 0.0;
  float wide = pow(facing, 3.0);
  float lobe = pow(facing, 14.0);
  float core = pow(facing, 60.0);
  // A pale warm wash above the glow, the orange band, and its hot foot.
  col += vec3(0.030, 0.022, 0.016) * exp(-h * 7.0) * wide;
  col += vec3(0.42, 0.115, 0.022) * exp(-h * 26.0) * (0.025 + 0.975 * lobe) * uGlow;
  col += vec3(0.95, 0.36, 0.085) * exp(-h * 80.0) * (0.1 * lobe + 0.9 * core) * uGlow;
  if (e < 0.0) {
    float g = smoothstep(0.0, -0.08, e);
    col = mix(col, vec3(0.008, 0.010, 0.015) + vec3(0.012, 0.005, 0.001) * lobe, g);
  }
  return col;
}

/** The sky seen at the horizon in this direction: the haze colour. */
vec3 hazeColor(vec3 dir) {
  return skyColor(normalize(vec3(dir.x, 0.0, dir.z) + vec3(0.0, 0.004, 0.0)));
}

/** The headlight: irradiance at P on a surface with normal N, the direction to the lamp and its distance. */
vec3 beamLight(vec3 P, vec3 N, out vec3 L, out float r) {
  vec3 toL = uLightPos - P;
  float r2 = max(dot(toL, toL), 1e-4);
  r = sqrt(r2);
  L = toL / r;
  float fwd = -dot(L, uBeamDir);
  if (fwd <= 0.0) return vec3(0.0);
  vec2 a = vec2(dot(L, uBeamRight), dot(L, uBeamUp)) / fwd;
  // Like a real low beam: a firm edge on the far side, a long soft spill toward the car.
  a /= vec2(uBeamSpread.x, uBeamSpread.y * (a.y > 0.0 ? 1.8 : 1.25));
  float q = dot(a, a);
  // The hot spot keeps its brightness wherever it is aimed. The wide spill is the
  // lamp's own (uSpill), so aiming far never floods the road at the viewer's feet.
  float profile = exp(-3.0 * q) * 0.62 + (exp(-0.9 * q) * 0.27 + exp(-0.22 * q) * 0.11) * uSpill;
  float e = uBeamI * profile * max(dot(N, L), 0.0) / r2;
  // Like film, not paper: past the pool's own level the light rolls off instead of burning white.
  e = uBeamCap * (1.0 - exp(-e / max(uBeamCap, 1e-4)));
  return uBeamColor * e;
}

/** Light returned toward its source: 1 when the lamp sits on the line of sight. width in radians. */
float retroLobe(vec3 L, vec3 V, float width) {
  float c = clamp(dot(L, V), -1.0, 1.0);
  return exp(-2.0 * (1.0 - c) / (width * width));
}
`

/** Sand: drifts on the shoulders, tongues blown across the edge, low dunes further out. */
export const SAND = /* glsl */ `
const vec2 WIND = vec2(0.8, 0.6);
const float ROAD_EDGE = 4.45;

vec2 windSpace(vec2 rs) {
  return vec2(dot(rs, WIND), dot(rs, vec2(-WIND.y, WIND.x)));
}

/** 0 bare asphalt .. 1 deep sand: soft fans blown across the edge. The gulf side (left) carries more. */
float sandCover(vec2 rs) {
  float au = abs(rs.x);
  if (au < 2.3) return 0.0;
  float side = sign(rs.x);
  float edge = ROAD_EDGE + (vnoise(vec2(rs.y * 0.7, side * 9.0)) - 0.5) * 0.35;
  float beyond = au - edge;
  vec2 q = windSpace(rs);
  q.y += (vnoise(q * 0.6 + 2.0) - 0.5) * 1.2;
  float n = vnoise(q * vec2(0.45, 1.1)) * 0.5 + vnoise(q * vec2(1.0, 2.4) + 3.1) * 0.3 + vnoise(q * vec2(2.2, 5.0) + 7.7) * 0.2;
  float reach = clamp(-beyond / (side > 0.0 ? 1.4 : 2.1), 0.0, 1.0);
  float t = 0.3 + reach * 0.55;
  float fans = smoothstep(t - 0.22, t + 0.22, n) * (1.0 - reach * 0.6);
  return max(smoothstep(-0.8, 0.8, beyond + (n - 0.5) * 0.9), fans);
}

/** Metres the sand lifts above the road plane: smooth piles at the edge, low dunes further out. */
float sandLift(vec2 rs) {
  float beyond = abs(rs.x) - ROAD_EDGE;
  if (beyond < -2.2) return 0.0;
  vec2 q = windSpace(rs);
  float pile = vnoise(q * vec2(0.3, 0.9) + 11.0);
  float h = (0.008 + 0.05 * pile) * smoothstep(-1.6, 2.0, beyond + (pile - 0.5) * 1.4);
  float far = smoothstep(3.0, 40.0, beyond);
  if (far > 0.0) {
    float dunes = vnoise(rs * vec2(0.03, 0.02) + 5.0) * 0.6 + vnoise(rs * vec2(0.09, 0.06) + 9.0) * 0.4;
    h += far * (0.15 + dunes * dunes * 1.5);
  }
  return h;
}
`

/** Tone, colour space and a tiny dither so the deep blues never band. */
const FINISH = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (hash12(gl_FragCoord.xy) + hash12(gl_FragCoord.yx + 7.31) - 1.0) / 255.0;
`

export const GROUND_VERT = /* glsl */ `
${COMMON}
${SAND}
varying vec3 vFlat;

void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vFlat = w.xyz;
  vec2 rs = roadSpace(w.xyz);
  w.y += sandLift(rs);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

export const GROUND_FRAG = /* glsl */ `
${COMMON}
${SAND}
uniform vec3 uCam;
uniform samplerCube uEnv;
uniform float uEnvMaxLod;
uniform float uDetail;
uniform vec2 uRes;
uniform float uCycle;
uniform float uPhase;
varying vec3 vFlat;

const float DASH = 3.0;
const float EDGE_U = 3.62;
const float STONE = 76.0;

/** Box-filtered band |x| < hw, filter width fw. */
float band(float x, float hw, float fw) {
  fw = max(fw, 1e-5);
  return clamp((min(x + 0.5 * fw, hw) - max(x - 0.5 * fw, -hw)) / fw, 0.0, 1.0);
}

float pulseInt(float x, float duty) {
  return floor(x) * duty + min(fract(x), duty);
}

/** Box-filtered pulse train: on for [0, duty) of each unit period. */
float pulses(float x, float duty, float fw) {
  fw = max(fw, 1e-5);
  return clamp((pulseInt(x + 0.5 * fw, duty) - pulseInt(x - 0.5 * fw, duty)) / fw, 0.0, 1.0);
}

vec2 dfg(float ndv, float rough) {
  const vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022);
  const vec4 c1 = vec4(1.0, 0.0425, 1.04, -0.04);
  vec4 r = rough * c0 + c1;
  float a004 = min(r.x * r.x, exp2(-9.28 * ndv)) * r.x + r.y;
  return vec2(-1.04, 1.04) * a004 + r.zw;
}

vec3 envAt(vec3 dir, float rough) {
  float r = clamp(rough, 0.0, 1.0);
  return textureLod(uEnv, dir, uEnvMaxLod * r * (2.0 - r)).rgb;
}

void main() {
  vec2 rs = roadSpace(vFlat);
  float u = rs.x;
  float s = rs.y;
  vec2 fw = max(fwidth(rs), vec2(1e-5));
  float foot = max(fw.x, fw.y);

  // Sand first: it shapes the surface (height, normal) for everything else.
  float cov = sandCover(rs);
  // The tongues add a few millimetres per pixel only (shading, never the silhouette).
  float lift = sandLift(rs);
  float sandH = lift + cov * 0.004;
  vec3 P = vec3(vFlat.x, sandH, vFlat.z);
  // The sand's slope from its own height field, filtered to the pixel's footprint. Screen-space
  // derivatives would shade it in 2x2 blocks and stair-step it under the beam.
  vec3 Ngeo = vec3(0.0, 1.0, 0.0);
  if (abs(u) > ROAD_EDGE - 2.2) {
    float e = clamp(foot * 1.5, 0.03, 4.0);
    float hu = sandLift(rs + vec2(e, 0.0));
    float hs = sandLift(rs + vec2(0.0, e));
    Ngeo = normalize(vec3(-(hu - lift) / e, 1.0, (hs - lift) / e));
  }
  vec3 V = normalize(uCam - P);
  float dist = length(uCam - P);
  vec3 Lf;
  float rf;
  vec3 Eflat = beamLight(P, Ngeo, Lf, rf);
  float lit = max(max(Eflat.r, Eflat.g), Eflat.b);

  // ---------------------------------------------------------------- asphalt
  // Aggregate: rounded stones in dark binder (Voronoi, 1.3 cm). Contrast falls
  // as the pixel grows, so the far road reads as fine grain, never as noise.
  // Stones per pixel along the coarser axis. A stone shows only while it covers a few
  // pixels; smaller, it would alias into pixel noise that crawls as the road moves, so it
  // fades into the filtered grain first. Glints last a little longer, as single sparks.
  float sp = foot * STONE;
  float stoneK = 1.0 - smoothstep(0.16, 0.5, sp);
  float glintK = 1.0 - smoothstep(0.25, 0.8, sp);
  float stone = 0.36;
  float stoneId = 0.5;
  vec2 tilt = vec2(0.0);
  float glint = 0.0;
  if (glintK > 0.02 && uDetail > 0.5) {
    vec2 p = rs * STONE;
    vec2 n = floor(p);
    vec2 f = fract(p);
    float d1 = 9.0;
    float d2 = 9.0;
    vec2 mr = vec2(0.0);
    vec2 mc = vec2(0.0);
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 rr = g + hash22(n + g) * 0.78 + 0.11 - f;
        float dd = dot(rr, rr);
        if (dd < d1) { d2 = d1; d1 = dd; mr = rr; mc = n + g; }
        else if (dd < d2) { d2 = dd; }
      }
    }
    vec3 id = hash32(mc + 19.0);
    float body = smoothstep(0.04, 0.26, sqrt(d2) - sqrt(d1)) * step(0.16, id.x);
    stone = mix(0.36, body * (0.6 + 0.4 * id.y), stoneK * 0.7);
    stoneId = id.z;
    tilt = -mr * body * 0.6 * stoneK;
    // A few stones carry a crystal face that flashes back at the lamp.
    if (uDetail > 1.5 && id.y > 0.975 && lit > 1e-5) {
      vec2 off = (-mr - (hash22(mc + 41.0) - 0.5) * 0.6) / STONE;
      vec2 rad = max(vec2(0.0011), fw * 0.6);
      float pin = exp(-dot(off / rad, off / rad)) * (0.0011 * 0.0011) / (rad.x * rad.y);
      glint = pin * pow(fract(id.y * 7.13 + id.z * 3.7), 3.0) * body * glintK;
    }
  } else if (glintK > 0.02) {
    // The cheapest step keeps a grain: one noise tap at stone scale instead of the cells.
    float g = vnoise(rs * STONE);
    stone = mix(0.36, smoothstep(0.15, 0.85, g) * 0.7, stoneK * 0.6);
    stoneId = vnoise(rs * STONE * 0.5 + 13.0);
  }
  float fines = fbm3(rs * 230.0, foot * 230.0);
  // Grit a few stones across: what the eye still reads as texture once single stones are too small to show.
  float grit = fbm3(rs * 34.0 + 5.0, foot * 34.0);
  float blotch = fbm3(rs * vec2(0.9, 0.35) + 3.0, foot * 0.9);
  float age = fbm3(rs * vec2(0.22, 0.06) + 8.0, foot * 0.22);

  // Wheel paths in each lane: polished, a shade lighter and smoother; an oil line between.
  float lane = abs(u) - 1.8;
  float wheel = exp(-pow((abs(lane) - 0.95) / 0.32, 2.0));
  float drip = exp(-pow(lane / 0.28, 2.0)) * (0.6 + 0.4 * vnoise(vec2(s * 0.8, u)));

  // Patches: soft-edged rectangles of newer, blacker asphalt with a sealed seam.
  vec2 cell = vec2(floor(u / 3.6), floor(s / 15.0));
  vec3 ph = hash32(cell + 71.0);
  float patchK = 0.0;
  float seam = 0.0;
  if (ph.x > 0.55 && abs(u) < 4.6) {
    vec2 centre = vec2((cell.x + 0.25 + ph.y * 0.5) * 3.6, (cell.y + 0.3 + ph.z * 0.4) * 15.0);
    vec2 halfSize = vec2(0.6 + ph.z * 1.1, 1.2 + ph.y * 3.2);
    vec2 q = abs(rs - centre) - halfSize;
    float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) + (vnoise(rs * 3.0) - 0.5) * 0.12;
    patchK = 1.0 - smoothstep(-0.05, 0.08, sd);
    seam = band(sd - 0.03, 0.018, max(fw.x, fw.y * 0.25) * 0.7) * 0.6;
  }
  // Crack sealing: meandering tar lines, glossy, and a sealed joint down the middle.
  float crackN = vnoise(vec2(u * 0.55, s * 0.09) + 4.0);
  float crack = band(crackN - 0.5, 0.0045, fwidth(crackN) * 1.2 + 1e-4) * smoothstep(0.55, 0.75, age);
  float joint = band(u - 0.16 - (vnoise(vec2(s * 0.3, 2.0)) - 0.5) * 0.06, 0.03, fw.x * 1.2) * 0.85;
  float tar = max(max(crack, joint), seam) * step(abs(u), 4.4);

  vec3 rock = mix(vec3(0.090, 0.088, 0.085), vec3(0.074, 0.077, 0.082), stoneId) * (0.8 + 0.4 * blotch);
  vec3 asphalt = mix(vec3(0.036, 0.036, 0.037), rock, stone);
  asphalt *= (0.82 + 0.36 * fines) * (0.8 + 0.4 * grit) * mix(1.0, 1.18, wheel) * mix(1.0, 0.72, drip) * (0.85 + 0.3 * age);
  asphalt = mix(asphalt, asphalt * 0.72 + vec3(0.004), patchK);
  asphalt = mix(asphalt, vec3(0.010), tar);
  float rough = mix(mix(0.8, 0.6, wheel), 0.7, patchK);
  rough = mix(rough, 0.42, tar);

  // ---------------------------------------------------------------- paint
  float jitterU = (vnoise(vec2(s * 6.0, u * 2.0)) - 0.5) * 0.008;
  float edgeR = band(u - EDGE_U + jitterU, 0.075, fw.x);
  float edgeL = band(u + EDGE_U + jitterU, 0.075, fw.x);
  float dash = band(u + jitterU, 0.06, fw.x) * pulses((s + 0.4) / uCycle, DASH / uCycle, fw.y / uCycle);
  float paintCov = 0.0;
  if (edgeR + edgeL + dash > 0.0) {
    float wearN = fbm3(rs * vec2(14.0, 3.0) + 2.0, max(fw.x * 14.0, fw.y * 3.0));
    float wearD = fbm3(rs * vec2(40.0, 9.0) + 5.0, max(fw.x * 40.0, fw.y * 9.0));
    float worn = wearN * 0.65 + wearD * 0.35;
    // Edge lines wear in spots and carry road grime; dashes wear through where tyres cross them.
    float edges = (edgeR + edgeL) * smoothstep(0.2, 0.32, worn) * (0.72 + 0.28 * smoothstep(0.3, 0.7, wearN));
    paintCov = max(edges, dash * smoothstep(0.36, 0.5, worn + 0.06));
    paintCov *= mix(0.55, 1.0, smoothstep(0.30, 0.42, worn + 0.06)) * mix(1.0, 0.7 + 0.3 * stone, stoneK);
    paintCov *= 1.0 - tar * 0.8;
  }

  // ---------------------------------------------------------------- reflectors
  float sr = (fract((s - uPhase) / uCycle + 0.5) - 0.5) * uCycle;
  float rpmS = band(sr, 0.05, fw.y);
  float rpmW = (band(u - (EDGE_U - 0.22), 0.05, fw.x) + band(u + (EDGE_U - 0.22), 0.05, fw.x)) * rpmS;
  float rpmB = band(u, 0.05, fw.x) * rpmS;
  float rpm = rpmW + rpmB;

  // ---------------------------------------------------------------- sand
  float sandAmt = 0.0;
  float rip = 0.0;
  vec3 sand = vec3(0.265, 0.246, 0.218);
  if (cov > 0.0) {
    vec2 q = windSpace(rs);
    float rippleK = (1.0 - smoothstep(0.12, 0.4, foot / 0.085)) * 0.7;
    float warp = vnoise(q * vec2(1.5, 4.0)) * 5.0 + vnoise(q * vec2(0.4, 1.2) + 4.0) * 7.0;
    rip = cos(q.x / 0.085 * 6.2832 + warp) * rippleK * smoothstep(0.45, 0.95, cov);
    // Thin sand lies in the gaps between stones first, and thins out grain by grain.
    float grain = fbm3(rs * 160.0, foot * 160.0);
    float thin = (0.5 - stone) * 0.3 + (grain - 0.5) * 0.45;
    sandAmt = smoothstep(0.12, 0.9, cov + thin * (1.0 - cov));
    sand *= (0.88 + 0.24 * grain) * (0.9 + 0.2 * vnoise(rs * 0.4));
  }

  // ---------------------------------------------------------------- normal
  vec2 bump = tilt * (1.0 - sandAmt) * (1.0 - paintCov * 0.6) - WIND * rip * 0.2 * sandAmt;
  vec3 N = normalize(Ngeo + vec3(bump.x, 0.0, -bump.y));
  N = normalize(mix(N, vec3(0.0, 0.55, 0.84), clamp(rpm, 0.0, 1.0) * 0.8));

  // ---------------------------------------------------------------- material
  vec3 albedo = mix(asphalt, vec3(0.70, 0.70, 0.67), paintCov);
  // Wind-blown dust greys the asphalt next to the drifts, so sand never meets road as a cut edge.
  float dust = smoothstep(0.0, 0.6, cov) * (1.0 - sandAmt) * 0.35;
  albedo = mix(albedo, sand, sandAmt + dust);
  albedo = mix(albedo, mix(vec3(0.16, 0.16, 0.15), vec3(0.03, 0.03, 0.12), clamp(rpmB, 0.0, 1.0)), clamp(rpm, 0.0, 1.0));
  rough = mix(mix(rough, 0.55, paintCov), 0.92, sandAmt);

  // ---------------------------------------------------------------- the beam
  vec3 L;
  float r;
  vec3 E = beamLight(P, N, L, r);
  float near = retroLobe(L, V, 0.11);
  // Rough surfaces scatter back toward a lamp at the eye (the opposition glow).
  vec3 col = albedo * E * (1.0 / PI_) * (1.0 + 0.6 * near);
  // Glass beads in the paint return the beam toward the eye.
  float bead = retroLobe(L, V, 0.032) * 0.85 + retroLobe(L, V, 0.08) * 0.35;
  col += Eflat * paintCov * (1.0 - sandAmt) * bead * (0.65 + 0.7 * fines) * 1.7;
  // Quartz in the sand glints like the stones.
  float sandGlint = 0.0;
  if (uDetail > 1.5 && sandAmt > 0.3 && lit > 1e-5) {
    vec2 gp = rs * 420.0;
    vec3 gh = hash32(floor(gp) + 3.0);
    vec2 go = fract(gp) - gh.xy;
    vec2 grad = max(vec2(0.25), fw * 252.0);
    sandGlint = step(0.985, gh.z) * exp(-dot(go / grad, go / grad) * 4.0) * (0.0625 / (grad.x * grad.y));
  }
  col += Eflat * (glint * 3.2 + sandGlint * sandAmt * 0.7) * near;

  // ---------------------------------------------------------------- the sky
  float ndv = max(dot(N, V), 1e-3);
  col += albedo * envAt(N, 1.0) * (1.0 - tar * 0.5);
  vec3 R = reflect(-V, N);
  R = normalize(mix(R, N, rough * rough * rough * rough));
  R.y = max(R.y, 0.002);
  vec2 ab = dfg(ndv, rough);
  col += envAt(R, rough) * (0.04 * ab.x + ab.y) * (1.0 - sandAmt * 0.6);

  // Haze: the far road and sand fade into the glow at the horizon.
  col = mix(col, hazeColor(-V) * 0.85, (1.0 - exp(-dist * 0.0011)) * 0.92);

  // A lens's gentle fall-off toward the corners.
  vec2 sc = gl_FragCoord.xy / uRes - 0.5;
  col *= 1.0 - 0.32 * dot(sc, sc);

  gl_FragColor = vec4(col, 1.0);
  ${FINISH}
}
`

export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 clip = vec4(position.xy, 1.0, 1.0);
  mat4 rot = viewMatrix;
  rot[3] = vec4(0.0, 0.0, 0.0, 1.0);
  vec4 world = inverse(projectionMatrix * rot) * clip;
  vDir = world.xyz / world.w;
  gl_Position = clip;
}
`

export const SKY_FRAG = /* glsl */ `
${COMMON}
uniform vec2 uRes;
varying vec3 vDir;
void main() {
  vec3 col = skyColor(normalize(vDir));
  vec2 sc = gl_FragCoord.xy / uRes - 0.5;
  col *= 1.0 - 0.32 * dot(sc, sc);
  gl_FragColor = vec4(col, 1.0);
  ${FINISH}
}
`

/** The sky on a sphere, for the PMREM capture (linear, no tone). */
export const ENV_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const ENV_FRAG = /* glsl */ `
${COMMON}
varying vec3 vDir;
void main() {
  gl_FragColor = vec4(skyColor(normalize(vDir)), 1.0);
}
`

/**
 * The flare of each raised reflector, drawn as a screen-space sprite so it
 * blooms round like light in a lens. Positions follow the road and the scroll.
 */
export const GLINT_VERT = /* glsl */ `
${COMMON}
attribute float aIndex;
attribute float aLane;
attribute float aBlue;
uniform vec3 uCam;
uniform float uCycle;
uniform float uPhase;
uniform float uPR;
varying float vI;
varying float vBlue;

void main() {
  float d = mod(uPhase - uOffset, uCycle) + aIndex * uCycle;
  float slope = 2.0 * uBend * d;
  vec3 P = vec3(uBend * d * d + aLane * sqrt(1.0 + slope * slope), 0.03, -d);
  vec3 L;
  float r;
  vec3 E = beamLight(P, normalize(vec3(0.0, 0.5, 0.87)), L, r);
  vec3 V = normalize(uCam - P);
  float ret = retroLobe(L, V, 0.035) + 0.25 * retroLobe(L, V, 0.09);
  float dd = max(d, 5.0);
  float energy = max(max(E.r, E.g), E.b) * ret * 900.0 / (dd * dd) * smoothstep(1.0, 3.0, d);
  vI = energy;
  vBlue = aBlue;
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
  float size = 3.0 + 15.0 * sqrt(clamp(energy, 0.0, 6.0) / 6.0);
  gl_PointSize = energy > 0.002 ? size * uPR : 0.0;
}
`

export const GLINT_FRAG = /* glsl */ `
varying float vI;
varying float vBlue;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
  if (r2 > 1.0) discard;
  float core = exp(-(c.x * c.x * 45.0 + c.y * c.y * 260.0));
  float halo = exp(-r2 * 12.0) * (1.0 - r2);
  vec3 white = vec3(1.0, 0.95, 0.86);
  vec3 tint = mix(white, vec3(0.05, 0.07, 1.0), vBlue);
  gl_FragColor = vec4((tint * halo * 0.22 + mix(tint, white, 0.5) * core * 2.0) * vI, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`
