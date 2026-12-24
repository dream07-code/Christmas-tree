// Custom GLSL shaders powering the luminous particle tree, ribbons, aurora sky,
// mirror floor light pool, falling snow, star flare, and firework sparks.

export const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSkyTop;
  uniform vec3 uSkyMid;
  uniform vec3 uSkyBottom;
  uniform vec3 uAuroraA;
  uniform vec3 uAuroraB;
  uniform float uTime;

  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = dir.y * 0.5 + 0.5;

    // Smooth cinematic radial midnight sky
    vec3 col = mix(uSkyBottom, uSkyMid, smoothstep(0.32, 0.62, h));
    col = mix(col, uSkyTop, smoothstep(0.58, 0.96, h));

    // Soft subtle horizon glow behind the tree
    float horizonGlow = exp(-pow(dir.y * 3.8, 2.0)) * 0.24;
    col += mix(uAuroraB, uAuroraA, 0.35) * horizonGlow * 0.42;

    // Silky undulating vertical aurora borealis curtains in the upper sky
    if (dir.y > 0.04) {
      float bandY = smoothstep(0.06, 0.36, dir.y) * smoothstep(0.96, 0.42, dir.y);
      float angle = atan(dir.z, dir.x);
      vec2 uv1 = vec2(angle * 2.8 + uTime * 0.036, dir.y * 1.4);
      vec2 uv2 = vec2(angle * 4.2 - uTime * 0.028, dir.y * 1.9 + 2.1);

      float warp1 = noise(uv1 * vec2(1.4, 0.9) + vec2(uTime * 0.02, 0.0));
      float wave1 = sin(angle * 3.4 + warp1 * 5.2 + uTime * 0.14);
      float streaks1 = 0.55 + 0.45 * sin(angle * 24.0 + warp1 * 6.0 + uTime * 0.4);
      float curtain1 = smoothstep(0.32, 0.96, wave1) * streaks1;

      float warp2 = noise(uv2 * vec2(1.6, 0.8) - vec2(uTime * 0.018, 0.0));
      float wave2 = sin(angle * 5.2 - warp2 * 4.4 - uTime * 0.11 + 1.4);
      float streaks2 = 0.5 + 0.5 * sin(angle * 32.0 - warp2 * 5.0 - uTime * 0.35);
      float curtain2 = smoothstep(0.42, 0.98, wave2) * streaks2;

      float vertFade = smoothstep(0.08, 0.28, dir.y) * exp(-max(0.0, dir.y - 0.32) * 2.2);
      vec3 aur = mix(uAuroraA, uAuroraB, smoothstep(0.18, 0.62, dir.y));
      col += aur * (curtain1 * 0.28 + curtain2 * 0.16) * bandY * (0.45 + 0.55 * vertFade);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

// Main volumetric Christmas tree foliage & stardust shader
export const TREE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uMorphGalaxy;
  uniform float uMorphSpiral;
  uniform float uWavePos;
  uniform float uWaveIntensity;
  uniform float uSparkleBoost;

  uniform vec3 uColorCore;
  uniform vec3 uColorTip;
  uniform vec3 uColorWarm;
  uniform vec3 uColorAccent;
  uniform vec3 uColorSnow;

  attribute vec3 aGalaxy;
  attribute vec3 aSpiral;
  attribute float aSize;
  attribute float aPhase;
  attribute float aTier;
  attribute float aKind; // 0=core pine, 1=outer bough tip, 2=fairy sparkle, 3=floating ember, 4=snow frost
  attribute vec3 aRand;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vGlint;

  mat2 rot2(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c);
  }

  void main() {
    float delay = aRand.x * 0.32;

    // Staggered smooth transitions per particle
    float mg = smoothstep(delay, min(1.0, delay + 0.68), uMorphGalaxy);
    float ms = smoothstep(delay, min(1.0, delay + 0.68), uMorphSpiral);

    vec3 pos = position;

    // Subtle organic sway when formed as a tree
    float swayAmp = (1.0 - max(mg, ms)) * (0.04 + 0.10 * aTier);
    pos.x += sin(uTime * 0.85 + aTier * 3.0 + aPhase * 0.4) * swayAmp;
    pos.z += cos(uTime * 0.72 + aTier * 2.4 + aPhase * 0.5) * swayAmp * 0.8;

    // Floating halo embers drift softly around the silhouette
    if (aKind > 2.5 && aKind < 3.5) {
      pos.y += sin(uTime * 0.9 + aPhase) * 0.28;
      pos.xz = rot2(uTime * 0.12 + aRand.y * 0.3) * pos.xz;
    }

    // Morph to Galaxy Nebula
    vec3 galPos = aGalaxy;
    float galSpin = uTime * (0.08 + 0.06 * aRand.z);
    galPos.xz = rot2(galSpin) * galPos.xz;
    galPos.y += sin(uTime * 0.65 + aPhase) * 0.24;

    // Morph to Luminous Vortex Spiral
    vec3 spiPos = aSpiral;
    spiPos.xz = rot2(-uTime * 0.52) * spiPos.xz;
    spiPos.y += sin(uTime * 1.4 + aPhase * 0.8) * 0.14;

    vec3 blended = mix(pos, galPos, mg);
    blended = mix(blended, spiPos, ms);

    // Mid-morph swirling cosmic tornado impulse
    float morphEnergy = sin(mg * 3.14159265) + sin(ms * 3.14159265);
    float swirlAngle = morphEnergy * (1.2 + aRand.y * 1.6) * (0.35 + aTier * 0.85);
    blended.xz = rot2(swirlAngle) * blended.xz;
    blended.y += morphEnergy * (aRand.z - 0.35) * 0.85;

    // Upward interactive shockwave ring
    float waveDist = abs(aTier - uWavePos);
    float waveHit = exp(-waveDist * waveDist * 42.0) * uWaveIntensity;
    float radialPush = waveHit * 0.36;
    float horizLen = length(blended.xz) + 0.0001;
    blended.xz += (blended.xz / horizLen) * radialPush;

    // Palette selection by particle role — tuned for rich jewel saturation without white clipping
    vec3 col = uColorCore;
    float baseAlpha = 0.46;
    float twinkle = 0.76 + 0.24 * sin(uTime * (2.0 + aRand.x * 2.5) + aPhase);
    float glint = 0.0;

    if (aKind < 0.5) {
      // Deep luminous spruce core (keeps rich forest / theme color depth)
      col = mix(uColorCore * 0.85, uColorTip * 0.95, smoothstep(0.15, 0.92, aRand.y) * 0.58 + aTier * 0.2);
      baseAlpha = 0.42;
    } else if (aKind < 1.5) {
      // Glowing outer bough tips defining crisp tiered silhouette
      col = mix(uColorTip, uColorWarm, 0.28 + 0.34 * aRand.z);
      baseAlpha = 0.62;
      twinkle = 0.72 + 0.28 * sin(uTime * (2.6 + aRand.y * 2.2) + aPhase);
    } else if (aKind < 2.5) {
      // Jewel fairy sparkles
      col = mix(uColorWarm, uColorAccent, step(0.48, aRand.z) * 0.92);
      float pulse = pow(0.5 + 0.5 * sin(uTime * (3.2 + aRand.x * 3.8) + aPhase), 3.2);
      twinkle = 0.5 + 0.85 * pulse;
      baseAlpha = 0.78;
      glint = 0.7 + 0.3 * pulse;
    } else if (aKind < 3.5) {
      // Drifting golden stardust embers
      col = mix(uColorWarm, uColorAccent, aRand.y * 0.45);
      twinkle = 0.42 + 0.58 * sin(uTime * 1.8 + aPhase);
      baseAlpha = 0.48;
      glint = 0.35;
    } else {
      // Soft snow frost dusting on upper boughs
      col = mix(uColorSnow, uColorTip, 0.28);
      twinkle = 0.76 + 0.24 * sin(uTime * 1.6 + aPhase);
      baseAlpha = 0.54;
    }

    // Density compensation: taper additive opacity cleanly toward the narrow tree apex so it never blows out white
    float apexFade = mix(0.46 + 0.54 * (1.0 - aTier * 0.76), 1.0, max(mg, ms));

    // Highlight color shift during Galaxy/Spiral morph for extra drama
    col = mix(col, mix(col, uColorWarm * 1.15, 0.28), morphEnergy * 0.55);

    // Shockwave luminous bloom surge
    col = mix(col, mix(uColorWarm, uColorSnow, 0.45) * 1.55, waveHit * 0.85);
    col *= (1.0 + uSparkleBoost * 0.28);

    vec4 mvPos = modelViewMatrix * vec4(blended, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float sizePulse = 1.0 + waveHit * 1.0 + (aKind > 1.5 && aKind < 2.5 ? twinkle * 0.22 : 0.0);
    float distAtten = 280.0 / max(1.2, -mvPos.z);
    gl_PointSize = clamp(aSize * uPixelRatio * distAtten * 0.048 * sizePulse, 1.1, 36.0);

    vColor = col * (0.72 + 0.32 * twinkle);
    vAlpha = clamp(baseAlpha * apexFade * (0.68 + 0.34 * twinkle + waveHit * 0.48), 0.0, 0.92);
    vGlint = glint + waveHit * 0.55;
  }
`;

export const TREE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vGlint;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    // Soft velvety bokeh disc with crisp luminous core
    float core = exp(-d * d * 24.0);
    float halo = exp(-d * d * 6.5) * 0.55;
    float edgeFade = smoothstep(0.5, 0.14, d);

    // Delicate 4-point star glint on jewel sparkles
    float rayX = exp(-abs(uv.y) * 34.0) * exp(-abs(uv.x) * 6.5);
    float rayY = exp(-abs(uv.x) * 34.0) * exp(-abs(uv.y) * 6.5);
    float star = (rayX + rayY) * vGlint * 0.55;

    float alpha = (core + halo + star) * edgeFade * vAlpha;
    vec3 finalCol = vColor * (0.95 + core * 0.65 + star * 0.9);
    gl_FragColor = vec4(finalCol, alpha);
  }
`;

// Flowing golden double-helix garland ribbon shader
export const RIBBON_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uMorphGalaxy;
  uniform float uMorphSpiral;
  uniform float uWavePos;
  uniform float uWaveIntensity;
  uniform vec3 uRibbonA;
  uniform vec3 uRibbonB;
  uniform vec3 uColorSnow;

  attribute vec3 aGalaxy;
  attribute vec3 aSpiral;
  attribute float aT;
  attribute float aSize;
  attribute float aPhase;

  varying vec3 vColor;
  varying float vAlpha;

  mat2 rot2(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c);
  }

  void main() {
    float mg = smoothstep(0.0, 1.0, uMorphGalaxy);
    float ms = smoothstep(0.0, 1.0, uMorphSpiral);

    vec3 pos = position;
    pos.y += sin(uTime * 1.4 + aT * 18.0 + aPhase) * 0.045;

    vec3 galPos = aGalaxy;
    galPos.xz = rot2(uTime * 0.11) * galPos.xz;

    vec3 spiPos = aSpiral;
    spiPos.xz = rot2(-uTime * 0.62) * spiPos.xz;

    vec3 blended = mix(pos, galPos, mg);
    blended = mix(blended, spiPos, ms);

    float morphEnergy = sin(mg * 3.14159265) + sin(ms * 3.14159265);
    blended.xz = rot2(morphEnergy * 1.9 * (0.4 + aT)) * blended.xz;

    // Traveling luminous pulse along the ribbon upward from base to star
    float p1 = fract(aT - uTime * 0.22);
    float p2 = fract(aT - uTime * 0.22 + 0.5);
    float pulse = pow(max(0.0, 1.0 - p1 * 5.0), 2.5) + pow(max(0.0, 1.0 - p2 * 5.0), 2.5);

    // Shockwave boost
    float waveDist = abs(aT - uWavePos);
    float waveHit = exp(-waveDist * waveDist * 38.0) * uWaveIntensity;

    float shimmer = 0.72 + 0.28 * sin(uTime * 4.2 + aPhase + aT * 28.0);
    vec3 col = mix(uRibbonA, uRibbonB, 0.5 + 0.5 * sin(aT * 20.0 - uTime * 1.5));
    col = mix(col, uColorSnow * 1.45, pulse * 0.55 + waveHit * 0.65);

    vec4 mvPos = modelViewMatrix * vec4(blended, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float distAtten = 280.0 / max(1.2, -mvPos.z);
    gl_PointSize = clamp(aSize * uPixelRatio * distAtten * 0.056 * (1.0 + pulse * 0.75 + waveHit * 0.9), 1.4, 38.0);

    float apexFade = mix(0.55 + 0.45 * (1.0 - aT * 0.65), 1.0, max(mg, ms));
    vColor = col * (0.95 + pulse * 0.85 + waveHit * 0.95);
    vAlpha = clamp((0.58 + pulse * 0.34 + waveHit * 0.32) * shimmer * apexFade, 0.0, 0.96);
  }
`;

export const RIBBON_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = exp(-d * d * 22.0);
    float halo = exp(-d * d * 5.5) * 0.6;
    gl_FragColor = vec4(vColor * (1.0 + core * 0.5), (core + halo) * smoothstep(0.5, 0.1, d) * vAlpha);
  }
`;

// Reflective frozen mirror floor with caustic tree light pools & expanding shockwave ripple
export const FLOOR_VERTEX_SHADER = /* glsl */ `
  varying vec2 vPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vPos = wp.xz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const FLOOR_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uFloorGlow;
  uniform vec3 uColorWarm;
  uniform vec3 uFogColor;
  uniform float uRippleRadius;
  uniform float uRippleIntensity;

  varying vec2 vPos;

  void main() {
    float r = length(vPos);

    // Subtle dark obsidian/ice base fading cleanly into horizon fog
    vec3 base = uFogColor * 0.65;

    // Warm reflective glow pool directly beneath the glowing tree
    float poolCore = exp(-r * r * 0.085);
    float poolWide = exp(-r * r * 0.016);
    float caustic = 0.88 + 0.12 * sin(r * 2.8 - uTime * 0.9) * cos(atan(vPos.y, vPos.x) * 6.0 + uTime * 0.35);

    // Delicate engraved celestial rings on the frozen mirror floor
    float ring1 = exp(-pow((r - 3.65) * 18.0, 2.0)) * 0.35;
    float ring2 = exp(-pow((r - 5.2) * 14.0, 2.0)) * 0.18;
    float ring3 = exp(-pow((r - 7.1) * 11.0, 2.0)) * 0.10;
    float rings = (ring1 + ring2 + ring3) * (0.75 + 0.25 * sin(atan(vPos.y, vPos.x) * 12.0 + uTime * 0.5));

    // Expanding interactive shockwave ring across the floor
    float rip = exp(-pow((r - uRippleRadius) * 2.2, 2.0)) * uRippleIntensity * smoothstep(22.0, 2.0, r);

    vec3 col = base;
    col += uFloorGlow * (poolWide * 0.42 + poolCore * 0.58) * caustic;
    col += uColorWarm * (poolCore * 0.32 + rings * 0.9 + rip * 1.1);

    // Smooth radial fadeout into background sky
    float alpha = smoothstep(26.0, 4.0, r);
    gl_FragColor = vec4(col, alpha * 0.94);
  }
`;

// Soft additive star flare rays sprite crowning the top of the tree
export const FLARE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const FLARE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uStarColor;
  uniform vec3 uGlowColor;
  uniform float uTime;
  uniform float uBoost;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv - 0.5;
    float d = length(p);

    float pulse = 0.92 + 0.08 * sin(uTime * 2.6);
    float core = exp(-d * d * 78.0);
    float halo = exp(-d * d * 18.0) * 0.34;

    // Razor-crisp delicate 4-point primary rays + fine diagonal rays
    float rx = exp(-abs(p.y) * 95.0) * exp(-abs(p.x) * 6.2);
    float ry = exp(-abs(p.x) * 95.0) * exp(-abs(p.y) * 6.2);

    vec2 dp = vec2(p.x + p.y, p.x - p.y) * 0.7071;
    float dx = exp(-abs(dp.y) * 115.0) * exp(-abs(dp.x) * 11.5) * 0.48;
    float dy = exp(-abs(dp.x) * 115.0) * exp(-abs(dp.y) * 11.5) * 0.48;

    float rays = (rx + ry + dx + dy) * pulse;
    float mask = smoothstep(0.5, 0.04, d);

    vec3 col = uGlowColor * (halo + rays * 0.78) + uStarColor * (core * 1.05 + rays * 0.42);
    col *= (1.0 + uBoost * 0.35);
    float alpha = clamp((core * 0.95 + halo + rays * 0.72) * mask, 0.0, 0.9);
    gl_FragColor = vec4(col, alpha);
  }
`;

// Multi-depth falling snow shader
export const SNOW_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec2 uWind;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float h = 24.0;
    p.y = mod(p.y - uTime * aSpeed + h * 0.5, h) - 2.0;
    p.x = mod(p.x + sin(uTime * 0.45 + aPhase) * 1.2 + uTime * uWind.x * 0.5 + 18.0, 36.0) - 18.0;
    p.z = mod(p.z + cos(uTime * 0.38 + aPhase * 1.3) * 1.1 + uTime * uWind.y * 0.5 + 18.0, 36.0) - 18.0;

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float distAtten = 220.0 / max(1.5, -mvPos.z);
    gl_PointSize = clamp(aSize * uPixelRatio * distAtten * 0.055, 1.0, 26.0);

    // Gentle fade near top & bottom bounds
    float fadeY = smoothstep(-2.0, 0.4, p.y) * smoothstep(22.0, 17.0, p.y);
    float twinkle = 0.72 + 0.28 * sin(uTime * 1.8 + aPhase);
    vAlpha = fadeY * twinkle * (0.35 + 0.45 * min(1.0, aSize * 0.35));
  }
`;

export const SNOW_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColorSnow;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float soft = exp(-d * d * 10.0) * smoothstep(0.5, 0.1, d);
    gl_FragColor = vec4(uColorSnow, soft * vAlpha);
  }
`;

// Background stars
export const STARFIELD_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aTint;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float tw = 0.55 + 0.45 * sin(uTime * (1.2 + fract(aPhase) * 2.4) + aPhase);
    gl_PointSize = clamp(aSize * uPixelRatio * (0.85 + 0.3 * tw), 0.9, 6.5);
    vColor = aTint;
    vAlpha = 0.32 + 0.68 * tw;
  }
`;

export const STARFIELD_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float g = exp(-d * d * 18.0);
    gl_FragColor = vec4(vColor, g * vAlpha);
  }
`;

// Firework & spark particles — vibrant HDR glow for lush blooms
export const SPARK_VERTEX_SHADER = /* glsl */ `
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aLife;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vLife;

  void main() {
    vColor = aColor;
    vLife = aLife;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float distAtten = 300.0 / max(1.5, -mvPos.z);
    gl_PointSize = clamp(aSize * uPixelRatio * distAtten * 0.068 * (0.45 + 0.85 * aLife), 0.0, 48.0);
  }
`;

export const SPARK_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vLife;
  void main() {
    if (vLife <= 0.005) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = exp(-d * d * 18.0);
    float halo = exp(-d * d * 4.5) * 0.72;
    gl_FragColor = vec4(vColor * (1.35 + core * 0.55), (core + halo) * smoothstep(0.5, 0.06, d) * min(1.0, vLife * 1.15));
  }
`;
