/* ============================================================
   AGRISPHERE — UI Interactions + 3D Cylinder Scroll Engine
   Inspired by activetheory.net/work helix card system
   ============================================================ */

(function () {
  'use strict';

  /* ══════════════════════════════════════════════════════════
     PROJECT DATA MODEL
  ══════════════════════════════════════════════════════════ */
  const PROJECTS_DATA = {
    'smart-harvest': {
      meta: '2026 / BioAg Industries / Robotics, AI',
      title: 'Smart Harvest',
      desc: 'Smart Harvest represents the cutting edge of automated orchard management. Guided by real-time neural vision models and high-end depth cameras, this autonomous harvesting system detects fruit ripeness with 99.2% accuracy and orchestrates soft-touch robotic grippers to pick produce without causing damage.',
      tech: ['Neural Vision', 'Soft-touch Robotics', 'Edge Computing', 'LiDAR Mapping', 'Predictive AI'],
      img: 'assets/images/smart_harvest.png',
      color: '#ffa147',
      val1: '99.2%', lbl1: 'Pick Accuracy',
      val2: '4.5x',  lbl2: 'Speed vs Manual'
    },
    'hydroponic-skyfarms': {
      meta: '2026 / Urban Canopy / Vertical Farming, IoT',
      title: 'Hydroponic Sky-farms',
      desc: 'Sky-farms utilizes vertical spaces to establish highly controlled agricultural cells in urban environments. Leveraging automated nutrient-injection loops, pH sensing networks, and customized LED spectrums adjusted for each growth phase, these systems produce leafy greens with 95% less water.',
      tech: ['Closed-loop IoT', 'Dynamic LED Spectrums', 'Automated Nutrient Feeds', 'Urban Architecture', 'Sensor Mesh'],
      img: 'assets/images/skyfarms.png',
      color: '#7ccca3',
      val1: '95%',  lbl1: 'Water Saved',
      val2: '365',  lbl2: 'Days Harvest / Year'
    },
    'aquaflora-biofuel': {
      meta: '2025 / Pacific Green / Biofuel, Marine',
      title: 'AquaFlora Biofuel',
      desc: 'AquaFlora is an offshore marine cultivation initiative aimed at producing scalable, carbon-negative biofuel. Strands of genetically optimized kelp grow on deep-water grids anchored to the ocean floor. These kelp arrays capture carbon at ten times the rate of terrestrial forests.',
      tech: ['Marine Kelp Arrays', 'Autonomous Harvesting', 'Telemetry Sensors', 'Biomass Refining', 'Decentralized Grid'],
      img: 'assets/images/aquaflora.png',
      color: '#48bdb5',
      val1: '10x',   lbl1: 'Carbon Capture Rate',
      val2: '12k',   lbl2: 'Tons CO2 Offset'
    },
    'neural-bioshield': {
      meta: '2026 / Verdant Protect / Sensors, Drone',
      title: 'Neural BioShield',
      desc: 'Neural BioShield provides a comprehensive, automated defense system against crop pests and airborne pathogens. Distributed acoustic and optical sensors listen for early signs of infestation, while high-frequency micro-drones perform targeted scan sweeps across vast agricultural landscapes.',
      tech: ['Autonomous Micro-drones', 'Acoustic Pest Sensing', 'ML Classification', 'Bio-controls', 'Thermal Imagery'],
      img: 'assets/images/bioshield.png',
      color: '#e180fc',
      val1: '98%',  lbl1: 'Pesticide Reduced',
      val2: '12ms', lbl2: 'Detection Latency'
    }
  };

  /* ══════════════════════════════════════════════════════════
     3D CYLINDER SCROLL ENGINE
     
     ARCHITECTURE:
     - .innovations-wrapper  = tall scroll container (600vh)
     - .innovations-stage    = position:sticky, 100vh tall
     - .cylinder-viewport    = perspective container
     - .cylinder-scene       = 3D preserve-3d scene (NOT rotated)
     - .cyl-card             = each card individually transformed
     
     APPROACH: Each card is placed on the cylinder individually.
     Card i is positioned at angle (i * STEP_DEG) on the cylinder.
     As scroll progresses, we subtract the scroll angle from each 
     card's position so the "active" card rotates to face the camera.
     
     This avoids rotating the whole scene (which causes z-fighting).
  ══════════════════════════════════════════════════════════ */
  (function initCylinder() {
    const wrapper = document.querySelector('.innovations-wrapper');
    if (!wrapper) return;

    const scene   = document.getElementById('cylinder-scene');
    const cards   = Array.from(document.querySelectorAll('.cyl-card'));
    const dots    = Array.from(document.querySelectorAll('.cyl-dot'));
    const railCanvas = document.getElementById('helix-rail');
    let   railCtx    = null;
    if (!scene || cards.length === 0) return;

    /* ── Constants ─────────────────────────────────────── */
    const N          = cards.length;      // 4 cards
    const STEP_DEG   = 360 / N;          // 90° per card
    // RADIUS controls cylinder depth. CSS perspective is 2800px.
    // Scale factor = perspective / (perspective - translateZ).
    // At RADIUS=480: scale = 2800/2320 ≈ 1.21× — keeps card visually correct.
    const RADIUS     = 480;
    /* How many scroll px per card step; wrapper is 600vh, 
       so 100vh per "step" (entry + 4 cards + exit = 6 slots) */
    const SLOT_FRACTION = 1 / (N + 2);  // each slot is 1/6 of total

    /* ── Live state ─────────────────────────────────────── */
    let scrollAngle  = 0;   // lerp target  (degrees)
    let currentAngle = 0;   // lerp current (degrees)
    let mouseTiltX   = 0;   // lerp'd pitch from mouse Y
    let mouseTiltY   = 0;   // lerp'd yaw   from mouse X
    let rawMouseX    = 0;
    let rawMouseY    = 0;
    let prevActive   = -1;
    let activeColor  = '#4488ff'; // tracks accent of front card

    /* ── Set up canvas resolution ───────────────────────── */
    function initCanvas() {
      if (!railCanvas) return;
      const dpr = window.devicePixelRatio || 1;
      railCanvas.width  = railCanvas.offsetWidth  * dpr;
      railCanvas.height = railCanvas.offsetHeight * dpr;
      railCtx = railCanvas.getContext('2d');
      railCtx.scale(dpr, dpr);
    }
    initCanvas();
    window.addEventListener('resize', initCanvas, { passive: true });

    /* ── Draw the helix rail on canvas each frame ────────── */
    function drawHelix() {
      if (!railCtx || !railCanvas) return;
      const W = railCanvas.offsetWidth;
      const H = railCanvas.offsetHeight;
      railCtx.clearRect(0, 0, W, H);

      const cx        = W / 2;
      const amplitude = W * 0.38;         // sine swing left-right
      const cycles    = N;                 // 4 waves = 4 cards
      // progress 0→1 along the full helix
      const progress  = Math.min(1, Math.max(0, currentAngle / (N * STEP_DEG)));

      // ── 1. Full sine track (dim background) ────────────
      railCtx.beginPath();
      for (let y = 0; y <= H; y += 1.5) {
        const t = y / H;
        const x = cx + amplitude * Math.sin(t * cycles * Math.PI * 2);
        y === 0 ? railCtx.moveTo(x, y) : railCtx.lineTo(x, y);
      }
      railCtx.strokeStyle = 'rgba(255,255,255,0.07)';
      railCtx.lineWidth   = 1;
      railCtx.stroke();

      // ── 2. Lit portion up to current progress ──────────
      const progressY = progress * H;
      railCtx.beginPath();
      for (let y = 0; y <= progressY; y += 1.5) {
        const t = y / H;
        const x = cx + amplitude * Math.sin(t * cycles * Math.PI * 2);
        y === 0 ? railCtx.moveTo(x, y) : railCtx.lineTo(x, y);
      }
      railCtx.strokeStyle = activeColor;
      railCtx.lineWidth   = 1.5;
      railCtx.shadowColor = activeColor;
      railCtx.shadowBlur  = 6;
      railCtx.stroke();
      railCtx.shadowBlur  = 0;

      // ── 3. Glowing progress dot ────────────────────────
      const dotT = progress;
      const dotY = dotT * H;
      const dotX = cx + amplitude * Math.sin(dotT * cycles * Math.PI * 2);

      // Halo
      const halo = railCtx.createRadialGradient(dotX, dotY, 0, dotX, dotY, 14);
      halo.addColorStop(0, activeColor + 'cc');
      halo.addColorStop(1, activeColor + '00');
      railCtx.beginPath();
      railCtx.arc(dotX, dotY, 14, 0, Math.PI * 2);
      railCtx.fillStyle = halo;
      railCtx.fill();

      // Core
      railCtx.beginPath();
      railCtx.arc(dotX, dotY, 2.5, 0, Math.PI * 2);
      railCtx.fillStyle = '#ffffff';
      railCtx.shadowColor = '#ffffff';
      railCtx.shadowBlur  = 8;
      railCtx.fill();
      railCtx.shadowBlur  = 0;

      // ── 4. Tick marks at each card position ───────────
      for (let i = 0; i < N; i++) {
        const cardProgress = (i + 1) / (N + 2);  // matches scrollToCard formula
        const ty = cardProgress * H;
        const tx = cx + amplitude * Math.sin(cardProgress * cycles * Math.PI * 2);
        const reached = progress >= cardProgress - 0.01;
        railCtx.beginPath();
        railCtx.arc(tx, ty, reached ? 3 : 2, 0, Math.PI * 2);
        railCtx.fillStyle = reached ? activeColor : 'rgba(255,255,255,0.2)';
        if (reached) {
          railCtx.shadowColor = activeColor;
          railCtx.shadowBlur  = 6;
        }
        railCtx.fill();
        railCtx.shadowBlur = 0;
      }
    }

    /* ── Read page scroll → cylinder rotation angle ─────── */
    function readScroll() {
      const wrapperTop     = wrapper.getBoundingClientRect().top + window.scrollY;
      const scrollInside   = Math.max(0, window.scrollY - wrapperTop);
      const wrapperRange   = wrapper.offsetHeight - window.innerHeight;
      const t              = wrapperRange > 0 ? scrollInside / wrapperRange : 0;
      // Map t (0→1) across N cards. Entry slot at t=0, exit at t=1.
      // Active card i should be at: t ≈ (i + 1) / (N + 2)
      // → scrollAngle = (t * N) * STEP_DEG
      scrollAngle = t * N * STEP_DEG;
    }

    /* ── Compute & apply transforms for every card ────────── */
    function applyTransforms() {
      cards.forEach((card, i) => {
        // Base angle for this card on the cylinder (i=0 faces forward)
        const cardBaseAngle = i * STEP_DEG;

        // Subtract current scroll angle so the active card faces camera
        let relAngle = cardBaseAngle - currentAngle;

        // Normalise to -180…+180 for symmetrical fade
        relAngle = ((relAngle + 180) % 360 + 360) % 360 - 180;

        // Whether this is the front card
        const isFront = Math.abs(relAngle) < STEP_DEG * 0.5;

        // ── Scale / opacity driven by angular distance ──────
        const absDeg   = Math.abs(relAngle);
        // Smooth opacity: full at front, 0 at back (≥135°)
        const opacity  = Math.max(0, 1 - absDeg / 120);
        // Scale: 1 at front, ~0.7 at back
        const scale    = 1 - Math.pow(absDeg / 180, 1.2) * 0.32;

        // ── Mouse tilt (only for active card) ────────────────
        const tiltPitch = isFront ? mouseTiltX * 5  : 0;
        const tiltYaw   = isFront ? mouseTiltY * 3  : 0;

        // ── Build transform ───────────────────────────────────
        // Place card on cylinder surface at relAngle, facing the camera:
        //   1. rotateY(relAngle)   — orbit around Y axis
        //   2. translateZ(RADIUS)  — push to cylinder surface
        //   3. rotateY(-relAngle)  — counter-rotate to face camera
        //   4. translate(-50%,-50%)— center within absolute parent
        //   5. scale + tilt
        card.style.transform =
          `translate(-50%, -50%)` +
          ` rotateY(${relAngle}deg)` +
          ` translateZ(${RADIUS}px)` +
          ` rotateY(${-relAngle + tiltYaw}deg)` +
          ` rotateX(${tiltPitch}deg)` +
          ` scale(${scale})`;

        card.style.opacity = opacity.toFixed(3);
        // z-index: front card highest
        card.style.zIndex  = Math.round((1 - absDeg / 180) * 20);

        // Active class & dots
        if (isFront && prevActive !== i) {
          prevActive = i;
          cards.forEach((c) => c.classList.remove('is-active'));
          card.classList.add('is-active');
          dots.forEach((d, di) => d.classList.toggle('active', di === i));
          // Update active colour for helix
          activeColor = card.dataset.color || '#4488ff';
        }
        // Ensure non-front cards lose is-active
        if (!isFront) card.classList.remove('is-active');
      });
    }

    /* ── rAF loop ───────────────────────────────────────── */
    function tick() {
      const LERP = 0.075;
      currentAngle  += (scrollAngle  - currentAngle)  * LERP;
      mouseTiltX    += (rawMouseX    - mouseTiltX)     * 0.08;
      mouseTiltY    += (rawMouseY    - mouseTiltY)     * 0.08;
      applyTransforms();
      drawHelix();
      requestAnimationFrame(tick);
    }

    /* ── Events ─────────────────────────────────────────── */
    window.addEventListener('scroll', readScroll, { passive: true });

    window.addEventListener('mousemove', (e) => {
      rawMouseX = (e.clientY / window.innerHeight - 0.5) * 2;  // pitch
      rawMouseY = (e.clientX / window.innerWidth  - 0.5) * 2;  // yaw
    }, { passive: true });

    // Click: open overlay if active, else scroll to card
    cards.forEach((card) => {
      card.addEventListener('click', () => {
        if (card.classList.contains('is-active')) {
          openProject(card.getAttribute('data-project'));
        } else {
          scrollToCard(parseInt(card.dataset.index, 10));
        }
      });

      // Cursor morph on active card hover
      card.addEventListener('mouseenter', () => {
        if (!card.classList.contains('is-active')) return;
        const cur  = document.getElementById('custom-cursor');
        const text = cur && cur.querySelector('.cursor-text');
        if (cur) {
          cur.classList.add('active');
          cur.style.borderColor     = card.dataset.color || '';
          cur.style.backgroundColor = card.dataset.color || '';
        }
        if (text) text.textContent = 'EXPLORE';
      });
      card.addEventListener('mouseleave', () => {
        const cur  = document.getElementById('custom-cursor');
        const text = cur && cur.querySelector('.cursor-text');
        if (cur) {
          cur.classList.remove('active');
          cur.style.borderColor     = '';
          cur.style.backgroundColor = '';
        }
        if (text) text.textContent = '';
      });
    });

    function scrollToCard(idx) {
      const wrapperTop    = wrapper.getBoundingClientRect().top + window.scrollY;
      const wrapperRange  = wrapper.offsetHeight - window.innerHeight;
      // t where this card is centred = (idx + 1) / (N + 2)
      const t             = (idx + 1) / (N + 2);
      window.scrollTo({ top: wrapperTop + t * wrapperRange, behavior: 'smooth' });
    }

    /* Boot */
    readScroll();
    tick();
  })();


  /* ══════════════════════════════════════════════════════════
     CUSTOM DYNAMIC CURSOR
  ══════════════════════════════════════════════════════════ */
  (function initCursor() {
    const cursor     = document.getElementById('custom-cursor');
    if (!cursor) return;
    const cursorText = cursor.querySelector('.cursor-text');
    let mPos = { x: -200, y: -200 };
    let cPos = { x: -200, y: -200 };

    window.addEventListener('mousemove', (e) => {
      mPos.x = e.clientX;
      mPos.y = e.clientY;
    }, { passive: true });

    (function loop() {
      cPos.x += (mPos.x - cPos.x) * 0.12;
      cPos.y += (mPos.y - cPos.y) * 0.12;
      cursor.style.left = cPos.x + 'px';
      cursor.style.top  = cPos.y + 'px';
      requestAnimationFrame(loop);
    })();
  })();


  /* ══════════════════════════════════════════════════════════
     PROJECT DETAIL OVERLAY
  ══════════════════════════════════════════════════════════ */
  const overlay  = document.getElementById('project-overlay');
  const closeBtn = overlay && overlay.querySelector('.overlay-close');
  const backdrop = overlay && overlay.querySelector('.overlay-backdrop');

  function openProject(projectId) {
    const data = PROJECTS_DATA[projectId];
    if (!data || !overlay) return;

    overlay.querySelector('.overlay-meta').textContent  = data.meta;
    overlay.querySelector('.overlay-title').textContent = data.title;
    overlay.querySelector('.overlay-desc').textContent  = data.desc;

    const tagsContainer = overlay.querySelector('.tech-tags');
    if (tagsContainer) {
      tagsContainer.innerHTML = '';
      data.tech.forEach((techName) => {
        const tag = document.createElement('span');
        tag.className   = 'tech-tag';
        tag.textContent = techName;
        tagsContainer.appendChild(tag);
      });
    }

    const img = overlay.querySelector('.overlay-visual-img');
    if (img) { img.src = data.img; img.alt = data.title; }

    const v1 = overlay.querySelector('.val-1'); if (v1) v1.textContent = data.val1;
    const l1 = overlay.querySelector('.lbl-1'); if (l1) l1.textContent = data.lbl1;
    const v2 = overlay.querySelector('.val-2'); if (v2) v2.textContent = data.val2;
    const l2 = overlay.querySelector('.lbl-2'); if (l2) l2.textContent = data.lbl2;

    overlay.style.setProperty('--overlay-accent', data.color);
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeProject() {
    if (!overlay) return;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  if (closeBtn) closeBtn.addEventListener('click', closeProject);
  if (backdrop)  backdrop.addEventListener('click', closeProject);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && overlay && overlay.classList.contains('open')) closeProject();
  });


  /* ══════════════════════════════════════════════════════════
     NAVBAR SCROLL EFFECT
  ══════════════════════════════════════════════════════════ */
  const navbar = document.querySelector('.navbar');
  window.addEventListener('scroll', () => {
    if (navbar) navbar.classList.toggle('scrolled', window.scrollY > 60);
  }, { passive: true });

  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const id = link.getAttribute('href');
      if (id === '#') return;
      const target = document.querySelector(id);
      if (target) {
        e.preventDefault();
        window.scrollTo({
          top: target.getBoundingClientRect().top + window.scrollY - 80,
          behavior: 'smooth'
        });
      }
    });
  });


  /* ══════════════════════════════════════════════════════════
     INTERSECTION OBSERVER — section fade-ins
  ══════════════════════════════════════════════════════════ */
  const obs = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        obs.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -60px 0px' });

  document.querySelectorAll('.showcase-content, .showcase-visual').forEach((el) => obs.observe(el));

  document.querySelectorAll('.stat-card').forEach((card, i) => {
    card.style.transitionDelay = `${i * 100}ms`;
    obs.observe(card);
  });


  /* ══════════════════════════════════════════════════════════
     COUNT-UP STATS
  ══════════════════════════════════════════════════════════ */
  function animateCounter(el, target, suffix) {
    const dur = 2000, start = performance.now();
    (function update(now) {
      const p    = Math.min((now - start) / dur, 1);
      const ease = 1 - Math.pow(1 - p, 4);
      el.textContent = Math.floor(target * ease).toLocaleString() + suffix;
      if (p < 1) requestAnimationFrame(update);
    })(start);
  }

  const counterObs = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) {
        const el     = e.target;
        const target = parseInt(el.dataset.target, 10);
        const suffix = el.dataset.suffix || '';
        animateCounter(el, target, suffix);
        counterObs.unobserve(el);
      }
    });
  }, { threshold: 0.5 });

  document.querySelectorAll('[data-counter]').forEach((el) => counterObs.observe(el));


  /* ══════════════════════════════════════════════════════════
     SCROLL PROGRESS BAR
  ══════════════════════════════════════════════════════════ */
  const progressBar = document.querySelector('.scroll-progress-fill');
  if (progressBar) {
    window.addEventListener('scroll', () => {
      const d = document.documentElement;
      progressBar.style.width =
        ((window.scrollY / (d.scrollHeight - d.clientHeight)) * 100) + '%';
    }, { passive: true });
  }


  /* ══════════════════════════════════════════════════════════
     BOOT
  ══════════════════════════════════════════════════════════ */
  window.addEventListener('load', () => {
    document.documentElement.classList.add('loaded');
  });

})();
