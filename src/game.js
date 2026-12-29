/* G1209 — Eclipse Tachometer Engine & Renderer */
(function (global) {
  "use strict";

  const CFG = global.G1209_CONFIG;
  if (!CFG) {
    throw new Error("G1209_CONFIG must be loaded before src/game.js");
  }

  const STATES = CFG.STATES;
  const W = CFG.WIDTH;
  const H = CFG.HEIGHT;
  const D = CFG.DIAL;
  const C = CFG.COLORS;
  const TAU = Math.PI * 2;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  /* ------------------------------------------------------------------
   * Audio Synthesizer (Procedural Web Audio, Zero External Assets)
   * ------------------------------------------------------------------ */
  const Sound = {
    ctx: null,
    enabled: true,

    ensure() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },

    tone({ freq = 440, endFreq = null, duration = 0.12, type = "sine", gain = 0.12, delay = 0 }) {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const vol = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + duration);
      }
      vol.gain.setValueAtTime(0.0001, now);
      vol.gain.linearRampToValueAtTime(gain, now + 0.012);
      vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(vol);
      vol.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    },

    uiClick() {
      this.tone({ freq: 640, endFreq: 860, duration: 0.055, type: "triangle", gain: 0.08 });
    },

    uiHover() {
      this.tone({ freq: 420, endFreq: 480, duration: 0.03, type: "sine", gain: 0.035 });
    },

    lockGood(combo) {
      const pitch = 380 + Math.min(combo, 12) * 32;
      this.tone({ freq: pitch, endFreq: pitch * 1.12, duration: 0.14, type: "triangle", gain: 0.14 });
      this.tone({ freq: pitch * 1.5, duration: 0.12, type: "sine", gain: 0.06, delay: 0.02 });
    },

    lockPerfect(combo) {
      const root = 520 + Math.min(combo, 12) * 38;
      this.tone({ freq: root, duration: 0.22, type: "triangle", gain: 0.15 });
      this.tone({ freq: root * 1.25, duration: 0.25, type: "sine", gain: 0.10, delay: 0.03 });
      this.tone({ freq: root * 1.5, duration: 0.30, type: "sine", gain: 0.09, delay: 0.055 });
    },

    miss(redline) {
      this.tone({ freq: redline ? 190 : 145, endFreq: 55, duration: 0.24, type: "sawtooth", gain: 0.12 });
      this.tone({ freq: 110, endFreq: 45, duration: 0.28, type: "square", gain: 0.06, delay: 0.02 });
    },

    win() {
      const notes = [392, 493.88, 587.33, 783.99, 987.77];
      notes.forEach((n, i) => {
        this.tone({ freq: n, duration: 0.42, type: i % 2 === 0 ? "triangle" : "sine", gain: 0.12, delay: i * 0.075 });
      });
    },

    lose() {
      const notes = [330, 277, 220, 146.8];
      notes.forEach((n, i) => {
        this.tone({ freq: n, endFreq: n * 0.88, duration: 0.30, type: "sawtooth", gain: 0.08, delay: i * 0.11 });
      });
    }
  };

  /* ------------------------------------------------------------------
   * Persistence (Best Score & Stars per Level)
   * ------------------------------------------------------------------ */
  function loadProgress() {
    const fallback = { bestTotal: 0, levels: {} };
    try {
      const raw = global.localStorage.getItem(CFG.STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        bestTotal: Number(parsed.bestTotal) || 0,
        levels: parsed.levels && typeof parsed.levels === "object" ? parsed.levels : {}
      };
    } catch (_) {
      return fallback;
    }
  }

  function saveProgress() {
    try {
      global.localStorage.setItem(CFG.STORAGE_KEY, JSON.stringify(progress));
    } catch (_) {
      // Ignore storage failures in restricted contexts
    }
  }

  const progress = loadProgress();

  /* ------------------------------------------------------------------
   * Math & Geometry Helpers
   * ------------------------------------------------------------------ */
  function normalizeAngle(a) {
    let r = a % TAU;
    if (r < 0) r += TAU;
    return r;
  }

  function angleDiff(a, b) {
    let d = normalizeAngle(a - b);
    if (d > Math.PI) d -= TAU;
    return d;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function roundRectPath(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function hitRect(px, py, rect) {
    return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
  }

  /* ------------------------------------------------------------------
   * Ambient Background Particles (Stars + Solar Dust)
   * ------------------------------------------------------------------ */
  const stars = Array.from({ length: 120 }, (_, i) => ({
    x: (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * W,
    y: (Math.sin(i * 78.233 + 1.3) * 43758.5453 % 1 + 1) % 1 * H,
    r: 0.6 + (i % 4) * 0.48,
    alpha: 0.2 + (i % 5) * 0.14,
    phase: i * 0.71,
    speed: 0.6 + (i % 7) * 0.25,
    hue: i % 9 === 0 ? C.goldBright : i % 7 === 0 ? C.cyan : "#dce7ff"
  }));

  /* ------------------------------------------------------------------
   * Core Game State
   * ------------------------------------------------------------------ */
  let state = STATES.MENU;
  let currentLevelIndex = 0;

  let elapsedTime = 0;
  let lastTimestamp = 0;
  let hitstop = 0;
  let shakeMag = 0;
  let flashColor = null;
  let flashAlpha = 0;
  let totalityFlare = 0;

  // Pointer & UI button registry
  const pointer = { x: W / 2, y: H / 2, down: false, hoveredId: null };
  let buttons = [];

  // Active run telemetry
  let run = createEmptyRun(CFG.LEVELS[0]);

  // Menu idle animation needle
  const idle = {
    angle: -Math.PI / 2,
    speed: 0.85,
    gateAngle: -Math.PI / 6,
    gateArc: 0.54,
    trail: []
  };

  // Visual FX pools
  let particles = [];
  let shockwaves = [];
  let floaters = [];

  function createEmptyRun(level) {
    const redlines = [];
    for (let i = 0; i < level.redlineCount; i++) {
      const offset = Math.PI + i * Math.PI * (level.redlineCount === 2 ? 1.0 : 0.8);
      redlines.push({
        angle: normalizeAngle(offset),
        arc: level.redlineArc,
        speed: level.redlineSpeed * (i % 2 === 0 ? 1 : -1)
      });
    }

    return {
      level,
      needleAngle: -Math.PI / 2,
      direction: 1,
      speed: level.baseSpeed,
      instantSpeed: level.baseSpeed,
      rpmDisplay: 0,
      rpmHistory: new Array(36).fill(0.25),
      rpmSampleTimer: 0,
      trail: [],

      gateAngle: normalizeAngle(-Math.PI / 2 + 1.45),
      gateArc: level.gateArc,
      gateSpawnFlash: 1,
      gateDriftDir: 1,

      redlines,

      locks: 0,
      integrity: level.integrity,
      maxIntegrity: level.integrity,
      timeLeft: level.timeLimit,
      timeLimit: level.timeLimit,

      score: 0,
      combo: 0,
      maxCombo: 0,
      perfects: 0,
      goods: 0,
      misses: 0,
      shotHistory: [], // 'P' | 'G' | 'M' | 'R'
      loseReason: "",
      starsEarned: 0,
      timeBonus: 0,
      integrityBonus: 0,
      isNewBest: false
    };
  }

  /* ------------------------------------------------------------------
   * Public State Sync on window (supports inspection & tests)
   * ------------------------------------------------------------------ */
  function setState(nextState) {
    state = nextState;
    pointer.hoveredId = null;
    global.gameState = state;
    global.G1209_STATE = state;
    syncCanvasAria();
  }

  function syncCanvasAria() {
    canvas.setAttribute("data-state", state);
    canvas.setAttribute("data-level", String(currentLevelIndex + 1));
  }

  function startLevel(index) {
    currentLevelIndex = clamp(index, 0, CFG.LEVELS.length - 1);
    const level = CFG.LEVELS[currentLevelIndex];
    run = createEmptyRun(level);
    particles = [];
    shockwaves = [];
    floaters = [];
    hitstop = 0;
    shakeMag = 0;
    flashAlpha = 0;
    totalityFlare = 0;
    setState(STATES.PLAY);
  }

  function restartCurrentLevel() {
    if (state === STATES.PLAY || state === STATES.WIN || state === STATES.LOSE) {
      Sound.uiClick();
      startLevel(currentLevelIndex);
    }
  }

  /* ------------------------------------------------------------------
   * FX Spawners
   * ------------------------------------------------------------------ */
  function spawnBurst(x, y, color, count, speedMin = 80, speedMax = 280, life = 0.55) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = lerp(speedMin, speedMax, Math.random());
      particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: 1.5 + Math.random() * 3.2,
        color,
        life,
        maxLife: life,
        drag: 0.94
      });
    }
  }

  function spawnArcSparks(angle, color, count) {
    const px = D.CENTER_X + Math.cos(angle) * D.RING_RADIUS;
    const py = D.CENTER_Y + Math.sin(angle) * D.RING_RADIUS;
    spawnBurst(px, py, color, count, 70, 320, 0.58);
  }

  function spawnShockwave(radius, targetRadius, color, width = 4, life = 0.45) {
    shockwaves.push({
      radius,
      targetRadius,
      color,
      width,
      life,
      maxLife: life
    });
  }

  function spawnFloater(x, y, text, subtext, color) {
    floaters.push({
      x,
      y,
      vy: -56,
      text,
      subtext: subtext || "",
      color,
      life: 0.9,
      maxLife: 0.9
    });
  }

  function triggerFlash(color, alpha = 0.24) {
    flashColor = color;
    flashAlpha = Math.max(flashAlpha, alpha);
  }

  /* ------------------------------------------------------------------
   * Gate Placement Helper (avoids spawning right on top of needle or redlines)
   * ------------------------------------------------------------------ */
  function relocateGate() {
    const minFromNeedle = 1.25;
    const maxFromNeedle = 2.95;
    let candidate = run.needleAngle + run.direction * lerp(minFromNeedle, maxFromNeedle, Math.random());
    candidate = normalizeAngle(candidate);

    for (let attempt = 0; attempt < 12; attempt++) {
      let overlapsRedline = false;
      for (const rl of run.redlines) {
        if (Math.abs(angleDiff(candidate, rl.angle)) < (run.gateArc + rl.arc) * 0.55 + 0.14) {
          overlapsRedline = true;
          break;
        }
      }
      if (!overlapsRedline) break;
      candidate = normalizeAngle(run.needleAngle + run.direction * lerp(minFromNeedle, maxFromNeedle, Math.random()));
    }

    run.gateAngle = candidate;
    run.gateSpawnFlash = 1.0;
    run.gateDriftDir = Math.random() < 0.5 ? 1 : -1;
  }

  /* ------------------------------------------------------------------
   * Gameplay Click Evaluation
   * ------------------------------------------------------------------ */
  function handlePlayClick() {
    if (state !== STATES.PLAY) return;

    const delta = Math.abs(angleDiff(run.needleAngle, run.gateAngle));
    const halfGate = run.gateArc * 0.5;
    const halfPerfect = halfGate * run.level.perfectRatio;
    const hitX = D.CENTER_X + Math.cos(run.needleAngle) * D.RING_RADIUS;
    const hitY = D.CENTER_Y + Math.sin(run.needleAngle) * D.RING_RADIUS;

    // Check if inside a redline hazard
    let inRedline = false;
    for (const rl of run.redlines) {
      if (Math.abs(angleDiff(run.needleAngle, rl.angle)) <= rl.arc * 0.5) {
        inRedline = true;
        break;
      }
    }

    if (delta <= halfPerfect) {
      // PERFECT LOCK
      run.combo += 1;
      run.maxCombo = Math.max(run.maxCombo, run.combo);
      run.perfects += 1;
      run.locks += 1;
      run.shotHistory.push("P");

      const mult = Math.min(1 + (run.combo - 1) * CFG.SCORING.COMBO_STEP, CFG.SCORING.COMBO_MAX_MULT);
      const pts = Math.round(CFG.SCORING.PERFECT_BASE * mult);
      run.score += pts;

      hitstop = CFG.SCORING.HITSTOP_PERFECT;
      shakeMag = 7;
      triggerFlash(C.gold, 0.22);
      Sound.lockPerfect(run.combo);
      spawnArcSparks(run.needleAngle, C.goldBright, 28);
      spawnArcSparks(run.needleAngle, C.cyan, 10);
      spawnShockwave(D.RING_RADIUS - 12, D.OUTER_RADIUS + 85, C.goldBright, 5, 0.5);
      spawnShockwave(D.CORE_RADIUS, D.RING_RADIUS + 18, C.gold, 2.5, 0.36);
      spawnFloater(hitX, hitY - 12, "PERFECT", `+${pts}`, C.goldBright);

      advanceAfterHit();
    } else if (delta <= halfGate) {
      // GOOD LOCK
      run.combo += 1;
      run.maxCombo = Math.max(run.maxCombo, run.combo);
      run.goods += 1;
      run.locks += 1;
      run.shotHistory.push("G");

      const mult = Math.min(1 + (run.combo - 1) * CFG.SCORING.COMBO_STEP, CFG.SCORING.COMBO_MAX_MULT);
      const pts = Math.round(CFG.SCORING.GOOD_BASE * mult);
      run.score += pts;

      hitstop = CFG.SCORING.HITSTOP_GOOD;
      shakeMag = 3.5;
      triggerFlash(C.cyan, 0.14);
      Sound.lockGood(run.combo);
      spawnArcSparks(run.needleAngle, C.cyan, 18);
      spawnShockwave(D.RING_RADIUS - 6, D.OUTER_RADIUS + 42, C.cyan, 3, 0.38);
      spawnFloater(hitX, hitY - 10, "LOCKED", `+${pts}`, C.cyan);

      advanceAfterHit();
    } else {
      // MISS OR REDLINE OVERLOAD
      run.combo = 0;
      run.misses += 1;
      run.integrity -= 1;
      run.shotHistory.push(inRedline ? "R" : "M");

      hitstop = CFG.SCORING.HITSTOP_MISS;
      shakeMag = inRedline ? 15 : 10;
      triggerFlash(C.crimson, inRedline ? 0.34 : 0.24);
      Sound.miss(inRedline);
      spawnArcSparks(run.needleAngle, C.crimson, inRedline ? 30 : 18);
      spawnShockwave(D.RING_RADIUS, D.RING_RADIUS + 55, C.crimson, 4, 0.35);
      spawnFloater(hitX, hitY - 10, inRedline ? "REDLINE!" : "DRIFT MISS", "-1 SEAL", C.crimson);

      if (run.integrity <= 0) {
        triggerLose("INTEGRITY BREACHED");
      }
    }
  }

  function advanceAfterHit() {
    if (run.locks >= run.level.targetLocks) {
      triggerWin();
      return;
    }

    run.speed = run.level.baseSpeed + run.locks * run.level.speedRamp;
    run.gateArc = Math.max(run.level.minGateArc, run.gateArc - run.level.gateShrinkPerHit);
    if (run.level.reverseOnHit) {
      run.direction *= -1;
    }
    relocateGate();
  }

  function triggerWin() {
    run.timeBonus = Math.round(run.timeLeft * CFG.SCORING.TIME_BONUS_PER_SEC);
    run.integrityBonus = run.integrity * CFG.SCORING.INTEGRITY_BONUS;
    run.score += run.timeBonus + run.integrityBonus;

    const totalClicks = run.perfects + run.goods + run.misses;
    const accuracy = totalClicks > 0 ? (run.perfects + run.goods) / totalClicks : 1;
    if (run.misses === 0 && accuracy >= 1 && run.perfects >= Math.ceil(run.level.targetLocks * 0.45)) {
      run.starsEarned = 3;
    } else if (accuracy >= 0.78 && run.integrity >= 2) {
      run.starsEarned = 2;
    } else {
      run.starsEarned = 1;
    }

    const lvlKey = String(run.level.id);
    const prev = progress.levels[lvlKey] || { bestScore: 0, stars: 0, completed: false };
    run.isNewBest = run.score > prev.bestScore;
    progress.levels[lvlKey] = {
      bestScore: Math.max(prev.bestScore, run.score),
      stars: Math.max(prev.stars, run.starsEarned),
      completed: true
    };
    const totalBest = Object.values(progress.levels).reduce((s, e) => s + (e.bestScore || 0), 0);
    progress.bestTotal = Math.max(progress.bestTotal, totalBest);
    saveProgress();

    totalityFlare = 1.0;
    shakeMag = 11;
    triggerFlash(C.goldBright, 0.48);
    spawnBurst(D.CENTER_X, D.CENTER_Y, C.goldBright, 60, 120, 460, 1.15);
    spawnBurst(D.CENTER_X, D.CENTER_Y, C.cyan, 28, 100, 360, 0.95);
    spawnShockwave(D.CORE_RADIUS, D.OUTER_RADIUS + 260, C.goldBright, 8, 0.85);
    spawnShockwave(D.CORE_RADIUS * 0.7, D.OUTER_RADIUS + 140, C.cyan, 4, 0.65);
    Sound.win();
    setState(STATES.WIN);
  }

  function triggerLose(reason) {
    run.loseReason = reason;
    shakeMag = 14;
    triggerFlash(C.crimson, 0.42);
    spawnShockwave(D.RING_RADIUS, D.CORE_RADIUS - 30, C.crimson, 5, 0.65);
    Sound.lose();
    setState(STATES.LOSE);
  }

  /* ------------------------------------------------------------------
   * Fixed-Bounded Update Step (dt <= 0.05s)
   * ------------------------------------------------------------------ */
  function update(dt) {
    elapsedTime += dt;

    // Decay global juice timers
    shakeMag = Math.max(0, shakeMag - dt * 36);
    flashAlpha = Math.max(0, flashAlpha - dt * 0.95);
    totalityFlare = Math.max(0, totalityFlare - dt * 0.55);

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const damp = Math.pow(p.drag, dt * 60);
      p.vx *= damp;
      p.vy *= damp;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Update shockwaves
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const s = shockwaves[i];
      s.life -= dt;
      if (s.life <= 0) shockwaves.splice(i, 1);
    }

    // Update floaters
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.y += f.vy * dt;
      f.vy *= 0.94;
      f.life -= dt;
      if (f.life <= 0) floaters.splice(i, 1);
    }

    // Idle sweep for non-play screens
    if (state !== STATES.PLAY) {
      idle.angle = normalizeAngle(idle.angle + idle.speed * dt);
      idle.gateAngle = normalizeAngle(idle.gateAngle + 0.14 * dt);
      idle.trail.push(idle.angle);
      if (idle.trail.length > 22) idle.trail.shift();
      return;
    }

    // Hitstop freeze frame for tactile impact
    if (hitstop > 0) {
      hitstop = Math.max(0, hitstop - dt);
      return;
    }

    // Countdown timer
    run.timeLeft = Math.max(0, run.timeLeft - dt);
    if (run.timeLeft <= 0) {
      triggerLose("SOLAR WINDOW CLOSED");
      return;
    }

    // Surge modulation for needle velocity
    const surge = run.level.surgeAmp
      ? 1 + Math.sin(elapsedTime * run.level.surgeFreq) * run.level.surgeAmp
      : 1;
    run.instantSpeed = run.speed * surge;
    run.needleAngle = normalizeAngle(run.needleAngle + run.direction * run.instantSpeed * dt);

    // Smooth RPM telemetry readout
    const targetRpm = clamp((run.instantSpeed / 4.8) * D.MAX_RPM, 950, D.MAX_RPM);
    run.rpmDisplay = lerp(run.rpmDisplay, targetRpm, Math.min(1, dt * 10));

    run.rpmSampleTimer += dt;
    if (run.rpmSampleTimer >= 0.08) {
      run.rpmSampleTimer = 0;
      run.rpmHistory.push(clamp(run.rpmDisplay / D.MAX_RPM, 0.06, 1));
      if (run.rpmHistory.length > 36) run.rpmHistory.shift();
    }

    // Needle trail
    run.trail.push({ angle: run.needleAngle, dir: run.direction });
    if (run.trail.length > 20) run.trail.shift();

    // Gate drift & spawn flash
    if (run.level.gateDriftSpeed !== 0) {
      run.gateAngle = normalizeAngle(run.gateAngle + run.level.gateDriftSpeed * run.gateDriftDir * dt);
    }
    run.gateSpawnFlash = Math.max(0, run.gateSpawnFlash - dt * 3.0);

    // Orbiting redline hazard arcs
    for (const rl of run.redlines) {
      rl.angle = normalizeAngle(rl.angle + rl.speed * dt);
    }
  }

  /* ------------------------------------------------------------------
   * Drawing Primitives
   * ------------------------------------------------------------------ */
  function drawBackground() {
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);

    // Deep atmospheric radial glow
    const bgGrad = ctx.createRadialGradient(D.CENTER_X, D.CENTER_Y, 60, D.CENTER_X, D.CENTER_Y, 680);
    if (state === STATES.LOSE) {
      bgGrad.addColorStop(0, "rgba(180, 28, 56, 0.18)");
      bgGrad.addColorStop(0.45, "rgba(28, 12, 24, 0.35)");
    } else if (state === STATES.WIN) {
      bgGrad.addColorStop(0, "rgba(255, 210, 105, 0.28)");
      bgGrad.addColorStop(0.45, "rgba(38, 52, 84, 0.25)");
    } else {
      bgGrad.addColorStop(0, "rgba(245, 165, 36, 0.14)");
      bgGrad.addColorStop(0.38, "rgba(22, 34, 66, 0.28)");
    }
    bgGrad.addColorStop(1, "rgba(5, 7, 14, 0)");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle telemetry grid reticle lines
    ctx.save();
    ctx.strokeStyle = "rgba(130, 160, 220, 0.045)";
    ctx.lineWidth = 1;
    for (let x = 80; x < W; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 80; y < H; y += 80) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.restore();

    // Twinkling starfield
    for (const s of stars) {
      const tw = 0.55 + 0.45 * Math.sin(elapsedTime * s.speed + s.phase);
      ctx.globalAlpha = s.alpha * tw;
      ctx.fillStyle = s.hue;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Outer technical corner brackets
    drawCornerBrackets();
  }

  function drawCornerBrackets() {
    const m = 18;
    const len = 26;
    ctx.save();
    ctx.strokeStyle = "rgba(245, 185, 66, 0.24)";
    ctx.lineWidth = 1.5;

    const corners = [
      [m, m, 1, 1],
      [W - m, m, -1, 1],
      [m, H - m, 1, -1],
      [W - m, H - m, -1, -1]
    ];
    for (const [x, y, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(x, y + dy * len);
      ctx.lineTo(x, y);
      ctx.lineTo(x + dx * len, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEclipseCorona(cx, cy, intensity = 1) {
    const pulse = 1 + Math.sin(elapsedTime * 2.2) * 0.04;
    const coronaR = D.CORE_RADIUS * (1.72 + totalityFlare * 0.65) * pulse;

    const grad = ctx.createRadialGradient(cx, cy, D.CORE_RADIUS * 0.78, cx, cy, coronaR);
    if (state === STATES.LOSE) {
      grad.addColorStop(0, "rgba(255, 68, 102, 0.58)");
      grad.addColorStop(0.28, "rgba(180, 28, 56, 0.24)");
      grad.addColorStop(1, "rgba(5, 7, 14, 0)");
    } else {
      grad.addColorStop(0, `rgba(255, 232, 155, ${0.72 * intensity})`);
      grad.addColorStop(0.18, `rgba(245, 165, 36, ${0.36 * intensity})`);
      grad.addColorStop(0.52, `rgba(56, 180, 255, ${0.10 * intensity})`);
      grad.addColorStop(1, "rgba(5, 7, 14, 0)");
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, coronaR, 0, TAU);
    ctx.fill();

    // Animated diamond-ring corona highlight on rim
    const rimAngle = -Math.PI * 0.24 + Math.sin(elapsedTime * 0.5) * 0.14;
    const rx = cx + Math.cos(rimAngle) * D.CORE_RADIUS;
    const ry = cy + Math.sin(rimAngle) * D.CORE_RADIUS;
    const sparkR = (28 + totalityFlare * 80) * pulse;
    const flare = ctx.createRadialGradient(rx, ry, 1, rx, ry, sparkR);
    flare.addColorStop(0, "rgba(255, 250, 224, 0.92)");
    flare.addColorStop(0.3, "rgba(245, 185, 66, 0.35)");
    flare.addColorStop(1, "rgba(245, 185, 66, 0)");
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.arc(rx, ry, sparkR, 0, TAU);
    ctx.fill();
  }

  function drawTachometer(isPlayMode) {
    const cx = D.CENTER_X;
    const cy = D.CENTER_Y;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 6);

    drawEclipseCorona(cx, cy, isPlayMode ? 1.0 : 0.72);

    // Outer metallic housing bezel
    ctx.save();
    const bezelGrad = ctx.createLinearGradient(cx - D.OUTER_RADIUS, cy - D.OUTER_RADIUS, cx + D.OUTER_RADIUS, cy + D.OUTER_RADIUS);
    bezelGrad.addColorStop(0, "#24304b");
    bezelGrad.addColorStop(0.5, "#0d1324");
    bezelGrad.addColorStop(1, "#1e273d");
    ctx.fillStyle = "rgba(7, 10, 20, 0.76)";
    ctx.beginPath();
    ctx.arc(cx, cy, D.OUTER_RADIUS, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = bezelGrad;
    ctx.lineWidth = 6;
    ctx.stroke();

    // Thin outer precision ring
    ctx.strokeStyle = "rgba(245, 185, 66, 0.25)";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(cx, cy, D.OUTER_RADIUS + 9, 0, TAU);
    ctx.stroke();

    // Cardinal reticle marks outside bezel
    ctx.strokeStyle = "rgba(56, 226, 255, 0.32)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (D.OUTER_RADIUS + 11), cy + Math.sin(a) * (D.OUTER_RADIUS + 11));
      ctx.lineTo(cx + Math.cos(a) * (D.OUTER_RADIUS + 26), cy + Math.sin(a) * (D.OUTER_RADIUS + 26));
      ctx.stroke();
    }

    // Track recess
    ctx.strokeStyle = "rgba(255, 255, 255, 0.065)";
    ctx.lineWidth = D.RING_WIDTH;
    ctx.beginPath();
    ctx.arc(cx, cy, D.RING_RADIUS, 0, TAU);
    ctx.stroke();

    // Timer arc wrapping just inside outer bezel
    if (isPlayMode) {
      const timerRatio = clamp(run.timeLeft / run.timeLimit, 0, 1);
      const timerColor = timerRatio < 0.25 ? C.crimson : timerRatio < 0.5 ? C.amber : C.cyan;
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, D.TIMER_RADIUS, -Math.PI / 2, -Math.PI / 2 + TAU);
      ctx.stroke();

      ctx.strokeStyle = timerColor;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, cy, D.TIMER_RADIUS, -Math.PI / 2, -Math.PI / 2 + TAU * timerRatio);
      ctx.stroke();
      ctx.lineCap = "butt";
    }

    // Redline hazard arcs
    if (isPlayMode && run.redlines.length > 0) {
      for (const rl of run.redlines) {
        const start = rl.angle - rl.arc / 2;
        const end = rl.angle + rl.arc / 2;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 58, 92, ${0.42 + pulse * 0.22})`;
        ctx.lineWidth = D.RING_WIDTH - 2;
        ctx.beginPath();
        ctx.arc(cx, cy, D.RING_RADIUS, start, end);
        ctx.stroke();

        // Crisp inner/outer red edge arcs
        ctx.strokeStyle = C.crimson;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, D.RING_RADIUS + D.RING_WIDTH * 0.5, start, end);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, D.RING_RADIUS - D.RING_WIDTH * 0.5, start, end);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Target Gate Arc (GOOD outer + PERFECT golden core)
    const gateAngle = isPlayMode ? run.gateAngle : idle.gateAngle;
    const gateArc = isPlayMode ? run.gateArc : idle.gateArc;
    const perfectRatio = isPlayMode ? run.level.perfectRatio : 0.34;
    const gStart = gateAngle - gateArc / 2;
    const gEnd = gateAngle + gateArc / 2;
    const pHalf = (gateArc * perfectRatio) / 2;
    const pStart = gateAngle - pHalf;
    const pEnd = gateAngle + pHalf;

    // Glow halo under target gate
    ctx.save();
    ctx.strokeStyle = `rgba(56, 226, 255, ${0.34 + pulse * 0.14})`;
    ctx.lineWidth = D.RING_WIDTH + 10;
    ctx.shadowColor = C.cyan;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(cx, cy, D.RING_RADIUS, gStart, gEnd);
    ctx.stroke();
    ctx.restore();

    // Solid GOOD band
    ctx.strokeStyle = "rgba(56, 226, 255, 0.72)";
    ctx.lineWidth = D.RING_WIDTH - 4;
    ctx.beginPath();
    ctx.arc(cx, cy, D.RING_RADIUS, gStart, gEnd);
    ctx.stroke();

    // Bright GOLDEN PERFECT core
    ctx.save();
    ctx.strokeStyle = C.gold;
    ctx.lineWidth = D.RING_WIDTH + 2;
    ctx.shadowColor = C.goldBright;
    ctx.shadowBlur = 16 + pulse * 10;
    ctx.beginPath();
    ctx.arc(cx, cy, D.RING_RADIUS, pStart, pEnd);
    ctx.stroke();

    ctx.strokeStyle = C.goldBright;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, D.RING_RADIUS, pStart, pEnd);
    ctx.stroke();
    ctx.restore();

    // Spawn flash ring when gate relocates
    if (isPlayMode && run.gateSpawnFlash > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 226, 145, ${run.gateSpawnFlash * 0.8})`;
      ctx.lineWidth = 3 + run.gateSpawnFlash * 6;
      ctx.beginPath();
      ctx.arc(cx, cy, D.RING_RADIUS + (1 - run.gateSpawnFlash) * 20, gStart - 0.08, gEnd + 0.08);
      ctx.stroke();
      ctx.restore();
    }

    // Graduated tachometer tick marks
    for (let i = 0; i < D.MINOR_TICKS; i++) {
      const a = -Math.PI / 2 + (i / D.MINOR_TICKS) * TAU;
      const isMajor = i % (D.MINOR_TICKS / D.MAJOR_TICKS) === 0;
      const rIn = D.RING_RADIUS - (isMajor ? 22 : 14);
      const rOut = D.RING_RADIUS + (isMajor ? 17 : 13);
      ctx.strokeStyle = isMajor ? "rgba(237, 242, 251, 0.72)" : "rgba(141, 155, 184, 0.28)";
      ctx.lineWidth = isMajor ? 2.2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
      ctx.stroke();

      if (isMajor) {
        const label = i / (D.MINOR_TICKS / D.MAJOR_TICKS);
        const lr = D.RING_RADIUS - 33;
        ctx.fillStyle = "rgba(200, 214, 238, 0.56)";
        ctx.font = `600 11px ${CFG.FONTS.mono}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(label), cx + Math.cos(a) * lr, cy + Math.sin(a) * lr);
      }
    }

    // Inner Sync Progress Ring
    const syncRatio = isPlayMode ? run.locks / run.level.targetLocks : 0.65;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, D.SYNC_RADIUS, 0, TAU);
    ctx.stroke();

    if (syncRatio > 0) {
      ctx.save();
      ctx.strokeStyle = syncRatio >= 1 ? C.emerald : C.gold;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.shadowColor = C.gold;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(cx, cy, D.SYNC_RADIUS, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(syncRatio, 0, 1));
      ctx.stroke();
      ctx.restore();
    }

    // Dark Lunar Eclipse Occluder Core
    const coreGrad = ctx.createRadialGradient(cx - 28, cy - 32, 16, cx, cy, D.CORE_RADIUS);
    coreGrad.addColorStop(0, "#121a30");
    coreGrad.addColorStop(0.65, "#070b16");
    coreGrad.addColorStop(1, "#04060c");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, D.CORE_RADIUS, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = "rgba(245, 185, 66, 0.34)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Sweeping Needle Trail
    const trail = isPlayMode ? run.trail : idle.trail;
    const needleAngle = isPlayMode ? run.needleAngle : idle.angle;
    for (let i = 0; i < trail.length; i++) {
      const entry = trail[i];
      const ang = typeof entry === "number" ? entry : entry.angle;
      const t = (i + 1) / trail.length;
      ctx.strokeStyle = isPlayMode
        ? `rgba(255, 224, 140, ${t * 0.24})`
        : `rgba(56, 226, 255, ${t * 0.16})`;
      ctx.lineWidth = 2 + t * 14;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * (D.RING_RADIUS - 18), cy + Math.sin(ang) * (D.RING_RADIUS - 18));
      ctx.lineTo(cx + Math.cos(ang) * (D.RING_RADIUS + 14), cy + Math.sin(ang) * (D.RING_RADIUS + 14));
      ctx.stroke();
    }

    // Primary Tachometer Needle Blade
    const inGate = isPlayMode && Math.abs(angleDiff(needleAngle, gateAngle)) <= gateArc / 2;
    const inPerfect = isPlayMode && Math.abs(angleDiff(needleAngle, gateAngle)) <= pHalf;
    const bladeColor = inPerfect ? C.goldBright : inGate ? C.cyan : C.needle;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleAngle);

    // Outer glowing tip marker on the ring
    ctx.shadowColor = bladeColor;
    ctx.shadowBlur = inGate ? 24 : 14;
    ctx.fillStyle = bladeColor;
    ctx.beginPath();
    ctx.moveTo(D.RING_RADIUS + 20, 0);
    ctx.lineTo(D.RING_RADIUS - 3, -8.5);
    ctx.lineTo(D.CORE_RADIUS + 6, -3);
    ctx.lineTo(D.CORE_RADIUS + 6, 3);
    ctx.lineTo(D.RING_RADIUS - 3, 8.5);
    ctx.closePath();
    ctx.fill();

    // Crisp bright center spine
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(D.RING_RADIUS + 14, 0);
    ctx.lineTo(D.CORE_RADIUS + 10, -1.5);
    ctx.lineTo(D.CORE_RADIUS + 10, 1.5);
    ctx.closePath();
    ctx.fill();

    // Center direction indicator ring on core rim
    if (isPlayMode) {
      ctx.fillStyle = inPerfect ? C.goldBright : C.amber;
      ctx.beginPath();
      ctx.arc(D.RING_RADIUS, 0, inPerfect ? 6.5 : 4.5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // Central Eclipse Telemetry Readout (only during PLAY)
    if (isPlayMode) {
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      ctx.fillStyle = C.textMuted;
      ctx.font = `600 12px ${CFG.FONTS.mono}`;
      ctx.fillText("ECLIPSE SYNC", cx, cy - 52);

      // Large lock counter
      ctx.fillStyle = C.text;
      ctx.font = `700 56px ${CFG.FONTS.display}`;
      ctx.fillText(`${run.locks}`, cx - 22, cy - 6);
      ctx.fillStyle = C.gold;
      ctx.font = `600 28px ${CFG.FONTS.mono}`;
      ctx.fillText(`/${run.level.targetLocks}`, cx + 26, cy + 2);

      // RPM & direction line
      const dirArrow = run.direction > 0 ? "CW ↻" : "↺ CCW";
      ctx.fillStyle = C.cyan;
      ctx.font = `600 14px ${CFG.FONTS.mono}`;
      ctx.fillText(`${Math.round(run.rpmDisplay).toLocaleString()} RPM`, cx, cy + 38);

      ctx.fillStyle = C.textMuted;
      ctx.font = `600 11px ${CFG.FONTS.mono}`;
      ctx.fillText(dirArrow, cx, cy + 59);

      // Live CLICK cue when needle enters gate
      if (inGate) {
        ctx.fillStyle = inPerfect ? C.goldBright : C.cyan;
        ctx.font = `700 13px ${CFG.FONTS.display}`;
        ctx.fillText(inPerfect ? "● LOCK PERFECT" : "● CLICK NOW", cx, cy + 84);
      } else {
        ctx.fillStyle = "rgba(141, 155, 184, 0.45)";
        ctx.font = `600 11px ${CFG.FONTS.mono}`;
        ctx.fillText("CLICK ON GATE", cx, cy + 84);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  /* ------------------------------------------------------------------
   * HUD Panels (During PLAY — framed cleanly in left/right margins)
   * ------------------------------------------------------------------ */
  function drawGlassPanel(x, y, w, h, borderColor = C.panelBorder) {
    roundRectPath(x, y, w, h, 10);
    ctx.fillStyle = C.panel;
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Subtle top accent highlight line
    ctx.fillStyle = borderColor;
    ctx.fillRect(x + 14, y, Math.min(64, w - 28), 2);
  }

  function drawPlayHUD() {
    // --- TOP LEFT: Mission & Score Card ---
    drawGlassPanel(32, 30, 290, 148, C.panelBorder);

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = C.gold;
    ctx.font = `700 12px ${CFG.FONTS.mono}`;
    ctx.fillText(`${CFG.TITLE} // ${run.level.code}`, 50, 48);

    ctx.fillStyle = C.text;
    ctx.font = `700 22px ${CFG.FONTS.display}`;
    ctx.fillText(run.level.name, 50, 68);

    ctx.fillStyle = C.textMuted;
    ctx.font = `600 11px ${CFG.FONTS.mono}`;
    ctx.fillText("SCORE", 50, 108);
    ctx.fillText("COMBO", 190, 108);

    ctx.fillStyle = C.text;
    ctx.font = `700 28px ${CFG.FONTS.mono}`;
    ctx.fillText(run.score.toLocaleString(), 50, 126);

    const mult = Math.min(1 + Math.max(0, run.combo - 1) * CFG.SCORING.COMBO_STEP, CFG.SCORING.COMBO_MAX_MULT);
    ctx.fillStyle = run.combo >= 3 ? C.goldBright : run.combo > 0 ? C.cyan : C.textMuted;
    ctx.fillText(`x${mult.toFixed(2).replace(/\.00$/, "")}`, 190, 126);

    // --- LEFT MID: Live Mechanics Tag Card ---
    drawGlassPanel(32, 198, 290, 92, C.panelBorderCyan);
    ctx.fillStyle = C.cyan;
    ctx.font = `700 11px ${CFG.FONTS.mono}`;
    ctx.fillText("PHASE PROFILE", 50, 214);
    ctx.fillStyle = C.text;
    ctx.font = `600 14px ${CFG.FONTS.display}`;
    ctx.fillText(run.level.tag, 50, 234);

    // Gate & hazard summary
    const traits = [];
    if (run.level.reverseOnHit) traits.push("REV");
    if (run.level.surgeAmp > 0) traits.push("SURGE");
    if (run.level.gateDriftSpeed !== 0) traits.push("DRIFT");
    if (run.level.redlineCount > 0) traits.push(`${run.level.redlineCount} REDLINE`);
    if (traits.length === 0) traits.push("STEADY SWEEP");

    ctx.fillStyle = C.textMuted;
    ctx.font = `600 11px ${CFG.FONTS.mono}`;
    ctx.fillText(traits.join("  •  "), 50, 260);

    // --- BOTTOM LEFT: Telemetry Sparkline & Shot Accuracy Dots ---
    drawGlassPanel(32, 526, 290, 162, C.panelBorderCyan);
    ctx.fillStyle = C.cyan;
    ctx.font = `700 11px ${CFG.FONTS.mono}`;
    ctx.fillText("RPM TELEMETRY", 50, 542);

    // Sparkline graph
    const gx = 50;
    const gy = 566;
    const gw = 254;
    const gh = 52;
    ctx.fillStyle = "rgba(5, 9, 18, 0.72)";
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = "rgba(56, 226, 255, 0.16)";
    ctx.lineWidth = 1;
    ctx.strokeRect(gx, gy, gw, gh);

    ctx.strokeStyle = C.cyan;
    ctx.lineWidth = 2;
    ctx.beginPath();
    run.rpmHistory.forEach((v, i) => {
      const px = gx + (i / (run.rpmHistory.length - 1)) * gw;
      const py = gy + gh - v * (gh - 8) - 4;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Recent lock pip trail
    ctx.fillStyle = C.textMuted;
    ctx.font = `600 10px ${CFG.FONTS.mono}`;
    ctx.fillText("LOCK HISTORY", 50, 632);

    const recent = run.shotHistory.slice(-14);
    for (let i = 0; i < 14; i++) {
      const code = recent[i];
      const dx = 58 + i * 18;
      const dy = 660;
      ctx.beginPath();
      ctx.arc(dx, dy, 5, 0, TAU);
      if (code === "P") ctx.fillStyle = C.goldBright;
      else if (code === "G") ctx.fillStyle = C.cyan;
      else if (code === "M" || code === "R") ctx.fillStyle = C.crimson;
      else ctx.fillStyle = "rgba(141, 155, 184, 0.2)";
      ctx.fill();
    }

    // --- TOP RIGHT: Integrity & Timer Card ---
    drawGlassPanel(W - 322, 30, 290, 148, run.integrity <= 1 ? "rgba(255, 68, 102, 0.55)" : C.panelBorder);

    ctx.fillStyle = C.textMuted;
    ctx.font = `600 11px ${CFG.FONTS.mono}`;
    ctx.fillText("INTEGRITY SEALS", W - 304, 48);

    // Hexagonal seal pips
    for (let i = 0; i < run.maxIntegrity; i++) {
      const px = W - 286 + i * 44;
      const py = 84;
      drawHexPip(px, py, 14, i < run.integrity);
    }

    // Timer readout
    const timerRatio = clamp(run.timeLeft / run.timeLimit, 0, 1);
    const tColor = timerRatio < 0.25 ? C.crimson : timerRatio < 0.5 ? C.amber : C.text;
    ctx.fillStyle = C.textMuted;
    ctx.font = `600 11px ${CFG.FONTS.mono}`;
    ctx.fillText("SOLAR WINDOW", W - 304, 114);

    ctx.textAlign = "right";
    ctx.fillStyle = tColor;
    ctx.font = `700 22px ${CFG.FONTS.mono}`;
    ctx.fillText(`${run.timeLeft.toFixed(1)}s`, W - 50, 108);
    ctx.textAlign = "left";

    // Timer bar
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    roundRectPath(W - 304, 142, 254, 10, 5);
    ctx.fill();
    ctx.fillStyle = timerRatio < 0.25 ? C.crimson : timerRatio < 0.5 ? C.amber : C.cyan;
    roundRectPath(W - 304, 142, 254 * timerRatio, 10, 5);
    ctx.fill();

    // --- RIGHT MID: Quick Accuracy Readout ---
    drawGlassPanel(W - 322, 198, 290, 92, C.panelBorderCyan);
    ctx.fillStyle = C.textMuted;
    ctx.font = `600 11px ${CFG.FONTS.mono}`;
    ctx.fillText("PERFECT", W - 304, 214);
    ctx.fillText("LOCKED", W - 210, 214);
    ctx.fillText("MISS", W - 116, 214);

    ctx.font = `700 26px ${CFG.FONTS.mono}`;
    ctx.fillStyle = C.goldBright;
    ctx.fillText(String(run.perfects), W - 304, 238);
    ctx.fillStyle = C.cyan;
    ctx.fillText(String(run.goods), W - 210, 238);
    ctx.fillStyle = C.crimson;
    ctx.fillText(String(run.misses), W - 116, 238);

    // --- BOTTOM RIGHT: Controls & Action Buttons ---
    drawGlassPanel(W - 322, 526, 290, 162, C.panelBorder);
    ctx.fillStyle = C.gold;
    ctx.font = `700 11px ${CFG.FONTS.mono}`;
    ctx.fillText("CONTROLS", W - 304, 542);

    ctx.fillStyle = C.text;
    ctx.font = `600 13px ${CFG.FONTS.mono}`;
    ctx.fillText("[CLICK]  LOCK GATE", W - 304, 566);
    ctx.fillText("[  R  ]  RESTART LEVEL", W - 304, 588);
    ctx.fillText("[ ESC ]  RETURN TO MENU", W - 304, 610);

    // Interactive mini buttons
    drawButton({
      id: "hud_restart",
      x: W - 304,
      y: 636,
      w: 84,
      h: 36,
      label: "RETRY",
      variant: "secondary",
      fontSize: 13,
      onClick: () => restartCurrentLevel()
    });
    drawButton({
      id: "hud_audio",
      x: W - 212,
      y: 636,
      w: 78,
      h: 36,
      label: Sound.enabled ? "SFX ON" : "MUTED",
      variant: "ghost",
      fontSize: 12,
      onClick: () => {
        Sound.enabled = !Sound.enabled;
        if (Sound.enabled) Sound.uiClick();
      }
    });
    drawButton({
      id: "hud_menu",
      x: W - 126,
      y: 636,
      w: 76,
      h: 36,
      label: "MENU",
      variant: "ghost",
      fontSize: 13,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.MENU);
      }
    });
  }

  function drawHexPip(cx, cy, r, active) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * TAU) / 6;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();

    if (active) {
      ctx.fillStyle = run.integrity <= 1 ? C.crimson : C.gold;
      ctx.fill();
      ctx.strokeStyle = run.integrity <= 1 ? "#ff99aa" : C.goldBright;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
      ctx.fill();
      ctx.strokeStyle = "rgba(141, 155, 184, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  /* ------------------------------------------------------------------
   * Reusable Canvas UI Button
   * ------------------------------------------------------------------ */
  function drawButton(btn) {
    buttons.push(btn);
    const hovered = pointer.hoveredId === btn.id;
    const isPrimary = btn.variant === "primary";
    const isDanger = btn.variant === "danger";
    const isGhost = btn.variant === "ghost";

    ctx.save();
    roundRectPath(btn.x, btn.y, btn.w, btn.h, 8);

    if (isPrimary) {
      const g = ctx.createLinearGradient(btn.x, btn.y, btn.x + btn.w, btn.y + btn.h);
      g.addColorStop(0, hovered ? "#ffd26a" : "#f5b942");
      g.addColorStop(1, hovered ? "#ff9f43" : "#e08e1b");
      ctx.fillStyle = g;
      if (hovered) {
        ctx.shadowColor = C.gold;
        ctx.shadowBlur = 22;
      }
      ctx.fill();
      ctx.strokeStyle = "#fff1c2";
      ctx.lineWidth = hovered ? 2 : 1.2;
      ctx.stroke();
    } else if (isDanger) {
      ctx.fillStyle = hovered ? "rgba(255, 68, 102, 0.32)" : "rgba(255, 68, 102, 0.16)";
      ctx.fill();
      ctx.strokeStyle = hovered ? "#ff88a0" : C.crimson;
      ctx.lineWidth = hovered ? 2 : 1.3;
      ctx.stroke();
    } else if (isGhost) {
      ctx.fillStyle = hovered ? "rgba(56, 226, 255, 0.14)" : "rgba(12, 18, 34, 0.72)";
      ctx.fill();
      ctx.strokeStyle = hovered ? C.cyan : "rgba(141, 155, 184, 0.35)";
      ctx.lineWidth = 1.25;
      ctx.stroke();
    } else {
      ctx.fillStyle = hovered ? "rgba(245, 185, 66, 0.22)" : "rgba(18, 28, 48, 0.85)";
      ctx.fill();
      ctx.strokeStyle = hovered ? C.goldBright : "rgba(245, 185, 66, 0.48)";
      ctx.lineWidth = hovered ? 2 : 1.3;
      ctx.stroke();
    }

    ctx.shadowBlur = 0;
    ctx.fillStyle = isPrimary ? "#141008" : hovered ? "#ffffff" : C.text;
    ctx.font = `700 ${btn.fontSize || 16}px ${CFG.FONTS.display}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
    ctx.restore();
  }

  /* ------------------------------------------------------------------
   * Window State Screens: MENU, HOW-TO-PLAY, LEVELS, WIN, LOSE
   * ------------------------------------------------------------------ */
  function drawBackdropDim(alpha = 0.62) {
    ctx.fillStyle = `rgba(5, 7, 14, ${alpha})`;
    ctx.fillRect(0, 0, W, H);
  }

  function drawMenuWindow() {
    drawBackdropDim(0.45);

    // Sleek floating title band over the live idling eclipse dial
    const cx = W / 2;

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Top instrument tag
    ctx.fillStyle = C.cyan;
    ctx.font = `700 13px ${CFG.FONTS.mono}`;
    ctx.fillText(`TELEMETRY UNIT  •  ${CFG.VERSION}`, cx, 108);

    // Main Title Emblem
    ctx.fillStyle = C.gold;
    ctx.shadowColor = "rgba(245, 185, 66, 0.45)";
    ctx.shadowBlur = 28;
    ctx.font = `700 72px ${CFG.FONTS.display}`;
    ctx.fillText(CFG.TITLE, cx, 168);

    ctx.shadowBlur = 0;
    ctx.fillStyle = C.text;
    ctx.font = `700 30px ${CFG.FONTS.display}`;
    ctx.fillText(CFG.SUBTITLE, cx, 224);

    // Decorative divider
    const divGrad = ctx.createLinearGradient(cx - 220, 0, cx + 220, 0);
    divGrad.addColorStop(0, "rgba(245,185,66,0)");
    divGrad.addColorStop(0.5, "rgba(245,185,66,0.85)");
    divGrad.addColorStop(1, "rgba(245,185,66,0)");
    ctx.fillStyle = divGrad;
    ctx.fillRect(cx - 220, 250, 440, 2);

    ctx.fillStyle = C.textMuted;
    ctx.font = `500 16px ${CFG.FONTS.display}`;
    ctx.fillText("Align the sweeping corona needle. Click inside the eclipse gate to achieve totality.", cx, 282);
    ctx.restore();

    // Action Window Buttons
    drawButton({
      id: "menu_play",
      x: cx - 150,
      y: 356,
      w: 300,
      h: 58,
      label: "PLAY MISSION",
      variant: "primary",
      fontSize: 20,
      onClick: () => {
        Sound.uiClick();
        startLevel(currentLevelIndex);
      }
    });

    drawButton({
      id: "menu_levels",
      x: cx - 150,
      y: 430,
      w: 300,
      h: 50,
      label: "LEVELS",
      variant: "secondary",
      fontSize: 17,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.LEVELS);
      }
    });

    drawButton({
      id: "menu_howto",
      x: cx - 150,
      y: 494,
      w: 300,
      h: 50,
      label: "HOW TO PLAY",
      variant: "ghost",
      fontSize: 16,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.HOW_TO_PLAY);
      }
    });

    // Bottom status bar
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = `600 12px ${CFG.FONTS.mono}`;
    ctx.fillStyle = C.textMuted;
    const completedCount = Object.values(progress.levels).filter((l) => l.completed).length;
    ctx.fillText(
      `BEST TOTAL: ${progress.bestTotal.toLocaleString()}   •   CLEARED: ${completedCount}/${CFG.LEVELS.length}   •   [MOUSE CLICK] TO LOCK`,
      cx,
      650
    );
    ctx.restore();

    // Sound toggle corner pill
    drawButton({
      id: "menu_audio",
      x: W - 146,
      y: 34,
      w: 112,
      h: 36,
      label: Sound.enabled ? "SFX: ON" : "SFX: OFF",
      variant: "ghost",
      fontSize: 12,
      onClick: () => {
        Sound.enabled = !Sound.enabled;
        if (Sound.enabled) Sound.uiClick();
      }
    });
  }

  function drawHowToPlayWindow() {
    drawBackdropDim(0.76);

    const pw = 920;
    const ph = 560;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;

    drawGlassPanel(px, py, pw, ph, C.panelBorder);

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = C.gold;
    ctx.font = `700 12px ${CFG.FONTS.mono}`;
    ctx.fillText("G1209 // OPERATING BRIEF", px + 40, py + 32);

    ctx.fillStyle = C.text;
    ctx.font = `700 32px ${CFG.FONTS.display}`;
    ctx.fillText("HOW TO PLAY", px + 40, py + 52);

    // Visual dial legend diagram on left side
    const dcx = px + 215;
    const dcy = py + 292;
    const dr = 112;

    ctx.save();
    // Base ring
    ctx.strokeStyle = "rgba(255,255,255,0.1)";
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(dcx, dcy, dr, 0, TAU);
    ctx.stroke();

    // Redline example arc
    ctx.strokeStyle = "rgba(255, 68, 102, 0.65)";
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.arc(dcx, dcy, dr, Math.PI * 0.6, Math.PI * 0.96);
    ctx.stroke();

    // GOOD gate example
    ctx.strokeStyle = "rgba(56, 226, 255, 0.85)";
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.arc(dcx, dcy, dr, -Math.PI * 0.72, -Math.PI * 0.28);
    ctx.stroke();

    // PERFECT core example
    ctx.strokeStyle = C.goldBright;
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.arc(dcx, dcy, dr, -Math.PI * 0.56, -Math.PI * 0.44);
    ctx.stroke();

    // Animated demo needle
    const demoA = -Math.PI / 2 + Math.sin(elapsedTime * 1.8) * 0.55;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(dcx + Math.cos(demoA) * 52, dcy + Math.sin(demoA) * 52);
    ctx.lineTo(dcx + Math.cos(demoA) * (dr + 18), dcy + Math.sin(demoA) * (dr + 18));
    ctx.stroke();

    ctx.fillStyle = "#080c18";
    ctx.beginPath();
    ctx.arc(dcx, dcy, 58, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(245,185,66,0.4)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = C.goldBright;
    ctx.font = `700 13px ${CFG.FONTS.mono}`;
    ctx.fillText("PERFECT", dcx, dcy - 8);
    ctx.fillStyle = C.cyan;
    ctx.font = `600 11px ${CFG.FONTS.mono}`;
    ctx.fillText("GOOD ZONE", dcx, dcy + 12);

    ctx.fillStyle = C.crimson;
    ctx.font = `700 11px ${CFG.FONTS.mono}`;
    ctx.fillText("REDLINE ZONE", dcx - 88, dcy + 128);
    ctx.fillStyle = C.goldBright;
    ctx.fillText("TARGET GATE", dcx, dcy - 134);
    ctx.restore();

    // Right column concise rule cards
    const rx = px + 408;
    const rules = [
      { color: C.goldBright, title: "01. LOCK THE CORONA GATE", body: "Left-click (or Space) when the sweeping needle crosses the glowing arc." },
      { color: C.cyan, title: "02. PERFECT vs. GOOD", body: "Golden center core awards 250 pts + combo boost. Cyan outer zone awards 120 pts." },
      { color: C.crimson, title: "03. AVOID DRIFT & REDLINES", body: "Clicking outside the gate or inside a redline arc costs 1 Integrity Seal and resets combo." },
      { color: C.emerald, title: "04. CONTROLS & RESTART", body: "Mouse Click locks gates and navigates menus. Press R anytime to restart instantly." }
    ];

    let ry = py + 118;
    for (const item of rules) {
      roundRectPath(rx, ry, 468, 78, 8);
      ctx.fillStyle = "rgba(18, 28, 50, 0.7)";
      ctx.fill();
      ctx.fillStyle = item.color;
      ctx.fillRect(rx, ry + 12, 4, 54);

      ctx.textAlign = "left";
      ctx.fillStyle = item.color;
      ctx.font = `700 13px ${CFG.FONTS.mono}`;
      ctx.fillText(item.title, rx + 20, ry + 16);

      ctx.fillStyle = C.text;
      ctx.font = `500 14px ${CFG.FONTS.display}`;
      wrapText(item.body, rx + 20, ry + 40, 428, 19);
      ry += 92;
    }

    // Bottom buttons
    drawButton({
      id: "howto_back",
      x: px + 40,
      y: py + ph - 74,
      w: 180,
      h: 48,
      label: "BACK TO MENU",
      variant: "ghost",
      fontSize: 15,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.MENU);
      }
    });

    drawButton({
      id: "howto_play",
      x: px + pw - 260,
      y: py + ph - 74,
      w: 220,
      h: 48,
      label: "START MISSION",
      variant: "primary",
      fontSize: 16,
      onClick: () => {
        Sound.uiClick();
        startLevel(currentLevelIndex);
      }
    });
  }

  function drawLevelsWindow() {
    drawBackdropDim(0.76);

    const pw = 1040;
    const ph = 596;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;

    drawGlassPanel(px, py, pw, ph, C.panelBorder);

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = C.gold;
    ctx.font = `700 12px ${CFG.FONTS.mono}`;
    ctx.fillText("G1209 // MISSION MATRIX", px + 40, py + 30);

    ctx.fillStyle = C.text;
    ctx.font = `700 32px ${CFG.FONTS.display}`;
    ctx.fillText("SELECT ECLIPSE LEVEL", px + 40, py + 50);

    // 3x2 Level Grid
    const cols = 3;
    const cardW = 304;
    const cardH = 178;
    const gapX = 24;
    const gapY = 22;
    const startX = px + 40;
    const startY = py + 114;

    CFG.LEVELS.forEach((lvl, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = startX + col * (cardW + gapX);
      const y = startY + row * (cardH + gapY);
      const btnId = `level_card_${idx}`;
      const hovered = pointer.hoveredId === btnId;
      const saved = progress.levels[String(lvl.id)] || { bestScore: 0, stars: 0, completed: false };

      buttons.push({
        id: btnId,
        x,
        y,
        w: cardW,
        h: cardH,
        onClick: () => {
          Sound.uiClick();
          startLevel(idx);
        }
      });

      ctx.save();
      roundRectPath(x, y, cardW, cardH, 10);
      ctx.fillStyle = hovered ? "rgba(26, 38, 66, 0.94)" : "rgba(14, 21, 38, 0.86)";
      ctx.fill();
      ctx.strokeStyle = hovered
        ? C.goldBright
        : saved.completed
        ? "rgba(44, 230, 155, 0.45)"
        : "rgba(141, 155, 184, 0.25)";
      ctx.lineWidth = hovered ? 2 : 1.25;
      ctx.stroke();

      // Top bar accent
      ctx.fillStyle = hovered ? C.goldBright : saved.completed ? C.emerald : C.cyan;
      ctx.fillRect(x + 16, y, 58, 3);

      // Code & stars
      ctx.textAlign = "left";
      ctx.fillStyle = C.gold;
      ctx.font = `700 12px ${CFG.FONTS.mono}`;
      ctx.fillText(`${lvl.code}  •  ${lvl.tag}`, x + 18, y + 18);

      drawStars(x + cardW - 66, y + 23, saved.stars, 3, 7, 19);

      // Level Title
      ctx.fillStyle = C.text;
      ctx.font = `700 20px ${CFG.FONTS.display}`;
      ctx.fillText(lvl.name, x + 18, y + 46);

      // Description
      ctx.fillStyle = C.textMuted;
      ctx.font = `500 13px ${CFG.FONTS.display}`;
      wrapText(lvl.description, x + 18, y + 76, cardW - 36, 17);

      // Stats footer
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fillRect(x + 18, y + 124, cardW - 36, 1);

      ctx.fillStyle = C.cyan;
      ctx.font = `600 11px ${CFG.FONTS.mono}`;
      ctx.fillText(`${lvl.targetLocks} LOCKS  •  ${lvl.timeLimit}s  •  ${lvl.integrity} SEALS`, x + 18, y + 140);

      ctx.textAlign = "right";
      ctx.fillStyle = saved.bestScore > 0 ? C.goldBright : C.textDim;
      ctx.fillText(saved.bestScore > 0 ? `BEST ${saved.bestScore.toLocaleString()}` : "LAUNCH →", x + cardW - 18, y + 140);
      ctx.restore();
    });

    // Bottom navigation
    drawButton({
      id: "levels_back",
      x: px + 40,
      y: py + ph - 72,
      w: 180,
      h: 46,
      label: "BACK TO MENU",
      variant: "ghost",
      fontSize: 15,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.MENU);
      }
    });

    ctx.textAlign = "right";
    ctx.fillStyle = C.textMuted;
    ctx.font = `600 12px ${CFG.FONTS.mono}`;
    ctx.fillText(`TOTAL BEST: ${progress.bestTotal.toLocaleString()}`, px + pw - 42, py + ph - 52);
  }

  function drawWinWindow() {
    drawBackdropDim(0.66);

    const pw = 660;
    const ph = 520;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;

    drawGlassPanel(px, py, pw, ph, "rgba(245, 185, 66, 0.55)");

    const cx = W / 2;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "top";

    ctx.fillStyle = C.emerald;
    ctx.font = `700 13px ${CFG.FONTS.mono}`;
    ctx.fillText(`${run.level.code}  •  TOTALITY ACHIEVED`, cx, py + 34);

    ctx.fillStyle = C.goldBright;
    ctx.shadowColor = "rgba(245, 185, 66, 0.5)";
    ctx.shadowBlur = 22;
    ctx.font = `700 46px ${CFG.FONTS.display}`;
    ctx.fillText("MISSION WIN", cx, py + 58);
    ctx.shadowBlur = 0;

    drawStars(cx - 38, py + 132, run.starsEarned, 3, 14, 38);

    if (run.isNewBest) {
      ctx.fillStyle = C.cyan;
      ctx.font = `700 12px ${CFG.FONTS.mono}`;
      ctx.fillText("★ NEW LEVEL BEST ★", cx, py + 162);
    }

    // Score Breakdown Grid
    const totalClicks = run.perfects + run.goods + run.misses;
    const acc = totalClicks > 0 ? Math.round(((run.perfects + run.goods) / totalClicks) * 100) : 100;

    const stats = [
      ["FINAL SCORE", run.score.toLocaleString(), C.goldBright],
      ["ACCURACY", `${acc}%`, C.cyan],
      ["MAX COMBO", `${run.maxCombo}x`, C.emerald],
      ["PERFECT / GOOD / MISS", `${run.perfects} / ${run.goods} / ${run.misses}`, C.text],
      ["TIME BONUS", `+${run.timeBonus}`, C.cyan],
      ["SEAL BONUS", `+${run.integrityBonus}`, C.gold]
    ];

    const bx = px + 56;
    const by = py + 194;
    const bw = 264;
    const bh = 62;
    stats.forEach((s, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const sx = bx + col * (bw + 20);
      const sy = by + row * (bh + 12);

      roundRectPath(sx, sy, bw, bh, 8);
      ctx.fillStyle = "rgba(18, 28, 50, 0.72)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.fillStyle = C.textMuted;
      ctx.font = `600 11px ${CFG.FONTS.mono}`;
      ctx.fillText(s[0], sx + 16, sy + 12);

      ctx.fillStyle = s[2];
      ctx.font = `700 22px ${CFG.FONTS.mono}`;
      ctx.fillText(s[1], sx + 16, sy + 30);
    });
    ctx.restore();

    // Action Buttons
    const hasNext = currentLevelIndex < CFG.LEVELS.length - 1;
    drawButton({
      id: "win_next",
      x: px + 56,
      y: py + ph - 90,
      w: 220,
      h: 50,
      label: hasNext ? "NEXT LEVEL" : "PLAY AGAIN",
      variant: "primary",
      fontSize: 17,
      onClick: () => {
        Sound.uiClick();
        startLevel(hasNext ? currentLevelIndex + 1 : 0);
      }
    });

    drawButton({
      id: "win_retry",
      x: px + 290,
      y: py + ph - 90,
      w: 112,
      h: 50,
      label: "RETRY (R)",
      variant: "secondary",
      fontSize: 14,
      onClick: () => restartCurrentLevel()
    });

    drawButton({
      id: "win_levels",
      x: px + 414,
      y: py + ph - 90,
      w: 94,
      h: 50,
      label: "LEVELS",
      variant: "ghost",
      fontSize: 14,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.LEVELS);
      }
    });

    drawButton({
      id: "win_menu",
      x: px + 520,
      y: py + ph - 90,
      w: 84,
      h: 50,
      label: "MENU",
      variant: "ghost",
      fontSize: 14,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.MENU);
      }
    });
  }

  function drawLoseWindow() {
    drawBackdropDim(0.72);

    const pw = 620;
    const ph = 460;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;

    drawGlassPanel(px, py, pw, ph, "rgba(255, 68, 102, 0.55)");

    const cx = W / 2;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "top";

    ctx.fillStyle = C.crimson;
    ctx.font = `700 13px ${CFG.FONTS.mono}`;
    ctx.fillText(run.loseReason || "SIGNAL LOST", cx, py + 38);

    ctx.fillStyle = "#ff8fa3";
    ctx.shadowColor = "rgba(255, 68, 102, 0.45)";
    ctx.shadowBlur = 20;
    ctx.font = `700 46px ${CFG.FONTS.display}`;
    ctx.fillText("ECLIPSE LOST", cx, py + 64);
    ctx.shadowBlur = 0;

    ctx.fillStyle = C.textMuted;
    ctx.font = `500 15px ${CFG.FONTS.display}`;
    ctx.fillText(`${run.level.code} — ${run.level.name}`, cx, py + 124);

    // Run Summary
    const totalClicks = run.perfects + run.goods + run.misses;
    const acc = totalClicks > 0 ? Math.round(((run.perfects + run.goods) / totalClicks) * 100) : 0;

    const stats = [
      ["LOCKS SYNCED", `${run.locks} / ${run.level.targetLocks}`, C.goldBright],
      ["SCORE", run.score.toLocaleString(), C.text],
      ["ACCURACY", `${acc}%`, C.cyan],
      ["MAX COMBO", `${run.maxCombo}x`, C.amber]
    ];

    const bx = px + 56;
    const by = py + 174;
    const bw = 244;
    const bh = 68;
    stats.forEach((s, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const sx = bx + col * (bw + 20);
      const sy = by + row * (bh + 14);
      roundRectPath(sx, sy, bw, bh, 8);
      ctx.fillStyle = "rgba(28, 16, 26, 0.72)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 68, 102, 0.22)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.fillStyle = C.textMuted;
      ctx.font = `600 11px ${CFG.FONTS.mono}`;
      ctx.fillText(s[0], sx + 16, sy + 13);

      ctx.fillStyle = s[2];
      ctx.font = `700 24px ${CFG.FONTS.mono}`;
      ctx.fillText(s[1], sx + 16, sy + 32);
    });
    ctx.restore();

    drawButton({
      id: "lose_retry",
      x: px + 56,
      y: py + ph - 92,
      w: 224,
      h: 50,
      label: "RETRY LEVEL (R)",
      variant: "primary",
      fontSize: 16,
      onClick: () => restartCurrentLevel()
    });

    drawButton({
      id: "lose_levels",
      x: px + 298,
      y: py + ph - 92,
      w: 132,
      h: 50,
      label: "LEVELS",
      variant: "secondary",
      fontSize: 15,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.LEVELS);
      }
    });

    drawButton({
      id: "lose_menu",
      x: px + 446,
      y: py + ph - 92,
      w: 118,
      h: 50,
      label: "MENU",
      variant: "ghost",
      fontSize: 15,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.MENU);
      }
    });
  }

  function drawStars(startX, cy, filled, total, radius, spacing) {
    for (let i = 0; i < total; i++) {
      const sx = startX + i * spacing;
      ctx.beginPath();
      for (let p = 0; p < 10; p++) {
        const r = p % 2 === 0 ? radius : radius * 0.45;
        const a = -Math.PI / 2 + (p * Math.PI) / 5;
        const x = sx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (p === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = i < filled ? C.goldBright : "rgba(141, 155, 184, 0.22)";
      ctx.fill();
      ctx.strokeStyle = i < filled ? C.gold : "rgba(141, 155, 184, 0.3)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  function wrapText(text, x, y, maxWidth, lineHeight) {
    const words = text.split(" ");
    let line = "";
    let cy = y;
    for (let i = 0; i < words.length; i++) {
      const testLine = line + words[i] + " ";
      if (ctx.measureText(testLine).width > maxWidth && i > 0) {
        ctx.fillText(line.trim(), x, cy);
        line = words[i] + " ";
        cy += lineHeight;
      } else {
        line = testLine;
      }
    }
    if (line.trim()) ctx.fillText(line.trim(), x, cy);
  }

  function drawEffects() {
    // Shockwaves
    for (const s of shockwaves) {
      const t = 1 - s.life / s.maxLife;
      const r = lerp(s.radius, s.targetRadius, 1 - Math.pow(1 - t, 3));
      ctx.save();
      ctx.globalAlpha = (1 - t) * 0.85;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width * (1 - t * 0.7);
      ctx.beginPath();
      ctx.arc(D.CENTER_X, D.CENTER_Y, Math.max(2, r), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.4 + 0.6 * (p.life / p.maxLife)), 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // Floating combat/timing callouts
    for (const f of floaters) {
      const a = clamp(f.life / f.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `700 20px ${CFG.FONTS.display}`;
      ctx.fillStyle = f.color;
      ctx.shadowColor = f.color;
      ctx.shadowBlur = 12;
      ctx.fillText(f.text, f.x, f.y);
      if (f.subtext) {
        ctx.shadowBlur = 0;
        ctx.font = `700 13px ${CFG.FONTS.mono}`;
        ctx.fillStyle = C.text;
        ctx.fillText(f.subtext, f.x, f.y + 18);
      }
      ctx.restore();
    }

    // Full-screen hit/totality flash
    if (flashAlpha > 0 && flashColor) {
      ctx.save();
      ctx.globalAlpha = flashAlpha;
      ctx.fillStyle = flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------------
   * Master Render Frame
   * ------------------------------------------------------------------ */
  function render() {
    buttons = [];

    ctx.save();
    if (shakeMag > 0.2) {
      const sx = (Math.random() - 0.5) * shakeMag * 2;
      const sy = (Math.random() - 0.5) * shakeMag * 2;
      ctx.translate(sx, sy);
    }

    drawBackground();
    drawTachometer(state === STATES.PLAY);

    if (state === STATES.PLAY) {
      drawPlayHUD();
    }

    drawEffects();

    if (state === STATES.MENU) drawMenuWindow();
    else if (state === STATES.HOW_TO_PLAY) drawHowToPlayWindow();
    else if (state === STATES.LEVELS) drawLevelsWindow();
    else if (state === STATES.WIN) drawWinWindow();
    else if (state === STATES.LOSE) drawLoseWindow();

    ctx.restore();

    // Update cursor style based on hover or play state
    if (pointer.hoveredId) {
      canvas.style.cursor = "pointer";
    } else if (state === STATES.PLAY) {
      canvas.style.cursor = "crosshair";
    } else {
      canvas.style.cursor = "default";
    }
  }

  /* ------------------------------------------------------------------
   * Input Handling (Mouse Click + Hover + R Restart + Convenience Keys)
   * ------------------------------------------------------------------ */
  function toCanvasCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = W / rect.width;
    const scaleY = H / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  }

  function updateHover(x, y) {
    pointer.x = x;
    pointer.y = y;
    let found = null;
    for (let i = buttons.length - 1; i >= 0; i--) {
      if (hitRect(x, y, buttons[i])) {
        found = buttons[i].id;
        break;
      }
    }
    if (found && found !== pointer.hoveredId) {
      Sound.uiHover();
    }
    pointer.hoveredId = found;
  }

  canvas.addEventListener("pointermove", (e) => {
    const pos = toCanvasCoords(e.clientX, e.clientY);
    updateHover(pos.x, pos.y);
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    canvas.focus({ preventScroll: true });
    const pos = toCanvasCoords(e.clientX, e.clientY);
    updateHover(pos.x, pos.y);
    Sound.ensure();

    // Check interactive window buttons first (highest z-order first)
    for (let i = buttons.length - 1; i >= 0; i--) {
      const btn = buttons[i];
      if (hitRect(pos.x, pos.y, btn)) {
        btn.onClick();
        return;
      }
    }

    // Gameplay click anywhere on the canvas locks the gate
    if (state === STATES.PLAY) {
      handlePlayClick();
    }
  });

  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();

    if (key === "r") {
      if (state === STATES.PLAY || state === STATES.WIN || state === STATES.LOSE) {
        e.preventDefault();
        restartCurrentLevel();
      }
      return;
    }

    if (key === "escape") {
      if (state !== STATES.MENU) {
        e.preventDefault();
        Sound.uiClick();
        setState(STATES.MENU);
      }
      return;
    }

    if (key === " " || key === "enter") {
      if (state === STATES.PLAY) {
        e.preventDefault();
        handlePlayClick();
      } else if (state === STATES.MENU && key === "enter") {
        e.preventDefault();
        Sound.uiClick();
        startLevel(currentLevelIndex);
      }
    }
  });

  /* ------------------------------------------------------------------
   * Main Game Loop (Guaranteed dt <= 0.05s)
   * ------------------------------------------------------------------ */
  function frame(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const rawDt = (timestamp - lastTimestamp) / 1000;
    lastTimestamp = timestamp;

    const dt = Math.min(Math.max(rawDt, 0), CFG.MAX_DT);
    update(dt);
    render();
    global.requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------
   * Public Debug / Integration Handle
   * ------------------------------------------------------------------ */
  global.G1209 = {
    getState: () => state,
    setState: (s) => {
      if (Object.values(STATES).includes(s)) setState(s);
    },
    startLevel,
    restart: restartCurrentLevel,
    getRunSnapshot: () => ({
      state,
      level: currentLevelIndex + 1,
      locks: run.locks,
      targetLocks: run.level.targetLocks,
      integrity: run.integrity,
      score: run.score,
      timeLeft: run.timeLeft,
      combo: run.combo
    })
  };

  setState(STATES.MENU);
  global.requestAnimationFrame(frame);
})(window);
