import * as THREE from 'three';

// Interactive hanging ornaments shared cleanly between Particle Tree & Realistic Spruce:
// - 🍎 Apples ("平安果"): click to knock off → gravity fall + floor bounce + auto-regrow
// - 🔔 Golden Bells: click to ring → damped pendulum swing + golden shimmer burst
// - 💡 Glass Fairy Bulbs: click to toggle / cycle vibrant holiday glow colors
// - 🍬 Candy Canes: click to twirl playfully with peppermint sparkle dust

function createRng(seed = 20261225) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Procedural red & white diagonal peppermint stripe texture for candy canes
function createCandyCaneTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff9f5';
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = '#d92638';
  ctx.lineWidth = 18;
  for (let i = -128; i < 256; i += 36) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
  }
  ctx.strokeStyle = '#ff8a96';
  ctx.lineWidth = 4;
  for (let i = -110; i < 256; i += 36) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Build a plump sculpted Christmas apple with top/bottom dimples, woody stem & leaf
function createAppleMesh(appleMat, stemMat, leafMat) {
  const group = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.0, -0.14),
    new THREE.Vector2(0.06, -0.18),
    new THREE.Vector2(0.14, -0.16),
    new THREE.Vector2(0.20, -0.06),
    new THREE.Vector2(0.21, 0.06),
    new THREE.Vector2(0.17, 0.16),
    new THREE.Vector2(0.08, 0.20),
    new THREE.Vector2(0.02, 0.15),
    new THREE.Vector2(0.0, 0.14),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), appleMat);
  group.add(body);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.14, 8), stemMat);
  stem.position.set(0.01, 0.21, 0);
  stem.rotation.z = -0.22;
  group.add(stem);

  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), leafMat);
  leaf.scale.set(1.5, 0.35, 0.72);
  leaf.position.set(0.07, 0.23, 0);
  leaf.rotation.z = 0.45;
  group.add(leaf);

  return group;
}

// Build a classic curved golden jingle bell with clapper & red ribbon loop
function createBellMesh(bellMat, ribbonMat) {
  const pivot = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.055, -0.01),
    new THREE.Vector2(0.09, -0.08),
    new THREE.Vector2(0.105, -0.19),
    new THREE.Vector2(0.15, -0.29),
    new THREE.Vector2(0.18, -0.32),
    new THREE.Vector2(0.165, -0.33),
  ];
  const skirt = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), bellMat);
  pivot.add(skirt);

  // Inner brass clapper bead peeking out bottom
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), bellMat);
  clapper.position.y = -0.32;
  pivot.add(clapper);

  // Tiny crimson ribbon bow loop at pivot top
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.018, 8, 14), ribbonMat);
  loop.position.y = 0.04;
  loop.rotation.x = Math.PI * 0.1;
  pivot.add(loop);

  return pivot;
}

// Build a charming vintage glowing teardrop Christmas bulb with brass socket
function createBulbMesh(glassMat, capMat) {
  const group = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.0, -0.24),
    new THREE.Vector2(0.075, -0.19),
    new THREE.Vector2(0.115, -0.09),
    new THREE.Vector2(0.095, 0.01),
    new THREE.Vector2(0.055, 0.08),
    new THREE.Vector2(0.05, 0.11),
  ];
  const glass = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), glassMat);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.06, 0.09, 12), capMat);
  cap.position.y = 0.14;
  group.add(glass, cap);
  return group;
}

// Build a curved peppermint candy cane
function createCandyCaneMesh(candyMat) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.34, 0),
    new THREE.Vector3(0, 0.02, 0),
    new THREE.Vector3(0.01, 0.12, 0),
    new THREE.Vector3(0.08, 0.17, 0),
    new THREE.Vector3(0.15, 0.13, 0),
    new THREE.Vector3(0.17, 0.03, 0),
  ]);
  const geo = new THREE.TubeGeometry(curve, 24, 0.04, 10, false);
  const mesh = new THREE.Mesh(geo, candyMat);
  return mesh;
}

const BULB_CYCLE = [
  { name: '暖金', hex: '#ffdc8a' },
  { name: '莓红', hex: '#ff5d78' },
  { name: '翡翠', hex: '#52f2a8' },
  { name: '冰蓝', hex: '#7ce8ff' },
  { name: '星紫', hex: '#d88cff' },
  { name: '关闭', hex: '#283042', off: true },
];

export class InteractiveTreeParts {
  constructor(callbacks = {}) {
    this.group = new THREE.Group();
    this.callbacks = callbacks;
    this.items = []; // unified list for fast raycast + hover + update
    this.hoveredItem = null;
    this.candyTexture = createCandyCaneTexture();

    this._buildAllParts();
  }

  _branchPos(t, angle, radiusFactor = 1.05) {
    // Shared comfortable outer-branch envelope matching both particle & realistic trees
    const baseR = 3.35 * Math.pow(Math.max(0.05, 1 - t), 0.9);
    const r = baseR * radiusFactor + 0.16;
    const y = 0.95 + t * 7.55;
    return new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
  }

  _tagHitboxes(root, item) {
    root.traverse((obj) => {
      if (obj.isMesh) {
        obj.userData.partItem = item;
      }
    });
  }

  _buildAllParts() {
    const rand = createRng(122425);

    const appleMat = new THREE.MeshPhysicalMaterial({
      color: 0xd91e36,
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      emissive: 0x3b050b,
      emissiveIntensity: 0.28,
    });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4f311b, roughness: 0.85 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e8b4e, roughness: 0.52 });

    const bellMat = new THREE.MeshPhysicalMaterial({
      color: 0xf6c959,
      metalness: 0.92,
      roughness: 0.18,
      clearcoat: 0.6,
      emissive: 0x472f05,
      emissiveIntensity: 0.22,
    });
    const bellRibbonMat = new THREE.MeshStandardMaterial({
      color: 0xc91e35,
      roughness: 0.58,
      emissive: 0x260408,
      emissiveIntensity: 0.2,
    });

    const bulbCapMat = new THREE.MeshStandardMaterial({
      color: 0xd9b974,
      metalness: 0.9,
      roughness: 0.25,
    });

    const candyMat = new THREE.MeshPhysicalMaterial({
      map: this.candyTexture,
      roughness: 0.24,
      metalness: 0.04,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    });

    // 1) 10 Glossy Red Christmas Apples ("平安果")
    const applePlacements = [
      { t: 0.14, a: 0.25 }, { t: 0.18, a: 1.55 }, { t: 0.16, a: 2.9 }, { t: 0.2, a: 4.35 }, { t: 0.15, a: 5.55 },
      { t: 0.42, a: 0.85 }, { t: 0.45, a: 2.2 }, { t: 0.41, a: 3.75 }, { t: 0.46, a: 5.1 },
      { t: 0.66, a: 1.2 },
    ];
    applePlacements.forEach((p) => {
      const mesh = createAppleMesh(appleMat, stemMat, leafMat);
      const home = this._branchPos(p.t, p.a, 1.03);
      mesh.position.copy(home);
      mesh.rotation.y = rand() * Math.PI * 2;
      this.group.add(mesh);

      const item = {
        type: 'apple',
        mesh,
        home: home.clone(),
        baseScale: 1.08,
        state: 'hanging', // 'hanging' | 'falling' | 'resting' | 'regrowing'
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        restTimer: 0,
        regrowT: 0,
        hoverScale: 1,
        phase: rand() * Math.PI * 2,
      };
      this._tagHitboxes(mesh, item);
      this.items.push(item);
    });

    // 2) 9 Gilded Brass Jingle Bells
    const bellPlacements = [
      { t: 0.26, a: 0.7 }, { t: 0.29, a: 2.05 }, { t: 0.25, a: 3.35 }, { t: 0.28, a: 4.7 }, { t: 0.27, a: 5.9 },
      { t: 0.54, a: 0.35 }, { t: 0.56, a: 1.85 }, { t: 0.52, a: 3.4 }, { t: 0.55, a: 4.95 },
    ];
    bellPlacements.forEach((p) => {
      const mesh = createBellMesh(bellMat, bellRibbonMat);
      const home = this._branchPos(p.t, p.a, 1.04);
      home.y += 0.14;
      mesh.position.copy(home);
      mesh.rotation.y = -p.a + Math.PI / 2;
      this.group.add(mesh);

      const item = {
        type: 'bell',
        mesh,
        home: home.clone(),
        baseScale: 1.05,
        swingAngle: 0,
        swingVel: 0,
        hoverScale: 1,
        phase: rand() * Math.PI * 2,
      };
      this._tagHitboxes(mesh, item);
      this.items.push(item);
    });

    // 3) 10 Vintage Glowing Glass Fairy Bulbs (toggleable / color-cycling!)
    const bulbPlacements = [
      { t: 0.11, a: 0.92 }, { t: 0.13, a: 2.4 }, { t: 0.12, a: 3.9 }, { t: 0.14, a: 5.25 },
      { t: 0.35, a: 0.12 }, { t: 0.37, a: 1.4 }, { t: 0.34, a: 2.8 }, { t: 0.38, a: 4.15 },
      { t: 0.62, a: 0.55 }, { t: 0.64, a: 3.15 },
    ];
    bulbPlacements.forEach((p, idx) => {
      const initialColorIdx = idx % 4;
      const c = new THREE.Color(BULB_CYCLE[initialColorIdx].hex);
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: c,
        emissive: c,
        emissiveIntensity: 1.55,
        roughness: 0.12,
        metalness: 0.05,
        clearcoat: 1.0,
        toneMapped: false,
      });
      const mesh = createBulbMesh(glassMat, bulbCapMat);
      const home = this._branchPos(p.t, p.a, 1.06);
      mesh.position.copy(home);
      mesh.rotation.y = -p.a + Math.PI / 2;
      this.group.add(mesh);

      const item = {
        type: 'bulb',
        mesh,
        glassMat,
        home: home.clone(),
        baseScale: 1.06,
        colorIdx: initialColorIdx,
        flash: 0,
        hoverScale: 1,
        phase: rand() * Math.PI * 2,
      };
      this._tagHitboxes(mesh, item);
      this.items.push(item);
    });

    // 4) 6 Peppermint Candy Canes (click to twirl!)
    const candyPlacements = [
      { t: 0.22, a: 1.15 }, { t: 0.24, a: 4.0 }, { t: 0.48, a: 1.45 },
      { t: 0.49, a: 3.15 }, { t: 0.47, a: 5.55 }, { t: 0.71, a: 2.45 },
    ];
    candyPlacements.forEach((p) => {
      const mesh = createCandyCaneMesh(candyMat);
      const home = this._branchPos(p.t, p.a, 1.04);
      mesh.position.copy(home);
      const baseRotY = -p.a + Math.PI / 2;
      mesh.rotation.y = baseRotY;
      mesh.rotation.z = 0.22;
      this.group.add(mesh);

      const item = {
        type: 'candy',
        mesh,
        home: home.clone(),
        baseRotY,
        baseScale: 1.06,
        spinVel: 0,
        hoverScale: 1,
        phase: rand() * Math.PI * 2,
      };
      this._tagHitboxes(mesh, item);
      this.items.push(item);
    });
  }

  getInteractiveMeshes() {
    return this.group.children;
  }

  setHovered(item) {
    this.hoveredItem = item || null;
  }

  // Trigger the signature physical reaction for a clicked ornament
  interact(item, spawnSparkFn) {
    if (!item) return false;
    const pos = new THREE.Vector3();
    item.mesh.getWorldPosition(pos);

    if (item.type === 'apple') {
      if (item.state === 'falling') return true;
      if (item.state === 'resting') {
        // Kick a resting apple playfully again!
        item.state = 'falling';
        item.vel.set((Math.random() - 0.5) * 2.4, 3.8 + Math.random() * 1.4, (Math.random() - 0.5) * 2.4);
        item.angVel.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 8);
        if (this.callbacks.onAppleBounce) this.callbacks.onAppleBounce();
        return true;
      }
      // Knock apple right off the branch!
      item.state = 'falling';
      const outward = new THREE.Vector3(pos.x, 0, pos.z).normalize();
      item.vel.copy(outward).multiplyScalar(1.9 + Math.random() * 1.1);
      item.vel.y = 1.4 + Math.random() * 0.9;
      item.angVel.set((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 7);
      if (spawnSparkFn) {
        const col = new THREE.Color('#ffd88a').multiplyScalar(1.25);
        for (let i = 0; i < 20; i++) {
          const a = Math.random() * Math.PI * 2;
          spawnSparkFn(pos.x, pos.y, pos.z, Math.cos(a) * 1.6, 0.8 + Math.random() * 1.4, Math.sin(a) * 1.6, col, 3.0, 0.75, 2.2);
        }
      }
      if (this.callbacks.onAppleDrop) this.callbacks.onAppleDrop();
      return true;
    }

    if (item.type === 'bell') {
      item.swingVel += (Math.random() > 0.5 ? 1 : -1) * 9.5;
      if (spawnSparkFn) {
        const gold = new THREE.Color('#ffe07a').multiplyScalar(1.4);
        for (let i = 0; i < 28; i++) {
          const a = (i / 28) * Math.PI * 2;
          spawnSparkFn(pos.x, pos.y - 0.16, pos.z, Math.cos(a) * 2.1, (Math.random() - 0.3) * 0.9, Math.sin(a) * 2.1, gold, 3.2, 0.95, 0.45);
        }
      }
      if (this.callbacks.onBellRing) this.callbacks.onBellRing();
      return true;
    }

    if (item.type === 'bulb') {
      item.colorIdx = (item.colorIdx + 1) % BULB_CYCLE.length;
      const spec = BULB_CYCLE[item.colorIdx];
      const c = new THREE.Color(spec.hex);
      item.glassMat.color.copy(c);
      item.glassMat.emissive.copy(c);
      item.glassMat.emissiveIntensity = spec.off ? 0.08 : 1.75;
      item.flash = spec.off ? 0 : 1.2;

      if (!spec.off && spawnSparkFn) {
        const sc = c.clone().multiplyScalar(1.35);
        for (let i = 0; i < 24; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 0.8 + Math.random() * 1.9;
          spawnSparkFn(pos.x, pos.y, pos.z, Math.cos(a) * sp, (Math.random() - 0.4) * 1.8, Math.sin(a) * sp, sc, 3.1, 0.85, 0.8);
        }
      }
      if (this.callbacks.onBulbClick) this.callbacks.onBulbClick(spec.name, !spec.off);
      return true;
    }

    if (item.type === 'candy') {
      item.spinVel += 16.0;
      if (spawnSparkFn) {
        const red = new THREE.Color('#ff6e82').multiplyScalar(1.3);
        const white = new THREE.Color('#fff7f2').multiplyScalar(1.2);
        for (let i = 0; i < 26; i++) {
          const a = Math.random() * Math.PI * 2;
          spawnSparkFn(pos.x, pos.y, pos.z, Math.cos(a) * 1.8, 0.6 + Math.random() * 1.6, Math.sin(a) * 1.8, i % 2 === 0 ? red : white, 3.0, 0.85, 1.4);
        }
      }
      if (this.callbacks.onCandySpin) this.callbacks.onCandySpin();
      return true;
    }

    return false;
  }

  update(dt, t, floorY = 0.2, spawnSparkFn = null) {
    if (!this.group.visible) return;

    for (const item of this.items) {
      const targetHover = this.hoveredItem === item ? 1.18 : 1.0;
      item.hoverScale += (targetHover - item.hoverScale) * Math.min(1, dt * 12);

      if (item.type === 'apple') {
        if (item.state === 'hanging') {
          item.mesh.position.y = item.home.y + Math.sin(t * 1.4 + item.phase) * 0.02;
          item.mesh.scale.setScalar(item.baseScale * item.hoverScale);
        } else if (item.state === 'falling') {
          item.vel.y -= 14.5 * dt;
          item.mesh.position.addScaledVector(item.vel, dt);
          item.mesh.rotation.x += item.angVel.x * dt;
          item.mesh.rotation.y += item.angVel.y * dt;
          item.mesh.rotation.z += item.angVel.z * dt;

          // Real bounce on ground / snow mound
          const groundLimit = floorY + 0.16;
          if (item.mesh.position.y <= groundLimit) {
            item.mesh.position.y = groundLimit;
            if (Math.abs(item.vel.y) > 1.2) {
              item.vel.y = -item.vel.y * 0.48;
              item.vel.x *= 0.72;
              item.vel.z *= 0.72;
              item.angVel.multiplyScalar(0.68);
              if (this.callbacks.onAppleBounce) this.callbacks.onAppleBounce();
            } else {
              item.vel.set(0, 0, 0);
              item.angVel.set(0, 0, 0);
              item.state = 'resting';
              item.restTimer = 0;
            }
          }
          item.mesh.scale.setScalar(item.baseScale * item.hoverScale);
        } else if (item.state === 'resting') {
          item.restTimer += dt;
          item.mesh.scale.setScalar(item.baseScale * item.hoverScale);
          // Gently regrow a fresh apple back on the branch after 8.5s
          if (item.restTimer > 8.5) {
            item.state = 'regrowing';
            item.regrowT = 0;
            item.mesh.position.copy(item.home);
            item.mesh.rotation.set(0, item.phase, 0);
            if (spawnSparkFn) {
              const gold = new THREE.Color('#ffe08c').multiplyScalar(1.25);
              for (let k = 0; k < 10; k++) {
                const a = Math.random() * Math.PI * 2;
                spawnSparkFn(item.home.x, item.home.y, item.home.z, Math.cos(a) * 0.8, 0.5, Math.sin(a) * 0.8, gold, 2.4, 0.65, 0.5);
              }
            }
          }
        } else if (item.state === 'regrowing') {
          item.regrowT = Math.min(1, item.regrowT + dt * 2.2);
          const ease = 1 - Math.pow(1 - item.regrowT, 3);
          item.mesh.scale.setScalar(item.baseScale * Math.max(0.01, ease));
          if (item.regrowT >= 1) item.state = 'hanging';
        }
      } else if (item.type === 'bell') {
        // Damped harmonic pendulum swing
        item.swingVel -= item.swingAngle * 36.0 * dt;
        item.swingVel *= Math.pow(0.24, dt);
        item.swingAngle += item.swingVel * dt;
        item.mesh.rotation.z = item.swingAngle + Math.sin(t * 1.1 + item.phase) * 0.04;
        item.mesh.scale.setScalar(item.baseScale * item.hoverScale);
      } else if (item.type === 'bulb') {
        const spec = BULB_CYCLE[item.colorIdx];
        item.flash *= Math.pow(0.08, dt);
        if (!spec.off) {
          const twinkle = 0.82 + 0.18 * Math.sin(t * 2.6 + item.phase);
          item.glassMat.emissiveIntensity = 1.45 * twinkle + item.flash * 1.25;
        }
        item.mesh.scale.setScalar(item.baseScale * item.hoverScale * (1 + item.flash * 0.18));
      } else if (item.type === 'candy') {
        if (Math.abs(item.spinVel) > 0.05) {
          item.mesh.rotation.y += item.spinVel * dt;
          item.spinVel *= Math.pow(0.18, dt);
        } else {
          item.mesh.rotation.y = item.baseRotY + Math.sin(t * 1.2 + item.phase) * 0.08;
        }
        item.mesh.scale.setScalar(item.baseScale * item.hoverScale);
      }
    }
  }
}
