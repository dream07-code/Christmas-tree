import * as THREE from 'three';

// Procedural photorealistic Nordmann fir / snow-dusted spruce Christmas tree builder.
// Zero external image assets — all foliage sprays, bark, snow ground, and env reflections
// are synthesized cleanly on offscreen canvases at startup.

function createRng(seed = 20261224) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// High-detail alpha-cutout pine bough spray texture with individually painted needles,
// woody stem, inner shadow depth, and delicate snow dusting at outer tips.
function createPineBoughTexture(snowAmount = 0.55) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const rand = createRng(42077);

  // Subtle helper to draw one feathered conifer branchlet of needles
  function drawTwig(x0, y0, angle, length, width, depth = 0) {
    const x1 = x0 + Math.cos(angle) * length;
    const y1 = y0 + Math.sin(angle) * length;

    // Needles along both sides of the twig
    const steps = Math.max(10, Math.floor(length * 0.42));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const bx = x0 + (x1 - x0) * t;
      const by = y0 + (y1 - y0) * t;
      const taper = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.92) * 0.78 + 0.28;
      const nLen = width * taper * (0.78 + rand() * 0.42);

      for (const side of [-1, 1]) {
        // Fan forward slightly as needles move toward tip
        const nAng = angle + side * (0.95 - t * 0.36 + (rand() - 0.5) * 0.24);
        const nx = bx + Math.cos(nAng) * nLen;
        const ny = by + Math.sin(nAng) * nLen;

        // Rich realistic spruce shading: deeper near base/center, brighter emerald at tips
        const light = 0.24 + t * 0.44 + (rand() - 0.5) * 0.16 - depth * 0.04;
        const r = Math.round(16 + light * 32);
        const g = Math.round(44 + light * 74);
        const b = Math.round(30 + light * 42);

        ctx.strokeStyle = `rgb(${r},${g},${b})`;
        ctx.lineWidth = Math.max(1.8, 3.6 - depth * 0.9 + rand() * 1.4);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        // Delicate frost/snow dusting on outer needle tips
        if (t > 0.35 && rand() < snowAmount * (0.28 + t * 0.34)) {
          const sx = bx + (nx - bx) * (0.52 + rand() * 0.22);
          const sy = by + (ny - by) * (0.52 + rand() * 0.22);
          ctx.strokeStyle = `rgba(232, 240, 248, ${0.58 + rand() * 0.32})`;
          ctx.lineWidth = 2.0 + rand() * 1.8;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(nx, ny);
          ctx.stroke();
        }
      }
    }

    // Woody dark-brown central stem
    ctx.strokeStyle = depth === 0 ? '#3e2718' : '#4a3120';
    ctx.lineWidth = Math.max(2.0, 5.8 - depth * 2.2);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  // Build lush overlapping lateral sub-boughs radiating from main central spine
  const cx = size * 0.5;
  const startY = size * 0.94;
  const trunkLen = size * 0.84;

  // Back/side lush shoots first for real depth
  for (let i = 0; i < 8; i++) {
    const t = 0.1 + (i / 8) * 0.78;
    const py = startY - trunkLen * t;
    const span = (1 - t * 0.68) * size * 0.41;
    const tilt = 0.55 + t * 0.25;
    for (const side of [-1, 1]) {
      const ang = -Math.PI / 2 + side * (Math.PI / 2 - tilt + (rand() - 0.5) * 0.14);
      drawTwig(cx + side * 2, py, ang, span * (0.85 + rand() * 0.25), 24 + (1 - t) * 16, 1);
    }
  }

  // Primary central leading shoot on top
  drawTwig(cx, startY, -Math.PI / 2, trunkLen, 36, 0);

  // Soft snow clusters gently nestled near the front edge of outer boughs
  if (snowAmount > 0.1) {
    for (let i = 0; i < 26; i++) {
      const rx = cx + (rand() - 0.5) * size * 0.68;
      const ry = size * (0.14 + rand() * 0.62);
      const rad = 5 + rand() * 14;
      const grad = ctx.createRadialGradient(rx, ry, 0.5, rx, ry, rad);
      grad.addColorStop(0, `rgba(242, 247, 255, ${0.42 * snowAmount})`);
      grad.addColorStop(1, 'rgba(242, 247, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Procedural woody fir bark texture
function createBarkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const rand = createRng(9911);

  ctx.fillStyle = '#362216';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 220; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const h = 18 + rand() * 64;
    const w = 2 + rand() * 6;
    const shade = rand();
    ctx.fillStyle = shade > 0.5 ? `rgba(76, 48, 30, ${0.28 + rand() * 0.25})` : `rgba(22, 13, 8, ${0.35 + rand() * 0.3})`;
    ctx.fillRect(x, y, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Soft sparkling winter snow ground texture + radial alpha fade so it melts seamlessly into horizon sky
function createSnowGroundTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = createRng(5150);

  // Soft snow center lighting fading gently outward (warm glow right under the tree)
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, '#c8c4bc');
  grad.addColorStop(0.24, '#e6eef8');
  grad.addColorStop(0.5, '#7e8fa8');
  grad.addColorStop(0.85, '#2d3b54');
  grad.addColorStop(1, '#121a2a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Soft dark ambient-occlusion contact shadow directly under tree canopy & gift ring
  const ao = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size * 0.22);
  ao.addColorStop(0, 'rgba(18, 22, 32, 0.58)');
  ao.addColorStop(0.55, 'rgba(18, 22, 32, 0.34)');
  ao.addColorStop(1, 'rgba(18, 22, 32, 0)');
  ctx.fillStyle = ao;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.22, 0, Math.PI * 2);
  ctx.fill();

  // Soft snowdrift mottling
  for (let i = 0; i < 95; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 58;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const bright = rand() > 0.45;
    g.addColorStop(0, bright ? 'rgba(240,246,255,0.14)' : 'rgba(54,68,94,0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Delicate crystalline snow glints
  for (let i = 0; i < 720; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const alpha = 0.2 + rand() * 0.65;
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSnowAlphaMap() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.14, size / 2, size / 2, size * 0.49);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.55, '#d8d8d8');
  g.addColorStop(0.78, '#4a4a4a');
  g.addColorStop(1, '#000000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

// Procedural warm-holiday environment map so metallic baubles & gold garlands show
// realistic specular light reflections instead of flat dark metal!
export function createHolidayEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Deep midnight-blue base sky gradient
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#101d38');
  bg.addColorStop(0.5, '#1d2b44');
  bg.addColorStop(0.8, '#281e1a');
  bg.addColorStop(1, '#0e1420');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Soft studio/holiday warm incandescent bokeh reflections around the horizon
  const spots = [
    { x: 96, y: 118, r: 58, col: 'rgba(255, 224, 160, 0.85)' },
    { x: 256, y: 86, r: 70, col: 'rgba(255, 240, 200, 0.92)' },
    { x: 410, y: 122, r: 54, col: 'rgba(255, 206, 138, 0.78)' },
    { x: 180, y: 50, r: 42, col: 'rgba(170, 215, 255, 0.65)' },
    { x: 340, y: 60, r: 40, col: 'rgba(190, 230, 255, 0.55)' },
    { x: 64, y: 170, r: 34, col: 'rgba(255, 190, 110, 0.55)' },
    { x: 300, y: 162, r: 44, col: 'rgba(255, 214, 148, 0.6)' },
    { x: 460, y: 165, r: 38, col: 'rgba(255, 232, 180, 0.5)' },
  ];
  for (const s of spots) {
    const g = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, s.r);
    g.addColorStop(0, s.col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const equirect = new THREE.CanvasTexture(canvas);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;
  const envRT = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();
  return envRT.texture;
}

// Gently arched pine bough card geometry pivoted at its inner stem base
function createArchedBoughGeometry() {
  const geo = new THREE.PlaneGeometry(1.18, 1.38, 3, 5);
  // Shift pivot to stem base (bottom center)
  geo.translate(0, 0.64, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = Math.min(1, Math.max(0, y / 1.38));
    // Natural graceful downward droop & subtle V-cup cross-section
    const droop = -0.34 * u * u;
    const cup = -Math.abs(x) * 0.14;
    pos.setZ(i, droop + cup);
  }
  geo.rotateX(-Math.PI / 2); // Extend outward along -Z/forward
  geo.computeVertexNormals();
  return geo;
}

// Build a sculpted 3D velvet ribbon bow (twin loops + center knot + draped tails)
function createVelvetBow(material) {
  const bow = new THREE.Group();
  const loopGeo = new THREE.TorusGeometry(0.16, 0.048, 10, 22);
  loopGeo.scale(1.25, 0.78, 0.52);

  const l1 = new THREE.Mesh(loopGeo, material);
  l1.position.set(-0.17, 0.04, 0);
  l1.rotation.z = 0.28;
  const l2 = new THREE.Mesh(loopGeo, material);
  l2.position.set(0.17, 0.04, 0);
  l2.rotation.z = -0.28;

  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), material);
  knot.scale.set(1.1, 0.92, 0.78);

  const tailGeo = new THREE.BoxGeometry(0.085, 0.44, 0.018);
  tailGeo.translate(0, -0.22, 0);
  const t1 = new THREE.Mesh(tailGeo, material);
  t1.position.set(-0.06, -0.02, 0.01);
  t1.rotation.set(0.12, 0, -0.26);
  const t2 = new THREE.Mesh(tailGeo, material);
  t2.position.set(0.06, -0.02, 0.01);
  t2.rotation.set(0.12, 0, 0.26);

  bow.add(l1, l2, knot, t1, t2);
  return bow;
}

// Build a realistic small tiered pinecone mesh
function createPineconeGeometry() {
  const geo = new THREE.ConeGeometry(0.075, 0.22, 7, 3);
  geo.rotateX(Math.PI);
  return geo;
}

// Helper for realistic spruce outer envelope radius
function realTreeRadius(t) {
  return 3.25 * Math.pow(Math.max(0.03, 1 - t), 0.92);
}

export class RealisticChristmasTree {
  constructor(initialTheme) {
    this.group = new THREE.Group();
    this.group.visible = false;

    this.treeHeight = 8.0;
    this.treeBaseY = 0.72;
    this.dummy = new THREE.Object3D();

    this.foliageTexture = createPineBoughTexture(0.55);
    this.barkTexture = createBarkTexture();
    this.snowTexture = createSnowGroundTexture();
    this.snowAlphaMap = createSnowAlphaMap();

    this.bulbData = [];
    this.baseLightIntensity = 1.0;

    this._buildSnowGround();
    this._buildTrunk();
    this._buildFoliage();
    this._buildTinselGarlands();
    this._buildWarmStringBulbs();
    this._buildOrnaments();
    this._buildPinecones();
    this._buildVelvetBows();
    this._buildInnerTreeLights();

    this.applyTheme(initialTheme);
  }

  _buildSnowGround() {
    // Gently mounded snowy courtyard blanket seamlessly fading into horizon sky
    const geo = new THREE.CircleGeometry(15.5, 96);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      const mound = Math.exp(-r * r * 0.045) * 0.14;
      const drift = Math.sin(x * 0.45) * Math.cos(z * 0.42) * 0.05 * Math.min(1, r / 3.5);
      pos.setY(i, mound + drift - 0.02);
    }
    geo.computeVertexNormals();

    this.snowGroundMat = new THREE.MeshStandardMaterial({
      map: this.snowTexture,
      alphaMap: this.snowAlphaMap,
      roughness: 0.88,
      metalness: 0.03,
      color: 0xd8e4f2,
      transparent: true,
      depthWrite: true,
    });
    const ground = new THREE.Mesh(geo, this.snowGroundMat);
    ground.position.y = 0.01;
    this.group.add(ground);
  }

  _buildTrunk() {
    const geo = new THREE.CylinderGeometry(0.11, 0.36, 8.2, 16);
    const mat = new THREE.MeshStandardMaterial({
      map: this.barkTexture,
      roughness: 0.92,
      metalness: 0.02,
      color: 0x5c3b27,
    });
    const trunk = new THREE.Mesh(geo, mat);
    trunk.position.y = 4.1;
    this.group.add(trunk);
  }

  _buildFoliage() {
    const rand = createRng(202612);
    const boughGeo = createArchedBoughGeometry();
    this.foliageMat = new THREE.MeshStandardMaterial({
      map: this.foliageTexture,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.04,
      color: 0xffffff,
    });

    const transforms = [];
    const colors = [];
    const tiers = 15;

    for (let ti = 0; ti < tiers; ti++) {
      const t = ti / (tiers - 1);
      const yBase = this.treeBaseY + t * this.treeHeight;
      const tierR = realTreeRadius(t);
      const branches = Math.max(7, Math.round(28 - t * 20));

      for (let bi = 0; bi < branches; bi++) {
        const angle = (bi / branches) * Math.PI * 2 + ti * 0.67 + (rand() - 0.5) * 0.16;

        // Outer primary drooping fir bough
        const outerLen = tierR * (0.88 + rand() * 0.24) + 0.18;
        const outerWid = outerLen * (0.62 + rand() * 0.16);
        this.dummy.position.set(
          Math.cos(angle) * (0.06 + (1 - t) * 0.08),
          yBase + (rand() - 0.5) * 0.22,
          Math.sin(angle) * (0.06 + (1 - t) * 0.08)
        );
        this.dummy.rotation.order = 'YXZ';
        // Align bough outward (-Z local faces outward after rotation)
        this.dummy.rotation.y = -angle - Math.PI / 2;
        this.dummy.rotation.x = 0.28 + (1 - t) * 0.16 + (rand() - 0.5) * 0.12;
        this.dummy.rotation.z = (rand() - 0.5) * 0.18;
        this.dummy.scale.set(outerWid * 0.88, 1.0, outerLen * 0.82);
        this.dummy.updateMatrix();
        transforms.push(this.dummy.matrix.clone());

        // Subtle rich evergreen hue variation (darker inside/bottom, fresher green toward upper tips)
        const c = new THREE.Color().setHSL(
          0.36 + (rand() - 0.5) * 0.03,
          0.42 + rand() * 0.14,
          0.32 + t * 0.1 + (rand() - 0.5) * 0.06
        );
        colors.push(c);

        // Secondary filler boughs angled slightly higher for dense photorealistic fullness
        if (ti < tiers - 2) {
          const fillAngle = angle + (rand() - 0.5) * 0.24 + 0.15;
          const fillLen = outerLen * (0.72 + rand() * 0.18);
          this.dummy.position.set(
            Math.cos(fillAngle) * 0.08,
            yBase + 0.18 + (rand() - 0.5) * 0.18,
            Math.sin(fillAngle) * 0.08
          );
          this.dummy.rotation.y = -fillAngle - Math.PI / 2;
          this.dummy.rotation.x = 0.05 + (rand() - 0.5) * 0.14;
          this.dummy.rotation.z = (rand() - 0.5) * 0.22;
          this.dummy.scale.set(fillLen * 0.66, 1.0, fillLen * 0.74);
          this.dummy.updateMatrix();
          transforms.push(this.dummy.matrix.clone());

          const fc = new THREE.Color().setHSL(
            0.37 + (rand() - 0.5) * 0.03,
            0.44 + rand() * 0.12,
            0.22 + t * 0.08 + (rand() - 0.5) * 0.05
          );
          colors.push(fc);
        }

        // Cross-angled vertical spray card so lower/side silhouettes stay lush from every angle
        if (bi % 2 === 0 && ti < tiers - 1) {
          this.dummy.position.set(
            Math.cos(angle) * (outerLen * 0.36),
            yBase - 0.05,
            Math.sin(angle) * (outerLen * 0.36)
          );
          this.dummy.rotation.y = -angle - Math.PI / 2 + (rand() - 0.5) * 0.25;
          this.dummy.rotation.x = 0.42 + (rand() - 0.5) * 0.15;
          this.dummy.rotation.z = (bi % 4 === 0 ? 0.52 : -0.52) + (rand() - 0.5) * 0.12;
          this.dummy.scale.set(outerLen * 0.54, 1.0, outerLen * 0.56);
          this.dummy.updateMatrix();
          transforms.push(this.dummy.matrix.clone());

          const vc = new THREE.Color().setHSL(0.36, 0.42, 0.26 + t * 0.08);
          colors.push(vc);
        }
      }
    }

    // Lush crown tip shoots hugging the top spire around the star
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      this.dummy.position.set(Math.cos(a) * 0.05, this.treeBaseY + this.treeHeight - 0.35, Math.sin(a) * 0.05);
      this.dummy.rotation.y = -a - Math.PI / 2;
      this.dummy.rotation.x = -0.85;
      this.dummy.rotation.z = 0;
      this.dummy.scale.set(0.38, 1.0, 0.72);
      this.dummy.updateMatrix();
      transforms.push(this.dummy.matrix.clone());
      colors.push(new THREE.Color().setHSL(0.36, 0.42, 0.36));
    }

    this.foliageMesh = new THREE.InstancedMesh(boughGeo, this.foliageMat, transforms.length);
    for (let i = 0; i < transforms.length; i++) {
      this.foliageMesh.setMatrixAt(i, transforms[i]);
      this.foliageMesh.setColorAt(i, colors[i]);
    }
    this.foliageMesh.instanceMatrix.needsUpdate = true;
    if (this.foliageMesh.instanceColor) this.foliageMesh.instanceColor.needsUpdate = true;
    this.group.add(this.foliageMesh);
  }

  _buildTinselGarlands() {
    this.garlandMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4cf82,
      metalness: 0.94,
      roughness: 0.18,
      clearcoat: 0.8,
      emissive: 0x3b2708,
      emissiveIntensity: 0.14,
    });

    // Delicate luxury beaded gold garlands draped organically along scalloped boughs
    const beadGeo = new THREE.SphereGeometry(0.044, 10, 8);
    const beadMats = [];
    for (let strand = 0; strand < 2; strand++) {
      const beadsPerStrand = 210;
      const turns = 4.6;
      for (let i = 0; i < beadsPerStrand; i++) {
        const t = 0.05 + (i / beadsPerStrand) * 0.87;
        const a = t * Math.PI * 2 * turns + strand * Math.PI;
        const sag = -Math.abs(Math.sin(t * Math.PI * 16)) * 0.17 * (1 - t * 0.35);
        const r = realTreeRadius(t) * 0.94 + 0.08;
        this.dummy.position.set(Math.cos(a) * r, this.treeBaseY + t * this.treeHeight + sag, Math.sin(a) * r);
        // Alternate dainty pearls and larger shimmer beads for authentic holiday garland texture
        const s = i % 3 === 0 ? 1.28 : 0.78;
        this.dummy.scale.setScalar(s * (1.05 - t * 0.28));
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.updateMatrix();
        beadMats.push(this.dummy.matrix.clone());
      }
    }
    const beads = new THREE.InstancedMesh(beadGeo, this.garlandMat, beadMats.length);
    for (let i = 0; i < beadMats.length; i++) beads.setMatrixAt(i, beadMats[i]);
    beads.instanceMatrix.needsUpdate = true;
    this.group.add(beads);
  }

  _buildWarmStringBulbs() {
    const rand = createRng(7722);
    const bulbGeo = new THREE.SphereGeometry(0.052, 8, 8);
    // Individual emissive incandescent micro-bulbs nestled in bough tips
    this.bulbMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });

    const count = 260;
    this.bulbMesh = new THREE.InstancedMesh(bulbGeo, this.bulbMat, count);
    this.bulbData = [];

    const turns = 7.4;
    for (let i = 0; i < count; i++) {
      const t = 0.04 + (i / count) * 0.91;
      const angle = t * Math.PI * 2 * turns + (rand() - 0.5) * 0.45;
      const swag = -Math.abs(Math.sin(t * Math.PI * 18)) * 0.16;
      const r = realTreeRadius(t) * (0.86 + rand() * 0.16) + 0.06;
      const pos = new THREE.Vector3(
        Math.cos(angle) * r,
        this.treeBaseY + t * this.treeHeight + swag,
        Math.sin(angle) * r
      );
      const scale = 0.8 + rand() * 0.45;
      this.dummy.position.copy(pos);
      this.dummy.scale.setScalar(scale);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.bulbMesh.setMatrixAt(i, this.dummy.matrix);

      this.bulbData.push({
        t,
        phase: rand() * Math.PI * 2,
        speed: 1.8 + rand() * 2.4,
        warmMix: rand(),
      });
    }
    this.bulbMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.bulbMesh);
  }

  _buildOrnaments() {
    const rand = createRng(3309);
    const sphereGeo = new THREE.SphereGeometry(0.19, 22, 18);
    const capGeo = new THREE.CylinderGeometry(0.052, 0.065, 0.075, 10);
    capGeo.translate(0, 0.195, 0);

    // Physical clearcoat baubles catch real environment light reflections!
    this.ornamentMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.78,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xf4cf82,
      metalness: 0.94,
      roughness: 0.2,
    });

    this.ornamentCount = 96;
    this.ornamentMesh = new THREE.InstancedMesh(sphereGeo, this.ornamentMat, this.ornamentCount);
    this.capMesh = new THREE.InstancedMesh(capGeo, capMat, this.ornamentCount);
    this.ornamentColorIdx = [];

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < this.ornamentCount; i++) {
      const t = 0.06 + (i / this.ornamentCount) * 0.84;
      const a = i * goldenAngle * 1.9 + (rand() - 0.5) * 0.22;
      const r = realTreeRadius(t) * (0.88 + rand() * 0.14) + 0.04;
      const scale = (0.76 + rand() * 0.52) * (1.0 - t * 0.28);

      this.dummy.position.set(
        Math.cos(a) * r,
        this.treeBaseY + t * this.treeHeight - 0.08,
        Math.sin(a) * r
      );
      this.dummy.rotation.set((rand() - 0.5) * 0.12, rand() * Math.PI * 2, (rand() - 0.5) * 0.12);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.ornamentMesh.setMatrixAt(i, this.dummy.matrix);
      this.capMesh.setMatrixAt(i, this.dummy.matrix);
      this.ornamentColorIdx.push(i % 5);
    }
    this.ornamentMesh.instanceMatrix.needsUpdate = true;
    this.capMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.ornamentMesh, this.capMesh);
  }

  _buildPinecones() {
    const rand = createRng(8831);
    const geo = createPineconeGeometry();
    const mat = new THREE.MeshStandardMaterial({
      color: 0x6b4528,
      roughness: 0.88,
      metalness: 0.05,
    });
    const count = 34;
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const t = 0.08 + (i / count) * 0.72;
      const a = i * golden * 2.5 + 0.8;
      const r = realTreeRadius(t) * 0.91;
      this.dummy.position.set(Math.cos(a) * r, this.treeBaseY + t * this.treeHeight - 0.04, Math.sin(a) * r);
      this.dummy.rotation.set(0.35 + (rand() - 0.5) * 0.2, -a, (rand() - 0.5) * 0.25);
      this.dummy.scale.setScalar(1.22 + rand() * 0.55);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    this.group.add(mesh);
  }

  _buildVelvetBows() {
    this.bowMat = new THREE.MeshStandardMaterial({
      color: 0xaa1f32,
      roughness: 0.68,
      metalness: 0.14,
      emissive: 0x24060b,
      emissiveIntensity: 0.22,
    });
    const placements = [
      { t: 0.16, a: 0.4 }, { t: 0.19, a: 2.1 }, { t: 0.17, a: 3.8 }, { t: 0.2, a: 5.2 },
      { t: 0.36, a: 1.1 }, { t: 0.38, a: 2.9 }, { t: 0.37, a: 4.6 }, { t: 0.41, a: 5.9 },
      { t: 0.56, a: 0.6 }, { t: 0.58, a: 2.4 }, { t: 0.57, a: 4.2 },
      { t: 0.73, a: 1.5 }, { t: 0.75, a: 3.6 }, { t: 0.74, a: 5.4 },
    ];
    for (const p of placements) {
      const bow = createVelvetBow(this.bowMat);
      const r = realTreeRadius(p.t) * 0.94 + 0.18;
      bow.position.set(Math.cos(p.a) * r, this.treeBaseY + p.t * this.treeHeight + 0.04, Math.sin(p.a) * r);
      bow.rotation.y = -p.a + Math.PI / 2;
      bow.scale.setScalar(1.05 - p.t * 0.28);
      this.group.add(bow);
    }
  }

  _buildInnerTreeLights() {
    // Warm cozy glow emanating from INSIDE the fir branches onto outer needles
    this.innerLightLow = new THREE.PointLight(0xffd288, 6.2, 9.5, 1.5);
    this.innerLightLow.position.set(0, 2.2, 0.2);

    this.innerLightMid = new THREE.PointLight(0xffe0a6, 5.2, 9.0, 1.5);
    this.innerLightMid.position.set(0, 4.7, 0);

    this.innerLightHigh = new THREE.PointLight(0xffe9bf, 3.6, 7.5, 1.6);
    this.innerLightHigh.position.set(0, 7.1, 0);

    // Subtle warm front fill so needles & bows show lush texture right on camera side
    this.frontBounceLight = new THREE.PointLight(0xffe4b8, 2.6, 12.0, 1.6);
    this.frontBounceLight.position.set(0, 3.2, 5.6);

    this.group.add(this.innerLightLow, this.innerLightMid, this.innerLightHigh, this.frontBounceLight);
  }

  applyTheme(theme) {
    // Ornaments adopt theme palette cleanly
    const palette = theme.ornaments.map((h) => new THREE.Color(h));
    for (let i = 0; i < this.ornamentCount; i++) {
      this.ornamentMesh.setColorAt(i, palette[this.ornamentColorIdx[i] % palette.length]);
    }
    if (this.ornamentMesh.instanceColor) this.ornamentMesh.instanceColor.needsUpdate = true;

    // Garland & bow accents harmonize with theme
    this.garlandMat.color.set(theme.ribbonA);
    this.garlandMat.emissive.set(theme.ribbonA).multiplyScalar(0.2);

    const bowColor = theme.id === 'aurora' ? '#2c6aa6' : theme.id === 'prism' ? '#b84fb0' : '#a81e30';
    this.bowMat.color.set(bowColor);
    this.bowMat.emissive.set(bowColor).multiplyScalar(0.18);

    // Subtle foliage frost tinting per mood
    const foliageTint =
      theme.id === 'aurora'
        ? '#c8e4f2'
        : theme.id === 'prism'
        ? '#e2d8eb'
        : theme.id === 'crimson'
        ? '#e6f0e4'
        : '#f2f7f2';
    this.foliageMat.color.set(foliageTint);

    // Snow ground harmonizes softly with each theme's ambient sky temperature
    const groundTint =
      theme.id === 'aurora'
        ? '#b8daf2'
        : theme.id === 'crimson'
        ? '#cbb3aa'
        : theme.id === 'prism'
        ? '#ccbce0'
        : '#ccc8be';
    this.snowGroundMat.color.set(groundTint);

    this.bulbWarmColor = new THREE.Color(theme.warm).multiplyScalar(1.35);
    this.bulbAltColor = new THREE.Color(theme.accent).multiplyScalar(1.15);

    this.innerLightLow.color.set(theme.warm);
    this.innerLightMid.color.set(theme.warm);
    this.innerLightHigh.color.set(theme.star);
    this.frontBounceLight.color.set(theme.warm);
  }

  update(t, wavePos = -0.5, waveIntensity = 0) {
    if (!this.group.visible) return;

    // Gentle living breeze sway on the realistic spruce
    this.group.rotation.z = Math.sin(t * 0.55) * 0.008;
    this.group.rotation.x = Math.cos(t * 0.42) * 0.006;

    // Warm breathing twinkle across the 260 fairy bulbs + upward ripple wave flash!
    const tmpCol = new THREE.Color();
    for (let i = 0; i < this.bulbData.length; i++) {
      const b = this.bulbData[i];
      const baseTwinkle = 0.72 + 0.28 * Math.sin(t * b.speed + b.phase);
      const dist = Math.abs(b.t - wavePos);
      const waveHit = Math.exp(-dist * dist * 45) * waveIntensity;

      tmpCol
        .copy(this.bulbWarmColor)
        .lerp(this.bulbAltColor, b.warmMix > 0.72 ? 0.65 : 0.0)
        .multiplyScalar(baseTwinkle + waveHit * 1.45);
      this.bulbMesh.setColorAt(i, tmpCol);
    }
    if (this.bulbMesh.instanceColor) this.bulbMesh.instanceColor.needsUpdate = true;

    const pulse = 1 + 0.08 * Math.sin(t * 1.8) + waveIntensity * 0.55;
    this.innerLightLow.intensity = 6.2 * pulse;
    this.innerLightMid.intensity = 5.2 * pulse;
    this.innerLightHigh.intensity = 3.6 * pulse;
  }
}
