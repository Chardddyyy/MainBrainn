import * as THREE from '/vendor/three.module.js';

/**
 * Full-Site Pink/Violet/Blue Particle Field + Compact 3D Organic Voice Orb
 * - Spreads luminous pink, magenta, violet, and blue particles across ALL pages
 * - Renders a sleek, compact 3D morphing voice orb on the Home page
 * - Responsive to desktop, Android, and iOS viewports + live microphone volume
 */
export class VoiceOrb3D {
  constructor(containerEl) {
    this.container = containerEl;
    this.voiceState = 'idle'; // 'idle' | 'listening' | 'thinking' | 'speaking'
    this.energy = 0;
    this.targetEnergy = 0;
    this.audioLevel = 0;
    this.orbVisible = true;
    this.clock = new THREE.Clock();

    this.initScene();
    this.buildGlobalPinkParticles();
    this.buildOrganicOrb();
    this.bindEvents();
    this.resize();
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  initScene() {
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 100);
    this.camera.position.set(0, 0, 6.8);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.container.appendChild(this.renderer.domElement);
  }

  createGlowDotTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255, 255, 255, 1)');
    g.addColorStop(0.35, 'rgba(255, 210, 240, 0.85)');
    g.addColorStop(0.7, 'rgba(236, 72, 153, 0.25)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    return tex;
  }

  /**
   * Pink, magenta, orchid & violet particles spread 100% edge-to-edge across ALL pages
   */
  buildGlobalPinkParticles() {
    const count = 2200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const palette = [
      new THREE.Color('#f472b6'), // soft pink
      new THREE.Color('#ec4899'), // vibrant pink
      new THREE.Color('#f9a8d4'), // light rose pink
      new THREE.Color('#e879f9'), // orchid pink
      new THREE.Color('#a855f7')  // soft violet accent
    ];

    for (let i = 0; i < count; i++) {
      // Wide symmetric 3D box covering 100% of ultrawide desktop, laptop & mobile screens
      positions[i * 3] = (Math.random() - 0.5) * 34;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 22;
      positions[i * 3 + 2] = -Math.random() * 14 + 2;

      const pick = Math.random();
      const c =
        pick < 0.32
          ? palette[0]
          : pick < 0.58
            ? palette[1]
            : pick < 0.76
              ? palette[2]
              : pick < 0.9
                ? palette[3]
                : palette[4];

      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.14,
      map: this.createGlowDotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.globalParticles = new THREE.Points(geom, mat);
    this.scene.add(this.globalParticles);
  }

  /**
   * Sleek, smaller 3D organic blue-to-magenta wireframe + particle orb (Home page)
   */
  buildOrganicOrb() {
    this.orbGroup = new THREE.Group();
    this.orbGroup.position.set(0, 0.25, 0);
    this.scene.add(this.orbGroup);

    const segs = 64;
    this.baseRadius = 1.15; // Smaller, refined circle
    this.baseGeom = new THREE.SphereGeometry(this.baseRadius, segs, segs);
    const pos = this.baseGeom.attributes.position;
    const count = pos.count;

    this.baseDirs = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const cBlue = new THREE.Color('#2563eb');
    const cCyanBlue = new THREE.Color('#3b82f6');
    const cViolet = new THREE.Color('#9333ea');
    const cMagenta = new THREE.Color('#ec4899');
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const len = Math.sqrt(x * x + y * y + z * z) || 1;
      const nx = x / len;
      const ny = y / len;
      const nz = z / len;

      this.baseDirs[i * 3] = nx;
      this.baseDirs[i * 3 + 1] = ny;
      this.baseDirs[i * 3 + 2] = nz;

      const g = Math.max(0, Math.min(1, (nx * 0.65 - ny * 0.35 + 1) * 0.5));
      if (g < 0.33) {
        tmp.copy(cBlue).lerp(cCyanBlue, g / 0.33);
      } else if (g < 0.66) {
        tmp.copy(cCyanBlue).lerp(cViolet, (g - 0.33) / 0.33);
      } else {
        tmp.copy(cViolet).lerp(cMagenta, (g - 0.66) / 0.34);
      }

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    this.baseGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const innerMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.innerMesh = new THREE.Mesh(this.baseGeom, innerMat);
    this.orbGroup.add(this.innerMesh);

    const wireMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      wireframe: true,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.wireMesh = new THREE.Mesh(this.baseGeom, wireMat);
    this.orbGroup.add(this.wireMesh);

    const ptsMat = new THREE.PointsMaterial({
      size: 0.024,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.vertexPoints = new THREE.Points(this.baseGeom, ptsMat);
    this.orbGroup.add(this.vertexPoints);
  }

  setOrbVisible(visible) {
    this.orbVisible = Boolean(visible);
    if (this.orbGroup) {
      this.orbGroup.visible = this.orbVisible;
    }
  }

  setVoiceState(state) {
    this.voiceState = state;
    this.targetEnergy =
      state === 'speaking' ? 0.55 : state === 'thinking' ? 0.35 : state === 'listening' ? 0.25 : 0.0;
  }

  setAudioLevel(level) {
    this.audioLevel = Math.max(0, Math.min(1, Number(level) || 0));
  }

  pulseBurst() {
    this.energy = Math.max(this.energy, 0.45);
  }

  bindEvents() {
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = Math.max(300, window.innerWidth);
    const h = Math.max(300, window.innerHeight);
    this.camera.aspect = w / h;
    // Slightly pull camera back on narrow portrait mobile screens so the orb stays nicely framed
    this.camera.position.z = w < 640 ? 7.9 : 6.8;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  animate() {
    requestAnimationFrame(this.animate);
    const t = this.clock.getElapsedTime();

    // Gentle float of global pink particles across all edges (no large Y-spin that empties sides)
    if (this.globalParticles) {
      this.globalParticles.position.x = Math.sin(t * 0.14) * 0.45;
      this.globalParticles.position.y = Math.cos(t * 0.11) * 0.35;
      this.globalParticles.rotation.z = t * 0.008;
    }

    if (this.orbVisible && this.orbGroup) {
      const liveTarget = Math.max(this.targetEnergy, this.audioLevel * 0.45);
      this.energy += (liveTarget - this.energy) * 0.045;

      const pos = this.baseGeom.attributes.position;
      const count = pos.count;
      const speed = 0.55 + this.energy * 0.45;
      const amp = 0.055 + this.energy * 0.045;
      const rad = this.baseRadius + this.energy * 0.025;

      for (let i = 0; i < count; i++) {
        const nx = this.baseDirs[i * 3];
        const ny = this.baseDirs[i * 3 + 1];
        const nz = this.baseDirs[i * 3 + 2];

        const w1 = Math.sin(nx * 3.0 + t * speed) * Math.cos(ny * 2.8 - t * speed * 0.8);
        const w2 = Math.sin(nz * 3.8 - t * speed + ny * 2.0) * 0.45;
        const w3 = Math.cos((nx - nz) * 4.2 + t * speed * 0.6) * 0.25;
        const r = rad + (w1 + w2 + w3) * amp;

        pos.setXYZ(i, nx * r, ny * r, nz * r);
      }
      pos.needsUpdate = true;

      this.orbGroup.rotation.y = t * 0.07;
      this.orbGroup.rotation.x = Math.sin(t * 0.12) * 0.04;

      this.wireMesh.material.opacity = 0.36 + this.energy * 0.12;
      this.innerMesh.material.opacity = 0.12 + this.energy * 0.06;
    }

    this.renderer.render(this.scene, this.camera);
  }
}
