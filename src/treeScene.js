import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { THEMES } from './themes.js';
import { RealisticChristmasTree, createHolidayEnvironment } from './realisticTree.js';
import { InteractiveTreeParts } from './treeParts.js';
import {
  SKY_VERTEX_SHADER,
  SKY_FRAGMENT_SHADER,
  TREE_VERTEX_SHADER,
  TREE_FRAGMENT_SHADER,
  RIBBON_VERTEX_SHADER,
  RIBBON_FRAGMENT_SHADER,
  FLOOR_VERTEX_SHADER,
  FLOOR_FRAGMENT_SHADER,
  FLARE_VERTEX_SHADER,
  FLARE_FRAGMENT_SHADER,
  SNOW_VERTEX_SHADER,
  SNOW_FRAGMENT_SHADER,
  STARFIELD_VERTEX_SHADER,
  STARFIELD_FRAGMENT_SHADER,
  SPARK_VERTEX_SHADER,
  SPARK_FRAGMENT_SHADER,
} from './shaders.js';

const TREE_HEIGHT = 8.4;
const TREE_BASE_Y = 0.25;
const TREE_BASE_R = 3.45;
const STAR_Y = TREE_BASE_Y + TREE_HEIGHT + 0.34;
const TIER_COUNT = 8;

// Shared scalloped natural spruce silhouette math
function getSpruceRadius(t, angle) {
  const env = TREE_BASE_R * Math.pow(Math.max(0, 1 - t), 0.9);
  const tierPos = t * TIER_COUNT;
  const tierIdx = Math.floor(tierPos);
  const tierFrac = tierPos - tierIdx; // 0 bottom of tier, 1 top of tier

  // Flared bough contour: fuller near bottom of each tier, tucked softly above
  const tierFlare = 0.54 + 0.52 * Math.pow(1 - tierFrac, 0.78);

  // Scalloped radial lobes around the circumference
  const lobes = Math.max(5, 11 - Math.floor(tierIdx * 0.65));
  const tierPhase = tierIdx * 1.13;
  const scallop =
    1.0 +
    0.22 * Math.cos(angle * lobes + tierPhase) +
    0.08 * Math.sin(angle * (lobes * 2 - 1) - tierPhase * 0.8);

  return Math.max(0.08, env * tierFlare * scallop);
}

// Compute galaxy nebula & spiral vortex morph targets for any normalized point
function computeGalaxyPos(seed, t, angle) {
  const arm = seed % 3;
  const r = 1.1 + Math.pow(Math.random(), 0.72) * 9.8;
  const armOffset = (arm * Math.PI * 2) / 3;
  const swirl = r * 0.62 + armOffset + (Math.random() - 0.5) * 1.05;
  const thickness = (0.35 + (1.0 - r / 11.5) * 1.55) * (Math.random() - 0.5) * 2.0;

  // Tilt the galaxy slightly for dramatic 3D perspective
  const x = Math.cos(swirl) * r;
  const z = Math.sin(swirl) * r;
  const y = 4.2 + thickness + (t - 0.5) * 1.2 + Math.sin(angle * 2) * 0.25;
  return [x, y + z * 0.24, z * 0.94];
}

function computeSpiralPos(t, branchIdx) {
  const height = TREE_BASE_Y + t * (TREE_HEIGHT + 0.8);
  const turns = 4.6;
  const ang = t * Math.PI * 2 * turns + branchIdx * Math.PI;
  const r = 0.55 + Math.sin(t * Math.PI) * 3.85 + (Math.random() - 0.5) * 0.55;
  return [
    Math.cos(ang) * r,
    height + (Math.random() - 0.5) * 0.3,
    Math.sin(ang) * r,
  ];
}

// Build an extruded crisp 3D 8-point faceted star geometry
function createFacetedStarGeometry(outerR = 0.58, innerR = 0.22, points = 8, depth = 0.16) {
  const vertices = [];
  const frontCenter = [0, 0, depth];
  const backCenter = [0, 0, -depth];
  const ring = [];

  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const isOuter = i % 2 === 0;
    const isMain = i % 4 === 0;
    const r = isOuter ? (isMain ? outerR : outerR * 0.68) : innerR;
    ring.push([Math.cos(a) * r, Math.sin(a) * r, 0]);
  }

  for (let i = 0; i < ring.length; i++) {
    const cur = ring[i];
    const next = ring[(i + 1) % ring.length];
    // Front facet
    vertices.push(...frontCenter, ...cur, ...next);
    // Back facet
    vertices.push(...backCenter, ...next, ...cur);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

export class ChristmasTreeScene {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.themeId = 'champagne';
    this.currentTheme = THEMES.champagne;
    this.mode = 'tree'; // 'tree' | 'galaxy' | 'spiral'

    this.targetGalaxy = 0;
    this.targetSpiral = 0;
    this.morphGalaxy = 0;
    this.morphSpiral = 0;

    // Interactive shockwave & scene-specific kinetic physics state
    this.waveActive = false;
    this.wavePos = -0.5;
    this.waveIntensity = 0;
    this.rippleRadius = 0;
    this.rippleIntensity = 0;
    this.sparkleBoost = 0;
    this.treeShakeVel = 0;
    this.treeShakeAngle = 0;
    this.vortexBoost = 0;
    this.galaxySpinBoost = 0;
    this.vortexTimeOffset = 0;
    this.galaxyTimeOffset = 0;
    this.lastTrailAt = 0;
    this.giftBounce = [];
    this.blessingIndex = 0;

    // Pointer / wind / auto-rotate tracking
    this.pointerDownPos = new THREE.Vector2();
    this.pointerNDC = new THREE.Vector2();
    this.windTarget = new THREE.Vector2(0.18, 0.08);
    this.windCurrent = new THREE.Vector2(0.18, 0.08);
    this.lastInteractTime = 0;
    this.lastTapTime = 0;
    this.hasInteracted = false;

    // Animated wish comets & permanent orbiting wish stars
    this.wishComets = [];
    this.wishStars = [];

    // Shooting stars
    this.shootingStars = [];
    this.nextShootTime = 2.6;

    // Reusable firework pool — generous capacity for grand multi-shell finales
    this.fwPoolSize = 7200;
    this.fwCursor = 0;
    this.fwRockets = [];
    this.fwCrackles = [];
    this.fwVel = new Float32Array(this.fwPoolSize * 3);
    this.fwMaxLife = new Float32Array(this.fwPoolSize);
    this.fwAge = new Float32Array(this.fwPoolSize);
    this.fwGravity = new Float32Array(this.fwPoolSize);
    this.nextAmbientFirework = 4.2;
    this.lastFireworkSfxAt = 0;

    // Smooth color lerp targets
    this.colorTargets = this._buildColorSet(this.currentTheme);
    this.colorsLive = this._buildColorSet(this.currentTheme);

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.raycaster = new THREE.Raycaster();
    this.disposed = false;

    this._initRenderer();
    this._initCameraAndControls();
    this._initLights();
    this._initSkyAndStars();
    this._initFloor();
    this._initTrunkAndCoreGlow();
    this._initTreeParticles();
    this._initRibbons();
    this._initFairyStringLights();
    this._initOrnaments();
    this._initStarTopper();
    this._initCrownFountain();
    this._initGiftBoxes();
    this._initRealisticTree();
    this._initTreeParts();
    this._initSnow();
    this._initFireworks();
    this._initTextFireworks();
    this._initHitTarget();
    this._bindEvents();

    // Subtle welcome shimmer wave shortly after mount
    setTimeout(() => {
      if (!this.disposed) this.triggerRipple({ silent: true });
    }, 650);

    this._animate();
  }

  _buildColorSet(theme) {
    return {
      skyTop: new THREE.Color(theme.skyTop),
      skyMid: new THREE.Color(theme.skyMid),
      skyBottom: new THREE.Color(theme.skyBottom),
      fogColor: new THREE.Color(theme.fogColor),
      auroraA: new THREE.Color(theme.auroraA),
      auroraB: new THREE.Color(theme.auroraB),
      core: new THREE.Color(theme.core),
      tip: new THREE.Color(theme.tip),
      warm: new THREE.Color(theme.warm),
      accent: new THREE.Color(theme.accent),
      snow: new THREE.Color(theme.snow),
      ribbonA: new THREE.Color(theme.ribbonA),
      ribbonB: new THREE.Color(theme.ribbonB),
      star: new THREE.Color(theme.star),
      starGlow: new THREE.Color(theme.starGlow),
      floorGlow: new THREE.Color(theme.floorGlow),
    };
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(this.colorsLive.fogColor.getHex(), 0.022);
  }

  _getIdealDistance() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    // Slightly enlarge camera framing distance so the whole tree + sky blessing text breathe easily
    if (aspect < 0.65) return 25.0;
    if (aspect < 0.9) return 22.0;
    if (aspect < 1.2) return 20.2;
    return 18.8;
  }

  _initCameraAndControls() {
    this.camera = new THREE.PerspectiveCamera(
      42,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      200
    );
    const dist = this._getIdealDistance();
    this.camera.position.set(0, 4.9, dist);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.target.set(0, 4.35, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.minDistance = 6.5;
    this.controls.maxDistance = 34;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.495; // Keep camera gracefully above frozen floor
    this.controls.enablePan = false;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.62;
    this.controls.update();

    // Cinematic Bloom Post-Processing
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.38, // crisp jewel bloom without whiteout overexposure
      0.44, // tight refined halo radius
      0.62  // only true highlights bloom — keeps rich tree & star color!
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  _initLights() {
    // Procedural holiday env map gives metallic baubles & gold garlands crisp realistic reflections
    this.scene.environment = createHolidayEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.72;

    this.ambientLight = new THREE.AmbientLight(0xb8c8e8, 0.52);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0x9fb8ff, 0x261d14, 0.62);
    this.scene.add(this.hemiLight);

    // Warm key light from upper front-right to sculpt ornaments & gifts
    this.keyLight = new THREE.DirectionalLight(0xfff0d4, 1.55);
    this.keyLight.position.set(8, 12, 10);
    this.scene.add(this.keyLight);

    // Cool rim light for crystalline sparkle separation
    this.rimLight = new THREE.DirectionalLight(0x88baff, 0.9);
    this.rimLight.position.set(-10, 7, -8);
    this.scene.add(this.rimLight);

    // Warm pulsing tree heart point light
    this.coreLight = new THREE.PointLight(this.colorsLive.warm, 2.2, 16, 1.5);
    this.coreLight.position.set(0, 3.6, 0);
    this.scene.add(this.coreLight);

    // Top star point light
    this.starLight = new THREE.PointLight(this.colorsLive.starGlow, 2.0, 12, 1.8);
    this.starLight.position.set(0, STAR_Y, 0);
    this.scene.add(this.starLight);
  }

  _initSkyAndStars() {
    const skyGeo = new THREE.SphereGeometry(95, 48, 32);
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uSkyTop: { value: this.colorsLive.skyTop.clone() },
        uSkyMid: { value: this.colorsLive.skyMid.clone() },
        uSkyBottom: { value: this.colorsLive.skyBottom.clone() },
        uAuroraA: { value: this.colorsLive.auroraA.clone() },
        uAuroraB: { value: this.colorsLive.auroraB.clone() },
        uTime: { value: 0 },
      },
    });
    this.scene.add(new THREE.Mesh(skyGeo, this.skyMat));

    // Distant twinkling starfield dome
    const count = 2200;
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const tint = new Float32Array(count * 3);

    const starPalette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#dce8ff'),
      new THREE.Color('#ffe9c2'),
      new THREE.Color('#ffdce8'),
    ];

    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const theta = u * 2.0 * Math.PI;
      // Smooth uniform upper-hemisphere distribution (no clamped horizon band!)
      const cosPhi = 0.04 + Math.random() * 0.96;
      const phi = Math.acos(cosPhi);
      const r = 58 + Math.random() * 28;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      size[i] = 0.8 + Math.pow(Math.random(), 2.8) * 3.8;
      phase[i] = Math.random() * Math.PI * 2;
      const c = starPalette[Math.floor(Math.random() * starPalette.length)];
      tint[i * 3] = c.r;
      tint[i * 3 + 1] = c.g;
      tint[i * 3 + 2] = c.b;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    starGeo.setAttribute('aTint', new THREE.BufferAttribute(tint, 3));

    this.starfieldMat = new THREE.ShaderMaterial({
      vertexShader: STARFIELD_VERTEX_SHADER,
      fragmentShader: STARFIELD_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.pixelRatio },
      },
    });
    this.scene.add(new THREE.Points(starGeo, this.starfieldMat));
  }

  _initFloor() {
    const floorGeo = new THREE.CircleGeometry(28, 96);
    floorGeo.rotateX(-Math.PI / 2);
    this.floorMat = new THREE.ShaderMaterial({
      vertexShader: FLOOR_VERTEX_SHADER,
      fragmentShader: FLOOR_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uFloorGlow: { value: this.colorsLive.floorGlow.clone() },
        uColorWarm: { value: this.colorsLive.warm.clone() },
        uFogColor: { value: this.colorsLive.fogColor.clone() },
        uRippleRadius: { value: 0 },
        uRippleIntensity: { value: 0 },
      },
    });
    const floor = new THREE.Mesh(floorGeo, this.floorMat);
    floor.position.y = 0;
    this.mirrorFloor = floor;
    this.scene.add(floor);
  }

  _initTrunkAndCoreGlow() {
    // Sleek dark gilded trunk nestled under lower boughs
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 1.35, 16);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x3b2618,
      roughness: 0.72,
      metalness: 0.18,
    });
    this.trunk = new THREE.Mesh(trunkGeo, trunkMat);
    this.trunk.position.y = 0.67;
    this.scene.add(this.trunk);

    // Subtle soft glowing pedestal halo directly around the trunk base
    const baseRingGeo = new THREE.RingGeometry(0.5, 2.2, 64);
    baseRingGeo.rotateX(-Math.PI / 2);
    this.baseHaloMat = new THREE.MeshBasicMaterial({
      color: this.colorsLive.warm.clone(),
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const baseHalo = new THREE.Mesh(baseRingGeo, this.baseHaloMat);
    baseHalo.position.y = 0.03;
    this.baseHalo = baseHalo;
    this.scene.add(baseHalo);
  }

  _initTreeParticles() {
    const count = 15800;
    const pos = new Float32Array(count * 3);
    const gal = new Float32Array(count * 3);
    const spi = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const tier = new Float32Array(count);
    const kind = new Float32Array(count);
    const rand = new Float32Array(count * 3);

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < count; i++) {
      // Bias slightly lower for lush fuller bottom silhouette
      const raw = i / count;
      const t = Math.pow(raw, 0.86);
      const angle = i * goldenAngle + (Math.random() - 0.5) * 0.4;
      const maxR = getSpruceRadius(t, angle);

      const roll = Math.random();
      let k = 0;
      let r = 0;
      let yOffset = 0;
      let pSize = 1.6;

      if (roll < 0.52) {
        // Core spruce volumetric needles
        k = 0;
        r = maxR * (0.28 + 0.68 * Math.pow(Math.random(), 0.52));
        yOffset = (Math.random() - 0.5) * 0.18 - 0.18 * (r / Math.max(0.2, maxR)) ** 2;
        pSize = 1.15 + Math.random() * 1.45;
      } else if (roll < 0.78) {
        // Outer luminous bough tips defining crisp scalloped silhouette
        k = 1;
        r = maxR * (0.86 + Math.random() * 0.17);
        yOffset = -0.22 * (r / Math.max(0.2, maxR)) ** 2 + (Math.random() - 0.5) * 0.14;
        pSize = 1.35 + Math.random() * 1.65;
      } else if (roll < 0.9) {
        // Jewel fairy sparkle stars
        k = 2;
        r = maxR * (0.68 + Math.random() * 0.36);
        yOffset = (Math.random() - 0.5) * 0.2;
        pSize = 2.0 + Math.random() * 2.15;
      } else if (roll < 0.95) {
        // Floating golden halo embers drifting around the tree
        k = 3;
        r = maxR * (1.06 + Math.random() * 0.52) + 0.12;
        yOffset = (Math.random() - 0.5) * 0.95;
        pSize = 1.35 + Math.random() * 1.55;
      } else {
        // Soft snow frosting nestled on upper branch curves
        k = 4;
        r = maxR * (0.62 + Math.random() * 0.39);
        yOffset = 0.08 + Math.random() * 0.1;
        pSize = 1.45 + Math.random() * 1.6;
      }

      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const y = TREE_BASE_Y + 0.35 + t * TREE_HEIGHT + yOffset;

      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;

      const gp = computeGalaxyPos(i, t, angle);
      gal[i * 3] = gp[0];
      gal[i * 3 + 1] = gp[1];
      gal[i * 3 + 2] = gp[2];

      const sp = computeSpiralPos(t, i % 2);
      spi[i * 3] = sp[0];
      spi[i * 3 + 1] = sp[1];
      spi[i * 3 + 2] = sp[2];

      size[i] = pSize;
      phase[i] = Math.random() * Math.PI * 2;
      tier[i] = t;
      kind[i] = k;
      rand[i * 3] = Math.random();
      rand[i * 3 + 1] = Math.random();
      rand[i * 3 + 2] = Math.random();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aGalaxy', new THREE.BufferAttribute(gal, 3));
    geo.setAttribute('aSpiral', new THREE.BufferAttribute(spi, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aTier', new THREE.BufferAttribute(tier, 1));
    geo.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
    geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 3));

    this.treeMat = new THREE.ShaderMaterial({
      vertexShader: TREE_VERTEX_SHADER,
      fragmentShader: TREE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.pixelRatio },
        uMorphGalaxy: { value: 0 },
        uMorphSpiral: { value: 0 },
        uWavePos: { value: -0.5 },
        uWaveIntensity: { value: 0 },
        uSparkleBoost: { value: 0 },
        uColorCore: { value: this.colorsLive.core.clone() },
        uColorTip: { value: this.colorsLive.tip.clone() },
        uColorWarm: { value: this.colorsLive.warm.clone() },
        uColorAccent: { value: this.colorsLive.accent.clone() },
        uColorSnow: { value: this.colorsLive.snow.clone() },
      },
    });

    this.treePoints = new THREE.Points(geo, this.treeMat);
    this.scene.add(this.treePoints);
  }

  _initRibbons() {
    const count = 3600;
    const pos = new Float32Array(count * 3);
    const gal = new Float32Array(count * 3);
    const spi = new Float32Array(count * 3);
    const aT = new Float32Array(count);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const strand = i % 2;
      const t = Math.random();
      const turns = 4.2;
      const angle = t * Math.PI * 2 * turns + strand * Math.PI;
      const baseR = getSpruceRadius(t, angle) * 1.07 + 0.14;

      // Delicate tight flowing ribbon thickness
      const spread = (Math.random() - 0.5) * 0.14;
      const r = baseR + (Math.random() - 0.5) * 0.08;
      const y = TREE_BASE_Y + 0.4 + t * (TREE_HEIGHT - 0.1) + spread;

      pos[i * 3] = Math.cos(angle) * r;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(angle) * r;

      // Morph into outer celestial rings in galaxy mode
      const gr = 3.5 + t * 7.2 + (Math.random() - 0.5) * 0.6;
      const ga = angle * 1.4 + strand * Math.PI;
      const gx = Math.cos(ga) * gr;
      const gz = Math.sin(ga) * gr;
      gal[i * 3] = gx;
      gal[i * 3 + 1] = 4.2 + gz * 0.26 + (Math.random() - 0.5) * 0.5;
      gal[i * 3 + 2] = gz * 0.94;

      // Tight inner twin ribbon in spiral vortex mode
      const sp = computeSpiralPos(t, strand);
      spi[i * 3] = sp[0] * 0.85;
      spi[i * 3 + 1] = sp[1];
      spi[i * 3 + 2] = sp[2] * 0.85;

      aT[i] = t;
      size[i] = 1.15 + Math.random() * 1.65;
      phase[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aGalaxy', new THREE.BufferAttribute(gal, 3));
    geo.setAttribute('aSpiral', new THREE.BufferAttribute(spi, 3));
    geo.setAttribute('aT', new THREE.BufferAttribute(aT, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));

    this.ribbonMat = new THREE.ShaderMaterial({
      vertexShader: RIBBON_VERTEX_SHADER,
      fragmentShader: RIBBON_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.pixelRatio },
        uMorphGalaxy: { value: 0 },
        uMorphSpiral: { value: 0 },
        uWavePos: { value: -0.5 },
        uWaveIntensity: { value: 0 },
        uRibbonA: { value: this.colorsLive.ribbonA.clone() },
        uRibbonB: { value: this.colorsLive.ribbonB.clone() },
        uColorSnow: { value: this.colorsLive.snow.clone() },
      },
    });
    this.ribbonPoints = new THREE.Points(geo, this.ribbonMat);
    this.scene.add(this.ribbonPoints);
  }

  _initFairyStringLights() {
    const count = 460;
    const pos = new Float32Array(count * 3);
    const gal = new Float32Array(count * 3);
    const spi = new Float32Array(count * 3);
    const aT = new Float32Array(count);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);

    let idx = 0;
    const tiers = 7;
    for (let ti = 0; ti < tiers && idx < count; ti++) {
      const t = 0.08 + (ti / tiers) * 0.84;
      const bulbsOnTier = Math.max(24, Math.floor(count / tiers * (1.28 - t * 0.72)));
      const swags = Math.max(4, Math.round(9 - ti * 0.6));

      for (let bi = 0; bi < bulbsOnTier && idx < count; bi++) {
        const u = bi / bulbsOnTier;
        const angle = u * Math.PI * 2 + ti * 0.7;
        const swagCurve = Math.abs(Math.sin(u * Math.PI * swags)); // drooping catenary arcs
        const sag = -0.34 * (1 - t * 0.4) * (1 - swagCurve * 0.85);
        const r = getSpruceRadius(t, angle) * 1.03 + 0.06;

        pos[idx * 3] = Math.cos(angle) * r;
        pos[idx * 3 + 1] = TREE_BASE_Y + 0.45 + t * TREE_HEIGHT + sag;
        pos[idx * 3 + 2] = Math.sin(angle) * r;

        const gp = computeGalaxyPos(idx * 7, t, angle);
        gal[idx * 3] = gp[0] * 0.92;
        gal[idx * 3 + 1] = gp[1];
        gal[idx * 3 + 2] = gp[2] * 0.92;

        const sp = computeSpiralPos(t, idx % 2);
        spi[idx * 3] = sp[0];
        spi[idx * 3 + 1] = sp[1];
        spi[idx * 3 + 2] = sp[2];

        aT[idx] = t;
        size[idx] = 2.6 + Math.random() * 1.3;
        phase[idx] = Math.random() * Math.PI * 2;
        idx++;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, idx * 3), 3));
    geo.setAttribute('aGalaxy', new THREE.BufferAttribute(gal.slice(0, idx * 3), 3));
    geo.setAttribute('aSpiral', new THREE.BufferAttribute(spi.slice(0, idx * 3), 3));
    geo.setAttribute('aT', new THREE.BufferAttribute(aT.slice(0, idx), 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size.slice(0, idx), 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase.slice(0, idx), 1));

    // Reuse ribbon shader with brighter warm core tone for incandescent fairy bulbs
    this.fairyMat = new THREE.ShaderMaterial({
      vertexShader: RIBBON_VERTEX_SHADER,
      fragmentShader: RIBBON_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.pixelRatio },
        uMorphGalaxy: { value: 0 },
        uMorphSpiral: { value: 0 },
        uWavePos: { value: -0.5 },
        uWaveIntensity: { value: 0 },
        uRibbonA: { value: this.colorsLive.warm.clone() },
        uRibbonB: { value: this.colorsLive.accent.clone() },
        uColorSnow: { value: this.colorsLive.snow.clone() },
      },
    });
    this.fairyPoints = new THREE.Points(geo, this.fairyMat);
    this.scene.add(this.fairyPoints);
  }

  _initOrnaments() {
    this.ornamentGroup = new THREE.Group();
    this.scene.add(this.ornamentGroup);

    const baubleGeo = new THREE.SphereGeometry(0.16, 20, 16);
    const capGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.06, 10);
    capGeo.translate(0, 0.165, 0);

    const crystalGeo = new THREE.OctahedronGeometry(0.15, 0);
    crystalGeo.scale(0.8, 1.35, 0.8);

    const baubleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.88,
      roughness: 0.18,
      emissive: 0x1a1410,
      emissiveIntensity: 0.45,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xf4cf82,
      metalness: 0.94,
      roughness: 0.22,
    });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.72,
      roughness: 0.08,
      emissive: 0x2a2430,
      emissiveIntensity: 0.75,
    });

    this.baubleCount = 104;
    this.crystalCount = 40;
    this.baubleMesh = new THREE.InstancedMesh(baubleGeo, baubleMat, this.baubleCount);
    this.capMesh = new THREE.InstancedMesh(capGeo, capMat, this.baubleCount);
    this.crystalMesh = new THREE.InstancedMesh(crystalGeo, crystalMat, this.crystalCount);

    this.baubleData = [];
    this.crystalData = [];
    this.dummy = new THREE.Object3D();

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < this.baubleCount; i++) {
      const t = 0.09 + (i / this.baubleCount) * 0.78;
      const angle = i * goldenAngle * 2.1 + 0.5;
      const r = getSpruceRadius(t, angle) * 0.96;
      const pos = new THREE.Vector3(
        Math.cos(angle) * r,
        TREE_BASE_Y + 0.4 + t * TREE_HEIGHT - 0.1,
        Math.sin(angle) * r
      );
      const galPos = new THREE.Vector3(...computeGalaxyPos(i * 13, t, angle));
      const spiPos = new THREE.Vector3(...computeSpiralPos(t, i % 2));
      const scale = 0.76 + Math.random() * 0.56 - t * 0.18;
      this.baubleData.push({
        pos,
        galPos,
        spiPos,
        scale,
        phase: Math.random() * Math.PI * 2,
        colorIdx: i % 5,
      });
    }

    for (let i = 0; i < this.crystalCount; i++) {
      const t = 0.12 + (i / this.crystalCount) * 0.78;
      const angle = i * goldenAngle * 3.0 + 1.2;
      const r = getSpruceRadius(t, angle) * 1.04;
      const pos = new THREE.Vector3(
        Math.cos(angle) * r,
        TREE_BASE_Y + 0.32 + t * TREE_HEIGHT - 0.14,
        Math.sin(angle) * r
      );
      const galPos = new THREE.Vector3(...computeGalaxyPos(i * 19, t, angle));
      const spiPos = new THREE.Vector3(...computeSpiralPos(t, i % 2));
      this.crystalData.push({
        pos,
        galPos,
        spiPos,
        scale: 0.75 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        colorIdx: i % 5,
      });
    }

    this._applyOrnamentColors(this.currentTheme);
    this.ornamentGroup.add(this.baubleMesh, this.capMesh, this.crystalMesh);
  }

  _applyOrnamentColors(theme) {
    const palette = theme.ornaments.map((hex) => new THREE.Color(hex));
    for (let i = 0; i < this.baubleCount; i++) {
      this.baubleMesh.setColorAt(i, palette[this.baubleData[i].colorIdx % palette.length]);
    }
    if (this.baubleMesh.instanceColor) this.baubleMesh.instanceColor.needsUpdate = true;

    for (let i = 0; i < this.crystalCount; i++) {
      this.crystalMesh.setColorAt(i, palette[this.crystalData[i].colorIdx % palette.length]);
    }
    if (this.crystalMesh.instanceColor) this.crystalMesh.instanceColor.needsUpdate = true;
  }

  _initStarTopper() {
    this.starGroup = new THREE.Group();
    this.starGroup.position.set(0, STAR_Y, 0);
    this.scene.add(this.starGroup);

    // Primary faceted 8-point Bethlehem star — crisp jewel gold facets
    const starGeo = createFacetedStarGeometry(0.66, 0.22, 8, 0.17);
    this.starMat = new THREE.MeshStandardMaterial({
      color: this.colorsLive.star.clone(),
      emissive: this.colorsLive.starGlow.clone(),
      emissiveIntensity: 0.85,
      metalness: 0.88,
      roughness: 0.14,
    });
    this.starMesh = new THREE.Mesh(starGeo, this.starMat);
    this.starGroup.add(this.starMesh);

    // Cross-plane star for full 360° volumetric richness
    this.starMeshCross = new THREE.Mesh(starGeo, this.starMat);
    this.starMeshCross.rotation.y = Math.PI / 2;
    this.starMeshCross.scale.setScalar(0.84);
    this.starGroup.add(this.starMeshCross);

    // Inner blazing diamond core
    const coreGeo = new THREE.OctahedronGeometry(0.24, 0);
    this.starCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
    });
    this.starCore = new THREE.Mesh(coreGeo, this.starCoreMat);
    this.starGroup.add(this.starCore);

    // Delicate tilted rotating celestial halo rings
    const haloGeo1 = new THREE.TorusGeometry(0.95, 0.014, 12, 72);
    const haloGeo2 = new THREE.TorusGeometry(1.18, 0.01, 12, 72);
    this.haloMat = new THREE.MeshBasicMaterial({
      color: this.colorsLive.star.clone(),
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
    });
    this.haloRing1 = new THREE.Mesh(haloGeo1, this.haloMat);
    this.haloRing1.rotation.x = Math.PI * 0.36;
    this.haloRing2 = new THREE.Mesh(haloGeo2, this.haloMat);
    this.haloRing2.rotation.x = -Math.PI * 0.28;
    this.haloRing2.rotation.y = Math.PI * 0.24;
    this.starGroup.add(this.haloRing1, this.haloRing2);

    // Tight refined billboard starburst flare (keeps star facets razor-sharp)
    const flareGeo = new THREE.PlaneGeometry(3.15, 3.15);
    this.flareMat = new THREE.ShaderMaterial({
      vertexShader: FLARE_VERTEX_SHADER,
      fragmentShader: FLARE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uStarColor: { value: this.colorsLive.star.clone() },
        uGlowColor: { value: this.colorsLive.starGlow.clone() },
        uTime: { value: 0 },
        uBoost: { value: 0 },
      },
    });
    this.flareMesh = new THREE.Mesh(flareGeo, this.flareMat);
    this.starGroup.add(this.flareMesh);
  }

  _initCrownFountain() {
    const count = 130;
    const pos = new Float32Array(count * 3);
    this.fountainSeed = [];
    for (let i = 0; i < count; i++) {
      this.fountainSeed.push({
        age: Math.random(),
        speed: 0.22 + Math.random() * 0.3,
        angle: Math.random() * Math.PI * 2,
        spread: 0.4 + Math.random() * 1.1,
      });
      pos[i * 3] = 0;
      pos[i * 3 + 1] = STAR_Y;
      pos[i * 3 + 2] = 0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const sizes = new Float32Array(count);
    const lifes = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      sizes[i] = 1.4 + Math.random() * 1.6;
      lifes[i] = 0.5;
      colors[i * 3] = this.colorsLive.star.r;
      colors[i * 3 + 1] = this.colorsLive.star.g;
      colors[i * 3 + 2] = this.colorsLive.star.b;
    }
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aLife', new THREE.BufferAttribute(lifes, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    this.fountainMat = new THREE.ShaderMaterial({
      vertexShader: SPARK_VERTEX_SHADER,
      fragmentShader: SPARK_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: this.pixelRatio },
      },
    });
    this.fountainPoints = new THREE.Points(geo, this.fountainMat);
    this.scene.add(this.fountainPoints);
  }

  _initGiftBoxes() {
    this.giftsGroup = new THREE.Group();
    this.giftItems = [];

    const specs = [
      { r: 1.95, a: 0.3, w: 0.92, h: 0.72, d: 0.92, rot: 0.3 },
      { r: 2.35, a: 1.05, w: 0.72, h: 0.96, d: 0.72, rot: -0.25 },
      { r: 1.85, a: 1.82, w: 1.05, h: 0.58, d: 0.84, rot: 0.65 },
      { r: 2.55, a: 2.45, w: 0.68, h: 0.68, d: 0.68, rot: 0.1 },
      { r: 1.9, a: 3.18, w: 0.88, h: 0.82, d: 0.82, rot: -0.4 },
      { r: 2.45, a: 3.85, w: 0.96, h: 0.54, d: 0.78, rot: 0.5 },
      { r: 1.98, a: 4.55, w: 0.76, h: 0.88, d: 0.76, rot: 0.2 },
      { r: 2.42, a: 5.2, w: 0.82, h: 0.62, d: 0.82, rot: -0.55 },
      { r: 2.8, a: 5.75, w: 0.58, h: 0.48, d: 0.58, rot: 0.4 },
      { r: 2.82, a: 0.62, w: 0.55, h: 0.44, d: 0.55, rot: -0.35 },
      { r: 2.9, a: 3.5, w: 0.52, h: 0.46, d: 0.52, rot: 0.25 },
      { r: 1.48, a: 5.65, w: 0.64, h: 0.48, d: 0.64, rot: 0.15 },
    ];

    specs.forEach((s, i) => {
      const unit = new THREE.Group();
      const boxMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.58,
        metalness: 0.14,
      });
      const ribMat = new THREE.MeshStandardMaterial({
        color: 0xf4cf82,
        roughness: 0.22,
        metalness: 0.85,
        emissive: 0x3b2c10,
        emissiveIntensity: 0.32,
      });

      const box = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), boxMat);
      box.position.y = s.h / 2;
      unit.add(box);

      // Slight lid overhang
      const lid = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.05, 0.1, s.d + 0.05), boxMat);
      lid.position.y = s.h - 0.04;
      unit.add(lid);

      // Crossing metallic satin ribbons
      const rib1 = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.065, s.h + 0.03, 0.11), ribMat);
      rib1.position.y = s.h / 2;
      const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, s.h + 0.03, s.d + 0.065), ribMat);
      rib2.position.y = s.h / 2;
      unit.add(rib1, rib2);

      // Delicate twin bow loops atop lid
      const loopGeo = new THREE.TorusGeometry(0.12, 0.032, 8, 20);
      const l1 = new THREE.Mesh(loopGeo, ribMat);
      l1.position.set(-0.1, s.h + 0.09, 0);
      l1.rotation.set(0.3, 0.2, 0.45);
      const l2 = new THREE.Mesh(loopGeo, ribMat);
      l2.position.set(0.1, s.h + 0.09, 0);
      l2.rotation.set(0.3, -0.2, -0.45);
      unit.add(l1, l2);

      unit.position.set(Math.cos(s.a) * s.r, 0, Math.sin(s.a) * s.r);
      unit.rotation.y = s.rot;
      unit.userData.giftIndex = i;
      this.giftsGroup.add(unit);
      this.giftItems.push({ unit, boxMat, ribMat, idx: i % 4, bounce: 0, bounceVel: 0, rotVel: 0 });
    });

    this._applyGiftColors(this.currentTheme);
    this.scene.add(this.giftsGroup);
  }

  _applyGiftColors(theme) {
    this.giftItems.forEach((g) => {
      const pair = theme.gifts[g.idx % theme.gifts.length];
      g.boxMat.color.set(pair.box);
      g.ribMat.color.set(pair.ribbon);
      g.ribMat.emissive.set(pair.ribbon).multiplyScalar(0.22);
    });
  }

  _initRealisticTree() {
    this.realisticTree = new RealisticChristmasTree(this.currentTheme);
    this.scene.add(this.realisticTree.group);
    this.isRealistic = false;
  }

  _initTreeParts() {
    this.treeParts = new InteractiveTreeParts({
      onAppleDrop: () => this.callbacks.onAppleDrop && this.callbacks.onAppleDrop(),
      onAppleBounce: () => this.callbacks.onAppleBounce && this.callbacks.onAppleBounce(),
      onBellRing: () => this.callbacks.onBellRing && this.callbacks.onBellRing(),
      onBulbClick: (name, isOn) => this.callbacks.onBulbClick && this.callbacks.onBulbClick(name, isOn),
      onCandySpin: () => this.callbacks.onCandySpin && this.callbacks.onCandySpin(),
    });
    this.scene.add(this.treeParts.group);
  }

  _initSnow() {
    const count = 1350;
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const speed = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 34;
      pos[i * 3 + 1] = Math.random() * 22;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 34;

      // Multi-depth bokeh sizing: mostly fine distant snow, occasional soft foreground flakes
      const near = Math.random() > 0.9;
      size[i] = near ? 3.2 + Math.random() * 3.2 : 0.9 + Math.random() * 1.9;
      phase[i] = Math.random() * Math.PI * 2;
      speed[i] = 0.55 + Math.random() * 1.05;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));

    this.snowMat = new THREE.ShaderMaterial({
      vertexShader: SNOW_VERTEX_SHADER,
      fragmentShader: SNOW_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.pixelRatio },
        uWind: { value: this.windCurrent.clone() },
        uColorSnow: { value: this.colorsLive.snow.clone() },
      },
    });
    this.scene.add(new THREE.Points(geo, this.snowMat));
  }

  _initFireworks() {
    const pos = new Float32Array(this.fwPoolSize * 3);
    const size = new Float32Array(this.fwPoolSize);
    const life = new Float32Array(this.fwPoolSize);
    const color = new Float32Array(this.fwPoolSize * 3);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aLife', new THREE.BufferAttribute(life, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(color, 3));

    this.fwGeo = geo;
    this.fwMat = new THREE.ShaderMaterial({
      vertexShader: SPARK_VERTEX_SHADER,
      fragmentShader: SPARK_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: this.pixelRatio },
      },
    });
    this.fwPoints = new THREE.Points(geo, this.fwMat);
    this.fwPoints.frustumCulled = false;
    this.scene.add(this.fwPoints);
  }

  _initHitTarget() {
    // Invisible bounding cone for clean click/tap detection on the tree
    const coneGeo = new THREE.ConeGeometry(TREE_BASE_R * 1.05, TREE_HEIGHT + 1.2, 16);
    const coneMat = new THREE.MeshBasicMaterial({ visible: false });
    this.hitCone = new THREE.Mesh(coneGeo, coneMat);
    this.hitCone.position.y = TREE_BASE_Y + TREE_HEIGHT * 0.5 + 0.3;
    this.scene.add(this.hitCone);
  }

  _spawnSpark(x, y, z, vx, vy, vz, col, pSize = 2.4, maxLife = 1.6, grav = 2.2) {
    const i = this.fwCursor;
    this.fwCursor = (this.fwCursor + 1) % this.fwPoolSize;

    const posArr = this.fwGeo.attributes.position.array;
    const colArr = this.fwGeo.attributes.aColor.array;
    const sizeArr = this.fwGeo.attributes.aSize.array;
    const lifeArr = this.fwGeo.attributes.aLife.array;

    posArr[i * 3] = x;
    posArr[i * 3 + 1] = y;
    posArr[i * 3 + 2] = z;

    this.fwVel[i * 3] = vx;
    this.fwVel[i * 3 + 1] = vy;
    this.fwVel[i * 3 + 2] = vz;

    colArr[i * 3] = col.r;
    colArr[i * 3 + 1] = col.g;
    colArr[i * 3 + 2] = col.b;

    sizeArr[i] = pSize;
    lifeArr[i] = 1.0;
    this.fwAge[i] = 0;
    this.fwMaxLife[i] = maxLife;
    this.fwGravity[i] = grav;
  }

  _detonateFirework(origin, paletteHex = null, sparkCount = 240, style = null, silent = false) {
    const palette = (paletteHex || this.currentTheme.fireworks).map((h) => new THREE.Color(h));
    const c1 = palette[Math.floor(Math.random() * palette.length)];
    let c2 = palette[Math.floor(Math.random() * palette.length)];
    if (c2.equals(c1) && palette.length > 1) c2 = palette[(palette.indexOf(c1) + 1) % palette.length];
    const vivid = (c) => c.clone().offsetHSL(0, 0.16, 0.03).multiplyScalar(1.38);
    const col1 = vivid(c1);
    const col2 = vivid(c2);
    const white = new THREE.Color('#fffaf0').multiplyScalar(1.25);
    const gold = new THREE.Color('#ffd366').multiplyScalar(1.42);

    const chosen = style || ['willow', 'double', 'peony'][Math.floor(Math.random() * 3)];

    // Bright incandescent detonation core flash
    const flashCount = Math.floor(sparkCount * 0.24);
    for (let i = 0; i < flashCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 1.6 + Math.random() * 2.8;
      this._spawnSpark(
        origin.x,
        origin.y,
        origin.z,
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed,
        Math.sin(phi) * Math.sin(theta) * speed,
        i % 3 === 0 ? white : col2,
        5.2 + Math.random() * 1.6,
        0.9 + Math.random() * 0.35,
        1.0
      );
    }

    if (chosen === 'double') {
      // Inner jewel ring + wide contrasting outer peony ring
      const innerN = Math.floor(sparkCount * 0.42);
      for (let i = 0; i < innerN; i++) {
        const theta = (i / innerN) * Math.PI * 2 + Math.random() * 0.08;
        const tilt = (Math.random() - 0.5) * 0.35;
        const speed = 3.2 + Math.random() * 0.9;
        this._spawnSpark(
          origin.x,
          origin.y,
          origin.z,
          Math.cos(theta) * speed,
          Math.sin(theta) * speed * 0.92 + tilt,
          Math.sin(theta * 2) * 0.8 + (Math.random() - 0.5) * 0.8,
          col2,
          4.2 + Math.random() * 1.8,
          1.6 + Math.random() * 0.55,
          1.85
        );
      }
      const outerN = Math.floor(sparkCount * 0.72);
      for (let i = 0; i < outerN; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = 5.4 + Math.random() * 2.6;
        this._spawnSpark(
          origin.x,
          origin.y,
          origin.z,
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed,
          Math.sin(phi) * Math.sin(theta) * speed,
          i % 4 === 0 ? white : col1,
          4.5 + Math.random() * 2.4,
          2.0 + Math.random() * 0.9,
          2.25
        );
      }
    } else if (chosen === 'willow') {
      // Lush golden weeping willow streamers with long graceful drooping tails
      for (let i = 0; i < sparkCount; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = 3.4 + Math.random() * 4.8;
        const vx = Math.sin(phi) * Math.cos(theta) * speed;
        const vy = Math.cos(phi) * speed + 0.8;
        const vz = Math.sin(phi) * Math.sin(theta) * speed;
        const col = i % 3 === 0 ? gold : i % 3 === 1 ? col1 : col2;
        this._spawnSpark(
          origin.x,
          origin.y,
          origin.z,
          vx,
          vy,
          vz,
          col,
          4.4 + Math.random() * 2.6,
          2.35 + Math.random() * 1.15,
          2.55
        );
      }
    } else {
      // Classic lush chrysanthemum peony burst
      for (let i = 0; i < sparkCount; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = 4.0 + Math.random() * 4.8;
        const col = i % 3 === 0 ? col2 : col1;
        this._spawnSpark(
          origin.x,
          origin.y,
          origin.z,
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed,
          Math.sin(phi) * Math.sin(theta) * speed,
          col,
          4.4 + Math.random() * 2.6,
          1.95 + Math.random() * 1.1,
          2.3
        );
      }
    }

    // Delayed secondary micro-crackle star pops drifting around the bloom perimeter
    const crackleCount = sparkCount >= 180 ? 5 : 2;
    for (let k = 0; k < crackleCount; k++) {
      const a = Math.random() * Math.PI * 2;
      const rr = 1.6 + Math.random() * 1.6;
      this.fwCrackles.push({
        pos: new THREE.Vector3(origin.x + Math.cos(a) * rr, origin.y + (Math.random() - 0.35) * 1.6, origin.z + Math.sin(a) * rr * 0.6),
        delay: 0.42 + Math.random() * 0.45,
        col: k % 2 === 0 ? white : c2,
      });
    }

    if (!silent && this.callbacks.onFireworkBurst) {
      const now = performance.now();
      if (now - this.lastFireworkSfxAt > 170) {
        this.lastFireworkSfxAt = now;
        this.callbacks.onFireworkBurst();
      }
    }
  }

  launchFireworks(volley = 6) {
    // Grand staggered multi-layer finale framing BOTH sides and the crown of the tree
    const presets = [
      { x: -4.2, y: 8.6, z: -3.8, delay: 0.0, size: 250, style: 'willow' },
      { x: 4.3, y: 9.0, z: -4.0, delay: 0.14, size: 250, style: 'double' },
      { x: -2.4, y: 10.6, z: -4.6, delay: 0.38, size: 220, style: 'peony' },
      { x: 2.5, y: 10.8, z: -4.5, delay: 0.56, size: 220, style: 'willow' },
      { x: 0.0, y: 11.4, z: -5.2, delay: 0.85, size: 280, style: 'double' },
      { x: -5.0, y: 9.6, z: -5.0, delay: 1.12, size: 230, style: 'peony' },
      { x: 5.1, y: 9.4, z: -5.2, delay: 1.24, size: 230, style: 'willow' },
    ];
    for (let v = 0; v < volley; v++) {
      const p = presets[v % presets.length];
      const start = new THREE.Vector3(
        p.x + (Math.random() - 0.5) * 0.8,
        0.5,
        p.z - Math.random() * 0.8
      );
      const targetY = p.y + (Math.random() - 0.5) * 0.7;
      this.fwRockets.push({
        pos: start,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.45, 14.5 + Math.random() * 1.9, (Math.random() - 0.5) * 0.45),
        targetY,
        delay: p.delay,
        sparkCount: p.size,
        style: p.style,
        silent: false,
        col: new THREE.Color(this.currentTheme.fireworks[v % this.currentTheme.fireworks.length]),
      });
    }
  }

  _spawnShootingStar() {
    const startX = -18 + Math.random() * 12;
    const startY = 14 + Math.random() * 8;
    const startZ = -26 - Math.random() * 16;
    const dir = new THREE.Vector3(1.0, -0.36 - Math.random() * 0.14, 0.22).normalize();
    this.shootingStars.push({
      pos: new THREE.Vector3(startX, startY, startZ),
      vel: dir.multiplyScalar(22 + Math.random() * 10),
      age: 0,
      maxAge: 1.05,
    });
  }

  // Launch a glowing golden wish comet that spirals up to the star topper & orbits permanently
  launchWish(text, { instant = false } = {}) {
    const col = new THREE.Color(this.currentTheme.star);
    if (instant) {
      this._createOrbitingWishStar(text, col);
      return;
    }

    const startAngle = Math.random() * Math.PI * 2;
    this.wishComets.push({
      text,
      age: 0,
      duration: 2.35,
      startAngle,
      col,
    });
    if (this.callbacks.onWishLaunch) this.callbacks.onWishLaunch();
  }

  _createOrbitingWishStar(text, color) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    const flare = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.95),
      new THREE.ShaderMaterial({
        vertexShader: FLARE_VERTEX_SHADER,
        fragmentShader: FLARE_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uStarColor: { value: color.clone() },
          uGlowColor: { value: this.colorsLive.starGlow.clone() },
          uTime: { value: 0 },
          uBoost: { value: 0.4 },
        },
      })
    );
    group.add(core, flare);
    this.scene.add(group);

    const idx = this.wishStars.length;
    this.wishStars.push({
      text,
      group,
      flare,
      angle: idx * 2.15 + Math.random() * 0.5,
      radius: 1.75 + (idx % 3) * 0.55,
      heightOffset: -0.3 + (idx % 4) * 0.42,
      speed: 0.34 + (idx % 3) * 0.08,
    });
  }

  setMode(nextMode) {
    if (this.mode === nextMode) return;
    this.mode = nextMode;
    this.isRealistic = nextMode === 'realistic';
    this.targetGalaxy = nextMode === 'galaxy' ? 1 : 0;
    this.targetSpiral = nextMode === 'spiral' ? 1 : 0;
    this.sparkleBoost = 1.0;

    // Toggle photorealistic spruce vs luminous particle layers cleanly
    const showParticles = !this.isRealistic;
    this.treePoints.visible = showParticles;
    this.ribbonPoints.visible = showParticles;
    this.fairyPoints.visible = showParticles;
    this.ornamentGroup.visible = showParticles;
    this.trunk.visible = showParticles;
    this.mirrorFloor.visible = showParticles;
    this.baseHalo.visible = showParticles;
    this.realisticTree.group.visible = this.isRealistic;
    this.treeParts.group.visible = nextMode === 'tree' || nextMode === 'realistic';
    this.treeParts.setHovered(null);

    // Subtle photographic bloom & brighter fill in Realistic mode
    if (this.isRealistic) {
      this.bloomPass.strength = 0.24;
      this.bloomPass.threshold = 0.68;
      this.ambientLight.intensity = 0.72;
      this.keyLight.intensity = 1.95;
      this.scene.environmentIntensity = 0.95;
      this.controls.autoRotateSpeed = 0.45;
      // Gently anchor gift ring flush onto the soft snow mound
      this.giftsGroup.position.y = 0.05;
      this.giftsGroup.scale.setScalar(1.0);
    } else {
      this.bloomPass.strength = 0.38;
      this.bloomPass.threshold = 0.62;
      this.ambientLight.intensity = 0.52;
      this.keyLight.intensity = 1.55;
      this.scene.environmentIntensity = 0.72;
      this.giftsGroup.position.y = 0.0;
      if (nextMode === 'galaxy') {
        this.controls.autoRotateSpeed = 0.85;
      } else if (nextMode === 'spiral') {
        this.controls.autoRotateSpeed = 1.05;
      } else {
        this.controls.autoRotateSpeed = 0.62;
      }
    }

    if (this.isRealistic) this.triggerRipple({ silent: true });
    if (this.callbacks.onModeShift) this.callbacks.onModeShift(nextMode);
  }

  setTheme(themeId) {
    const theme = THEMES[themeId];
    if (!theme) return;
    this.themeId = themeId;
    this.currentTheme = theme;
    this.colorTargets = this._buildColorSet(theme);
    this._applyOrnamentColors(theme);
    this._applyGiftColors(theme);
    if (this.realisticTree) this.realisticTree.applyTheme(theme);
    this.triggerRipple({ silent: true });
  }

  triggerRipple({ silent = false } = {}) {
    this.waveActive = true;
    this.wavePos = -0.15;
    this.waveIntensity = 1.25;
    this.rippleRadius = 0.4;
    this.rippleIntensity = 1.25;
    this.sparkleBoost = 1.1;
    if (!silent && this.callbacks.onRipple) this.callbacks.onRipple();
  }

  // Export crisp greeting card PNG straight from current WebGL frame
  exportPostcard({ title = 'Merry Christmas', subtitle = '', wish = '' } = {}) {
    this.composer.render();

    const srcCanvas = this.renderer.domElement;
    const out = document.createElement('canvas');
    out.width = srcCanvas.width;
    out.height = srcCanvas.height;
    const ctx = out.getContext('2d');

    ctx.drawImage(srcCanvas, 0, 0);

    // Subtle filmic vignette for editorial print look
    const grad = ctx.createRadialGradient(
      out.width * 0.5,
      out.height * 0.48,
      out.height * 0.25,
      out.width * 0.5,
      out.height * 0.5,
      Math.max(out.width, out.height) * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(2,4,12,0.52)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, out.width, out.height);

    // Elegant top-left serif typography scaled by canvas size
    const s = Math.min(out.width, out.height) / 900;
    const padX = Math.round(52 * s);
    const padY = Math.round(74 * s);

    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 18 * s;

    ctx.font = `500 ${Math.round(44 * s)}px Cinzel, "Cormorant Garamond", Georgia, serif`;
    ctx.fillStyle = this.currentTheme.uiAccent || '#f4cf82';
    ctx.fillText(title, padX, padY);

    ctx.font = `300 ${Math.round(18 * s)}px "Noto Serif SC", "PingFang SC", serif`;
    ctx.fillStyle = 'rgba(255,248,236,0.82)';
    ctx.fillText(subtitle || this.currentTheme.subtitle, padX, padY + Math.round(56 * s));

    // Bottom wish signature
    const bottomText = wish ? `✦  ${wish}` : '2026 · 平安夜快乐';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = `300 ${Math.round(19 * s)}px "Noto Serif SC", "PingFang SC", serif`;
    ctx.fillStyle = 'rgba(255,245,224,0.85)';
    ctx.fillText(bottomText, out.width / 2, out.height - Math.round(44 * s));

    return out.toDataURL('image/png');
  }

  triggerStarBlessing() {
    this.sparkleBoost = 1.6;
    this.triggerRipple({ silent: true });

    // Radiant golden halo burst + cascading starlight shower raining downward around the tree
    const starOrigin = this.starGroup.position.clone();
    const palette = [this.currentTheme.star, this.currentTheme.warm, this.currentTheme.accent, '#ffffff'];
    for (let i = 0; i < 160; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.25 + Math.random() * 1.4;
      const speed = 1.6 + Math.random() * 3.8;
      const col = new THREE.Color(palette[i % palette.length]).multiplyScalar(1.32);
      this._spawnSpark(
        starOrigin.x + Math.cos(a) * r * 0.25,
        starOrigin.y,
        starOrigin.z + Math.sin(a) * r * 0.25,
        Math.cos(a) * speed,
        1.2 + Math.random() * 2.4,
        Math.sin(a) * speed,
        col,
        4.2 + Math.random() * 2.2,
        2.1 + Math.random() * 1.1,
        2.25
      );
    }

    if (this.callbacks.onStarBlessing) this.callbacks.onStarBlessing();
  }

  triggerGiftSurprise(giftItem) {
    // Playful spring hop & spin on the clicked gift box + confetti fountain!
    giftItem.bounceVel = 4.6;
    giftItem.rotVel = (Math.random() > 0.5 ? 1 : -1) * 5.2;

    const worldPos = new THREE.Vector3();
    giftItem.unit.getWorldPosition(worldPos);
    worldPos.y += 0.65;

    const palette = this.currentTheme.fireworks.map((h) => new THREE.Color(h).multiplyScalar(1.35));
    for (let i = 0; i < 72; i++) {
      const a = Math.random() * Math.PI * 2;
      const spread = 1.2 + Math.random() * 2.4;
      const col = palette[i % palette.length];
      this._spawnSpark(
        worldPos.x,
        worldPos.y,
        worldPos.z,
        Math.cos(a) * spread,
        3.2 + Math.random() * 3.6,
        Math.sin(a) * spread,
        col,
        3.4 + Math.random() * 1.8,
        1.3 + Math.random() * 0.6,
        4.2
      );
    }

    if (this.callbacks.onGiftOpen) {
      const themePair = this.currentTheme.gifts[giftItem.idx % this.currentTheme.gifts.length];
      const screenPt = worldPos.clone().project(this.camera);
      this.callbacks.onGiftOpen({
        index: this.blessingIndex++,
        boxColor: themePair.box,
        ribbonColor: themePair.ribbon,
        startX: (screenPt.x * 0.5 + 0.5) * window.innerWidth,
        startY: (-screenPt.y * 0.5 + 0.5) * window.innerHeight,
      });
    }
  }

  triggerRealisticSnowShake(hitPoint) {
    // Gentle spring-damped branch shake + soft falling snow puffs released from boughs
    this.treeShakeVel += (Math.random() > 0.5 ? 1 : -1) * 0.24;
    this.triggerRipple({ silent: true });

    const snowCol = new THREE.Color('#f4f9ff').multiplyScalar(1.1);
    const warmCol = new THREE.Color(this.currentTheme.warm).multiplyScalar(1.25);
    const base = hitPoint ? hitPoint.clone() : new THREE.Vector3(0, 4.5, 0);

    for (let i = 0; i < 95; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.6 + Math.random() * 2.9;
      const y = 1.8 + Math.random() * 6.0;
      const col = i % 5 === 0 ? warmCol : snowCol;
    this._spawnSpark(
      Math.cos(a) * r + (base.x * 0.15),
      y,
      Math.sin(a) * r + (base.z * 0.15),
      (Math.random() - 0.5) * 1.1 + Math.cos(a) * 0.6,
      -0.4 + Math.random() * 0.9,
      (Math.random() - 0.5) * 1.1 + Math.sin(a) * 0.6,
      col,
      2.8 + Math.random() * 2.4,
      1.9 + Math.random() * 1.2,
      1.45
    );
  }

    // Also gently jingle hanging bells when shaking the spruce!
    this._updateTextFireworks(dt, t);

    if (this.treeParts) {
      for (const item of this.treeParts.items) {
        if (item.type === 'bell') {
          item.swingVel += (Math.random() - 0.5) * 5.2;
        }
      }
    }

    if (this.callbacks.onSnowShake) this.callbacks.onSnowShake();
  }

  triggerGalaxyPulse(point) {
    this.galaxySpinBoost = 2.4;
    this.sparkleBoost = 1.25;
    this.rippleRadius = 0.6;
    this.rippleIntensity = 1.15;

    const palette = this.currentTheme.fireworks.map((h) => new THREE.Color(h).multiplyScalar(1.38));
    for (let i = 0; i < 120; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 2.4 + Math.random() * 4.4;
      this._spawnSpark(
        point.x,
        point.y,
        point.z,
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed,
        Math.sin(phi) * Math.sin(theta) * speed,
        palette[i % palette.length],
        3.8 + Math.random() * 2.0,
        1.5 + Math.random() * 0.8,
        0.55
      );
    }

    if (this.callbacks.onScenePulse) this.callbacks.onScenePulse('galaxy');
  }

  triggerVortexSurge() {
    this.vortexBoost = 3.2;
    this.sparkleBoost = 1.35;
    this.triggerRipple({ silent: true });

    // Shoot 3 glowing rising sparks spiraling right up the vortex column
    const colA = new THREE.Color(this.currentTheme.ribbonA).multiplyScalar(1.35);
    const colB = new THREE.Color(this.currentTheme.accent).multiplyScalar(1.35);
    for (let i = 0; i < 96; i++) {
      const u = i / 96;
      const a = u * Math.PI * 6;
      const r = 0.8 + Math.sin(u * Math.PI) * 3.1;
      const y = 0.5 + u * 8.4;
      this._spawnSpark(
        Math.cos(a) * r,
        y,
        Math.sin(a) * r,
        -Math.sin(a) * 2.2,
        2.6 + Math.random() * 1.4,
        Math.cos(a) * 2.2,
        i % 2 === 0 ? colA : colB,
        3.6 + Math.random() * 1.8,
        1.25 + Math.random() * 0.6,
        -0.3
      );
    }

    if (this.callbacks.onScenePulse) this.callbacks.onScenePulse('spiral');
  }

  _spawnCursorTrail(ndcX, ndcY) {
    const now = performance.now();
    if (now - this.lastTrailAt < 34) return;
    this.lastTrailAt = now;

    // Project cursor cleanly onto a virtual mid-plane facing the camera
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const planeDist = this.camera.position.distanceTo(this.controls.target) * 0.92;
    const pt = new THREE.Vector3();
    this.raycaster.ray.at(planeDist, pt);

    const palette = this.mode === 'galaxy'
      ? this.currentTheme.fireworks
      : [this.currentTheme.warm, this.currentTheme.ribbonA, this.currentTheme.accent];
    const col = new THREE.Color(palette[Math.floor(Math.random() * palette.length)]).multiplyScalar(1.18);

    const count = this.mode === 'galaxy' || this.mode === 'spiral' ? 2 : 1;
    for (let i = 0; i < count; i++) {
      this._spawnSpark(
        pt.x + (Math.random() - 0.5) * 0.25,
        pt.y + (Math.random() - 0.5) * 0.25,
        pt.z + (Math.random() - 0.5) * 0.25,
        (Math.random() - 0.5) * 0.6,
        (this.mode === 'spiral' ? 0.9 : 0.25) + (Math.random() - 0.5) * 0.4,
        (Math.random() - 0.5) * 0.6,
        col,
        2.5 + Math.random() * 1.3,
        0.75 + Math.random() * 0.35,
        this.mode === 'galaxy' ? 0.0 : -0.2
      );
    }
  }

  _initTextFireworks() {
    // Authentic giant shaped firework shells:
    // Each character launches on its own rising rocket spanning the ENTIRE sky width
    // behind the tree, then EXPLODES DIRECTLY outward from its center into a huge glowing glyph!
    this.textFwMax = 4400;
    this.textFwActive = false;
    this.textFwShells = []; // array of per-character/word independent firework bursts
    this.textFwCount = 0;

    // Per-spark static attributes & explosion motion state
    this.textFwCenter = new Float32Array(this.textFwMax * 3);   // Rocket detonation center
    this.textFwOffset = new Float32Array(this.textFwMax * 3);   // Target radial offset from detonation center (forms the glyph!)
    this.textFwDrift = new Float32Array(this.textFwMax * 3);    // Subtle natural post-burst gravity & spread
    this.textFwPhase = new Float32Array(this.textFwMax);
    this.textFwShellIdx = new Int16Array(this.textFwMax);       // Which shell this spark belongs to

    const pos = new Float32Array(this.textFwMax * 3);
    const size = new Float32Array(this.textFwMax);
    const life = new Float32Array(this.textFwMax);
    const color = new Float32Array(this.textFwMax * 3);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aLife', new THREE.BufferAttribute(life, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(color, 3));

    this.textFwGeo = geo;
    this.textFwMat = new THREE.ShaderMaterial({
      vertexShader: SPARK_VERTEX_SHADER,
      fragmentShader: SPARK_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      depthTest: true, // Lives authentically deep behind the tree across the entire sky!
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: this.pixelRatio },
      },
    });
    this.textFwPoints = new THREE.Points(geo, this.textFwMat);
    this.textFwPoints.frustumCulled = false;
    this.textFwPoints.renderOrder = 2;
    this.scene.add(this.textFwPoints);
  }

  _sampleGlyphPoints(text, maxPts = 650, targetW = 5.5, targetH = 6.0) {
    const isSingle = [...text].length === 1;
    const canvas = document.createElement('canvas');
    canvas.width = isSingle ? 320 : 680;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const fontSize = isSingle ? 228 : 168;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(6, fontSize * 0.055);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${fontSize}px "Noto Serif SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
    ctx.strokeText(text, canvas.width / 2, canvas.height / 2);
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);

    const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const rawPts = [];
    let minX = canvas.width;
    let maxX = 0;
    let minY = canvas.height;
    let maxY = 0;
    const step = 4;

    for (let y = 0; y < canvas.height; y += step) {
      for (let x = 0; x < canvas.width; x += step) {
        if (img[(y * canvas.width + x) * 4 + 3] > 128) {
          rawPts.push([x, y]);
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (rawPts.length === 0) return [];

    const stride = Math.max(1, rawPts.length / maxPts);
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const scale = Math.min(targetW / spanX, targetH / spanY);

    const out = [];
    for (let i = 0; i < rawPts.length && out.length < maxPts; i += stride) {
      const [px, py] = rawPts[Math.floor(i)];
      // Tiny organic pyrotechnic hand-packed jitter so glyphs feel genuinely explosive, not laser-printed
      out.push([
        (px - cx) * scale + (Math.random() - 0.5) * 0.14,
        -(py - cy) * scale + (Math.random() - 0.5) * 0.14,
      ]);
    }
    return out;
  }

  // Launch huge edge-to-edge shaped fireworks where EACH character bursts DIRECTLY
  // outward from its own rocket into a massive glowing sky glyph behind the tree!
  launchTextFirework(text) {
    const clean = (text || '圣诞快乐').trim().slice(0, 20) || '圣诞快乐';
    const isAsciiPhrase = /^[\x00-\xff\s]+$/.test(clean);

    // Split into independent firework shells:
    // Chinese phrases burst 1 giant shell per character (e.g. 平 / 安 / 喜 / 乐!)
    // English phrases burst 1 giant shell per word (e.g. Merry / Xmas!)
    let tokens = isAsciiPhrase
      ? clean.split(/\s+/).filter(Boolean).slice(0, 4)
      : [...clean].filter((ch) => ch.trim() !== '');
    if (tokens.length === 0) tokens = ['圣', '诞', '快', '乐'];

    // Arrange onto 1 sweeping full-sky row (<= 6 tokens) or 2 grand rows (> 6 tokens)
    const rows = tokens.length <= 6
      ? [tokens]
      : [tokens.slice(0, Math.ceil(tokens.length / 2)), tokens.slice(Math.ceil(tokens.length / 2))];

    // Lock auto-rotate cleanly for the full sky show (scaled to token count so screenshot framing never drifts!)
    const showHoldLock = Math.max(13.5, tokens.length * 0.22 + 12.2);
    this.controls.autoRotate = false;
    this.lastInteractTime = this.elapsed + showHoldLock;
    this.nextAmbientFirework = this.elapsed + showHoldLock + 0.5;
    if (this.callbacks.onSkyShowState) this.callbacks.onSkyShowState(true);

    // Compute exact visible sky width & height on the deep sky plane BEHIND the tree
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);

    const depthBehind = 16.0;
    const planeCenter = this.controls.target.clone().addScaledVector(forward, depthBehind);
    const camDist = this.camera.position.distanceTo(planeCenter);
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const visH = 2 * camDist * Math.tan(fovRad / 2);
    const visW = visH * this.camera.aspect;

    // Massive full-sky celestial vault matching the user's sketch (~88% of viewport width!)
    // Projected onto a concave spherical dome so BOTH the layout AND every single glyph stroke curve!
    const totalW = visW * 0.78;
    const baseUpOffset = visH * 0.30; // High rounded zenith arch clearing the tree crown cleanly
    const archDrop = visH * 0.145;    // Sweeping downward curvature toward left/right sky horizons
    const depthWrap = 6.5;            // Concave dome wraps edges gently toward viewer (keeps left/right margins safe!)
    const zenithWrap = 5.2;           // Top of each glyph arches overhead for authentic upward-looking feel

    // Helper: project any flat sky coordinate (sx, sy) onto the vaulted spherical sky dome
    const projectToSkyDome = (sx, sy) => {
      const u = THREE.MathUtils.clamp(sx / Math.max(0.01, totalW * 0.5), -1.25, 1.25);
      // Graceful curved horizon arch lift across the whole sky
      const archY = -u * u * archDrop;
      // Tangent angle of the arch curve so every glyph tilts radially toward the zenith overhead!
      const slope = (-2 * u * archDrop) / Math.max(0.01, totalW * 0.5);
      const tiltAngle = Math.atan(slope) * 0.82;

      // Rotate local vertical stroke around the dome radial slope (authentic upward-looking perspective!)
      const ca = Math.cos(tiltAngle);
      const sa = Math.sin(tiltAngle);
      const localDy = sy - baseUpOffset;
      const curvedX = sx - localDy * sa * 0.65;
      const curvedY = baseUpOffset + archY + localDy * ca * (1.0 - Math.abs(u) * 0.08);

      // Concave sphere wrap in depth (both left/right horizon wrap & upward overhead vault wrap)
      const v = THREE.MathUtils.clamp(localDy / Math.max(0.01, visH * 0.25), -1.4, 1.4);
      const dz = -(u * u * depthWrap + v * v * zenithWrap * 0.45);

      return planeCenter.clone()
        .addScaledVector(right, curvedX)
        .addScaledVector(up, curvedY)
        .addScaledVector(forward, dz);
    };

    const colArr = this.textFwGeo.attributes.aColor.array;
    const sizeArr = this.textFwGeo.attributes.aSize.array;
    const lifeArr = this.textFwGeo.attributes.aLife.array;

    const palette = this.currentTheme.fireworks.map((h) => new THREE.Color(h).offsetHSL(0, 0.18, 0.04));
    const gold = new THREE.Color('#ffd86e').multiplyScalar(1.26);
    const ivory = new THREE.Color('#fff6e2').multiplyScalar(1.12);

    this.textFwShells = [];
    let cursor = 0;
    const totalTokens = tokens.length;
    const ptsPerShell = Math.max(220, Math.min(720, Math.floor((this.textFwMax - 200) / totalTokens)));

    let shellGlobalIdx = 0;
    rows.forEach((rowTokens, rIdx) => {
      const cols = rowTokens.length;
      const slotW = totalW / Math.max(1, cols);
      const targetGlyphW = slotW * (isAsciiPhrase ? 0.88 : 0.82);
      const targetGlyphH = rows.length === 1
        ? Math.min(visH * 0.31, isAsciiPhrase ? slotW * 0.42 : slotW * 0.96)
        : Math.min(visH * 0.21, slotW * 0.84);

      const rowY = rows.length === 1
        ? baseUpOffset
        : baseUpOffset + (rIdx === 0 ? targetGlyphH * 0.64 : -targetGlyphH * 0.64);

      rowTokens.forEach((tok, cIdx) => {
        const lx = -totalW * 0.5 + slotW * (cIdx + 0.5);
        // Subtle organic height variation so it feels like real fired shells, not sterile CSS text!
        const jitterY = (Math.random() - 0.5) * 0.38;
        const centerWorld = projectToSkyDome(lx, rowY + jitterY);

        const pts = this._sampleGlyphPoints(tok, ptsPerShell, targetGlyphW, targetGlyphH);
        const launchDelay = shellGlobalIdx * 0.22; // Exciting rapid left-to-right BOOM-BOOM-BOOM wave!
        const flightTime = 0.78;
        const explodeAt = launchDelay + flightTime;

        const shellColor = palette[shellGlobalIdx % palette.length].clone().multiplyScalar(1.24);
        const shellObj = {
          idx: shellGlobalIdx,
          explodeAt,
          bursted: false,
          center: centerWorld.clone(),
          startSpark: cursor,
          sparkCount: pts.length,
          col: shellColor,
        };
        this.textFwShells.push(shellObj);

        // Launch the real rising firework rocket up straight to THIS character's exact dome detonation point!
        const launchPos = centerWorld.clone().addScaledVector(up, -visH * 0.52);
        const vx = (centerWorld.x - launchPos.x) / flightTime;
        const vy = (centerWorld.y - launchPos.y) / flightTime + 1.2 * flightTime;
        const vz = (centerWorld.z - launchPos.z) / flightTime;
        this.fwRockets.push({
          pos: launchPos,
          vel: new THREE.Vector3(vx, vy, vz),
          targetY: centerWorld.y,
          delay: launchDelay,
          sparkCount: 38,
          style: 'peony',
          silent: true,
          col: shellColor,
        });

        for (let i = 0; i < pts.length && cursor < this.textFwMax; i++, cursor++) {
          const [ox, oy] = pts[i];
          // Project EVERY INDIVIDUAL PARTICLE onto the concave spherical sky dome so
          // horizontal and vertical strokes warp smoothly with the round sky!
          const worldPt = projectToSkyDome(lx + ox, rowY + jitterY + oy)
            .addScaledVector(forward, (Math.random() - 0.5) * 0.35);
          const wOff = worldPt.sub(centerWorld);

          this.textFwCenter[cursor * 3] = centerWorld.x;
          this.textFwCenter[cursor * 3 + 1] = centerWorld.y;
          this.textFwCenter[cursor * 3 + 2] = centerWorld.z;

          this.textFwOffset[cursor * 3] = wOff.x;
          this.textFwOffset[cursor * 3 + 1] = wOff.y;
          this.textFwOffset[cursor * 3 + 2] = wOff.z;

          // Subtle natural outward drift + downward gravity droop right after bursting
          this.textFwDrift[cursor * 3] = ox * 0.03 + (Math.random() - 0.5) * 0.28;
          this.textFwDrift[cursor * 3 + 1] = oy * 0.02 - (0.3 + Math.random() * 0.72);
          this.textFwDrift[cursor * 3 + 2] = (Math.random() - 0.5) * 0.25;

          this.textFwPhase[cursor] = Math.random() * Math.PI * 2;
          this.textFwShellIdx[cursor] = shellGlobalIdx;

          // Warm golden-ivory-theme shell sparkle mix (each character gets its own harmonious glow!)
          const rMix = Math.random();
          const finalCol = rMix < 0.46 ? gold : rMix < 0.68 ? ivory : shellColor;
          colArr[cursor * 3] = finalCol.r;
          colArr[cursor * 3 + 1] = finalCol.g;
          colArr[cursor * 3 + 2] = finalCol.b;

          sizeArr[cursor] = 4.6 + Math.random() * 1.9;
          lifeArr[cursor] = 0;
        }
        shellGlobalIdx++;
      });
    });

    // Clear any unused buffer tail
    for (let i = cursor; i < this.textFwMax; i++) {
      lifeArr[i] = 0;
      sizeArr[i] = 0;
    }

    this.textFwCount = cursor;
    this.textFwActive = true;
    this.textFwAge = 0;
    this.textFwGeo.attributes.aColor.needsUpdate = true;
    this.textFwGeo.attributes.aSize.needsUpdate = true;
    this.textFwGeo.attributes.aLife.needsUpdate = true;

    if (this.callbacks.onTextFirework) this.callbacks.onTextFirework(clean);
  }

  _updateTextFireworks(dt, t) {
    if (!this.textFwActive) return;
    this.textFwAge += dt;

    const expandDur = 0.46;   // Fast authentic pyrotechnic outward burst straight into the glyph!
    const holdDur = 8.0;      // Extended screenshot-friendly hang time keeping strokes bright & crisp
    const fadeDur = 2.4;      // Soft willow ember dissolve
    const shellLifetime = expandDur + holdDur + fadeDur;

    const posArr = this.textFwGeo.attributes.position.array;
    const lifeArr = this.textFwGeo.attributes.aLife.array;
    const sizeArr = this.textFwGeo.attributes.aSize.array;

    let anyAlive = false;

    for (const sh of this.textFwShells) {
      const localAge = this.textFwAge - sh.explodeAt;
      if (localAge < 0) {
        anyAlive = true;
        continue;
      }

      if (!sh.bursted) {
        sh.bursted = true;
        // Authentic flash & boom SFX as THIS character shell explodes into the sky!
        this.sparkleBoost = Math.max(this.sparkleBoost, 1.0);
        if (this.callbacks.onFireworkBurst) this.callbacks.onFireworkBurst();

        // Crisp brief golden core flare right at detonation center
        for (let k = 0; k < 28; k++) {
          const a = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          const sp = 1.8 + Math.random() * 3.8;
          this._spawnSpark(
            sh.center.x, sh.center.y, sh.center.z,
            Math.sin(phi) * Math.cos(a) * sp,
            Math.cos(phi) * sp,
            Math.sin(phi) * Math.sin(a) * sp,
            sh.col, 4.4, 0.72, 1.6
          );
        }
      }

      if (localAge >= shellLifetime) {
        for (let i = sh.startSpark; i < sh.startSpark + sh.sparkCount; i++) {
          lifeArr[i] = 0;
        }
        continue;
      }

      anyAlive = true;
      const end = Math.min(this.textFwCount, sh.startSpark + sh.sparkCount);

      for (let i = sh.startSpark; i < end; i++) {
        const i3 = i * 3;
        const ph = this.textFwPhase[i];

        if (localAge < expandDur) {
          // Rapid natural outward firework explosion directly from the rocket apex into the character!
          const p = localAge / expandDur;
          const ease = 1 - Math.pow(1 - p, 3.6);
          posArr[i3] = this.textFwCenter[i3] + this.textFwOffset[i3] * ease;
          posArr[i3 + 1] = this.textFwCenter[i3 + 1] + this.textFwOffset[i3 + 1] * ease;
          posArr[i3 + 2] = this.textFwCenter[i3 + 2] + this.textFwOffset[i3 + 2] * ease;
          lifeArr[i] = Math.min(1.0, 0.65 + p * 0.45);
          sizeArr[i] = 6.2 - p * 1.1;
        } else if (localAge < expandDur + holdDur) {
          // Authentic lingering pyrotechnic hang: gentler drift so letters stay crisp for screenshots
          const h = (localAge - expandDur) / holdDur;
          const droop = h * h * 0.72;
          const expandMore = 1.0 + h * 0.045;
          posArr[i3] = this.textFwCenter[i3] + this.textFwOffset[i3] * expandMore + this.textFwDrift[i3] * h * 0.36;
          posArr[i3 + 1] = this.textFwCenter[i3 + 1] + this.textFwOffset[i3 + 1] * expandMore + this.textFwDrift[i3 + 1] * droop;
          posArr[i3 + 2] = this.textFwCenter[i3 + 2] + this.textFwOffset[i3 + 2] * expandMore + this.textFwDrift[i3 + 2] * h * 0.36;

          const twinkle = 0.78 + 0.28 * Math.sin(t * 8.5 + ph * 2.0);
          lifeArr[i] = Math.min(1.0, (1.0 - h * 0.14) * twinkle);
          sizeArr[i] = 3.85 + 0.75 * Math.sin(t * 6.0 + ph);

          // Delicate trailing ember flakes falling off the giant burning strokes
          if (Math.random() < 0.0014) {
            this._spawnSpark(
              posArr[i3], posArr[i3 + 1], posArr[i3 + 2],
              (Math.random() - 0.5) * 0.4, -0.9 - Math.random() * 1.0, 0,
              new THREE.Color('#ffda78').multiplyScalar(1.2), 2.8, 0.85, 1.8
            );
          }
        } else {
          // Soft dying embers falling into darkness (starts seamlessly from softened hold end offset)
          const fp = (localAge - expandDur - holdDur) / fadeDur;
          const totalH = 1.0 + fp * 0.65;
          const droop = 0.72 + fp * 0.95;
          posArr[i3] = this.textFwCenter[i3] + this.textFwOffset[i3] * (1.045 + fp * 0.08) + this.textFwDrift[i3] * (0.36 + fp * 0.4);
          posArr[i3 + 1] = this.textFwCenter[i3 + 1] + this.textFwOffset[i3 + 1] * (1.045 + fp * 0.08) + this.textFwDrift[i3 + 1] * droop;
          posArr[i3 + 2] = this.textFwCenter[i3 + 2] + this.textFwOffset[i3 + 2] * (1.045 + fp * 0.08) + this.textFwDrift[i3 + 2] * (0.36 + fp * 0.4);

          lifeArr[i] = Math.max(0, Math.pow(1 - fp, 1.35) * 0.82);
          sizeArr[i] = 3.9 * (1 - fp * 0.35);
        }
      }
    }

    this.textFwGeo.attributes.position.needsUpdate = true;
    this.textFwGeo.attributes.aLife.needsUpdate = true;
    this.textFwGeo.attributes.aSize.needsUpdate = true;

    if (!anyAlive) {
      this.textFwActive = false;
      if (this.callbacks.onSkyShowState) this.callbacks.onSkyShowState(false);
    }
  }

  _bindEvents() {
    this._onResize = () => {
      if (this.disposed) return;
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      this.renderer.setPixelRatio(this.pixelRatio);
      this.renderer.setSize(w, h);
      this.composer.setPixelRatio(this.pixelRatio);
      this.composer.setSize(w, h);
      this.bloomPass.setSize(w, h);
      this.treeMat.uniforms.uPixelRatio.value = this.pixelRatio;
      this.ribbonMat.uniforms.uPixelRatio.value = this.pixelRatio;
      this.fairyMat.uniforms.uPixelRatio.value = this.pixelRatio;
      this.snowMat.uniforms.uPixelRatio.value = this.pixelRatio;
      this.starfieldMat.uniforms.uPixelRatio.value = this.pixelRatio;
      this.fwMat.uniforms.uPixelRatio.value = this.pixelRatio;
      this.textFwMat.uniforms.uPixelRatio.value = this.pixelRatio;
      this.fountainMat.uniforms.uPixelRatio.value = this.pixelRatio;
    };

    this._onPointerDown = (e) => {
      this.pointerDownPos.set(e.clientX, e.clientY);
      this.lastInteractTime = this.elapsed;
      if (!this.hasInteracted) {
        this.hasInteracted = true;
        if (this.callbacks.onFirstInteract) this.callbacks.onFirstInteract();
      }
      this.controls.autoRotate = false;
    };

    this._onPointerMove = (e) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      this.windTarget.set(nx * 0.85, ny * 0.25);

      // Leave gentle interactive stardust trails across galaxy, spiral, and tree scenes
      if (this.hasInteracted && !this.isRealistic) {
        this._spawnCursorTrail(nx, -ny);
      }

      // Highlight clickable hanging ornaments AND blind-box gift boxes on hover
      if (this.treeParts && this.treeParts.group.visible) {
        this.raycaster.setFromCamera(new THREE.Vector2(nx, -ny), this.camera);
        const hits = this.raycaster.intersectObjects(this.treeParts.getInteractiveMeshes(), true);
        const partItem = hits.length > 0 ? hits[0].object.userData.partItem : null;
        this.treeParts.setHovered(partItem);
        const overGift = !partItem && this.giftsGroup.visible && this.raycaster.intersectObjects(this.giftsGroup.children, true).length > 0;
        this.canvas.style.cursor = partItem || overGift ? 'pointer' : 'grab';
      } else {
        const overGift = this.giftsGroup.visible && (() => {
          this.raycaster.setFromCamera(new THREE.Vector2(nx, -ny), this.camera);
          return this.raycaster.intersectObjects(this.giftsGroup.children, true).length > 0;
        })();
        this.canvas.style.cursor = overGift ? 'pointer' : 'grab';
      }
    };

    this._onPointerUp = (e) => {
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (dist > 6) return; // Dragged orbit, not a click

      this.pointerNDC.x = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      this.pointerNDC.y = -(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1;

      const now = performance.now();
      const isDoubleTap = now - this.lastTapTime < 310;
      this.lastTapTime = now;

      this.raycaster.setFromCamera(this.pointerNDC, this.camera);

      // 0) Interactive hanging ornaments: apples, bells, bulbs & candy canes!
      if (this.treeParts && this.treeParts.group.visible) {
        const partHits = this.raycaster.intersectObjects(this.treeParts.getInteractiveMeshes(), true);
        if (partHits.length > 0 && partHits[0].object.userData.partItem) {
          this.treeParts.interact(
            partHits[0].object.userData.partItem,
            (x, y, z, vx, vy, vz, col, sz, life, g) => this._spawnSpark(x, y, z, vx, vy, vz, col, sz, life, g)
          );
          return;
        }
      }

      // 1) Click the top Bethlehem star → Crown blessing starlight shower!
      const starDist = this.raycaster.ray.distanceToPoint(this.starGroup.position);
      if (starDist < 1.15) {
        this.triggerStarBlessing();
        return;
      }

      // 2) Click any gift box (available in tree, realistic, galaxy & spiral!)
      if (this.giftsGroup.visible) {
        const giftHits = this.raycaster.intersectObjects(this.giftsGroup.children, true);
        if (giftHits.length > 0) {
          let node = giftHits[0].object;
          while (node && node.userData.giftIndex === undefined && node.parent) {
            node = node.parent;
          }
          if (node && node.userData.giftIndex !== undefined) {
            this.triggerGiftSurprise(this.giftItems[node.userData.giftIndex]);
            return;
          }
        }
      }

      // 3) Scene-specific click interactions!
      const treeHits = this.raycaster.intersectObject(this.hitCone, false);
      if (this.mode === 'galaxy' && !isDoubleTap) {
        const planeDist = this.camera.position.distanceTo(this.controls.target);
        const pt = new THREE.Vector3();
        this.raycaster.ray.at(planeDist * 0.9, pt);
        this.triggerGalaxyPulse(pt);
        return;
      }
      if (this.mode === 'spiral' && treeHits.length > 0) {
        this.triggerVortexSurge();
        return;
      }
      if (this.mode === 'realistic' && treeHits.length > 0) {
        this.triggerRealisticSnowShake(treeHits[0].point);
        return;
      }
      if (treeHits.length > 0) {
        // Particle tree: upward shockwave + sparkling local burst at click point
        this.triggerRipple();
        const pt = treeHits[0].point;
        const col = new THREE.Color(this.currentTheme.warm).multiplyScalar(1.32);
        for (let i = 0; i < 34; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 0.8 + Math.random() * 2.2;
          this._spawnSpark(pt.x, pt.y, pt.z, Math.cos(a) * sp, 0.8 + Math.random() * 1.8, Math.sin(a) * sp, col, 3.2, 0.95, 1.4);
        }
      } else if (isDoubleTap) {
        this.launchFireworks(6);
      } else {
        // Gentle ripple when tapping ground/sky
        this.rippleRadius = 0.6;
        this.rippleIntensity = 0.65;
      }
    };

    this._onDblClick = (e) => {
      // Desktop double-click anywhere in sky launches grand fireworks finale
      this.pointerNDC.x = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      this.pointerNDC.y = -(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const hitTree = this.raycaster.intersectObject(this.hitCone, false).length > 0;
      if (!hitTree) this.launchFireworks(6);
    };

    window.addEventListener('resize', this._onResize);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('dblclick', this._onDblClick);
  }

  _updateThemeColors(dt) {
    const k = Math.min(1, dt * 3.2);
    for (const key of Object.keys(this.colorsLive)) {
      this.colorsLive[key].lerp(this.colorTargets[key], k);
    }

    const c = this.colorsLive;
    this.scene.fog.color.copy(c.fogColor);

    this.skyMat.uniforms.uSkyTop.value.copy(c.skyTop);
    this.skyMat.uniforms.uSkyMid.value.copy(c.skyMid);
    this.skyMat.uniforms.uSkyBottom.value.copy(c.skyBottom);
    this.skyMat.uniforms.uAuroraA.value.copy(c.auroraA);
    this.skyMat.uniforms.uAuroraB.value.copy(c.auroraB);

    this.treeMat.uniforms.uColorCore.value.copy(c.core);
    this.treeMat.uniforms.uColorTip.value.copy(c.tip);
    this.treeMat.uniforms.uColorWarm.value.copy(c.warm);
    this.treeMat.uniforms.uColorAccent.value.copy(c.accent);
    this.treeMat.uniforms.uColorSnow.value.copy(c.snow);

    this.ribbonMat.uniforms.uRibbonA.value.copy(c.ribbonA);
    this.ribbonMat.uniforms.uRibbonB.value.copy(c.ribbonB);
    this.ribbonMat.uniforms.uColorSnow.value.copy(c.snow);

    this.fairyMat.uniforms.uRibbonA.value.copy(c.warm);
    this.fairyMat.uniforms.uRibbonB.value.copy(c.accent);
    this.fairyMat.uniforms.uColorSnow.value.copy(c.snow);

    this.floorMat.uniforms.uFloorGlow.value.copy(c.floorGlow);
    this.floorMat.uniforms.uColorWarm.value.copy(c.warm);
    this.floorMat.uniforms.uFogColor.value.copy(c.fogColor);

    this.snowMat.uniforms.uColorSnow.value.copy(c.snow);

    this.starMat.color.copy(c.star);
    this.starMat.emissive.copy(c.starGlow);
    this.haloMat.color.copy(c.star);
    this.flareMat.uniforms.uStarColor.value.copy(c.star);
    this.flareMat.uniforms.uGlowColor.value.copy(c.starGlow);

    this.baseHaloMat.color.copy(c.warm);
    this.coreLight.color.copy(c.warm);
    this.starLight.color.copy(c.starGlow);
  }

  _updateOrnaments(t) {
    const mg = this.morphGalaxy;
    const ms = this.morphSpiral;
    const easeG = mg * mg * (3 - 2 * mg);
    const easeS = ms * ms * (3 - 2 * ms);
    const tmp = new THREE.Vector3();

    for (let i = 0; i < this.baubleCount; i++) {
      const d = this.baubleData[i];
      tmp.copy(d.pos).lerp(d.galPos, easeG).lerp(d.spiPos, easeS);

      // Rotate gently in galaxy/spiral mode to stay synchronized with shader particles
      if (easeG > 0.01) {
        const a = t * 0.08 * easeG;
        const x = tmp.x * Math.cos(a) - tmp.z * Math.sin(a);
        const z = tmp.x * Math.sin(a) + tmp.z * Math.cos(a);
        tmp.set(x, tmp.y, z);
      }
      if (easeS > 0.01) {
        const a = -t * 0.52 * easeS;
        const x = tmp.x * Math.cos(a) - tmp.z * Math.sin(a);
        const z = tmp.x * Math.sin(a) + tmp.z * Math.cos(a);
        tmp.set(x, tmp.y, z);
      }

      const breathe = 1 + 0.06 * Math.sin(t * 1.8 + d.phase);
      const shrink = 1 - Math.max(easeG, easeS) * 0.28;
      this.dummy.position.copy(tmp);
      this.dummy.rotation.set(0, t * 0.35 + d.phase, Math.sin(t + d.phase) * 0.06);
      this.dummy.scale.setScalar(d.scale * breathe * shrink);
      this.dummy.updateMatrix();
      this.baubleMesh.setMatrixAt(i, this.dummy.matrix);
      this.capMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.baubleMesh.instanceMatrix.needsUpdate = true;
    this.capMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.crystalCount; i++) {
      const d = this.crystalData[i];
      tmp.copy(d.pos).lerp(d.galPos, easeG).lerp(d.spiPos, easeS);
      this.dummy.position.copy(tmp);
      this.dummy.position.y += Math.sin(t * 1.5 + d.phase) * 0.05;
      this.dummy.rotation.set(0.1 * Math.sin(t + d.phase), t * 0.9 + d.phase, 0.1 * Math.cos(t + d.phase));
      this.dummy.scale.setScalar(d.scale * (1 - Math.max(easeG, easeS) * 0.22));
      this.dummy.updateMatrix();
      this.crystalMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.crystalMesh.instanceMatrix.needsUpdate = true;
  }

  _updateEffects(dt, t) {
    // Smooth morph targets
    const morphRate = Math.min(1, dt * 1.75);
    this.morphGalaxy += (this.targetGalaxy - this.morphGalaxy) * morphRate;
    this.morphSpiral += (this.targetSpiral - this.morphSpiral) * morphRate;
    this.treeMat.uniforms.uMorphGalaxy.value = this.morphGalaxy;
    this.treeMat.uniforms.uMorphSpiral.value = this.morphSpiral;
    this.ribbonMat.uniforms.uMorphGalaxy.value = this.morphGalaxy;
    this.ribbonMat.uniforms.uMorphSpiral.value = this.morphSpiral;
    this.fairyMat.uniforms.uMorphGalaxy.value = this.morphGalaxy;
    this.fairyMat.uniforms.uMorphSpiral.value = this.morphSpiral;

    // Spring-damped kinetic animations for interactive gift boxes & realistic tree shake
    for (const g of this.giftItems) {
      if (g.bounce > 0.001 || Math.abs(g.bounceVel) > 0.01) {
        g.bounceVel -= 26.0 * dt;
        g.bounce += g.bounceVel * dt;
        if (g.bounce <= 0) {
          g.bounce = 0;
          g.bounceVel = Math.abs(g.bounceVel) > 0.6 ? -g.bounceVel * 0.34 : 0;
        }
        g.unit.position.y = g.bounce;
      }
      if (Math.abs(g.rotVel) > 0.01) {
        g.unit.rotation.y += g.rotVel * dt;
        g.rotVel *= Math.pow(0.08, dt);
      }
    }

    // Spring-damped gentle branch shake after clicking the realistic spruce
    this.treeShakeVel -= this.treeShakeAngle * 28.0 * dt;
    this.treeShakeVel *= Math.pow(0.08, dt);
    this.treeShakeAngle += this.treeShakeVel * dt;

    // Accumulate smooth speed boosts for Galaxy supernova & Vortex turbo surge
    this.galaxySpinBoost *= Math.pow(0.18, dt);
    this.vortexBoost *= Math.pow(0.22, dt);
    this.galaxyTimeOffset += dt * this.galaxySpinBoost * 1.4;
    this.vortexTimeOffset += dt * this.vortexBoost * 1.6;
    this.treeMat.uniforms.uTime.value = t + (this.mode === 'galaxy' ? this.galaxyTimeOffset : this.mode === 'spiral' ? this.vortexTimeOffset : 0);
    this.ribbonMat.uniforms.uTime.value = t + (this.mode === 'spiral' ? this.vortexTimeOffset : 0);
    this.fairyMat.uniforms.uTime.value = t + (this.mode === 'spiral' ? this.vortexTimeOffset : 0);

    // Smooth gift & trunk visibility fade cleanly during full galaxy explosion
    if (!this.isRealistic) {
      const morphAmt = Math.max(this.morphGalaxy, this.morphSpiral);
      const solidFactor = Math.max(0.0, 1.0 - morphAmt * 1.15);
      this.giftsGroup.scale.setScalar(0.84 + solidFactor * 0.16);
      this.trunk.visible = solidFactor > 0.04;
      this.trunk.scale.setScalar(Math.max(0.001, solidFactor));
    } else {
      this.realisticTree.update(t, this.wavePos, this.waveIntensity);
      if (Math.abs(this.treeShakeAngle) > 0.0005) {
        this.realisticTree.group.rotation.z += this.treeShakeAngle;
      }
    }

    // Shockwave ring travel
    if (this.waveActive) {
      this.wavePos += dt * 0.88;
      this.waveIntensity *= Math.pow(0.28, dt);
      if (this.wavePos > 1.45) {
        this.waveActive = false;
        this.waveIntensity = 0;
        this.wavePos = -0.5;
      }
    }
    this.rippleRadius += dt * 6.5;
    this.rippleIntensity *= Math.pow(0.18, dt);
    this.sparkleBoost *= Math.pow(0.14, dt);

    this.treeMat.uniforms.uWavePos.value = this.wavePos;
    this.treeMat.uniforms.uWaveIntensity.value = this.waveIntensity;
    this.treeMat.uniforms.uSparkleBoost.value = this.sparkleBoost;
    this.ribbonMat.uniforms.uWavePos.value = this.wavePos;
    this.ribbonMat.uniforms.uWaveIntensity.value = this.waveIntensity;
    this.fairyMat.uniforms.uWavePos.value = this.wavePos;
    this.fairyMat.uniforms.uWaveIntensity.value = this.waveIntensity;
    this.floorMat.uniforms.uRippleRadius.value = this.rippleRadius;
    this.floorMat.uniforms.uRippleIntensity.value = this.rippleIntensity;

    // Wind smooth interpolation
    this.windCurrent.lerp(this.windTarget, Math.min(1, dt * 1.5));
    this.snowMat.uniforms.uWind.value.copy(this.windCurrent);

    // Star topper animation & billboarding flare
    const starFloat = Math.sin(t * 1.5) * 0.08;
    const starGalaxyY = 4.2 + starFloat;
    this.starGroup.position.y = THREE.MathUtils.lerp(STAR_Y + starFloat, starGalaxyY, this.morphGalaxy);
    this.starMesh.rotation.y = t * 0.42;
    this.starMeshCross.rotation.y = t * 0.42 + Math.PI / 2;
    this.starCore.rotation.y = -t * 1.1;
    this.starCore.rotation.x = t * 0.7;
    this.haloRing1.rotation.z = t * 0.55;
    this.haloRing2.rotation.z = -t * 0.38;
    this.flareMesh.quaternion.copy(this.camera.quaternion);
    this.flareMat.uniforms.uTime.value = t;
    this.flareMat.uniforms.uBoost.value = this.sparkleBoost + this.waveIntensity * 0.4;

    this.coreLight.intensity = 2.0 + Math.sin(t * 1.9) * 0.35 + this.waveIntensity * 1.6;
    this.starLight.intensity = 1.9 + Math.sin(t * 2.5) * 0.35 + this.sparkleBoost * 1.2;

    // Crown golden spark fountain
    const fPos = this.fountainPoints.geometry.attributes.position.array;
    const fLife = this.fountainPoints.geometry.attributes.aLife.array;
    const fCol = this.fountainPoints.geometry.attributes.aColor.array;
    for (let i = 0; i < this.fountainSeed.length; i++) {
      const s = this.fountainSeed[i];
      s.age += dt * s.speed;
      if (s.age >= 1) {
        s.age = 0;
        s.angle = Math.random() * Math.PI * 2;
      }
      const p = s.age;
      const rad = Math.sin(p * Math.PI * 0.85) * s.spread * (1 + this.morphGalaxy * 1.2);
      const swirlA = s.angle + p * 2.4 + t * 0.2;
      fPos[i * 3] = Math.cos(swirlA) * rad;
      fPos[i * 3 + 1] = this.starGroup.position.y + p * 2.45;
      fPos[i * 3 + 2] = Math.sin(swirlA) * rad;
      fLife[i] = Math.sin(p * Math.PI) * 0.88;
      fCol[i * 3] = this.colorsLive.star.r;
      fCol[i * 3 + 1] = this.colorsLive.star.g;
      fCol[i * 3 + 2] = this.colorsLive.star.b;
    }
    this.fountainPoints.geometry.attributes.position.needsUpdate = true;
    this.fountainPoints.geometry.attributes.aLife.needsUpdate = true;
    this.fountainPoints.geometry.attributes.aColor.needsUpdate = true;

    // Orbiting saved wish stars
    for (const ws of this.wishStars) {
      ws.angle += dt * ws.speed;
      const x = Math.cos(ws.angle) * ws.radius;
      const z = Math.sin(ws.angle) * ws.radius;
      const y = this.starGroup.position.y + ws.heightOffset + Math.sin(t * 1.4 + ws.angle) * 0.22;
      ws.group.position.set(x, y, z);
      ws.flare.quaternion.copy(this.camera.quaternion);
      ws.flare.material.uniforms.uTime.value = t;
    }

    // Active spiraling wish comets
    for (let i = this.wishComets.length - 1; i >= 0; i--) {
      const wc = this.wishComets[i];
      wc.age += dt;
      const u = Math.min(1, wc.age / wc.duration);
      const ease = u * u * (3 - 2 * u);
      const ang = wc.startAngle + ease * Math.PI * 5.0;
      const r = (1 - ease) * 3.85 + 0.15;
      const y = 0.5 + ease * (STAR_Y - 0.5);
      const cx = Math.cos(ang) * r;
      const cz = Math.sin(ang) * r;

      // Emit lush golden comet trail sparks
      for (let s = 0; s < 5; s++) {
        this._spawnSpark(
          cx + (Math.random() - 0.5) * 0.12,
          y + (Math.random() - 0.5) * 0.12,
          cz + (Math.random() - 0.5) * 0.12,
          (Math.random() - 0.5) * 0.9,
          -0.2 + Math.random() * 0.6,
          (Math.random() - 0.5) * 0.9,
          wc.col,
          2.8 + Math.random() * 1.8,
          0.75 + Math.random() * 0.35,
          0.6
        );
      }

      if (u >= 1) {
        // Crown starburst arrival!
        this._detonateFirework(new THREE.Vector3(0, STAR_Y, 0), null, 110);
        this.triggerRipple({ silent: true });
        this._createOrbitingWishStar(wc.text, wc.col);
        if (this.callbacks.onWishArrived) this.callbacks.onWishArrived(wc.text);
        this.wishComets.splice(i, 1);
      }
    }

    // Shooting stars streaking gracefully across midnight sky
    if (t > this.nextShootTime) {
      this._spawnShootingStar();
      this.nextShootTime = t + 4.8 + Math.random() * 5.2;
    }
    for (let i = this.shootingStars.length - 1; i >= 0; i--) {
      const ss = this.shootingStars[i];
      ss.age += dt;
      ss.pos.addScaledVector(ss.vel, dt);
      const col = new THREE.Color('#fff7e6');
      for (let s = 0; s < 2; s++) {
        this._spawnSpark(
          ss.pos.x + (Math.random() - 0.5) * 0.08,
          ss.pos.y + (Math.random() - 0.5) * 0.08,
          ss.pos.z + (Math.random() - 0.5) * 0.08,
          -ss.vel.x * 0.05,
          -ss.vel.y * 0.05,
          0,
          col,
          2.1 + Math.random() * 1.1,
          0.55,
          0.0
        );
      }
      if (ss.age >= ss.maxAge) this.shootingStars.splice(i, 1);
    }

    // Subtle ambient festival fireworks gently blooming every few seconds
    if (t > this.nextAmbientFirework) {
      this.nextAmbientFirework = t + 4.8 + Math.random() * 3.6;
      const side = Math.random() > 0.5 ? 1 : -1;
      const burstCount = Math.random() > 0.45 ? 2 : 1;
      for (let b = 0; b < burstCount; b++) {
        const s = b === 0 ? side : -side;
        this.fwRockets.push({
          pos: new THREE.Vector3(s * (3.2 + Math.random() * 2.2), 0.6, -4.8 - Math.random() * 3.0),
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.5, 13.8 + Math.random() * 1.6, 0),
          targetY: 8.6 + Math.random() * 2.8,
          delay: b * 0.28,
          sparkCount: 165,
          style: b === 0 ? 'willow' : 'double',
          silent: true,
          col: new THREE.Color(this.currentTheme.fireworks[Math.floor(Math.random() * this.currentTheme.fireworks.length)]),
        });
      }
    }

    // Firework rockets climbing into the sky with lush golden comet tails
    for (let i = this.fwRockets.length - 1; i >= 0; i--) {
      const rk = this.fwRockets[i];
      if (rk.delay > 0) {
        rk.delay -= dt;
        continue;
      }
      rk.pos.addScaledVector(rk.vel, dt);
      rk.vel.y -= 2.4 * dt;

      for (let s = 0; s < 4; s++) {
        this._spawnSpark(
          rk.pos.x + (Math.random() - 0.5) * 0.1,
          rk.pos.y,
          rk.pos.z + (Math.random() - 0.5) * 0.1,
          (Math.random() - 0.5) * 0.55,
          -1.4,
          (Math.random() - 0.5) * 0.55,
          rk.col,
          2.6 + Math.random() * 0.8,
          0.52,
          1.1
        );
      }

      if (rk.pos.y >= rk.targetY || rk.vel.y <= 1.2) {
        this._detonateFirework(rk.pos, null, rk.sparkCount || 220, rk.style || null, rk.silent || false);
        this.fwRockets.splice(i, 1);
      }
    }

    // Secondary crackling glitter pops around fading bursts
    for (let i = this.fwCrackles.length - 1; i >= 0; i--) {
      const ck = this.fwCrackles[i];
      ck.delay -= dt;
      if (ck.delay <= 0) {
        for (let s = 0; s < 16; s++) {
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          const speed = 1.2 + Math.random() * 2.0;
          this._spawnSpark(
            ck.pos.x,
            ck.pos.y,
            ck.pos.z,
            Math.sin(phi) * Math.cos(theta) * speed,
            Math.cos(phi) * speed,
            Math.sin(phi) * Math.sin(theta) * speed,
            ck.col,
            2.4 + Math.random() * 1.4,
            0.65 + Math.random() * 0.35,
            1.6
          );
        }
        this.fwCrackles.splice(i, 1);
      }
    }

    // Update GPU spark particle pool
    const posArr = this.fwGeo.attributes.position.array;
    const lifeArr = this.fwGeo.attributes.aLife.array;
    let dirty = false;
    const drag = Math.pow(0.42, dt);

    for (let i = 0; i < this.fwPoolSize; i++) {
      if (lifeArr[i] <= 0) continue;
      dirty = true;
      this.fwAge[i] += dt;
      const u = this.fwAge[i] / Math.max(0.01, this.fwMaxLife[i]);
      if (u >= 1) {
        lifeArr[i] = 0;
        continue;
      }
      this.fwVel[i * 3] *= drag;
      this.fwVel[i * 3 + 1] = this.fwVel[i * 3 + 1] * drag - this.fwGravity[i] * dt;
      this.fwVel[i * 3 + 2] *= drag;

      posArr[i * 3] += this.fwVel[i * 3] * dt;
      posArr[i * 3 + 1] += this.fwVel[i * 3 + 1] * dt;
      posArr[i * 3 + 2] += this.fwVel[i * 3 + 2] * dt;

      lifeArr[i] = Math.pow(1 - u, 1.05);
    }

    if (dirty) {
      this.fwGeo.attributes.position.needsUpdate = true;
      this.fwGeo.attributes.aLife.needsUpdate = true;
      this.fwGeo.attributes.aColor.needsUpdate = true;
      this.fwGeo.attributes.aSize.needsUpdate = true;
    }

    this._updateTextFireworks(dt, t);

    if (this.treeParts) {
      this.treeParts.update(
        dt,
        t,
        this.isRealistic ? 0.08 : 0.02,
        (x, y, z, vx, vy, vz, col, sz, life, g) => this._spawnSpark(x, y, z, vx, vy, vz, col, sz, life, g)
      );
    }

    // Resume gentle auto-rotation smoothly after user idles for 4.5s
    if (!this.controls.autoRotate && this.elapsed - this.lastInteractTime > 4.5) {
      this.controls.autoRotate = true;
    }
  }

  _animate() {
    if (this.disposed) return;
    requestAnimationFrame(() => this._animate());

    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;
    const t = this.elapsed;

    this.skyMat.uniforms.uTime.value = t;
    this.starfieldMat.uniforms.uTime.value = t;
    this.treeMat.uniforms.uTime.value = t;
    this.ribbonMat.uniforms.uTime.value = t;
    this.fairyMat.uniforms.uTime.value = t;
    this.floorMat.uniforms.uTime.value = t;
    this.snowMat.uniforms.uTime.value = t;

    this._updateThemeColors(dt);
    this._updateOrnaments(t);
    this._updateEffects(dt, t);

    this.controls.update();
    this.composer.render();
  }

  dispose() {
    this.disposed = true;
    window.removeEventListener('resize', this._onResize);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
    this.canvas.removeEventListener('dblclick', this._onDblClick);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
