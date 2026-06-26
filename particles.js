/* ============================================================
   NEW ERA — Three.js Particle System (Enhanced)
   Scroll-driven particle morphing: Ring → Vortex → Wave → Galaxy
   ============================================================ */

(function () {
  'use strict';

  // ── Configuration ──
  const CONFIG = {
    particleCount: 15000,
    baseSize: 3.0,
    rotationSpeed: 0.0004,
    mouseInfluence: 0.0003,
    morphSpeed: 0.035,
  };

  // Colors
  const COLOR_BLUE = [0.27, 0.53, 1.0];
  const COLOR_PURPLE = [0.47, 0.27, 1.0];
  const COLOR_ORANGE = [1.0, 0.4, 0.2];
  const COLOR_WHITE = [0.8, 0.8, 0.87];

  // ── State ──
  let scene, camera, renderer, particles, clock;
  let mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
  let scrollProgress = 0;
  let positions, targetPositions, colors, sizes, alphas;
  let formations = {};

  // ── Initialize ──
  function init() {
    const canvas = document.getElementById('particle-canvas');
    if (!canvas || typeof THREE === 'undefined') {
      console.warn('THREE.js not loaded or canvas not found');
      return;
    }

    // Scene
    scene = new THREE.Scene();

    // Camera — closer for dramatic effect
    camera = new THREE.PerspectiveCamera(
      65,
      window.innerWidth / window.innerHeight,
      1,
      3000
    );
    camera.position.set(0, 0, 350);

    // Renderer — alpha:true so the page's dark bg shows through
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0); // fully transparent — page bg shows

    clock = new THREE.Clock();

    // Create formations
    generateFormations();

    // Create particle system
    createParticles();

    // Events
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });

    // Start render loop
    animate();
  }

  // ── Generate Target Formations ──
  function generateFormations() {
    const count = CONFIG.particleCount;

    // Formation 1: Luminous Ring / Torus (like the original "New Era" hero)
    formations.ring = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const t = i / count;
      const angle = t * Math.PI * 2 * 5; // 5 loops around
      const R = 180 + Math.sin(t * 37.7) * 30; // Major radius with variation
      const r = 20 + Math.random() * 60; // Tube radius — thicker for glow
      const theta = t * Math.PI * 2 * 13 + Math.random() * 0.8;

      formations.ring[i3]     = (R + r * Math.cos(theta)) * Math.cos(angle);
      formations.ring[i3 + 1] = (R + r * Math.cos(theta)) * Math.sin(angle) * 0.35; // Flatten Y
      formations.ring[i3 + 2] = r * Math.sin(theta) * 2.0 + (Math.random() - 0.5) * 20;
    }

    // Formation 2: Vortex / Tunnel
    formations.vortex = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const t = i / count;
      const angle = t * Math.PI * 2 * 10;
      const radius = 30 + t * 180 + Math.random() * 20;
      const y = (t - 0.5) * 500;

      formations.vortex[i3]     = Math.cos(angle) * radius;
      formations.vortex[i3 + 1] = y + (Math.random() - 0.5) * 20;
      formations.vortex[i3 + 2] = Math.sin(angle) * radius;
    }

    // Formation 3: Wave Landscape
    formations.wave = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const x = (Math.random() - 0.5) * 1000;
      const z = (Math.random() - 0.5) * 600;
      const waveHeight =
        Math.sin(x * 0.01) * 50 +
        Math.cos(z * 0.015) * 35 +
        Math.sin((x + z) * 0.007) * 20;

      formations.wave[i3]     = x;
      formations.wave[i3 + 1] = waveHeight + (Math.random() - 0.5) * 8;
      formations.wave[i3 + 2] = z - 100;
    }

    // Formation 4: Spiral Galaxy with dark center void
    formations.galaxy = new Float32Array(count * 3);
    const arms = 3;
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const t = i / count;
      const armIndex = i % arms;
      const armAngle = (armIndex / arms) * Math.PI * 2;
      // Keep particles away from center to create the "void" effect
      const dist = 40 + Math.pow(t, 0.5) * 350;
      const spiral = dist * 0.012 + armAngle;
      const scatter = (1 - t * 0.4) * 30 * (Math.random() - 0.5);
      const scatterZ = (1 - t * 0.3) * 15 * (Math.random() - 0.5);

      formations.galaxy[i3]     = Math.cos(spiral) * dist + scatter;
      formations.galaxy[i3 + 1] = scatterZ;
      formations.galaxy[i3 + 2] = Math.sin(spiral) * dist + scatter;
    }
  }

  // ── Create Particles ──
  function createParticles() {
    const count = CONFIG.particleCount;
    const geometry = new THREE.BufferGeometry();

    positions = new Float32Array(count * 3);
    targetPositions = new Float32Array(count * 3);
    colors = new Float32Array(count * 3);
    sizes = new Float32Array(count);

    // Initialize with ring formation
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      positions[i3]     = formations.ring[i3];
      positions[i3 + 1] = formations.ring[i3 + 1];
      positions[i3 + 2] = formations.ring[i3 + 2];

      targetPositions[i3]     = formations.ring[i3];
      targetPositions[i3 + 1] = formations.ring[i3 + 1];
      targetPositions[i3 + 2] = formations.ring[i3 + 2];

      // Color gradient: blue → purple → orange → blue (cycle)
      const t = i / count;
      let r, g, b;
      if (t < 0.33) {
        const f = t / 0.33;
        r = COLOR_BLUE[0] + (COLOR_PURPLE[0] - COLOR_BLUE[0]) * f;
        g = COLOR_BLUE[1] + (COLOR_PURPLE[1] - COLOR_BLUE[1]) * f;
        b = COLOR_BLUE[2] + (COLOR_PURPLE[2] - COLOR_BLUE[2]) * f;
      } else if (t < 0.66) {
        const f = (t - 0.33) / 0.33;
        r = COLOR_PURPLE[0] + (COLOR_ORANGE[0] - COLOR_PURPLE[0]) * f;
        g = COLOR_PURPLE[1] + (COLOR_ORANGE[1] - COLOR_PURPLE[1]) * f;
        b = COLOR_PURPLE[2] + (COLOR_ORANGE[2] - COLOR_PURPLE[2]) * f;
      } else {
        const f = (t - 0.66) / 0.34;
        r = COLOR_ORANGE[0] + (COLOR_BLUE[0] - COLOR_ORANGE[0]) * f;
        g = COLOR_ORANGE[1] + (COLOR_BLUE[1] - COLOR_ORANGE[1]) * f;
        b = COLOR_ORANGE[2] + (COLOR_BLUE[2] - COLOR_ORANGE[2]) * f;
      }

      // Boost brightness
      const boost = 1.3 + Math.random() * 0.4;
      colors[i3]     = Math.min(r * boost, 1.0);
      colors[i3 + 1] = Math.min(g * boost, 1.0);
      colors[i3 + 2] = Math.min(b * boost, 1.0);

      sizes[i] = CONFIG.baseSize * (0.6 + Math.random() * 1.2);
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    // Custom shader for bright glowing particles
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      vertexShader: `
        attribute float size;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uTime;
        uniform float uPixelRatio;

        void main() {
          vColor = color;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float dist = length(mvPos.xyz);
          
          // Size with distance attenuation
          float atten = 250.0 / max(dist, 1.0);
          gl_PointSize = size * atten * uPixelRatio;
          gl_PointSize = max(gl_PointSize, 1.0);
          
          // Twinkle + fade with distance
          float twinkle = sin(uTime * 1.5 + position.x * 0.05 + position.y * 0.07 + position.z * 0.03) * 0.25 + 0.75;
          vAlpha = twinkle * clamp(1.0 - dist / 1200.0, 0.15, 1.0);
          
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float dist = length(uv);
          
          if (dist > 0.5) discard;
          
          // Soft circular glow with bright core
          float glow = exp(-dist * 6.0);           // outer soft glow
          float core = exp(-dist * 20.0) * 0.8;    // bright inner core
          float alpha = (glow + core) * vAlpha;
          
          // Brighten core color
          vec3 col = vColor + vec3(core * 0.5);
          
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    particles = new THREE.Points(geometry, material);
    scene.add(particles);
  }

  // ── Smooth easing ──
  function smoothstep(t) {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  }

  // ── Update Target Formation Based on Scroll ──
  function updateFormation() {
    const count = CONFIG.particleCount;
    const p = scrollProgress;

    let from, to, blend;

    if (p < 0.33) {
      from = formations.ring;
      to = formations.vortex;
      blend = smoothstep(p / 0.33);
    } else if (p < 0.66) {
      from = formations.vortex;
      to = formations.wave;
      blend = smoothstep((p - 0.33) / 0.33);
    } else {
      from = formations.wave;
      to = formations.galaxy;
      blend = smoothstep((p - 0.66) / 0.34);
    }

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      targetPositions[i3]     = from[i3]     + (to[i3]     - from[i3])     * blend;
      targetPositions[i3 + 1] = from[i3 + 1] + (to[i3 + 1] - from[i3 + 1]) * blend;
      targetPositions[i3 + 2] = from[i3 + 2] + (to[i3 + 2] - from[i3 + 2]) * blend;
    }
  }

  // ── Animation Loop ──
  function animate() {
    requestAnimationFrame(animate);

    const elapsed = clock.getElapsedTime();
    const count = CONFIG.particleCount;

    // Uniforms
    particles.material.uniforms.uTime.value = elapsed;

    // Smooth mouse
    mouse.x += (mouse.targetX - mouse.x) * 0.04;
    mouse.y += (mouse.targetY - mouse.y) * 0.04;

    // Update targets
    updateFormation();

    // Morph positions with organic turbulence
    const posArr = particles.geometry.attributes.position.array;
    const speed = CONFIG.morphSpeed;

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;

      // Micro turbulence for organic feel
      const tx = Math.sin(elapsed * 0.6 + i * 0.009) * 0.4;
      const ty = Math.cos(elapsed * 0.5 + i * 0.011) * 0.4;
      const tz = Math.sin(elapsed * 0.4 + i * 0.013) * 0.4;

      posArr[i3]     += (targetPositions[i3]     + tx - posArr[i3])     * speed;
      posArr[i3 + 1] += (targetPositions[i3 + 1] + ty - posArr[i3 + 1]) * speed;
      posArr[i3 + 2] += (targetPositions[i3 + 2] + tz - posArr[i3 + 2]) * speed;
    }
    particles.geometry.attributes.position.needsUpdate = true;

    // Auto-rotate (slow)
    particles.rotation.y += CONFIG.rotationSpeed;

    // Mouse parallax on the particle group
    const targetRotX = mouse.y * CONFIG.mouseInfluence * 0.5;
    const targetRotY = particles.rotation.y + mouse.x * CONFIG.mouseInfluence * 0.3;
    particles.rotation.x += (targetRotX - particles.rotation.x) * 0.02;

    // Gentle camera sway
    camera.position.x += (mouse.x * 15 - camera.position.x) * 0.01;
    camera.position.y += (-mouse.y * 10 - camera.position.y) * 0.01;
    camera.lookAt(0, 0, 0);

    renderer.render(scene, camera);
  }

  // ── Event Handlers ──
  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    particles.material.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio, 2);
  }

  function onMouseMove(e) {
    mouse.targetX = (e.clientX / window.innerWidth - 0.5) * 2;
    mouse.targetY = (e.clientY / window.innerHeight - 0.5) * 2;
  }

  function onTouchMove(e) {
    if (e.touches.length > 0) {
      mouse.targetX = (e.touches[0].clientX / window.innerWidth - 0.5) * 2;
      mouse.targetY = (e.touches[0].clientY / window.innerHeight - 0.5) * 2;
    }
  }

  function onScroll() {
    const scrollTop = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    scrollProgress = docHeight > 0 ? Math.min(scrollTop / docHeight, 1) : 0;
  }

  // ── Boot ──
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
