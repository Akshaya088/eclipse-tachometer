/* G1209 — Eclipse Tachometer (Dark Observatory Edition)
 * Zero-image, 60FPS HTML5 Canvas engine with cached dome geometry,
 * twilight starfield, soft umbra/penumbra glow rings, and rounded gold/white UI.
 */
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
  const ctx = canvas.getContext("2d", { alpha: false });

  /* ------------------------------------------------------------------
   * Audio Engine (Loaded from src/audio.js — Procedural Web Audio API)
   * ------------------------------------------------------------------ */
  const Sound = global.G1209_AUDIO || {
    enabled: true,
    ensure() { return null; },
    isMuted() { return !this.enabled; },
    setMuted(m) { this.enabled = !m; },
    toggleMute() { this.enabled = !this.enabled; return !this.enabled; },
    tick() {},
    scoreChime() {},
    redlinePulse() {},
    tideShimmer() {},
    tideFlip() {},
    shadowShimmer() {},
    coolVent() {},
    uiClick() {},
    uiHover() {},
    lockGood() {},
    lockPerfect() {},
    miss() {},
    locked() {},
    win() {},
    lose() {}
  };

  /* ------------------------------------------------------------------
   * Persistence (Level Unlocks, Best Score & Stars in localStorage)
   * Only Level 1 starts unlocked; winning Level N unlocks Level N + 1.
   * ------------------------------------------------------------------ */
  function loadProgress() {
    const fallback = { unlockedLevel: 1, bestTotal: 0, levels: {} };
    try {
      const raw = global.localStorage.getItem(CFG.STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      const maxLvl = CFG.LEVELS.length;
      const rawUnlocked = Number(parsed.unlockedLevel);
      const unlockedLevel = Number.isFinite(rawUnlocked)
        ? Math.max(1, Math.min(maxLvl, Math.floor(rawUnlocked)))
        : 1;
      return {
        unlockedLevel,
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

  function isLevelUnlocked(levelId) {
    return levelId === 1 || levelId <= progress.unlockedLevel;
  }

  let lockedNotice = "";
  let lockedNoticeTimer = 0;
  let lockedShakeId = -1;
  let lockedShakeTimer = 0;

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
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function roundRectPath(targetCtx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    targetCtx.beginPath();
    targetCtx.moveTo(x + rad, y);
    targetCtx.lineTo(x + w - rad, y);
    targetCtx.quadraticCurveTo(x + w, y, x + w, y + rad);
    targetCtx.lineTo(x + w, y + h - rad);
    targetCtx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    targetCtx.lineTo(x + rad, y + h);
    targetCtx.quadraticCurveTo(x, y + h, x, y + h - rad);
    targetCtx.lineTo(x, y + rad);
    targetCtx.quadraticCurveTo(x, y, x + rad, y);
    targetCtx.closePath();
  }

  function hitRect(px, py, rect) {
    return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
  }

  /* ------------------------------------------------------------------
   * Twilight Stars (deterministic distribution, zero allocations per frame)
   * ------------------------------------------------------------------ */
  const stars = Array.from({ length: 145 }, (_, i) => {
    const rx = ((Math.sin(i * 12.9898 + 0.7) * 43758.5453) % 1 + 1) % 1;
    const ry = ((Math.sin(i * 78.233 + 1.9) * 43758.5453) % 1 + 1) % 1;
    const bright = i % 15 === 0;
    return {
      x: rx * W,
      y: ry * (H * 0.84), // keep stars in the open sky above the parapet
      r: bright ? 2.1 + (i % 2) * 0.6 : 0.65 + (i % 4) * 0.38,
      baseAlpha: bright ? 0.82 : 0.24 + (i % 5) * 0.12,
      phase: i * 0.83,
      speed: 0.75 + (i % 6) * 0.28,
      color: i % 8 === 0 ? C.goldBright : i % 5 === 0 ? "#fff7e0" : "#eef4ff",
      cross: bright
    };
  });

  /* ------------------------------------------------------------------
   * Cached Static Observatory Background (60FPS Zero-Image Layer)
   * ------------------------------------------------------------------ */
  function buildObservatoryCache() {
    if (!global.document || typeof global.document.createElement !== "function") {
      return null;
    }
    const off = global.document.createElement("canvas");
    off.width = W;
    off.height = H;
    const octx = off.getContext("2d");
    if (!octx) return null;

    // 1. Deep twilight sky gradient (zenith navy -> soft twilight indigo)
    const sky = octx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#040710");
    sky.addColorStop(0.45, "#091022");
    sky.addColorStop(0.78, "#101a34");
    sky.addColorStop(1, "#182342");
    octx.fillStyle = sky;
    octx.fillRect(0, 0, W, H);

    // Subtle twilight horizon warmth
    const horizonGlow = octx.createRadialGradient(D.CENTER_X, H * 0.92, 40, D.CENTER_X, H * 0.92, 680);
    horizonGlow.addColorStop(0, "rgba(242, 193, 78, 0.13)");
    horizonGlow.addColorStop(0.45, "rgba(180, 150, 110, 0.05)");
    horizonGlow.addColorStop(1, "rgba(10, 16, 34, 0)");
    octx.fillStyle = horizonGlow;
    octx.fillRect(0, 0, W, H);

    // Subtle celestial zenith aura behind aperture
    const zenithAura = octx.createRadialGradient(D.CENTER_X, D.CENTER_Y, 80, D.CENTER_X, D.CENTER_Y, 540);
    zenithAura.addColorStop(0, "rgba(242, 193, 78, 0.09)");
    zenithAura.addColorStop(0.55, "rgba(28, 44, 78, 0.12)");
    zenithAura.addColorStop(1, "rgba(5, 8, 17, 0)");
    octx.fillStyle = zenithAura;
    octx.fillRect(0, 0, W, H);

    // 2. Fine celestial meridian arcs etched into the open twilight sky
    octx.save();
    octx.strokeStyle = "rgba(248, 250, 252, 0.055)";
    octx.lineWidth = 1;
    const skyRadii = [345, 430, 520];
    for (const r of skyRadii) {
      octx.beginPath();
      octx.arc(D.CENTER_X, D.CENTER_Y, r, 0, TAU);
      octx.stroke();
    }
    // Delicate dashed ecliptic arc across the dome opening
    octx.setLineDash([4, 10]);
    octx.strokeStyle = "rgba(242, 193, 78, 0.14)";
    octx.beginPath();
    octx.arc(D.CENTER_X, D.CENTER_Y + 420, 620, Math.PI * 1.18, Math.PI * 1.82);
    octx.stroke();
    octx.setLineDash([]);
    octx.restore();

    // 3. Outer observatory dome shell & sweeping architectural arches
    octx.save();

    // Far background secondary structural arches (depth parallax feel)
    octx.strokeStyle = "rgba(248, 250, 252, 0.07)";
    octx.lineWidth = 2;
    octx.beginPath();
    octx.ellipse(D.CENTER_X, H * 0.94, 620, 660, 0, Math.PI, TAU);
    octx.stroke();
    octx.beginPath();
    octx.ellipse(D.CENTER_X, H * 0.96, 490, 645, 0, Math.PI, TAU);
    octx.stroke();

    // Left dome shutter wing (curved dark silhouette opening to the eclipse sky)
    octx.fillStyle = "#060a15";
    octx.beginPath();
    octx.moveTo(0, 0);
    octx.lineTo(356, 0);
    octx.bezierCurveTo(212, 130, 152, 345, 164, H);
    octx.lineTo(0, H);
    octx.closePath();
    octx.fill();

    // Right dome shutter wing (mirrored)
    octx.beginPath();
    octx.moveTo(W, 0);
    octx.lineTo(W - 356, 0);
    octx.bezierCurveTo(W - 212, 130, W - 152, 345, W - 164, H);
    octx.lineTo(W, H);
    octx.closePath();
    octx.fill();

    // Structural inner bevel band on left & right shutter arches
    const archStrokeLeft = octx.createLinearGradient(150, 0, 356, H);
    archStrokeLeft.addColorStop(0, "rgba(242, 193, 78, 0.42)");
    archStrokeLeft.addColorStop(0.45, "rgba(248, 250, 252, 0.16)");
    archStrokeLeft.addColorStop(1, "rgba(242, 193, 78, 0.14)");

    // Main sweeping arch frame — Left
    octx.strokeStyle = "#162038";
    octx.lineWidth = 22;
    octx.beginPath();
    octx.moveTo(356, -12);
    octx.bezierCurveTo(212, 130, 152, 345, 164, H + 12);
    octx.stroke();

    octx.strokeStyle = archStrokeLeft;
    octx.lineWidth = 2;
    octx.beginPath();
    octx.moveTo(366, -12);
    octx.bezierCurveTo(222, 132, 162, 345, 174, H + 12);
    octx.stroke();

    // Main sweeping arch frame — Right
    octx.strokeStyle = "#162038";
    octx.lineWidth = 22;
    octx.beginPath();
    octx.moveTo(W - 356, -12);
    octx.bezierCurveTo(W - 212, 130, W - 152, 345, W - 164, H + 12);
    octx.stroke();

    octx.strokeStyle = archStrokeLeft;
    octx.lineWidth = 2;
    octx.beginPath();
    octx.moveTo(W - 366, -12);
    octx.bezierCurveTo(W - 222, 132, W - 162, 345, W - 174, H + 12);
    octx.stroke();

    // Horizontal curved dome rib trusses on left & right wings
    const ribYs = [125, 255, 395, 535];
    for (const ry of ribYs) {
      octx.strokeStyle = "rgba(28, 40, 68, 0.82)";
      octx.lineWidth = 6;
      octx.beginPath();
      octx.moveTo(0, ry - 26);
      octx.quadraticCurveTo(118, ry - 8, 222, ry + 18);
      octx.stroke();
      octx.beginPath();
      octx.moveTo(W, ry - 26);
      octx.quadraticCurveTo(W - 118, ry - 8, W - 222, ry + 18);
      octx.stroke();

      octx.strokeStyle = "rgba(242, 193, 78, 0.16)";
      octx.lineWidth = 1;
      octx.beginPath();
      octx.moveTo(0, ry - 29);
      octx.quadraticCurveTo(118, ry - 11, 220, ry + 15);
      octx.stroke();
      octx.beginPath();
      octx.moveTo(W, ry - 29);
      octx.quadraticCurveTo(W - 118, ry - 11, W - 220, ry + 15);
      octx.stroke();
    }

    // Grand upper dome lintel arch tying left & right shutters
    octx.strokeStyle = "rgba(18, 26, 48, 0.9)";
    octx.lineWidth = 16;
    octx.beginPath();
    octx.arc(D.CENTER_X, 540, 560, Math.PI * 1.27, Math.PI * 1.73);
    octx.stroke();

    octx.strokeStyle = "rgba(242, 193, 78, 0.28)";
    octx.lineWidth = 1.5;
    octx.beginPath();
    octx.arc(D.CENTER_X, 540, 552, Math.PI * 1.275, Math.PI * 1.725);
    octx.stroke();

    // Subtle brass rivets along the inner arch rims
    octx.fillStyle = "rgba(242, 193, 78, 0.48)";
    for (let i = 1; i <= 9; i++) {
      const t = i / 10;
      const omt = 1 - t;
      // Cubic bezier sample matching the inner arch curve
      const lx = omt * omt * omt * 356 + 3 * omt * omt * t * 212 + 3 * omt * t * t * 152 + t * t * t * 164;
      const ly = omt * omt * omt * -12 + 3 * omt * omt * t * 130 + 3 * omt * t * t * 345 + t * t * t * (H + 12);
      octx.beginPath();
      octx.arc(lx, ly, 2.1, 0, TAU);
      octx.fill();
      octx.beginPath();
      octx.arc(W - lx, ly, 2.1, 0, TAU);
      octx.fill();
    }

    // 4. Curved lower observatory parapet silhouette + gold handrail
    const railGrad = octx.createLinearGradient(0, H - 90, 0, H);
    railGrad.addColorStop(0, "#0a1020");
    railGrad.addColorStop(1, "#04060d");
    octx.fillStyle = railGrad;
    octx.beginPath();
    octx.moveTo(0, H);
    octx.lineTo(0, H - 56);
    octx.quadraticCurveTo(D.CENTER_X, H - 94, W, H - 56);
    octx.lineTo(W, H);
    octx.closePath();
    octx.fill();

    octx.strokeStyle = "rgba(242, 193, 78, 0.34)";
    octx.lineWidth = 2;
    octx.beginPath();
    octx.moveTo(0, H - 56);
    octx.quadraticCurveTo(D.CENTER_X, H - 94, W, H - 56);
    octx.stroke();

    // Subtle balustrade stanchions
    octx.strokeStyle = "rgba(248, 250, 252, 0.08)";
    octx.lineWidth = 1.5;
    for (let x = 48; x < W; x += 64) {
      const norm = (x - D.CENTER_X) / D.CENTER_X;
      const topY = H - 75 + norm * norm * 19;
      octx.beginPath();
      octx.moveTo(x, topY);
      octx.lineTo(x, H);
      octx.stroke();
    }

    octx.restore();
    return off;
  }

  const observatoryCache = buildObservatoryCache();

  /* ------------------------------------------------------------------
   * Flywheel Class (RPM 0–100, Safe 0–60, Warning 60–85, Redline 85–100)
   * Rotating spoke ring, color-coded zone arcs, smooth damped needle,
   * and smooth cooling impulse triggered by dial click or keys 1–4.
   * ------------------------------------------------------------------ */
  class Flywheel {
    constructor(options = {}) {
      const F = CFG.FLYWHEEL;
      this.id = options.id || "A";
      this.label = options.label || "FLYWHEEL A";
      this.panelBounds = options.panelBounds || { x: 28, y: 108, w: 298, h: 320 };
      this.x = options.x !== undefined ? options.x : F.CENTER_X;
      this.y = options.y !== undefined ? options.y : F.CENTER_Y;
      this.radius = options.radius !== undefined ? options.radius : F.RADIUS;

      this.minRpm = F.MIN_RPM;
      this.maxRpm = F.MAX_RPM;
      this.warningRpm = F.WARNING_RPM;
      this.redlineRpm = F.REDLINE_RPM;

      this.startAngle = Math.PI * 0.75; // 135° (bottom-left)
      this.sweepAngle = Math.PI * 1.5;  // 270° clockwise sweep to 45°

      this.rpm = options.startRpm !== undefined ? options.startRpm : F.START_RPM;
      this.targetRpm = this.rpm;
      this.displayRpm = this.rpm;
      this.spinRate = options.spinRate !== undefined ? options.spinRate : F.BASE_SPIN_RATE;
      this.ringAngle = 0;
      this.coolPulse = 0;
      this.hovered = false;
    }

    reset(spinRate = CFG.FLYWHEEL.BASE_SPIN_RATE, startRpm = CFG.FLYWHEEL.START_RPM) {
      this.rpm = clamp(startRpm, this.minRpm, this.maxRpm);
      this.targetRpm = this.rpm;
      this.displayRpm = this.rpm;
      this.spinRate = spinRate;
      this.coolPulse = 0;
    }

    cool(amount = CFG.FLYWHEEL.COOL_PER_CLICK) {
      this.targetRpm = clamp(this.targetRpm - amount, this.minRpm, this.maxRpm);
      this.coolPulse = 1.0;
    }

    getZone() {
      if (this.rpm >= this.redlineRpm) return "REDLINE";
      if (this.rpm >= this.warningRpm) return "WARNING";
      return "SAFE";
    }

    rpmToAngle(value) {
      const ratio = clamp((value - this.minRpm) / (this.maxRpm - this.minRpm), 0, 1);
      return this.startAngle + ratio * this.sweepAngle;
    }

    containsPoint(px, py) {
      // Generous forgiving hitbox covering the entire Flywheel dial & its panel
      const dx = px - this.x;
      const dy = py - this.y;
      const insideCircle = dx * dx + dy * dy <= (this.radius + 42) * (this.radius + 42);
      const b = this.panelBounds;
      const insidePanel = px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
      return insideCircle || insidePanel;
    }

    update(dt) {
      // Gentle continuous spin-up keeps players actively cooling below redline (85)
      this.targetRpm = clamp(this.targetRpm + this.spinRate * dt, this.minRpm, this.maxRpm);

      // Smooth exponential approach for buttery RPM lowering & needle damping
      const damp = 1 - Math.exp(-CFG.FLYWHEEL.COOL_DAMPING * dt);
      this.rpm = lerp(this.rpm, this.targetRpm, damp);
      this.displayRpm = lerp(this.displayRpm, this.rpm, Math.min(1, dt * 12));

      // Rotate physical flywheel ring proportional to live RPM
      const omega = 0.5 + (this.rpm / this.maxRpm) * 7.2;
      this.ringAngle = normalizeAngle(this.ringAngle + omega * dt);

      if (this.coolPulse > 0) {
        this.coolPulse = Math.max(0, this.coolPulse - dt * 3.0);
      }
    }

    draw(targetCtx, timeSec, shadowCoverage = 0) {
      const cx = this.x;
      const cy = this.y;
      const r = this.radius;
      const zone = this.getZone();
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 8.5);
      const isRedline = zone === "REDLINE";
      const labelAlpha = clamp(1 - shadowCoverage * 0.48, 0.45, 1);

      targetCtx.save();

      // Hover outer highlight ring (clear crisp visual affordance on mouse hover)
      if (this.hovered) {
        targetCtx.strokeStyle = "rgba(255, 235, 176, 0.32)";
        targetCtx.lineWidth = 6;
        targetCtx.beginPath();
        targetCtx.arc(cx, cy, r + 14, 0, TAU);
        targetCtx.stroke();

        targetCtx.strokeStyle = C.goldBright;
        targetCtx.lineWidth = 2.4;
        targetCtx.beginPath();
        targetCtx.arc(cx, cy, r + 12, 0, TAU);
        targetCtx.stroke();
      }

      // 1. Subtle housing ring & redline/hover glow
      targetCtx.fillStyle = "rgba(6, 10, 20, 0.88)";
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, r + 6, 0, TAU);
      targetCtx.fill();

      targetCtx.strokeStyle = isRedline
        ? `rgba(240, 92, 111, ${0.55 + pulse * 0.45})`
        : this.hovered
        ? C.goldBright
        : "rgba(248, 250, 252, 0.22)";
      targetCtx.lineWidth = isRedline ? 3 : 1.75;
      targetCtx.stroke();

      // Cooling ripple halo when player cools RPM
      if (this.coolPulse > 0) {
        targetCtx.strokeStyle = `rgba(58, 214, 163, ${this.coolPulse * 0.7})`;
        targetCtx.lineWidth = 2 + this.coolPulse * 5;
        targetCtx.beginPath();
        targetCtx.arc(cx, cy, r + 6 + (1 - this.coolPulse) * 14, 0, TAU);
        targetCtx.stroke();
      }

      // 2. Rotating mechanical flywheel ring & 6 spokes
      targetCtx.save();
      targetCtx.translate(cx, cy);
      targetCtx.rotate(this.ringAngle);

      const spokeR = r - 24;
      targetCtx.strokeStyle = isRedline
        ? "rgba(240, 92, 111, 0.34)"
        : "rgba(242, 193, 78, 0.24)";
      targetCtx.lineWidth = 6;
      targetCtx.beginPath();
      targetCtx.arc(0, 0, spokeR, 0, TAU);
      targetCtx.stroke();

      // 6 brass spokes connecting hub to rotating flywheel rim
      targetCtx.strokeStyle = "rgba(248, 250, 252, 0.14)";
      targetCtx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6;
        targetCtx.beginPath();
        targetCtx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18);
        targetCtx.lineTo(Math.cos(a) * spokeR, Math.sin(a) * spokeR);
        targetCtx.stroke();
      }

      // 12 outer rotating notch markers for unmistakable rotation speed
      targetCtx.strokeStyle = isRedline ? C.crimson : C.gold;
      targetCtx.lineWidth = 2.4;
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12;
        targetCtx.beginPath();
        targetCtx.moveTo(Math.cos(a) * (spokeR - 5), Math.sin(a) * (spokeR - 5));
        targetCtx.lineTo(Math.cos(a) * (spokeR + 5), Math.sin(a) * (spokeR + 5));
        targetCtx.stroke();
      }
      targetCtx.restore();

      // 3. Zone Arcs: SAFE (0–60), WARNING (60–85), REDLINE (85–100)
      const arcR = r - 8;
      const arcW = 12;
      const a0 = this.rpmToAngle(0);
      const aWarn = this.rpmToAngle(this.warningRpm);
      const aRed = this.rpmToAngle(this.redlineRpm);
      const aMax = this.rpmToAngle(this.maxRpm);

      // Track recess
      targetCtx.strokeStyle = "rgba(248, 250, 252, 0.08)";
      targetCtx.lineWidth = arcW;
      targetCtx.lineCap = "butt";
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, arcR, a0, aMax);
      targetCtx.stroke();

      // SAFE arc (0–60)
      targetCtx.strokeStyle = C.emerald;
      targetCtx.lineWidth = arcW - 1;
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, arcR, a0, aWarn - 0.025);
      targetCtx.stroke();

      // WARNING arc (60–85)
      targetCtx.strokeStyle = C.gold;
      targetCtx.lineWidth = arcW - 1;
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, arcR, aWarn + 0.025, aRed - 0.025);
      targetCtx.stroke();

      // REDLINE arc (85–100)
      targetCtx.strokeStyle = isRedline ? "#ff7285" : C.crimson;
      targetCtx.lineWidth = isRedline ? arcW + 2 : arcW - 1;
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, arcR, aRed + 0.025, aMax);
      targetCtx.stroke();

      // 4. Scale ticks & labels (0, 25, 50, 60, 85, 100)
      const majorVals = [0, 25, 50, 60, 85, 100];
      targetCtx.textAlign = "center";
      targetCtx.textBaseline = "middle";
      targetCtx.font = `700 10px ${CFG.FONTS.mono}`;

      for (let v = 0; v <= 100; v += 5) {
        const a = this.rpmToAngle(v);
        const isMajor = majorVals.includes(v);
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        targetCtx.strokeStyle = v >= this.redlineRpm
          ? C.crimson
          : isMajor
          ? C.white
          : "rgba(248, 250, 252, 0.3)";
        targetCtx.lineWidth = isMajor ? 2 : 1;
        targetCtx.beginPath();
        targetCtx.moveTo(cx + cos * (arcR - (isMajor ? 14 : 9)), cy + sin * (arcR - (isMajor ? 14 : 9)));
        targetCtx.lineTo(cx + cos * (arcR - 3), cy + sin * (arcR - 3));
        targetCtx.stroke();

        if (isMajor) {
          targetCtx.globalAlpha = labelAlpha;
          targetCtx.fillStyle = v >= this.redlineRpm ? "#ff8899" : v === 60 ? C.goldBright : C.textSoft;
          targetCtx.fillText(String(v), cx + cos * (arcR - 25), cy + sin * (arcR - 25));
          targetCtx.globalAlpha = 1;
        }
      }

      // 5. Tapered Smooth Needle
      const nAngle = this.rpmToAngle(this.displayRpm);
      targetCtx.save();
      targetCtx.translate(cx, cy);
      targetCtx.rotate(nAngle);

      const nColor = isRedline ? "#ff7285" : zone === "WARNING" ? C.goldBright : C.white;
      targetCtx.fillStyle = nColor;
      targetCtx.beginPath();
      targetCtx.moveTo(arcR - 2, 0);
      targetCtx.lineTo(-10, -4.5);
      targetCtx.lineTo(-16, 0);
      targetCtx.lineTo(-10, 4.5);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.restore();

      // Center hub cap
      targetCtx.fillStyle = "#0b1122";
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, 18, 0, TAU);
      targetCtx.fill();
      targetCtx.strokeStyle = isRedline ? C.crimson : C.gold;
      targetCtx.lineWidth = 2;
      targetCtx.stroke();

      targetCtx.fillStyle = isRedline ? "#ff8899" : C.white;
      targetCtx.font = `700 11px ${CFG.FONTS.mono}`;
      targetCtx.fillText(String(Math.round(this.displayRpm)), cx, cy + 0.5);

      // 6. Bottom Numeric RPM & Zone Readout inside open sweep bottom (slightly dimmed in shadow)
      targetCtx.globalAlpha = labelAlpha;
      targetCtx.fillStyle = isRedline ? "#ff8899" : zone === "WARNING" ? C.goldBright : C.emerald;
      targetCtx.font = `700 12px ${CFG.FONTS.display}`;
      targetCtx.fillText(isRedline ? "REDLINE!" : zone, cx, cy + 44);

      targetCtx.fillStyle = C.textMuted;
      targetCtx.font = `700 10px ${CFG.FONTS.mono}`;
      targetCtx.fillText(
        shadowCoverage > 0.25 ? "2x SHADOW!" : zone === "SAFE" ? "SAFE +10 PTS" : `RL ${this.redlineRpm} • CLICK/1-4`,
        cx,
        cy + 62
      );
      targetCtx.globalAlpha = 1;

      // Always keep the luminous outer rim visible even inside the eclipse shadow
      if (shadowCoverage > 0.1) {
        targetCtx.strokeStyle = isRedline
          ? `rgba(255, 114, 133, ${0.65 + pulse * 0.35})`
          : `rgba(255, 235, 176, ${0.52 + shadowCoverage * 0.36})`;
        targetCtx.lineWidth = 2.6;
        targetCtx.beginPath();
        targetCtx.arc(cx, cy, r + 6, 0, TAU);
        targetCtx.stroke();
      }

      // Bold 1-4 number badge anchored directly on each dial rim
      const badgeNum = this.badgeNumber || 1;
      const bx = cx - r * 0.72;
      const by = cy - r * 0.72;
      const br = 15;
      targetCtx.fillStyle = this.coolPulse > 0.35 || this.hovered ? C.goldBright : C.gold;
      targetCtx.beginPath();
      targetCtx.arc(bx, by, br, 0, TAU);
      targetCtx.fill();
      targetCtx.strokeStyle = "#0b0f1c";
      targetCtx.lineWidth = 2.4;
      targetCtx.stroke();
      targetCtx.strokeStyle = C.white;
      targetCtx.lineWidth = 1.1;
      targetCtx.beginPath();
      targetCtx.arc(bx, by, br + 1.5, 0, TAU);
      targetCtx.stroke();
      targetCtx.textAlign = "center";
      targetCtx.textBaseline = "middle";
      targetCtx.fillStyle = "#110d05";
      targetCtx.font = `800 15px ${CFG.FONTS.display}`;
      targetCtx.fillText(String(badgeNum), bx, by + 0.5);

      targetCtx.restore();
    }
  }

  global.Flywheel = Flywheel;

  const flywheel = new Flywheel({
    id: "A",
    label: "FLYWHEEL A",
    x: CFG.FLYWHEEL.CENTER_X,
    y: CFG.FLYWHEEL.CENTER_Y,
    panelBounds: { x: 28, y: 108, w: 298, h: 320 }
  });

  const partnerFlywheel = new Flywheel({
    id: "B",
    label: "FLYWHEEL B",
    x: CFG.FLYWHEEL.PARTNER_X,
    y: CFG.FLYWHEEL.PARTNER_Y,
    startRpm: CFG.FLYWHEEL.PARTNER_START_RPM,
    panelBounds: { x: W - 326, y: 108, w: 298, h: 320 }
  });

  const thirdFlywheel = new Flywheel({
    id: "C",
    label: "FLYWHEEL C",
    x: W - 346,
    y: 472,
    radius: 84,
    startRpm: 34,
    panelBounds: { x: 790, y: 364, w: 288, h: 214 }
  });

  const fourthFlywheel = new Flywheel({
    id: "D",
    label: "FLYWHEEL D",
    x: 864,
    y: 496,
    radius: 78,
    startRpm: 34,
    panelBounds: { x: 706, y: 386, w: 316, h: 208 }
  });

  const energyLink = {
    stress: 0,       // 0 (calm emerald/gold) -> 1 (bright amber/red)
    flowDir: 0,      // +1 A->B, -1 B->A, 0 balanced
    heatTransfer: 0, // current heat flow rate pushed to partner
    calmPulse: 0,    // brief emerald pulse when calming shares relief
    calmDir: 0,      // +1 A->B, -1 B->A
    sparkTimer: 0
  };

  let linkSparks = [];
  let goldenSparkles = [];

  function isCenteredPairMode() {
    return state === STATES.PLAY && Boolean(run.level && run.level.centeredPairMode);
  }

  function isSplitLaneMode() {
    return state === STATES.PLAY && Boolean(run.level && run.level.splitLaneMode);
  }

  function isTriangleMode() {
    return state === STATES.PLAY && Boolean(run.level && run.level.triangleMode);
  }

  function isQuadMode() {
    return state === STATES.PLAY && Boolean(run.level && run.level.quadMode);
  }

  function isFinaleMode() {
    return state === STATES.PLAY && Boolean(run.level && run.level.finaleMode);
  }

  function isPairOnlyMode() {
    return isCenteredPairMode() || isSplitLaneMode() || isTriangleMode() || isQuadMode() || isFinaleMode();
  }

  function getActiveFlywheels() {
    if (isQuadMode() || isFinaleMode()) return [flywheel, partnerFlywheel, thirdFlywheel, fourthFlywheel];
    if (isTriangleMode()) return [flywheel, partnerFlywheel, thirdFlywheel];
    return [flywheel, partnerFlywheel];
  }

  function applyFlywheelLayout(level) {
    if (level && level.finaleMode) {
      // Level 5: 4 tightly coupled dials framing a glowing Central Core (640, 382)
      flywheel.x = 374;
      flywheel.y = 274;
      flywheel.radius = 78;
      flywheel.badgeNumber = 1;
      flywheel.panelBounds = { x: 218, y: 164, w: 312, h: 206 };

      partnerFlywheel.x = 906;
      partnerFlywheel.y = 274;
      partnerFlywheel.radius = 78;
      partnerFlywheel.badgeNumber = 2;
      partnerFlywheel.panelBounds = { x: 750, y: 164, w: 312, h: 206 };

      thirdFlywheel.x = 374;
      thirdFlywheel.y = 494;
      thirdFlywheel.radius = 78;
      thirdFlywheel.badgeNumber = 3;
      thirdFlywheel.panelBounds = { x: 218, y: 384, w: 312, h: 206 };

      fourthFlywheel.x = 906;
      fourthFlywheel.y = 494;
      fourthFlywheel.radius = 78;
      fourthFlywheel.badgeNumber = 4;
      fourthFlywheel.panelBounds = { x: 750, y: 384, w: 312, h: 206 };
    } else if (level && level.quadMode) {
      // Level 4: 4 coupled dials arranged cleanly on Upper & Lower rows (2x2 grid)
      flywheel.x = 416;
      flywheel.y = 276;
      flywheel.radius = 78;
      flywheel.badgeNumber = 1;
      flywheel.panelBounds = { x: 258, y: 164, w: 316, h: 208 };

      partnerFlywheel.x = 864;
      partnerFlywheel.y = 276;
      partnerFlywheel.radius = 78;
      partnerFlywheel.badgeNumber = 2;
      partnerFlywheel.panelBounds = { x: 706, y: 164, w: 316, h: 208 };

      thirdFlywheel.x = 416;
      thirdFlywheel.y = 496;
      thirdFlywheel.radius = 78;
      thirdFlywheel.badgeNumber = 3;
      thirdFlywheel.panelBounds = { x: 258, y: 384, w: 316, h: 208 };

      fourthFlywheel.x = 864;
      fourthFlywheel.y = 496;
      fourthFlywheel.radius = 78;
      fourthFlywheel.badgeNumber = 4;
      fourthFlywheel.panelBounds = { x: 706, y: 384, w: 316, h: 208 };
    } else if (level && level.triangleMode) {
      // Level 3: 3 coupled dials arranged in a clean triangle (zero overlap)
      flywheel.x = 640;
      flywheel.y = 276;
      flywheel.radius = 84;
      flywheel.badgeNumber = 1;
      flywheel.panelBounds = { x: 496, y: 164, w: 288, h: 212 };

      partnerFlywheel.x = 346;
      partnerFlywheel.y = 474;
      partnerFlywheel.radius = 84;
      partnerFlywheel.badgeNumber = 2;
      partnerFlywheel.panelBounds = { x: 202, y: 364, w: 288, h: 214 };

      thirdFlywheel.x = 934;
      thirdFlywheel.y = 474;
      thirdFlywheel.radius = 84;
      thirdFlywheel.badgeNumber = 3;
      thirdFlywheel.panelBounds = { x: 790, y: 364, w: 288, h: 214 };
    } else if (level && level.centeredPairMode) {
      // Level 1: 2 big coupled dials framed cleanly right in the center
      flywheel.x = 416;
      flywheel.y = 398;
      flywheel.radius = 124;
      flywheel.badgeNumber = 1;
      flywheel.panelBounds = { x: 256, y: 214, w: 320, h: 356 };

      partnerFlywheel.x = W - 416;
      partnerFlywheel.y = 398;
      partnerFlywheel.radius = 124;
      partnerFlywheel.badgeNumber = 2;
      partnerFlywheel.panelBounds = { x: W - 576, y: 214, w: 320, h: 356 };
    } else if (level && level.splitLaneMode) {
      // Level 2: Dials on split Left and Right lanes
      flywheel.x = 248;
      flywheel.y = 392;
      flywheel.radius = 118;
      flywheel.badgeNumber = 1;
      flywheel.panelBounds = { x: 68, y: 196, w: 360, h: 382 };

      partnerFlywheel.x = W - 248;
      partnerFlywheel.y = 392;
      partnerFlywheel.radius = 118;
      partnerFlywheel.badgeNumber = 3;
      partnerFlywheel.panelBounds = { x: W - 428, y: 196, w: 360, h: 382 };
    } else {
      // Symmetrical side flywheels flanking the central eclipse dial
      flywheel.x = CFG.FLYWHEEL.CENTER_X;
      flywheel.y = CFG.FLYWHEEL.CENTER_Y;
      flywheel.radius = CFG.FLYWHEEL.RADIUS;
      flywheel.badgeNumber = 1;
      flywheel.panelBounds = { x: 28, y: 108, w: 298, h: 320 };

      partnerFlywheel.x = CFG.FLYWHEEL.PARTNER_X;
      partnerFlywheel.y = CFG.FLYWHEEL.PARTNER_Y;
      partnerFlywheel.radius = CFG.FLYWHEEL.RADIUS;
      partnerFlywheel.badgeNumber = 3;
      partnerFlywheel.panelBounds = { x: W - 326, y: 108, w: 298, h: 320 };
    }
  }

  function getLinkGeometry() {
    const ax = flywheel.x + flywheel.radius + 10;
    const ay = flywheel.y;
    const bx = partnerFlywheel.x - partnerFlywheel.radius - 10;
    const by = partnerFlywheel.y;
    if (run.level && run.level.centeredPairMode) {
      return {
        ax,
        ay,
        bx,
        by,
        conduits: [
          { sy: ay - 22, c1x: 590, c1y: ay - 46, c2x: 690, c2y: by - 46, ey: by - 22 },
          { sy: ay + 22, c1x: 590, c1y: ay + 46, c2x: 690, c2y: by + 46, ey: by + 22 }
        ]
      };
    }
    if (run.level && run.level.splitLaneMode) {
      return {
        ax,
        ay,
        bx,
        by,
        conduits: [
          { sy: ay - 30, c1x: 510, c1y: ay - 92, c2x: 770, c2y: by - 92, ey: by - 30 },
          { sy: ay + 30, c1x: 510, c1y: ay + 92, c2x: 770, c2y: by + 92, ey: by + 30 }
        ]
      };
    }
    const conduits = [
      { sy: ay - 26, c1x: 430, c1y: 170, c2x: 850, c2y: 170, ey: by - 26 },
      { sy: ay + 26, c1x: 430, c1y: 446, c2x: 850, c2y: 446, ey: by + 26 }
    ];
    return { ax, ay, bx, by, conduits };
  }

  function sampleConduit(ax, bx, c, t) {
    const omt = 1 - t;
    return {
      x: omt * omt * omt * ax + 3 * omt * omt * t * c.c1x + 3 * omt * t * t * c.c2x + t * t * t * bx,
      y: omt * omt * omt * c.sy + 3 * omt * omt * t * c.c1y + 3 * omt * t * t * c.c2y + t * t * t * c.ey
    };
  }

  function getDialShadowCoverage(dialIndex) {
    if (!run.shadowEnabled || state !== STATES.PLAY) return 0;
    if (run.shadowSweepMode === "single") {
      return run.shadowDialIndex === dialIndex ? 0.92 : 0;
    }
    const dials = getActiveFlywheels();
    const d = dials[dialIndex];
    return d ? getShadowCoverage(d.x) : 0;
  }

  function coolFlywheel(target = flywheel, amount = CFG.FLYWHEEL.COOL_PER_CLICK) {
    // Support legacy coolFlywheel(amount) signature if called with a number
    if (typeof target === "number") {
      amount = target;
      target = flywheel;
    }
    const dials = getActiveFlywheels();
    const targetIdx = Math.max(0, dials.indexOf(target));
    const others = dials.filter((d) => d !== target);
    const sharedRelief = amount * (isFinaleMode() ? 0.28 : isQuadMode() ? 0.2 : isTriangleMode() ? 0.25 : CFG.FLYWHEEL.PARTNER_COOL_SHARE);

    target.cool(amount);
    for (const p of others) {
      p.cool(sharedRelief);
    }

    energyLink.calmPulse = 1.0;
    energyLink.calmDir = target === flywheel ? 1 : -1;

    const inShadow = run.shadowEnabled && getDialShadowCoverage(targetIdx) > 0.25;
    if (inShadow) {
      const shadowCoolBonus = CFG.SCORING.SAFE_ZONE_SCORE * 2; // 2x shadow bonus (+20)
      run.score += shadowCoolBonus;
      run.shadowBonuses += 1;
      Sound.scoreChime(true);
      spawnFloater(
        target.x,
        target.y - target.radius - 10,
        "x2 ECLIPSE",
        `+${shadowCoolBonus}`,
        C.goldBright
      );
      if (isPairOnlyMode() && run.score >= run.level.targetScore) {
        triggerWin();
        return;
      }
    }

    // Cyan spark burst + gentle expanding ring on every dial click / cool
    spawnBurst(target.x, target.y, "#38e2ff", 14, 65, 195, 0.48);
    spawnBurst(target.x, target.y, "#c8f8ff", 6, 40, 130, 0.36);
    spawnShockwave(target.radius * 0.72, target.radius + 36, "#38e2ff", 3, 0.42, target.x, target.y);

    Sound.coolVent();
    spawnFloater(target.x, target.y - target.radius + 14, `-${Math.round(amount)} RPM`, "COOLING", "#38e2ff");
    if (!isTriangleMode() && !isQuadMode() && !isFinaleMode() && others[0]) {
      spawnFloater(others[0].x, others[0].y - others[0].radius + 18, `-${Math.round(sharedRelief)} RPM`, "LINK RELIEF", C.emerald);
    }
  }

  /* ------------------------------------------------------------------
   * Apply LEVEL_TABLE starting values from src/config.js (single source of truth)
   * ------------------------------------------------------------------ */
  if (Array.isArray(CFG.LEVEL_TABLE)) {
    CFG.LEVEL_TABLE.forEach((row) => {
      const lvl = CFG.LEVELS.find((l) => l.id === row.id);
      if (!lvl) return;
      lvl.name = row.name;
      lvl.targetScore = row.targetScore;
      lvl.timeLimit = row.timeLimit;
      lvl.flywheelSpinRate = row.spinRate;
      lvl.flywheelStartRpm = row.startRpms[0];
      lvl.partnerStartRpm = row.startRpms[1];
      if (row.startRpms[2] !== undefined) lvl.thirdStartRpm = row.startRpms[2];
      if (row.startRpms[3] !== undefined) lvl.fourthStartRpm = row.startRpms[3];
      lvl.tideSpeed = row.tideSpeed;
      lvl.tideFlipInterval = row.tideFlipInterval;
      lvl.shadowsEnabled = row.shadowMode !== "none";
      lvl.shadowSweepMode = row.shadowMode === "none" ? "horizontal" : row.shadowMode;
      lvl.shadowSpeed = row.shadowSpeed;
      lvl.shadowWidth = row.shadowWidth;
      lvl.integrity = row.integrity;
    });
  }

  /* ------------------------------------------------------------------
   * Core Game State
   * ------------------------------------------------------------------ */
  let state = STATES.MENU;
  let returnState = STATES.MENU;
  let currentLevelIndex = 0;

  let elapsedTime = 0;
  let lastTimestamp = 0;
  let hitstop = 0;
  let shakeMag = 0;
  let flashColor = null;
  let flashAlpha = 0;
  let totalityFlare = 0;

  const pointer = { x: W / 2, y: H / 2, hoveredId: null, down: false };
  let heldDial = null; // supports hold-to-cool mouse input
  const heldKeys = new Set(); // supports hold-to-cool for keys 1-4
  let buttons = [];

  let run = createEmptyRun(CFG.LEVELS[0]);

  const idle = {
    angle: -Math.PI / 2,
    speed: 0.8,
    gateAngle: -Math.PI / 5,
    gateArc: 0.56,
    trail: []
  };

  let particles = [];
  let steamPuffs = [];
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

      // Tide system (flips cleanly between EBB ← and FLOOD → using src/config.js speeds)
      tideState: "EBB",
      tideDir: -1, // -1 EBB (left), +1 FLOOD (right)
      tideSpeed: level.tideSpeed,
      tideFlipInterval: level.tideFlipInterval,
      tideTimer: level.tideFlipInterval,
      tidePull: -level.tideSpeed,
      tideWaveOffset: 0,
      tideFlipFlash: 0,
      tideBurstTimer: 4.5,
      tideBurstActive: 0, // > 0 while a dynamic tide burst surges

      // Sweeping translucent eclipse shadow across the canvas (speed from src/config.js)
      shadowEnabled: level.shadowsEnabled !== false && (level.shadowSpeed || 0) > 0,
      shadowSweepMode: level.shadowSweepMode || "horizontal", // "horizontal" | "single" | "dual"
      shadowDialIndex: 0,
      shadowDwellTimer: level.shadowDwellTime || 3.4,
      shadowDwellTime: level.shadowDwellTime || 3.4,
      shadowX: -160,
      shadowX2: W + 160, // secondary wave for dual shadow mode
      shadowDir: 1,
      shadowSpeed: level.shadowSpeed || 0,
      shadowWidth: level.shadowWidth || 230,
      shadowBonuses: 0,
      prevDialInShadow: [false, false, false, false],

      // Penumbra shadow sweep bonus arc (generous width for easy bonus timing)
      penumbraAngle: normalizeAngle(Math.PI * 0.35),
      penumbraArc: 1.05,
      penumbraSpeed: -0.62 - (level.id - 1) * 0.08,
      penumbraBonuses: 0,

      // Safe-zone +10 score accumulator & combo streak tracking
      safeZoneTimer: 0,
      safeZoneTicks: 0,
      safeStreak: 0,
      maxSafeStreak: 0,
      goldenSparklesActive: false,
      sparkleTimer: 0,

      // Quick 3-2-1 start countdown for every level
      countdown: 3.0,
      lastCountdownInt: 3,
      goFlash: 0,

      // Visual flash for keys 1-4 cool/align nodes
      keyFlash: [0, 0, 0, 0],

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
      shotHistory: [],
      loseReason: "",
      overheatedDial: "",
      overheatTimers: [0, 0, 0, 0],
      peakRpmReached: 0,
      starsEarned: 0,
      timeBonus: 0,
      integrityBonus: 0,
      isNewBest: false,
      unlockedNextLevel: 0
    };
  }

  /* ------------------------------------------------------------------
   * Public State Sync on window
   * ------------------------------------------------------------------ */
  function setState(nextState) {
    state = nextState;
    pointer.hoveredId = null;
    global.gameState = state;
    global.G1209_STATE = state;
    canvas.setAttribute("data-state", state);
    canvas.setAttribute("data-level", String(currentLevelIndex + 1));
  }

  function startLevel(index) {
    const clamped = clamp(index, 0, CFG.LEVELS.length - 1);
    const targetLvl = CFG.LEVELS[clamped];
    if (!isLevelUnlocked(targetLvl.id)) {
      lockedNotice = `Win Level ${targetLvl.id - 1} to unlock Level ${targetLvl.id}`;
      lockedNoticeTimer = 2.4;
      lockedShakeId = targetLvl.id;
      lockedShakeTimer = 0.32;
      Sound.locked();
      return false;
    }
    currentLevelIndex = clamped;
    run = createEmptyRun(targetLvl);
    applyFlywheelLayout(targetLvl);
    const baseSpin = targetLvl.flywheelSpinRate !== undefined
      ? targetLvl.flywheelSpinRate
      : CFG.FLYWHEEL.BASE_SPIN_RATE + clamped * CFG.FLYWHEEL.SPIN_RATE_STEP;
    const startA = targetLvl.flywheelStartRpm !== undefined
      ? targetLvl.flywheelStartRpm
      : CFG.FLYWHEEL.START_RPM;
    const startB = targetLvl.partnerStartRpm !== undefined
      ? targetLvl.partnerStartRpm
      : CFG.FLYWHEEL.PARTNER_START_RPM;
    const startC = targetLvl.thirdStartRpm !== undefined
      ? targetLvl.thirdStartRpm
      : 34;
    const startD = targetLvl.fourthStartRpm !== undefined
      ? targetLvl.fourthStartRpm
      : 34;
    flywheel.reset(baseSpin, startA);
    partnerFlywheel.reset(baseSpin * 0.94, startB);
    thirdFlywheel.reset(baseSpin * 0.92, startC);
    fourthFlywheel.reset(baseSpin * 0.90, startD);
    energyLink.stress = 0;
    energyLink.flowDir = 0;
    energyLink.heatTransfer = 0;
    energyLink.calmPulse = 0;
    energyLink.sparkTimer = 0;
    linkSparks = [];
    goldenSparkles = [];
    steamPuffs = [];
    particles = [];
    shockwaves = [];
    floaters = [];
    hitstop = 0;
    shakeMag = 0;
    flashAlpha = 0;
    totalityFlare = 0;
    heldDial = null;
    heldKeys.clear();
    pointer.down = false;
    setState(STATES.PLAY);
    return true;
  }

  function restartCurrentLevel() {
    if (state === STATES.PLAY || state === STATES.WIN || state === STATES.LOSE) {
      Sound.uiClick();
      startLevel(currentLevelIndex);
    }
  }

  /* ------------------------------------------------------------------
   * FX Spawners (capped pool for silky 60FPS)
   * ------------------------------------------------------------------ */
  function spawnBurst(x, y, color, count, speedMin = 80, speedMax = 280, life = 0.55) {
    if (particles.length > 180) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = lerp(speedMin, speedMax, Math.random());
      particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: 1.6 + Math.random() * 2.8,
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
    spawnBurst(px, py, color, count, 70, 300, 0.54);
  }

  function spawnShockwave(radius, targetRadius, color, width = 4, life = 0.45, x = D.CENTER_X, y = D.CENTER_Y) {
    shockwaves.push({ x, y, radius, targetRadius, color, width, life, maxLife: life });
  }

  function spawnRedSteamPuff(x, y) {
    if (steamPuffs.length >= 42) return;
    steamPuffs.push({
      x: x + (Math.random() - 0.5) * 32,
      y: y - 18 + (Math.random() - 0.5) * 14,
      vx: (Math.random() - 0.5) * 26,
      vy: -36 - Math.random() * 28,
      r: 7 + Math.random() * 6,
      grow: 22 + Math.random() * 14,
      life: 0.72 + Math.random() * 0.36,
      maxLife: 1.08
    });
  }

  function spawnFloater(x, y, text, subtext, color) {
    floaters.push({ x, y, vy: -52, text, subtext: subtext || "", color, life: 0.88, maxLife: 0.88 });
  }

  function triggerFlash(color, alpha = 0.2) {
    flashColor = color;
    flashAlpha = Math.max(flashAlpha, alpha);
  }

  /* ------------------------------------------------------------------
   * Gate Placement & Gameplay Evaluation
   * ------------------------------------------------------------------ */
  function relocateGate() {
    const minFromNeedle = 1.25;
    const maxFromNeedle = 2.95;
    let candidate = normalizeAngle(run.needleAngle + run.direction * lerp(minFromNeedle, maxFromNeedle, Math.random()));

    for (let attempt = 0; attempt < 12; attempt++) {
      let overlaps = false;
      for (const rl of run.redlines) {
        if (Math.abs(angleDiff(candidate, rl.angle)) < (run.gateArc + rl.arc) * 0.55 + 0.14) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) break;
      candidate = normalizeAngle(run.needleAngle + run.direction * lerp(minFromNeedle, maxFromNeedle, Math.random()));
    }

    run.gateAngle = candidate;
    run.gateSpawnFlash = 1.0;
    run.gateDriftDir = Math.random() < 0.5 ? 1 : -1;
  }

  function handlePlayClick(keyIndex = -1) {
    if (state !== STATES.PLAY) return;

    if (keyIndex >= 0 && keyIndex < 4) {
      run.keyFlash[keyIndex] = 1.0;
      const target = keyIndex < 2 ? flywheel : partnerFlywheel;
      const amt = keyIndex % 2 === 0 ? 11 : 15;
      coolFlywheel(target, amt);
    } else {
      // Clicking the central eclipse dial gently calms both paired flywheels
      flywheel.cool(6);
      partnerFlywheel.cool(6);
      energyLink.calmPulse = Math.max(energyLink.calmPulse, 0.55);
    }

    const delta = Math.abs(angleDiff(run.needleAngle, run.gateAngle));
    const pad = CFG.SCORING.GATE_HITBOX_PADDING || 0;
    const halfGate = run.gateArc * 0.5 + pad;
    const halfPerfect = run.gateArc * 0.5 * run.level.perfectRatio + pad * 0.5;
    const hitX = D.CENTER_X + Math.cos(run.needleAngle) * D.RING_RADIUS;
    const hitY = D.CENTER_Y + Math.sin(run.needleAngle) * D.RING_RADIUS;

    // Check if timed inside the sweeping eclipse shadow or penumbra arc for 2x BONUS
    const shadowsOn = run.level.shadowsEnabled !== false;
    const inShadow = shadowsOn && getShadowCoverage(D.CENTER_X) > 0.25;
    const inPenumbra = shadowsOn && Math.abs(angleDiff(run.needleAngle, run.penumbraAngle)) <= run.penumbraArc * 0.5 + pad * 0.6;
    const shadowMult = inShadow ? 2 : 1;
    const penumbraBonus = inPenumbra ? CFG.SCORING.PENUMBRA_BONUS : 0;

    let inRedline = false;
    for (const rl of run.redlines) {
      if (Math.abs(angleDiff(run.needleAngle, rl.angle)) <= rl.arc * 0.5) {
        inRedline = true;
        break;
      }
    }

    if (delta <= halfPerfect) {
      run.combo += 1;
      run.maxCombo = Math.max(run.maxCombo, run.combo);
      run.perfects += 1;
      run.locks += 1;
      run.shotHistory.push("P");

      const mult = Math.min(1 + (run.combo - 1) * CFG.SCORING.COMBO_STEP, CFG.SCORING.COMBO_MAX_MULT);
      const pts = (Math.round(CFG.SCORING.PERFECT_BASE * mult) + penumbraBonus) * shadowMult;
      run.score += pts;
      if (inPenumbra) run.penumbraBonuses += 1;
      if (inShadow) run.shadowBonuses += 1;

      hitstop = CFG.SCORING.HITSTOP_PERFECT;
      // Gentle expanding ring on dial click (no screen shake unless a dial overloads)
      triggerFlash(C.goldBright, inShadow || inPenumbra ? 0.24 : 0.16);
      Sound.lockPerfect(run.combo);
      spawnArcSparks(run.needleAngle, C.goldBright, inShadow || inPenumbra ? 32 : 24);
      spawnArcSparks(run.needleAngle, C.white, 10);
      spawnShockwave(D.RING_RADIUS - 10, D.PENUMBRA_RADIUS + 42, C.goldBright, 4.5, 0.48);
      spawnShockwave(D.CORE_RADIUS, D.UMBRA_GLOW_RADIUS + 34, C.white, 2.5, 0.34);
      spawnFloater(
        hitX,
        hitY - 12,
        inShadow ? "x2 ECLIPSE" : inPenumbra ? "x2 ECLIPSE" : "PERFECT",
        `+${pts}`,
        C.goldBright
      );

      advanceAfterHit();
    } else if (delta <= halfGate) {
      run.combo += 1;
      run.maxCombo = Math.max(run.maxCombo, run.combo);
      run.goods += 1;
      run.locks += 1;
      run.shotHistory.push("G");

      const mult = Math.min(1 + (run.combo - 1) * CFG.SCORING.COMBO_STEP, CFG.SCORING.COMBO_MAX_MULT);
      const pts = (Math.round(CFG.SCORING.GOOD_BASE * mult) + penumbraBonus) * shadowMult;
      run.score += pts;
      if (inPenumbra) run.penumbraBonuses += 1;
      if (inShadow) run.shadowBonuses += 1;

      hitstop = CFG.SCORING.HITSTOP_GOOD;
      triggerFlash(inShadow || inPenumbra ? C.goldBright : C.white, 0.12);
      Sound.lockGood(run.combo);
      spawnArcSparks(run.needleAngle, inShadow || inPenumbra ? C.goldBright : C.white, 18);
      spawnShockwave(D.RING_RADIUS - 4, D.OUTER_RADIUS + 40, inShadow || inPenumbra ? C.goldBright : C.white, 3, 0.36);
      spawnFloater(
        hitX,
        hitY - 10,
        inShadow ? "x2 ECLIPSE" : inPenumbra ? "x2 ECLIPSE" : "LOCKED",
        `+${pts}`,
        inShadow || inPenumbra ? C.goldBright : C.white
      );

      advanceAfterHit();
    } else {
      run.combo = 0;
      run.misses += 1;
      run.integrity -= 1;
      run.shotHistory.push(inRedline ? "R" : "M");

      hitstop = CFG.SCORING.HITSTOP_MISS;
      // Only trigger tiny shake if player hit a redline overload
      if (inRedline) shakeMag = 4.2;
      triggerFlash(C.crimson, inRedline ? 0.24 : 0.16);
      Sound.miss(inRedline);
      spawnArcSparks(run.needleAngle, C.crimson, inRedline ? 24 : 15);
      spawnShockwave(D.RING_RADIUS, D.RING_RADIUS + 48, C.crimson, 3.5, 0.34);
      spawnFloater(hitX, hitY - 10, inRedline ? "REDLINE!" : "MISS", "-1 SEAL", C.crimson);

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

    // Require reaching the level's target score to clear & unlock the next level
    if (run.score < run.level.targetScore) {
      triggerLose(`TARGET ${run.level.targetScore.toLocaleString()} NOT REACHED`);
      return;
    }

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

    // Unlock ONLY the immediate next level in strict sequence (1->2->3->4->5)
    run.unlockedNextLevel = 0;
    if (run.level.id < CFG.LEVELS.length && progress.unlockedLevel === run.level.id) {
      progress.unlockedLevel = run.level.id + 1;
      run.unlockedNextLevel = run.level.id + 1;
    }

    const totalBest = Object.values(progress.levels).reduce((s, e) => s + (e.bestScore || 0), 0);
    progress.bestTotal = Math.max(progress.bestTotal, totalBest);
    saveProgress();

    totalityFlare = 1.0;
    // Keep victory calm and clean (no shake except dial overload)
    triggerFlash(C.goldBright, 0.42);
    spawnBurst(D.CENTER_X, D.CENTER_Y, C.goldBright, 48, 120, 440, 1.05);
    spawnBurst(D.CENTER_X, D.CENTER_Y, C.white, 24, 90, 340, 0.88);
    spawnShockwave(D.CORE_RADIUS, D.PENUMBRA_RADIUS + 200, C.goldBright, 6, 0.8);
    spawnShockwave(D.CORE_RADIUS * 0.8, D.PENUMBRA_RADIUS + 100, C.white, 3.5, 0.62);
    Sound.win();
    setState(STATES.WIN);
  }

  function triggerLose(reason) {
    run.loseReason = reason;
    // Tiny screen shake specifically when a dial overloads
    shakeMag = run.overheatedDial ? 4.8 : 2.6;
    triggerFlash(C.crimson, 0.32);
    spawnShockwave(D.RING_RADIUS, D.CORE_RADIUS - 24, C.crimson, 4.5, 0.6);
    Sound.lose();
    setState(STATES.LOSE);
  }

  /* ------------------------------------------------------------------
   * Fixed-Bounded Update Step (dt <= 0.05s)
   * ------------------------------------------------------------------ */
  function update(dt) {
    elapsedTime += dt;

    shakeMag = Math.max(0, shakeMag - dt * 34);
    flashAlpha = Math.max(0, flashAlpha - dt * 0.95);
    totalityFlare = Math.max(0, totalityFlare - dt * 0.52);
    lockedNoticeTimer = Math.max(0, lockedNoticeTimer - dt);
    lockedShakeTimer = Math.max(0, lockedShakeTimer - dt);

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

    // Update rising red steam puffs from redlining dials
    for (let i = steamPuffs.length - 1; i >= 0; i--) {
      const sp = steamPuffs[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.r += sp.grow * dt;
      sp.life -= dt;
      if (sp.life <= 0) steamPuffs.splice(i, 1);
    }

    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const s = shockwaves[i];
      s.life -= dt;
      if (s.life <= 0) shockwaves.splice(i, 1);
    }

    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.y += f.vy * dt;
      f.vy *= 0.94;
      f.life -= dt;
      if (f.life <= 0) floaters.splice(i, 1);
    }

    if (state !== STATES.PLAY) {
      idle.angle = normalizeAngle(idle.angle + idle.speed * dt);
      idle.gateAngle = normalizeAngle(idle.gateAngle + 0.14 * dt);
      idle.trail.push(idle.angle);
      if (idle.trail.length > 18) idle.trail.shift();
      return;
    }

    if (hitstop > 0) {
      hitstop = Math.max(0, hitstop - dt);
      return;
    }

    // Quick 3-2-1 start countdown (freezes level timers & heat rise until GO!)
    if (run.countdown > 0) {
      run.countdown = Math.max(0, run.countdown - dt);
      const currInt = Math.ceil(run.countdown);
      if (currInt > 0 && currInt !== run.lastCountdownInt) {
        run.lastCountdownInt = currInt;
        Sound.tick(currInt === 1 ? 1.25 : 1.0);
        spawnShockwave(48, 128, C.goldBright, 3.5, 0.48, W / 2, H / 2);
      } else if (run.countdown <= 0 && run.lastCountdownInt !== 0) {
        run.lastCountdownInt = 0;
        run.goFlash = 0.75;
        Sound.scoreChime(true);
        spawnShockwave(52, 220, C.emerald, 4.5, 0.55, W / 2, H / 2);
      }
      // Still allow hover ring feedback during countdown
      for (const d of getActiveFlywheels()) {
        d.hovered = d.containsPoint(pointer.x, pointer.y);
      }
      return;
    }
    if (run.goFlash > 0) run.goFlash = Math.max(0, run.goFlash - dt);

    // Hold-to-cool input support (continuous smooth cooling while mouse or key 1-4 is held)
    const holdCoolRate = 30; // RPM/sec
    if (pointer.down && heldDial) {
      heldDial.cool(holdCoolRate * dt);
      if (Math.random() < dt * 10) {
        spawnBurst(heldDial.x, heldDial.y, "#38e2ff", 1, 35, 95, 0.28);
      }
    }
    if (heldKeys.size > 0) {
      const dialsHeld = getActiveFlywheels();
      for (const k of heldKeys) {
        const idx = Number(k) - 1;
        let target = null;
        if (isQuadMode() || isFinaleMode()) target = dialsHeld[idx] || null;
        else if (isTriangleMode()) target = idx < 3 ? dialsHeld[idx] : null;
        else if (isSplitLaneMode()) target = idx === 0 ? flywheel : idx === 2 ? partnerFlywheel : null;
        else if (isCenteredPairMode()) target = idx % 2 === 0 ? flywheel : partnerFlywheel;
        else target = idx < 2 ? flywheel : partnerFlywheel;
        if (target) {
          target.cool(holdCoolRate * dt);
          run.keyFlash[idx] = Math.max(run.keyFlash[idx], 0.45);
          if (Math.random() < dt * 10) {
            spawnBurst(target.x, target.y, "#38e2ff", 1, 35, 95, 0.28);
          }
        }
      }
    }

    run.timeLeft = Math.max(0, run.timeLeft - dt);
    if (run.timeLeft <= 0) {
      triggerLose("SOLAR WINDOW CLOSED");
      return;
    }

    const surge = run.level.surgeAmp
      ? 1 + Math.sin(elapsedTime * run.level.surgeFreq) * run.level.surgeAmp
      : 1;

    // Tide system: flips cleanly between EBB (left) and FLOOD (right)
    run.tideTimer -= dt;
    if (run.tideTimer <= 0) {
      run.tideDir *= -1;
      run.tideState = run.tideDir < 0 ? "EBB" : "FLOOD";
      run.tideTimer = run.tideFlipInterval;
      run.tideFlipFlash = 1.0;
      Sound.tideFlip(run.tideState === "FLOOD");
    }
    // Dynamic tide bursts on Level 5
    if (run.level.tideBurstEnabled) {
      if (run.tideBurstActive > 0) {
        run.tideBurstActive = Math.max(0, run.tideBurstActive - dt);
      } else {
        run.tideBurstTimer -= dt;
        if (run.tideBurstTimer <= 0) {
          run.tideBurstActive = 1.6;
          run.tideBurstTimer = 4.6 + Math.random() * 2.4;
          run.tideFlipFlash = 1.0;
          Sound.tideFlip(run.tideState === "FLOOD");
          spawnFloater(W / 2, 162, "TIDE BURST!", run.tideState, C.goldBright);
        }
      }
    }
    const burstMult = run.tideBurstActive > 0 ? 1.85 : 1.0;
    const targetPull = run.tideDir * run.tideSpeed * burstMult;
    run.tidePull = lerp(run.tidePull, targetPull, Math.min(1, dt * CFG.TIDE.PULL_SMOOTHING));
    run.tideWaveOffset += run.tideDir * (1.8 + run.tideSpeed * burstMult * 4.2) * dt;
    if (run.tideFlipFlash > 0) run.tideFlipFlash = Math.max(0, run.tideFlipFlash - dt * 2.5);

    run.instantSpeed = run.speed * surge;
    const angularDelta = (run.direction * run.instantSpeed + run.tidePull) * dt;
    run.needleAngle = normalizeAngle(run.needleAngle + angularDelta);

    // Orbiting Penumbra shadow sweep bonus band & eclipse shadow sweep
    run.penumbraAngle = normalizeAngle(run.penumbraAngle + run.penumbraSpeed * dt);
    if (run.shadowEnabled) {
      if (run.shadowSweepMode === "single") {
        // Level 3: cycle penumbra shadow cleanly across one dial at a time (0 -> 1 -> 2)
        run.shadowDwellTimer -= dt;
        if (run.shadowDwellTimer <= 0) {
          run.shadowDwellTimer = run.shadowDwellTime;
          run.shadowDialIndex = (run.shadowDialIndex + 1) % 3;
          Sound.shadowShimmer();
        }
        const activeD = getActiveFlywheels()[run.shadowDialIndex] || flywheel;
        run.shadowX = activeD.x;
      } else if (run.shadowSweepMode === "dual" && run.shadowSpeed > 0) {
        // Level 4 & 5: dual shadow waves sweeping steadily in opposite directions
        const span = W + run.shadowWidth * 1.4;
        const offset = run.shadowWidth * 0.7;
        run.shadowX += run.shadowSpeed * dt;
        if (run.shadowX > W + offset) run.shadowX -= span;
        run.shadowX2 -= run.shadowSpeed * dt;
        if (run.shadowX2 < -offset) run.shadowX2 += span;
      } else if (run.shadowSpeed > 0) {
        run.shadowX += run.shadowDir * run.shadowSpeed * dt;
        const minX = -run.shadowWidth * 0.65;
        const maxX = W + run.shadowWidth * 0.65;
        if (run.shadowX > maxX) {
          run.shadowX = maxX;
          run.shadowDir = -1;
        } else if (run.shadowX < minX) {
          run.shadowX = minX;
          run.shadowDir = 1;
        }
      }

      // Play gentle shimmer sound whenever a horizontal/dual shadow passes onto a dial
      if (run.shadowSweepMode !== "single") {
        const dialsNow = getActiveFlywheels();
        for (let i = 0; i < dialsNow.length; i++) {
          const nowIn = getShadowCoverage(dialsNow[i].x) > 0.35;
          if (nowIn && !run.prevDialInShadow[i]) {
            Sound.shadowShimmer();
          }
          run.prevDialInShadow[i] = nowIn;
        }
      }
    }

    // Update coupled flywheels (0–100 RPM, redline at 85)
    const activeDials = getActiveFlywheels();
    for (const d of activeDials) {
      d.hovered = state === STATES.PLAY && d.containsPoint(pointer.x, pointer.y);
      d.update(dt);
    }

    // Coupled thermal transfer: if one dial gets hot, push a little heat to cooler partner(s)
    const hotThreshold = CFG.FLYWHEEL.HEAT_TRANSFER_THRESHOLD;
    const transferRate = CFG.FLYWHEEL.HEAT_TRANSFER_RATE;
    let heatFlow = 0;
    let flowDir = 0;

    if (isTriangleMode() || isQuadMode() || isFinaleMode()) {
      const coupleFactor = isFinaleMode() ? 0.72 : isQuadMode() ? 0.45 : 0.6;
      for (let i = 0; i < activeDials.length; i++) {
        const src = activeDials[i];
        if (src.rpm > hotThreshold) {
          const excess = src.rpm - hotThreshold;
          const push = excess * transferRate * coupleFactor * dt;
          for (let j = 0; j < activeDials.length; j++) {
            if (i === j) continue;
            const dst = activeDials[j];
            if (src.rpm > dst.rpm + 1.5) {
              dst.targetRpm = clamp(dst.targetRpm + push, 0, dst.maxRpm);
              heatFlow = Math.max(heatFlow, push / Math.max(dt, 0.001));
              flowDir = 1;
            }
          }
        }
      }
    } else if (flywheel.rpm > hotThreshold && flywheel.rpm > partnerFlywheel.rpm + 1.5) {
      const excess = flywheel.rpm - hotThreshold;
      const push = excess * transferRate * dt;
      partnerFlywheel.targetRpm = clamp(partnerFlywheel.targetRpm + push, 0, partnerFlywheel.maxRpm);
      heatFlow = push / Math.max(dt, 0.001);
      flowDir = 1; // A -> B
    } else if (partnerFlywheel.rpm > hotThreshold && partnerFlywheel.rpm > flywheel.rpm + 1.5) {
      const excess = partnerFlywheel.rpm - hotThreshold;
      const push = excess * transferRate * dt;
      flywheel.targetRpm = clamp(flywheel.targetRpm + push, 0, flywheel.maxRpm);
      heatFlow = push / Math.max(dt, 0.001);
      flowDir = -1; // B -> A
    }

    const peakRpm = Math.max(...activeDials.map((d) => d.rpm));
    if (peakRpm > run.peakRpmReached) run.peakRpmReached = peakRpm;

    // Gentle rhythmic pulse warning when any dial nears redline (>= 74 RPM)
    if (peakRpm >= 74) {
      const warnIntensity = clamp((peakRpm - 74) / (100 - 74), 0, 1);
      Sound.redlinePulse(warnIntensity);
    }

    // Detect redline steam puffs & severe overheat (>= 98 RPM for 2.2s -> LOSE naming dial)
    for (let i = 0; i < activeDials.length; i++) {
      const d = activeDials[i];
      if (d.getZone() === "REDLINE") {
        // Gentle rising red steam puffs while a dial hits redline
        if (Math.random() < dt * 11) {
          spawnRedSteamPuff(d.x, d.y);
        }
        // Subtle tiny screen shake only when a dial is overloading near max
        if (d.rpm >= 92) {
          shakeMag = Math.max(shakeMag, 2.2 + ((d.rpm - 92) / 8) * 1.8);
        }
      }
      if (d.rpm >= 98) {
        run.overheatTimers[i] += dt;
        if (run.overheatTimers[i] >= 2.2) {
          const dialNames = isSplitLaneMode()
            ? ["LEFT DIAL (KEY 1)", "RIGHT DIAL (KEY 3)"]
            : isCenteredPairMode()
            ? ["DIAL A (KEY 1)", "DIAL B (KEY 2)"]
            : [`DIAL ${i + 1} (KEY ${i + 1})`, `DIAL ${i + 1} (KEY ${i + 1})`, `DIAL ${i + 1} (KEY ${i + 1})`, `DIAL ${i + 1} (KEY ${i + 1})`];
          run.overheatedDial = dialNames[i] || `DIAL ${i + 1}`;
          triggerLose(`${run.overheatedDial} OVERHEATED`);
          return;
        }
      } else {
        run.overheatTimers[i] = Math.max(0, run.overheatTimers[i] - dt * 1.6);
      }
    }
    const stressTarget = clamp((peakRpm - 30) / (flywheel.maxRpm - 30), 0, 1);
    energyLink.stress = lerp(energyLink.stress, stressTarget, Math.min(1, dt * 6));
    energyLink.flowDir = flowDir;
    energyLink.heatTransfer = heatFlow;
    if (energyLink.calmPulse > 0) energyLink.calmPulse = Math.max(0, energyLink.calmPulse - dt * 2.2);

    // Emit tiny crackle spark dots along the energy conduits when nearing redline
    const sparkThreshold = 0.58; // ~70+ RPM (ramps intensely into 85+ redline)
    if (energyLink.stress >= sparkThreshold) {
      const intensity = clamp((energyLink.stress - sparkThreshold) / (1 - sparkThreshold), 0, 1);
      const spawnInterval = lerp(0.11, 0.025, intensity);
      energyLink.sparkTimer += dt;
      if (energyLink.sparkTimer >= spawnInterval && linkSparks.length < 48) {
        energyLink.sparkTimer = 0;
        const geo = getLinkGeometry();
        const c = geo.conduits[Math.random() < 0.5 ? 0 : 1];
        const pt = sampleConduit(geo.ax, geo.bx, c, 0.08 + Math.random() * 0.84);
        const angle = Math.random() * TAU;
        const speed = 18 + Math.random() * (42 + intensity * 46);
        const life = 0.22 + Math.random() * 0.34;
        const colorPick = Math.random();
        linkSparks.push({
          x: pt.x + (Math.random() - 0.5) * 6,
          y: pt.y + (Math.random() - 0.5) * 6,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 12,
          r: 1.0 + Math.random() * (1.2 + intensity * 0.7),
          life,
          maxLife: life,
          color: colorPick > 0.72 ? "#fff4cc" : colorPick > 0.34 ? C.amber : "#ff5a72"
        });
      }
    } else {
      energyLink.sparkTimer = 0;
    }

    // Update active link spark dots
    for (let i = linkSparks.length - 1; i >= 0; i--) {
      const sp = linkSparks[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vx *= 0.94;
      sp.vy *= 0.94;
      sp.life -= dt;
      if (sp.life <= 0) linkSparks.splice(i, 1);
    }

    // Award +10 score periodically while ALL active dials stay in the SAFE zone (with combo streaks!)
    if (activeDials.every((d) => d.getZone() === "SAFE")) {
      run.safeZoneTimer += dt;
      if (run.safeZoneTimer >= CFG.SCORING.SAFE_ZONE_INTERVAL) {
        run.safeZoneTimer -= CFG.SCORING.SAFE_ZONE_INTERVAL;
        run.safeZoneTicks += 1;
        run.safeStreak += 1;
        if (run.safeStreak > run.maxSafeStreak) run.maxSafeStreak = run.safeStreak;

        const streakMult = isFinaleMode()
          ? Math.min(1 + Math.floor((run.safeStreak - 1) / 2) * 0.5, 3.0)
          : 1.0;
        const pts = Math.round(CFG.SCORING.SAFE_ZONE_SCORE * streakMult);
        run.score += pts;
        Sound.scoreChime(streakMult > 1);

        spawnFloater(
          D.CENTER_X,
          isFinaleMode() ? 310 : isPairOnlyMode() ? 248 : D.CENTER_Y - D.OUTER_RADIUS + 8,
          `+${pts}`,
          streakMult > 1 ? `SAFE STREAK x${streakMult.toFixed(1).replace(/\.0$/, "")}!` : "SAFE ZONE",
          streakMult > 1 ? C.goldBright : C.emerald
        );

        // Activate golden eclipse sparkles after passing threshold (800 on Level 5)
        const sparkleGate = run.level.sparkleThreshold || 0;
        if (sparkleGate > 0 && run.score >= sparkleGate && !run.goldenSparklesActive) {
          run.goldenSparklesActive = true;
          totalityFlare = 0.85;
          triggerFlash(C.goldBright, 0.25);
          spawnBurst(W / 2, 382, C.goldBright, 36, 90, 320, 0.9);
          spawnFloater(W / 2, 340, "TOTALITY SPARKLES!", `${sparkleGate}+ SCORE`, C.goldBright);
        }

        // On multi-dial / finale levels, hitting target score wins immediately
        if (isPairOnlyMode() && run.score >= run.level.targetScore) {
          triggerWin();
          return;
        }
      }
    } else {
      run.safeZoneTimer = 0;
      run.safeStreak = 0;
    }

    // Golden eclipse sparkles continuously shimmer once past 800 score on Level 5
    const sparkleGate = run.level.sparkleThreshold || 0;
    if (sparkleGate > 0 && run.score >= sparkleGate) {
      run.goldenSparklesActive = true;
      run.sparkleTimer += dt;
      if (run.sparkleTimer >= 0.055 && goldenSparkles.length < 56) {
        run.sparkleTimer = 0;
        const a = Math.random() * TAU;
        const dist = 60 + Math.random() * 240;
        goldenSparkles.push({
          x: W / 2 + Math.cos(a) * dist,
          y: 382 + Math.sin(a) * (dist * 0.72),
          vx: Math.cos(a) * (16 + Math.random() * 34),
          vy: Math.sin(a) * (14 + Math.random() * 24) - 14,
          r: 1.5 + Math.random() * 2.8,
          life: 0.75 + Math.random() * 0.75,
          maxLife: 1.5,
          phase: Math.random() * TAU
        });
      }
    }
    for (let i = goldenSparkles.length - 1; i >= 0; i--) {
      const gs = goldenSparkles[i];
      gs.x += gs.vx * dt;
      gs.y += gs.vy * dt;
      gs.life -= dt;
      if (gs.life <= 0) goldenSparkles.splice(i, 1);
    }

    // Decay 1-4 key press flashes
    for (let i = 0; i < 4; i++) {
      if (run.keyFlash[i] > 0) run.keyFlash[i] = Math.max(0, run.keyFlash[i] - dt * 3.8);
    }

    const targetRpm = clamp((run.instantSpeed / 4.8) * D.MAX_RPM, 950, D.MAX_RPM);
    run.rpmDisplay = lerp(run.rpmDisplay, targetRpm, Math.min(1, dt * 10));

    run.rpmSampleTimer += dt;
    if (run.rpmSampleTimer >= 0.08) {
      run.rpmSampleTimer = 0;
      run.rpmHistory.push(clamp(flywheel.rpm / flywheel.maxRpm, 0.04, 1));
      if (run.rpmHistory.length > 36) run.rpmHistory.shift();
    }

    run.trail.push(run.needleAngle);
    if (run.trail.length > 18) run.trail.shift();

    if (run.level.gateDriftSpeed !== 0) {
      run.gateAngle = normalizeAngle(run.gateAngle + run.level.gateDriftSpeed * run.gateDriftDir * dt);
    }
    run.gateSpawnFlash = Math.max(0, run.gateSpawnFlash - dt * 3.0);

    for (const rl of run.redlines) {
      rl.angle = normalizeAngle(rl.angle + rl.speed * dt);
    }
  }

  /* ------------------------------------------------------------------
   * Sweeping Translucent Eclipse Shadow Helpers (speed per level in config.js)
   * ------------------------------------------------------------------ */
  function getShadowCoverage(x) {
    if (!run.shadowEnabled || state !== STATES.PLAY) return 0;
    const half = run.shadowWidth * 0.5;
    const d1 = Math.abs(x - run.shadowX);
    let cov = d1 < half ? 0.5 * (1 + Math.cos((d1 / half) * Math.PI)) : 0;
    if (run.shadowSweepMode === "dual") {
      const d2 = Math.abs(x - run.shadowX2);
      const cov2 = d2 < half ? 0.5 * (1 + Math.cos((d2 / half) * Math.PI)) : 0;
      if (cov2 > cov) cov = cov2;
    }
    return cov;
  }

  function drawSweepingEclipseShadow() {
    if (!run.shadowEnabled || state !== STATES.PLAY) return;

    // On Level 3 triangle mode, sweep the penumbra shadow over ONE dial at a time
    if (run.shadowSweepMode === "single") {
      const dials = getActiveFlywheels();
      const target = dials[run.shadowDialIndex];
      if (!target) return;
      const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 5.2);
      const sr = target.radius + 32;

      ctx.save();
      const grad = ctx.createRadialGradient(target.x, target.y, target.radius * 0.25, target.x, target.y, sr);
      grad.addColorStop(0, "rgba(2, 4, 14, 0.52)");
      grad.addColorStop(0.65, "rgba(4, 7, 18, 0.34)");
      grad.addColorStop(1, "rgba(4, 7, 18, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(target.x, target.y, sr, 0, TAU);
      ctx.fill();

      // Keep the luminous golden rim crisp so the shadowed dial is always fair & rewards 2x bonus
      ctx.strokeStyle = `rgba(255, 235, 176, ${0.65 + pulse * 0.3})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(target.x, target.y, target.radius + 8, 0, TAU);
      ctx.stroke();

      roundRectPath(ctx, target.x - 54, target.y + target.radius + 14, 108, 22, 11);
      ctx.fillStyle = "rgba(10, 15, 29, 0.92)";
      ctx.fill();
      ctx.strokeStyle = C.goldBright;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = C.goldBright;
      ctx.font = `700 10px ${CFG.FONTS.mono}`;
      ctx.fillText("2x SHADOW!", target.x, target.y + target.radius + 25.5);
      ctx.restore();
      return;
    }
    const wavePositions = run.shadowSweepMode === "dual" ? [run.shadowX, run.shadowX2] : [run.shadowX];
    const half = run.shadowWidth * 0.5;

    ctx.save();
    for (const wx of wavePositions) {
      const x0 = wx - half;
      const x1 = wx + half;

      // Soft feathered dark-indigo translucent shadow band
      const grad = ctx.createLinearGradient(x0, 0, x1, 0);
      grad.addColorStop(0, "rgba(4, 7, 18, 0)");
      grad.addColorStop(0.22, "rgba(4, 7, 18, 0.34)");
      grad.addColorStop(0.5, "rgba(2, 4, 12, 0.52)");
      grad.addColorStop(0.78, "rgba(4, 7, 18, 0.34)");
      grad.addColorStop(1, "rgba(4, 7, 18, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(x0, 0, run.shadowWidth, H);

      // Delicate glowing golden edge filaments so players can easily time the 2x shadow window
      ctx.strokeStyle = "rgba(242, 193, 78, 0.22)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x0 + half * 0.22, 80);
      ctx.lineTo(x0 + half * 0.22, H);
      ctx.moveTo(x1 - half * 0.22, 80);
      ctx.lineTo(x1 - half * 0.22, H);
      ctx.stroke();

      // Subtle "2x SHADOW" badge gliding near the bottom edge of each shadow wave
      if (wx > 120 && wx < W - 120) {
        const bx = wx;
        const by = H - 24;
        roundRectPath(ctx, bx - 52, by - 11, 104, 22, 11);
        ctx.fillStyle = "rgba(10, 15, 29, 0.85)";
        ctx.fill();
        ctx.strokeStyle = "rgba(242, 193, 78, 0.55)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = C.goldBright;
        ctx.font = `700 10px ${CFG.FONTS.mono}`;
        ctx.fillText("2x SHADOW", bx, by + 0.5);
      }
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------
   * Background & Soft Umbra/Penumbra Eclipse Glow Rings
   * ------------------------------------------------------------------ */
  function drawObservatoryBackground() {
    if (observatoryCache) {
      ctx.drawImage(observatoryCache, 0, 0);
    } else {
      // Fallback gradient for headless environments without createElement
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, C.bg);
      sky.addColorStop(1, C.bgHorizon);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
    }

    // Twinkling twilight stars drawn in the open sky dome
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      // Keep stars clear of heavy outer dome wing interiors
      const inSky = s.x > 175 && s.x < W - 175;
      const tw = 0.52 + 0.48 * Math.sin(elapsedTime * s.speed + s.phase);
      ctx.globalAlpha = s.baseAlpha * tw * (inSky ? 1 : 0.25);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();

      // Gentle 4-point starlight cross for brightest twilight stars
      if (s.cross && inSky) {
        const len = s.r * (2.6 + tw * 1.4);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(s.x - len, s.y);
        ctx.lineTo(s.x + len, s.y);
        ctx.moveTo(s.x, s.y - len);
        ctx.lineTo(s.x, s.y + len);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawEclipseGlowRings(cx, cy, intensity = 1) {
    const breath = 1 + Math.sin(elapsedTime * 1.8) * 0.032;
    const isLose = state === STATES.LOSE;

    // 1. OUTER PENUMBRA SOFT GLOW RING (wide diffused warm-white / gold halo)
    const penumbraOuter = (D.PENUMBRA_RADIUS + 82 + totalityFlare * 95) * breath;
    const pGrad = ctx.createRadialGradient(cx, cy, D.CORE_RADIUS * 1.05, cx, cy, penumbraOuter);
    if (isLose) {
      pGrad.addColorStop(0, "rgba(240, 92, 111, 0.36)");
      pGrad.addColorStop(0.42, "rgba(180, 48, 72, 0.14)");
      pGrad.addColorStop(1, "rgba(5, 8, 17, 0)");
    } else {
      pGrad.addColorStop(0, `rgba(255, 238, 188, ${0.26 * intensity})`);
      pGrad.addColorStop(0.32, `rgba(242, 193, 78, ${0.15 * intensity})`);
      pGrad.addColorStop(0.68, `rgba(248, 250, 252, ${0.065 * intensity})`);
      pGrad.addColorStop(1, "rgba(5, 8, 17, 0)");
    }
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, penumbraOuter, 0, TAU);
    ctx.fill();

    // Soft penumbra boundary rings (translucent gold + dashed ivory)
    ctx.save();
    ctx.strokeStyle = isLose ? "rgba(240, 92, 111, 0.28)" : `rgba(248, 250, 252, ${0.16 * intensity})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, D.PENUMBRA_RADIUS, 0, TAU);
    ctx.stroke();

    ctx.setLineDash([8, 14]);
    ctx.strokeStyle = isLose ? "rgba(240, 92, 111, 0.22)" : `rgba(242, 193, 78, ${0.28 * intensity})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, D.PENUMBRA_RADIUS - 14, elapsedTime * 0.05, elapsedTime * 0.05 + TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 2. INNER UMBRA GLOW RING (luminous tight corona hugging the dark lunar disk)
    const umbraOuter = (D.UMBRA_GLOW_RADIUS + 26 + totalityFlare * 54) * breath;
    const uGrad = ctx.createRadialGradient(cx, cy, D.CORE_RADIUS - 4, cx, cy, umbraOuter);
    if (isLose) {
      uGrad.addColorStop(0, "rgba(255, 165, 178, 0.72)");
      uGrad.addColorStop(0.25, "rgba(240, 92, 111, 0.42)");
      uGrad.addColorStop(1, "rgba(5, 8, 17, 0)");
    } else {
      uGrad.addColorStop(0, `rgba(255, 252, 240, ${0.88 * intensity})`);
      uGrad.addColorStop(0.18, `rgba(242, 193, 78, ${0.52 * intensity})`);
      uGrad.addColorStop(0.55, `rgba(242, 193, 78, ${0.16 * intensity})`);
      uGrad.addColorStop(1, "rgba(5, 8, 17, 0)");
    }
    ctx.fillStyle = uGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, umbraOuter, 0, TAU);
    ctx.fill();

    // Delicate golden diamond-ring shimmer rotating gently along the umbra edge
    const rimAngle = -Math.PI * 0.28 + Math.sin(elapsedTime * 0.45) * 0.16;
    const rx = cx + Math.cos(rimAngle) * D.CORE_RADIUS;
    const ry = cy + Math.sin(rimAngle) * D.CORE_RADIUS;
    const sparkR = (26 + totalityFlare * 72) * breath;
    const flare = ctx.createRadialGradient(rx, ry, 1, rx, ry, sparkR);
    flare.addColorStop(0, "rgba(255, 255, 255, 0.96)");
    flare.addColorStop(0.32, "rgba(242, 193, 78, 0.46)");
    flare.addColorStop(1, "rgba(242, 193, 78, 0)");
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.arc(rx, ry, sparkR, 0, TAU);
    ctx.fill();
  }

  /* ------------------------------------------------------------------
   * Central Eclipse Tachometer Dial (60FPS, no heavy shadowBlur)
   * ------------------------------------------------------------------ */
  function drawTachometer(isPlayMode) {
    const cx = D.CENTER_X;
    const cy = D.CENTER_Y;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 5.2);

    drawEclipseGlowRings(cx, cy, isPlayMode ? 1.0 : 0.78);

    // Outer Observatory Instrument Bezel
    const bezelGrad = ctx.createLinearGradient(cx - D.OUTER_RADIUS, cy - D.OUTER_RADIUS, cx + D.OUTER_RADIUS, cy + D.OUTER_RADIUS);
    bezelGrad.addColorStop(0, "rgba(248, 250, 252, 0.34)");
    bezelGrad.addColorStop(0.5, "rgba(242, 193, 78, 0.42)");
    bezelGrad.addColorStop(1, "rgba(248, 250, 252, 0.24)");

    ctx.fillStyle = "rgba(7, 11, 22, 0.78)";
    ctx.beginPath();
    ctx.arc(cx, cy, D.OUTER_RADIUS, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = bezelGrad;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Subtle secondary inner bezel ring
    ctx.strokeStyle = "rgba(248, 250, 252, 0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, D.OUTER_RADIUS - 8, 0, TAU);
    ctx.stroke();

    // Diagonal brass compass markers + numbered 1-4 cool/align nodes (clear of top Tide banner)
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < 4; i++) {
      const a = -Math.PI * 0.75 + i * (Math.PI / 2);
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const flash = isPlayMode ? run.keyFlash[i] : 0;
      ctx.strokeStyle = flash > 0 ? C.white : "rgba(242, 193, 78, 0.5)";
      ctx.lineWidth = flash > 0 ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + cos * (D.OUTER_RADIUS + 4), cy + sin * (D.OUTER_RADIUS + 4));
      ctx.lineTo(cx + cos * (D.OUTER_RADIUS + 18), cy + sin * (D.OUTER_RADIUS + 18));
      ctx.stroke();

      if (isPlayMode) {
        const nx = cx + cos * (D.OUTER_RADIUS + 34);
        const ny = cy + sin * (D.OUTER_RADIUS + 34);
        ctx.fillStyle = flash > 0 ? C.gold : "rgba(10, 15, 29, 0.85)";
        ctx.beginPath();
        ctx.arc(nx, ny, 13, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = flash > 0 ? C.white : "rgba(242, 193, 78, 0.55)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = flash > 0 ? "#110d05" : C.goldBright;
        ctx.font = `700 12px ${CFG.FONTS.mono}`;
        ctx.fillText(String(i + 1), nx, ny + 0.5);
      }
    }

    // Main Track Recess
    ctx.strokeStyle = "rgba(248, 250, 252, 0.08)";
    ctx.lineWidth = D.RING_WIDTH;
    ctx.beginPath();
    ctx.arc(cx, cy, D.RING_RADIUS, 0, TAU);
    ctx.stroke();

    // Sweeping Penumbra Shadow Sweep Bonus Arc (hidden on levels with shadowsEnabled: false)
    if (isPlayMode && run.level.shadowsEnabled !== false) {
      const ps = run.penumbraAngle - run.penumbraArc * 0.5;
      const pe = run.penumbraAngle + run.penumbraArc * 0.5;
      ctx.strokeStyle = `rgba(190, 205, 238, ${0.14 + pulse * 0.07})`;
      ctx.lineWidth = D.RING_WIDTH + 18;
      ctx.beginPath();
      ctx.arc(cx, cy, D.RING_RADIUS, ps, pe);
      ctx.stroke();

      ctx.strokeStyle = "rgba(242, 193, 78, 0.52)";
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, D.RING_RADIUS + D.RING_WIDTH * 0.5 + 7, ps, pe);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Outer Timer Arc (gold -> amber -> crimson)
    if (isPlayMode) {
      const timerRatio = clamp(run.timeLeft / run.timeLimit, 0, 1);
      const timerColor = timerRatio < 0.25 ? C.crimson : timerRatio < 0.5 ? C.amber : C.white;
      ctx.strokeStyle = "rgba(248, 250, 252, 0.09)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, D.TIMER_RADIUS, 0, TAU);
      ctx.stroke();

      ctx.strokeStyle = timerColor;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, cy, D.TIMER_RADIUS, -Math.PI / 2, -Math.PI / 2 + TAU * timerRatio);
      ctx.stroke();
      ctx.lineCap = "butt";
    }

    // Redline Hazard Arcs
    if (isPlayMode && run.redlines.length > 0) {
      for (const rl of run.redlines) {
        const start = rl.angle - rl.arc / 2;
        const end = rl.angle + rl.arc / 2;
        ctx.strokeStyle = `rgba(240, 92, 111, ${0.38 + pulse * 0.2})`;
        ctx.lineWidth = D.RING_WIDTH - 2;
        ctx.beginPath();
        ctx.arc(cx, cy, D.RING_RADIUS, start, end);
        ctx.stroke();

        ctx.strokeStyle = C.crimson;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, D.RING_RADIUS + D.RING_WIDTH * 0.5, start, end);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, D.RING_RADIUS - D.RING_WIDTH * 0.5, start, end);
        ctx.stroke();
      }
    }

    // Target Eclipse Gate (Crisp White GOOD Zone + Luminous Gold PERFECT Core)
    const gateAngle = isPlayMode ? run.gateAngle : idle.gateAngle;
    const gateArc = isPlayMode ? run.gateArc : idle.gateArc;
    const perfectRatio = isPlayMode ? run.level.perfectRatio : 0.34;
    const gStart = gateAngle - gateArc / 2;
    const gEnd = gateAngle + gateArc / 2;
    const pHalf = (gateArc * perfectRatio) / 2;
    const pStart = gateAngle - pHalf;
    const pEnd = gateAngle + pHalf;

    // Soft layered glow halo (faster than shadowBlur at 60FPS)
    ctx.strokeStyle = `rgba(248, 250, 252, ${0.18 + pulse * 0.08})`;
    ctx.lineWidth = D.RING_WIDTH + 16;
    ctx.beginPath();
    ctx.arc(cx, cy, D.RING_RADIUS, gStart, gEnd);
    ctx.stroke();

    // Solid white GOOD zone
    ctx.strokeStyle = "rgba(248, 250, 252, 0.84)";
    ctx.lineWidth = D.RING_WIDTH - 4;
    ctx.beginPath();
    ctx.arc(cx, cy, D.RING_RADIUS, gStart, gEnd);
    ctx.stroke();

    // Soft gold outer glow on PERFECT core
    ctx.strokeStyle = `rgba(242, 193, 78, ${0.32 + pulse * 0.16})`;
    ctx.lineWidth = D.RING_WIDTH + 14;
    ctx.beginPath();
    ctx.arc(cx, cy, D.RING_RADIUS, pStart, pEnd);
    ctx.stroke();

    // Solid bright GOLD PERFECT core
    ctx.strokeStyle = C.gold;
    ctx.lineWidth = D.RING_WIDTH + 2;
    ctx.beginPath();
    ctx.arc(cx, cy, D.RING_RADIUS, pStart, pEnd);
    ctx.stroke();

    ctx.strokeStyle = C.goldBright;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, D.RING_RADIUS, pStart, pEnd);
    ctx.stroke();

    // Spawn ripple when gate relocates
    if (isPlayMode && run.gateSpawnFlash > 0) {
      ctx.strokeStyle = `rgba(255, 235, 176, ${run.gateSpawnFlash * 0.82})`;
      ctx.lineWidth = 2 + run.gateSpawnFlash * 5;
      ctx.beginPath();
      ctx.arc(cx, cy, D.RING_RADIUS + (1 - run.gateSpawnFlash) * 20, gStart - 0.08, gEnd + 0.08);
      ctx.stroke();
    }

    // Graduated Instrument Tick Marks
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 12px ${CFG.FONTS.mono}`;
    for (let i = 0; i < D.MINOR_TICKS; i++) {
      const a = -Math.PI / 2 + (i / D.MINOR_TICKS) * TAU;
      const isMajor = i % (D.MINOR_TICKS / D.MAJOR_TICKS) === 0;
      const rIn = D.RING_RADIUS - (isMajor ? 22 : 14);
      const rOut = D.RING_RADIUS + (isMajor ? 16 : 12);
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      ctx.strokeStyle = isMajor ? "rgba(248, 250, 252, 0.84)" : "rgba(242, 193, 78, 0.30)";
      ctx.lineWidth = isMajor ? 2.2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + cos * rIn, cy + sin * rIn);
      ctx.lineTo(cx + cos * rOut, cy + sin * rOut);
      ctx.stroke();

      if (isMajor) {
        const label = i / (D.MINOR_TICKS / D.MAJOR_TICKS);
        const dialShadow = isPlayMode ? getShadowCoverage(cx) : 0;
        ctx.globalAlpha = clamp(1 - dialShadow * 0.48, 0.45, 1);
        ctx.fillStyle = "rgba(248, 250, 252, 0.72)";
        ctx.fillText(String(label), cx + cos * (D.RING_RADIUS - 34), cy + sin * (D.RING_RADIUS - 34));
        ctx.globalAlpha = 1;
      }
    }

    // Inner Sync Progress Ring (Gold progress around the umbra)
    const syncRatio = isPlayMode ? run.locks / run.level.targetLocks : 0.65;
    ctx.strokeStyle = "rgba(248, 250, 252, 0.10)";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, D.SYNC_RADIUS, 0, TAU);
    ctx.stroke();

    if (syncRatio > 0) {
      ctx.strokeStyle = syncRatio >= 1 ? C.goldBright : C.gold;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, cy, D.SYNC_RADIUS, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(syncRatio, 0, 1));
      ctx.stroke();
      ctx.lineCap = "butt";
    }

    // Dark Lunar Umbra Core
    const coreGrad = ctx.createRadialGradient(cx - 24, cy - 28, 12, cx, cy, D.CORE_RADIUS);
    coreGrad.addColorStop(0, "#10172b");
    coreGrad.addColorStop(0.62, "#060912");
    coreGrad.addColorStop(1, "#03050a");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, D.CORE_RADIUS, 0, TAU);
    ctx.fill();

    // Crisp illuminated umbra rim
    ctx.strokeStyle = state === STATES.LOSE ? "rgba(240, 92, 111, 0.65)" : "rgba(255, 235, 176, 0.72)";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Sweeping Needle Trail
    const trail = isPlayMode ? run.trail : idle.trail;
    const needleAngle = isPlayMode ? run.needleAngle : idle.angle;
    for (let i = 0; i < trail.length; i++) {
      const ang = trail[i];
      const t = (i + 1) / trail.length;
      ctx.strokeStyle = isPlayMode
        ? `rgba(242, 193, 78, ${t * 0.24})`
        : `rgba(248, 250, 252, ${t * 0.14})`;
      ctx.lineWidth = 2 + t * 12;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      ctx.beginPath();
      ctx.moveTo(cx + cos * (D.RING_RADIUS - 18), cy + sin * (D.RING_RADIUS - 18));
      ctx.lineTo(cx + cos * (D.RING_RADIUS + 14), cy + sin * (D.RING_RADIUS + 14));
      ctx.stroke();
    }

    // Primary Observatory Tachometer Needle
    const inGate = isPlayMode && Math.abs(angleDiff(needleAngle, gateAngle)) <= gateArc / 2;
    const inPerfect = isPlayMode && Math.abs(angleDiff(needleAngle, gateAngle)) <= pHalf;
    const bladeColor = inPerfect ? C.goldBright : inGate ? C.white : C.needle;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleAngle);

    // Outer soft aura under blade tip when inside gate
    if (inGate) {
      ctx.fillStyle = inPerfect ? "rgba(242, 193, 78, 0.34)" : "rgba(248, 250, 252, 0.26)";
      ctx.beginPath();
      ctx.arc(D.RING_RADIUS, 0, 18, 0, TAU);
      ctx.fill();
    }

    ctx.fillStyle = bladeColor;
    ctx.beginPath();
    ctx.moveTo(D.RING_RADIUS + 20, 0);
    ctx.lineTo(D.RING_RADIUS - 3, -9);
    ctx.lineTo(D.CORE_RADIUS + 6, -3.2);
    ctx.lineTo(D.CORE_RADIUS + 6, 3.2);
    ctx.lineTo(D.RING_RADIUS - 3, 9);
    ctx.closePath();
    ctx.fill();

    // Inner bright gold ridge
    ctx.fillStyle = inPerfect ? C.white : C.gold;
    ctx.beginPath();
    ctx.moveTo(D.RING_RADIUS + 14, 0);
    ctx.lineTo(D.CORE_RADIUS + 10, -1.5);
    ctx.lineTo(D.CORE_RADIUS + 10, 1.5);
    ctx.closePath();
    ctx.fill();

    if (isPlayMode) {
      ctx.fillStyle = inPerfect ? C.white : C.goldBright;
      ctx.beginPath();
      ctx.arc(D.RING_RADIUS, 0, inPerfect ? 6.5 : 4.5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // Central Umbra Readout during PLAY (bold, high contrast, scaled cleanly inside CORE_RADIUS)
    if (isPlayMode) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      ctx.fillStyle = C.gold;
      ctx.font = `700 11px ${CFG.FONTS.display}`;
      ctx.fillText("ECLIPSE SYNC", cx, cy - 45);

      ctx.fillStyle = C.white;
      ctx.font = `700 50px ${CFG.FONTS.display}`;
      ctx.fillText(`${run.locks}`, cx - 20, cy - 4);
      ctx.fillStyle = C.gold;
      ctx.font = `700 24px ${CFG.FONTS.mono}`;
      ctx.fillText(`/${run.level.targetLocks}`, cx + 26, cy + 4);

      ctx.fillStyle = C.textSoft;
      ctx.font = `700 14px ${CFG.FONTS.mono}`;
      ctx.fillText(`${Math.round(run.rpmDisplay).toLocaleString()} RPM`, cx, cy + 34);

      const dirLabel = run.direction > 0 ? "CW ↻" : "↺ CCW";
      ctx.fillStyle = C.textMuted;
      ctx.font = `700 11px ${CFG.FONTS.mono}`;
      ctx.fillText(dirLabel, cx, cy + 53);

      ctx.fillStyle = inPerfect ? C.goldBright : inGate ? C.white : "rgba(248, 250, 252, 0.56)";
      ctx.font = `700 12px ${CFG.FONTS.display}`;
      ctx.fillText(inPerfect ? "● PERFECT" : inGate ? "● CLICK NOW" : "CLICK ON GATE", cx, cy + 73);
    }
  }

  /* ------------------------------------------------------------------
   * Rounded Observatory Glass Panels & Play HUD
   * ------------------------------------------------------------------ */
  function drawGlassPanel(x, y, w, h, borderColor = C.panelBorder, radius = 16) {
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.fillStyle = C.panel;
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Subtle crisp inner highlight line across top edge
    roundRectPath(ctx, x + 2, y + 2, w - 4, h - 4, Math.max(4, radius - 2));
    ctx.strokeStyle = C.panelInner;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawPill(x, y, text, textColor, bgColor, borderColor) {
    ctx.font = `700 11px ${CFG.FONTS.display}`;
    const tw = ctx.measureText(text).width;
    const pw = tw + 22;
    const ph = 24;
    roundRectPath(ctx, x, y, pw, ph, 12);
    ctx.fillStyle = bgColor;
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = textColor;
    ctx.fillText(text, x + 11, y + ph / 2 + 0.5);
    return pw;
  }

  /* ------------------------------------------------------------------
   * Top HUD Bar (Clean strip away from both dials)
   * Shows: Level | Score / Target + Progress Bar | Heat / Stability Bar |
   * Top-right icon buttons: Mute, How to Play (?), Restart (R)
   * ------------------------------------------------------------------ */
  function drawIconButton(id, x, y, size, iconType, isAlert, onClick) {
    buttons.push({ id, x, y, w: size, h: size, onClick });
    const hovered = pointer.hoveredId === id;
    const cx = x + size / 2;
    const cy = y + size / 2;

    roundRectPath(ctx, x, y, size, size, 12);
    ctx.fillStyle = hovered
      ? "rgba(242, 193, 78, 0.22)"
      : isAlert
      ? "rgba(240, 92, 111, 0.16)"
      : "rgba(18, 26, 46, 0.88)";
    ctx.fill();
    ctx.strokeStyle = hovered
      ? C.goldBright
      : isAlert
      ? "rgba(240, 92, 111, 0.62)"
      : "rgba(248, 250, 252, 0.28)";
    ctx.lineWidth = hovered ? 2 : 1.3;
    ctx.stroke();

    ctx.save();
    ctx.strokeStyle = hovered ? C.goldBright : isAlert ? "#ff8899" : C.white;
    ctx.fillStyle = hovered ? C.goldBright : isAlert ? "#ff8899" : C.white;
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (iconType === "audio") {
      // Speaker body
      ctx.beginPath();
      ctx.moveTo(cx - 9, cy - 4);
      ctx.lineTo(cx - 4, cy - 4);
      ctx.lineTo(cx + 2, cy - 9);
      ctx.lineTo(cx + 2, cy + 9);
      ctx.lineTo(cx - 4, cy + 4);
      ctx.lineTo(cx - 9, cy + 4);
      ctx.closePath();
      ctx.fill();

      if (Sound.enabled) {
        ctx.beginPath();
        ctx.arc(cx + 4, cy, 4.5, -0.75, 0.75);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + 4, cy, 8.5, -0.7, 0.7);
        ctx.stroke();
      } else {
        // Muted X mark
        ctx.strokeStyle = "#ff8899";
        ctx.beginPath();
        ctx.moveTo(cx + 5, cy - 4.5);
        ctx.lineTo(cx + 11, cy + 4.5);
        ctx.moveTo(cx + 11, cy - 4.5);
        ctx.lineTo(cx + 5, cy + 4.5);
        ctx.stroke();
      }
    } else if (iconType === "help") {
      ctx.font = `700 22px ${CFG.FONTS.display}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("?", cx, cy + 1);
    } else if (iconType === "restart") {
      // Circular reload arrow
      ctx.beginPath();
      ctx.arc(cx, cy - 1, 8.5, -Math.PI * 0.25, Math.PI * 1.45);
      ctx.stroke();
      // Arrowhead
      ctx.beginPath();
      ctx.moveTo(cx + 5.5, cy - 10.5);
      ctx.lineTo(cx + 6.5, cy - 3.5);
      ctx.lineTo(cx - 0.5, cy - 5);
      ctx.closePath();
      ctx.fill();
      // Subtle "R" key hint badge bottom-right
      roundRectPath(ctx, x + size - 15, y + size - 13, 14, 12, 4);
      ctx.fillStyle = hovered ? C.goldBright : C.gold;
      ctx.fill();
      ctx.fillStyle = "#110d05";
      ctx.font = `700 9px ${CFG.FONTS.mono}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("R", x + size - 8, y + size - 6.5);
    }

    ctx.restore();
  }

  function drawTopHUDBar() {
    const barX = 20;
    const barY = 12;
    const barW = W - 40;
    const barH = 68;

    drawGlassPanel(
      barX,
      barY,
      barW,
      barH,
      flywheel.getZone() === "REDLINE" ? "rgba(240, 92, 111, 0.72)" : C.panelBorder,
      16
    );

    // 1. LEFT: Level badge + Score / Target (e.g. 60/1200) + Progress Bar
    drawPill(
      barX + 16,
      barY + 13,
      `LVL ${run.level.id}`,
      "#110d05",
      C.gold,
      C.goldBright
    );

    const scoreRatio = clamp(run.score / run.level.targetScore, 0, 1);
    const goalReached = run.score >= run.level.targetScore;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = `700 18px ${CFG.FONTS.mono}`;
    ctx.fillStyle = goalReached ? C.emerald : C.white;
    ctx.fillText(`${run.score}/${run.level.targetScore}`, barX + 94, barY + 25);

    ctx.textAlign = "right";
    ctx.font = `700 11px ${CFG.FONTS.display}`;
    ctx.fillStyle = goalReached ? C.emerald : C.goldBright;
    ctx.fillText(
      goalReached ? "TARGET REACHED ★" : `${Math.round(scoreRatio * 100)}% TO TARGET`,
      barX + 430,
      barY + 25
    );

    // Target Score Progress Bar
    const spX = barX + 16;
    const spY = barY + 46;
    const spW = 414;
    const spH = 11;
    roundRectPath(ctx, spX, spY, spW, spH, 5.5);
    ctx.fillStyle = "rgba(248, 250, 252, 0.14)";
    ctx.fill();
    if (scoreRatio > 0.005) {
      const fillW = Math.max(11, spW * scoreRatio);
      roundRectPath(ctx, spX, spY, fillW, spH, 5.5);
      const sg = ctx.createLinearGradient(spX, spY, spX + spW, spY);
      sg.addColorStop(0, goalReached ? C.emerald : C.gold);
      sg.addColorStop(1, goalReached ? "#7ef5cd" : C.goldBright);
      ctx.fillStyle = sg;
      ctx.fill();
    }

    // Subtle divider
    ctx.fillStyle = "rgba(248, 250, 252, 0.14)";
    ctx.fillRect(barX + 452, barY + 14, 1.5, barH - 28);

    // 2. CENTER: Heat / Stability Bar (peak of all active flywheels, Redline Danger at 85+)
    const heatX = barX + 476;
    const heatW = 436;
    const peakDisplayRpm = Math.max(...getActiveFlywheels().map((d) => d.displayRpm));
    const rpmRatio = clamp(peakDisplayRpm / flywheel.maxRpm, 0, 1);
    const zone = peakDisplayRpm >= flywheel.redlineRpm
      ? "REDLINE"
      : peakDisplayRpm >= flywheel.warningRpm
      ? "WARNING"
      : "SAFE";
    const isRedline = zone === "REDLINE";
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 10);

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = `700 12px ${CFG.FONTS.display}`;
    ctx.fillStyle = isRedline ? "#ff8899" : C.textSoft;
    ctx.fillText("HEAT / STABILITY", heatX, barY + 25);

    ctx.textAlign = "right";
    ctx.font = `700 13px ${CFG.FONTS.mono}`;
    ctx.fillStyle = isRedline ? "#ff8899" : zone === "WARNING" ? C.goldBright : C.emerald;
    ctx.fillText(
      isRedline
        ? `REDLINE DANGER! ${Math.round(peakDisplayRpm)}%`
        : `${zone} • ${Math.round(peakDisplayRpm)}%`,
      heatX + heatW,
      barY + 25
    );

    const hbY = barY + 46;
    const hbH = 11;
    // Zone background track (subtle SAFE | WARNING | REDLINE hints)
    const warnX = heatX + heatW * (flywheel.warningRpm / flywheel.maxRpm);
    const redX = heatX + heatW * (flywheel.redlineRpm / flywheel.maxRpm);

    roundRectPath(ctx, heatX, hbY, heatW, hbH, 5.5);
    ctx.fillStyle = "rgba(248, 250, 252, 0.12)";
    ctx.fill();

    // Subtle crimson danger band at 85–100%
    roundRectPath(ctx, redX, hbY, heatX + heatW - redX, hbH, 4);
    ctx.fillStyle = isRedline
      ? `rgba(240, 92, 111, ${0.38 + pulse * 0.28})`
      : "rgba(240, 92, 111, 0.22)";
    ctx.fill();

    // Active Heat Fill
    if (rpmRatio > 0.005) {
      const hFillW = Math.max(11, heatW * rpmRatio);
      roundRectPath(ctx, heatX, hbY, hFillW, hbH, 5.5);
      ctx.fillStyle = isRedline
        ? pulse > 0.5 ? "#ff7285" : C.crimson
        : zone === "WARNING"
        ? C.gold
        : C.emerald;
      ctx.fill();
    }

    // Crisp zone divider ticks (60% warning, 85% redline threshold)
    ctx.fillStyle = "rgba(248, 250, 252, 0.5)";
    ctx.fillRect(warnX, hbY - 2, 1.5, hbH + 4);
    ctx.fillStyle = C.crimson;
    ctx.fillRect(redX, hbY - 3, 2, hbH + 6);

    // Subtle divider before right icon group
    ctx.fillStyle = "rgba(248, 250, 252, 0.14)";
    ctx.fillRect(W - 196, barY + 14, 1.5, barH - 28);

    // 3. TOP-RIGHT: Mute, How to Play (?), Restart (R) icon buttons
    drawIconButton("hud_audio", W - 178, barY + 12, 44, "audio", !Sound.enabled, () => {
      Sound.enabled = !Sound.enabled;
      if (Sound.enabled) Sound.uiClick();
    });

    drawIconButton("hud_help", W - 124, barY + 12, 44, "help", false, () => {
      Sound.uiClick();
      returnState = STATES.PLAY;
      setState(STATES.HOW_TO_PLAY);
    });

    drawIconButton("hud_restart", W - 70, barY + 12, 44, "restart", false, () => {
      restartCurrentLevel();
    });
  }

  /* ------------------------------------------------------------------
   * Glowing Energy Lines Connecting Paired Flywheels (A ↔ B)
   * Shifts from calm emerald/gold → bright amber → urgent red with stress
   * ------------------------------------------------------------------ */
  function drawEnergyLinks() {
    const s = energyLink.stress; // 0..1
    const calm = energyLink.calmPulse;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * (4 + s * 10));

    // Smooth RGB blend: calm emerald/gold -> bright amber -> urgent red
    let r, g, b;
    if (calm > 0.25 && s < 0.72) {
      // Emerald relief tint when calming shares help to partner
      r = Math.round(lerp(242, 58, calm));
      g = Math.round(lerp(193, 214, calm));
      b = Math.round(lerp(78, 163, calm));
    } else if (s < 0.5) {
      const t = s * 2;
      r = Math.round(lerp(58, 245, t));
      g = Math.round(lerp(214, 158, t));
      b = Math.round(lerp(163, 11, t));
    } else {
      const t = (s - 0.5) * 2;
      r = Math.round(lerp(245, 255, t));
      g = Math.round(lerp(158, 62, t));
      b = Math.round(lerp(11, 86, t));
    }

    const coreColor = `rgb(${r}, ${g}, ${b})`;
    const glowColor = `rgba(${r}, ${g}, ${b}, ${0.18 + s * 0.24 + pulse * 0.08})`;
    const midGlow = `rgba(${r}, ${g}, ${b}, ${0.34 + s * 0.34 + pulse * 0.1})`;

    const { ax, ay, bx, by, conduits } = getLinkGeometry();

    ctx.save();
    ctx.lineCap = "round";

    for (let idx = 0; idx < conduits.length; idx++) {
      const c = conduits[idx];

      // Outer diffused glow pass (60FPS alternative to shadowBlur)
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 14 + s * 8;
      ctx.beginPath();
      ctx.moveTo(ax, c.sy);
      ctx.bezierCurveTo(c.c1x, c.c1y, c.c2x, c.c2y, bx, c.ey);
      ctx.stroke();

      // Mid plasma halo pass
      ctx.strokeStyle = midGlow;
      ctx.lineWidth = 6 + s * 4;
      ctx.beginPath();
      ctx.moveTo(ax, c.sy);
      ctx.bezierCurveTo(c.c1x, c.c1y, c.c2x, c.c2y, bx, c.ey);
      ctx.stroke();

      // Crisp inner energy filament
      ctx.strokeStyle = coreColor;
      ctx.lineWidth = 2.4 + s * 1.4;
      ctx.beginPath();
      ctx.moveTo(ax, c.sy);
      ctx.bezierCurveTo(c.c1x, c.c1y, c.c2x, c.c2y, bx, c.ey);
      ctx.stroke();

      // Animated traveling energy nodes showing heat push or calm relief direction
      const activeDir = calm > 0.25 ? energyLink.calmDir : energyLink.flowDir;
      const speed = 0.55 + s * 0.95 + calm * 0.8;
      const nodeCount = 3;
      for (let k = 0; k < nodeCount; k++) {
        let t = (elapsedTime * speed + k / nodeCount + idx * 0.17) % 1;
        if (activeDir < 0) t = 1 - t;
        else if (activeDir === 0 && idx === 1) t = 1 - t;

        const pt = sampleConduit(ax, bx, c, t);
        const nx = pt.x;
        const ny = pt.y;

        ctx.fillStyle = glowColor;
        ctx.beginPath();
        ctx.arc(nx, ny, 8 + s * 4, 0, TAU);
        ctx.fill();

        ctx.fillStyle = calm > 0.25 ? "#b8ffea" : "#fff8e8";
        ctx.beginPath();
        ctx.arc(nx, ny, 3.2 + s * 1.2, 0, TAU);
        ctx.fill();
      }
    }

    // Small glowing bridge connector pins on left & right flywheel rims
    for (const [px, py] of [[ax, ay - 26], [ax, ay + 26], [bx, by - 26], [bx, by + 26]]) {
      ctx.fillStyle = midGlow;
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, TAU);
      ctx.fill();
      ctx.fillStyle = coreColor;
      ctx.beginPath();
      ctx.arc(px, py, 3.5, 0, TAU);
      ctx.fill();
    }

    // Tiny crackle spark dots when link nears redline
    if (linkSparks.length > 0) {
      for (let i = 0; i < linkSparks.length; i++) {
        const sp = linkSparks[i];
        const a = clamp(sp.life / sp.maxLife, 0, 1);
        ctx.globalAlpha = a * 0.95;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r * (0.5 + 0.5 * a), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  function drawCenteredPairPlayHUD() {
    const isSplit = isSplitLaneMode();
    const nextLvl = run.level.id + 1;

    // Optional subtle vertical lane guide rails for Level 2 split lanes
    if (isSplit) {
      ctx.save();
      ctx.strokeStyle = "rgba(242, 193, 78, 0.16)";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 12]);
      ctx.beginPath();
      ctx.moveTo(466, 174);
      ctx.lineTo(466, 610);
      ctx.moveTo(W - 466, 174);
      ctx.lineTo(W - 466, 610);
      ctx.stroke();
      ctx.setLineDash([]);

      // Lane header pill labels
      drawPill(178, 162, "LEFT LANE  •  KEY 1", C.goldBright, "rgba(10, 15, 29, 0.86)", "rgba(242, 193, 78, 0.44)");
      drawPill(W - 328, 162, "RIGHT LANE  •  KEY 3", C.goldBright, "rgba(10, 15, 29, 0.86)", "rgba(242, 193, 78, 0.44)");

      // Center penumbra shadow status readout between split lanes
      const centerCov = getShadowCoverage(W / 2);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = centerCov > 0.25 ? C.goldBright : C.textMuted;
      ctx.font = `700 12px ${CFG.FONTS.mono}`;
      ctx.fillText(
        centerCov > 0.25 ? "PENUMBRA SHADOW • 2x BONUS" : "SHADOW SWEEP ACTIVE",
        W / 2,
        248
      );
      ctx.restore();
    } else {
      // Soft golden backdrop behind Level 1 centered paired dials
      const bgGlow = ctx.createRadialGradient(W / 2, 398, 40, W / 2, 398, 380);
      bgGlow.addColorStop(0, "rgba(242, 193, 78, 0.14)");
      bgGlow.addColorStop(0.6, "rgba(248, 250, 252, 0.04)");
      bgGlow.addColorStop(1, "rgba(5, 8, 17, 0)");
      ctx.fillStyle = bgGlow;
      ctx.beginPath();
      ctx.arc(W / 2, 398, 380, 0, TAU);
      ctx.fill();
    }

    // Left Coupled Dial Panel
    const pa = flywheel.panelBounds;
    drawGlassPanel(
      pa.x,
      pa.y,
      pa.w,
      pa.h,
      flywheel.getZone() === "REDLINE" ? "rgba(240, 92, 111, 0.72)" : C.panelBorder,
      22
    );
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = flywheel.getZone() === "REDLINE" ? "#ff8899" : C.gold;
    ctx.font = `700 13px ${CFG.FONTS.display}`;
    ctx.fillText(isSplit ? "LEFT DIAL  •  KEY 1" : "DIAL A  •  KEY 1", pa.x + 22, pa.y + 18);
    ctx.textAlign = "right";
    ctx.fillStyle = C.crimson;
    ctx.font = `700 12px ${CFG.FONTS.mono}`;
    ctx.fillText("RL 85", pa.x + pa.w - 22, pa.y + 19);
    ctx.textAlign = "left";
    flywheel.draw(ctx, elapsedTime, getShadowCoverage(flywheel.x));

    // Right Coupled Dial Panel
    const pb = partnerFlywheel.panelBounds;
    drawGlassPanel(
      pb.x,
      pb.y,
      pb.w,
      pb.h,
      partnerFlywheel.getZone() === "REDLINE" ? "rgba(240, 92, 111, 0.72)" : C.panelBorder,
      22
    );
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = partnerFlywheel.getZone() === "REDLINE" ? "#ff8899" : C.gold;
    ctx.font = `700 13px ${CFG.FONTS.display}`;
    ctx.fillText(isSplit ? "RIGHT DIAL  •  KEY 3" : "DIAL B  •  KEY 2", pb.x + 22, pb.y + 18);
    ctx.textAlign = "right";
    ctx.fillStyle = C.crimson;
    ctx.font = `700 12px ${CFG.FONTS.mono}`;
    ctx.fillText("RL 85", pb.x + pb.w - 22, pb.y + 19);
    ctx.textAlign = "left";
    partnerFlywheel.draw(ctx, elapsedTime, getShadowCoverage(partnerFlywheel.x));

    // Draw the glowing energy link cleanly between both dials
    drawEnergyLinks();

    // Short glowing hint pill below the coupled dials
    const hintText = run.level.hint || (isSplit ? "Click or press 1 & 3 to cool!" : "Click or press 1-2 to cool!");
    const hw = 440;
    const hh = 50;
    const hx = (W - hw) / 2;
    const hy = 600;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 3.8);

    roundRectPath(ctx, hx, hy, hw, hh, 25);
    ctx.fillStyle = "rgba(10, 15, 29, 0.92)";
    ctx.fill();
    ctx.strokeStyle = `rgba(242, 193, 78, ${0.52 + pulse * 0.36})`;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = C.goldBright;
    ctx.font = `700 20px ${CFG.FONTS.display}`;
    ctx.fillText(hintText, W / 2, hy + hh / 2 + 1);

    // Subtle sub-caption reminding about target score & unlocking next level
    ctx.fillStyle = C.textSoft;
    ctx.font = `700 13px ${CFG.FONTS.mono}`;
    ctx.fillText(
      `KEEP BOTH DIALS SAFE (+10 PTS)  •  HIT ${run.level.targetScore} TO UNLOCK LEVEL ${nextLvl}`,
      W / 2,
      674
    );

    // Compact bottom-right navigation buttons
    drawButton({
      id: "hud_levels",
      x: W - 266,
      y: 650,
      w: 112,
      h: 40,
      label: "LEVELS",
      variant: "secondary",
      fontSize: 13,
      radius: 12,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.LEVELS);
      }
    });
    drawButton({
      id: "hud_menu",
      x: W - 144,
      y: 650,
      w: 112,
      h: 40,
      label: "MENU",
      variant: "ghost",
      fontSize: 13,
      radius: 12,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.MENU);
      }
    });
  }

  function drawTriangleLinks() {
    const s = energyLink.stress;
    const calm = energyLink.calmPulse;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * (4 + s * 10));

    let r, g, b;
    if (calm > 0.25 && s < 0.72) {
      r = Math.round(lerp(242, 58, calm));
      g = Math.round(lerp(193, 214, calm));
      b = Math.round(lerp(78, 163, calm));
    } else if (s < 0.5) {
      const t = s * 2;
      r = Math.round(lerp(58, 245, t));
      g = Math.round(lerp(214, 158, t));
      b = Math.round(lerp(163, 11, t));
    } else {
      const t = (s - 0.5) * 2;
      r = Math.round(lerp(245, 255, t));
      g = Math.round(lerp(158, 62, t));
      b = Math.round(lerp(11, 86, t));
    }

    const coreColor = `rgb(${r}, ${g}, ${b})`;
    const glowColor = `rgba(${r}, ${g}, ${b}, ${0.18 + s * 0.24 + pulse * 0.08})`;
    const midGlow = `rgba(${r}, ${g}, ${b}, ${0.34 + s * 0.34 + pulse * 0.1})`;

    const pts = [
      [flywheel.x, flywheel.y],
      [partnerFlywheel.x, partnerFlywheel.y],
      [thirdFlywheel.x, thirdFlywheel.y]
    ];
    const edges = [[0, 1], [1, 2], [2, 0]];

    ctx.save();
    ctx.lineCap = "round";
    for (let e = 0; e < edges.length; e++) {
      const [i, j] = edges[e];
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[j];

      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 14 + s * 8;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = midGlow;
      ctx.lineWidth = 6 + s * 4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = coreColor;
      ctx.lineWidth = 2.4 + s * 1.4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Traveling energy pulses along each edge of the triangle
      for (let k = 0; k < 2; k++) {
        const t = (elapsedTime * (0.55 + s * 0.85) + k * 0.5 + e * 0.2) % 1;
        const nx = lerp(x1, x2, t);
        const ny = lerp(y1, y2, t);
        ctx.fillStyle = calm > 0.25 ? "#b8ffea" : "#fff8e8";
        ctx.beginPath();
        ctx.arc(nx, ny, 3.2 + s * 1.2, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawTrianglePlayHUD() {
    // Draw glowing triangle energy conduits behind the 3 dial panels
    drawTriangleLinks();

    const cards = [
      { fw: flywheel, idx: 0, title: "DIAL 1  •  KEY 1" },
      { fw: partnerFlywheel, idx: 1, title: "DIAL 2  •  KEY 2" },
      { fw: thirdFlywheel, idx: 2, title: "DIAL 3  •  KEY 3" }
    ];

    for (const c of cards) {
      const p = c.fw.panelBounds;
      const shadowed = getDialShadowCoverage(c.idx) > 0.25;
      drawGlassPanel(
        p.x,
        p.y,
        p.w,
        p.h,
        c.fw.getZone() === "REDLINE"
          ? "rgba(240, 92, 111, 0.72)"
          : shadowed
          ? C.goldBright
          : C.panelBorder,
        20
      );
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = c.fw.getZone() === "REDLINE" ? "#ff8899" : C.gold;
      ctx.font = `700 12px ${CFG.FONTS.display}`;
      ctx.fillText(c.title, p.x + 18, p.y + 14);
      ctx.textAlign = "right";
      ctx.fillStyle = C.crimson;
      ctx.font = `700 11px ${CFG.FONTS.mono}`;
      ctx.fillText("RL 85", p.x + p.w - 18, p.y + 15);
      ctx.textAlign = "left";
      c.fw.draw(ctx, elapsedTime, getDialShadowCoverage(c.idx));
    }

    // Hint pill below the triangle
    const hw = 480;
    const hh = 48;
    const hx = (W - hw) / 2;
    const hy = 602;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 3.8);
    roundRectPath(ctx, hx, hy, hw, hh, 24);
    ctx.fillStyle = "rgba(10, 15, 29, 0.92)";
    ctx.fill();
    ctx.strokeStyle = `rgba(242, 193, 78, ${0.52 + pulse * 0.36})`;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = C.goldBright;
    ctx.font = `700 19px ${CFG.FONTS.display}`;
    ctx.fillText(run.level.hint || "Click or press 1, 2 & 3 to align!", W / 2, hy + hh / 2 + 1);

    ctx.fillStyle = C.textSoft;
    ctx.font = `700 13px ${CFG.FONTS.mono}`;
    ctx.fillText(
      `ALL 3 SAFE (+10 PTS)  •  HIT ${run.level.targetScore} TO UNLOCK LEVEL 4`,
      W / 2,
      674
    );

    drawButton({
      id: "hud_levels",
      x: W - 266,
      y: 650,
      w: 112,
      h: 40,
      label: "LEVELS",
      variant: "secondary",
      fontSize: 13,
      radius: 12,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.LEVELS);
      }
    });
    drawButton({
      id: "hud_menu",
      x: W - 144,
      y: 650,
      w: 112,
      h: 40,
      label: "MENU",
      variant: "ghost",
      fontSize: 13,
      radius: 12,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.MENU);
      }
    });
  }

  function drawQuadLinks() {
    const s = energyLink.stress;
    const calm = energyLink.calmPulse;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * (4 + s * 10));

    let r, g, b;
    if (calm > 0.25 && s < 0.72) {
      r = Math.round(lerp(242, 58, calm));
      g = Math.round(lerp(193, 214, calm));
      b = Math.round(lerp(78, 163, calm));
    } else if (s < 0.5) {
      const t = s * 2;
      r = Math.round(lerp(58, 245, t));
      g = Math.round(lerp(214, 158, t));
      b = Math.round(lerp(163, 11, t));
    } else {
      const t = (s - 0.5) * 2;
      r = Math.round(lerp(245, 255, t));
      g = Math.round(lerp(158, 62, t));
      b = Math.round(lerp(11, 86, t));
    }

    const coreColor = `rgb(${r}, ${g}, ${b})`;
    const glowColor = `rgba(${r}, ${g}, ${b}, ${0.18 + s * 0.24 + pulse * 0.08})`;
    const midGlow = `rgba(${r}, ${g}, ${b}, ${0.34 + s * 0.34 + pulse * 0.1})`;

    const pts = [
      [flywheel.x, flywheel.y],
      [partnerFlywheel.x, partnerFlywheel.y],
      [thirdFlywheel.x, thirdFlywheel.y],
      [fourthFlywheel.x, fourthFlywheel.y]
    ];
    // Upper row, lower row, left column, right column, and subtle cross-bracing diagonals
    const edges = [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]];

    ctx.save();
    ctx.lineCap = "round";
    for (let e = 0; e < edges.length; e++) {
      const [i, j] = edges[e];
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[j];
      const isDiag = e >= 4;

      ctx.strokeStyle = glowColor;
      ctx.lineWidth = (isDiag ? 8 : 13) + s * 6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = midGlow;
      ctx.lineWidth = (isDiag ? 3.5 : 5.5) + s * 3;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = coreColor;
      ctx.lineWidth = (isDiag ? 1.5 : 2.3) + s * 1.2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      if (!isDiag) {
        for (let k = 0; k < 2; k++) {
          const t = (elapsedTime * (0.6 + s * 0.9) + k * 0.5 + e * 0.25) % 1;
          ctx.fillStyle = calm > 0.25 ? "#b8ffea" : "#fff8e8";
          ctx.beginPath();
          ctx.arc(lerp(x1, x2, t), lerp(y1, y2, t), 3 + s * 1.2, 0, TAU);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  function drawQuadPlayHUD() {
    drawQuadLinks();

    // Subtle row labels on the left margin
    ctx.save();
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillStyle = C.textMuted;
    ctx.font = `700 11px ${CFG.FONTS.mono}`;
    ctx.fillText("UPPER ROW", 242, 268);
    ctx.fillText("LOWER ROW", 242, 488);
    ctx.restore();

    const cards = [
      { fw: flywheel, idx: 0, title: "DIAL 1  •  KEY 1" },
      { fw: partnerFlywheel, idx: 1, title: "DIAL 2  •  KEY 2" },
      { fw: thirdFlywheel, idx: 2, title: "DIAL 3  •  KEY 3" },
      { fw: fourthFlywheel, idx: 3, title: "DIAL 4  •  KEY 4" }
    ];

    for (const c of cards) {
      const p = c.fw.panelBounds;
      const shadowed = getDialShadowCoverage(c.idx) > 0.25;
      drawGlassPanel(
        p.x,
        p.y,
        p.w,
        p.h,
        c.fw.getZone() === "REDLINE"
          ? "rgba(240, 92, 111, 0.72)"
          : shadowed
          ? C.goldBright
          : C.panelBorder,
        20
      );
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = c.fw.getZone() === "REDLINE" ? "#ff8899" : C.gold;
      ctx.font = `700 12px ${CFG.FONTS.display}`;
      ctx.fillText(c.title, p.x + 18, p.y + 14);
      ctx.textAlign = "right";
      ctx.fillStyle = C.crimson;
      ctx.font = `700 11px ${CFG.FONTS.mono}`;
      ctx.fillText("RL 85", p.x + p.w - 18, p.y + 15);
      ctx.textAlign = "left";
      c.fw.draw(ctx, elapsedTime, getDialShadowCoverage(c.idx));
    }

    // Hint pill below the lower row
    const hw = 500;
    const hh = 46;
    const hx = (W - hw) / 2;
    const hy = 606;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 3.8);
    roundRectPath(ctx, hx, hy, hw, hh, 23);
    ctx.fillStyle = "rgba(10, 15, 29, 0.92)";
    ctx.fill();
    ctx.strokeStyle = `rgba(242, 193, 78, ${0.52 + pulse * 0.36})`;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = C.goldBright;
    ctx.font = `700 18px ${CFG.FONTS.display}`;
    ctx.fillText(run.level.hint || "Click or press 1, 2, 3 & 4 to cool!", W / 2, hy + hh / 2 + 1);

    ctx.fillStyle = C.textSoft;
    ctx.font = `700 13px ${CFG.FONTS.mono}`;
    ctx.fillText(
      `ALL 4 SAFE (+10 PTS)  •  HIT ${run.level.targetScore} TO UNLOCK LEVEL 5`,
      W / 2,
      674
    );

    drawButton({
      id: "hud_levels",
      x: W - 266,
      y: 650,
      w: 112,
      h: 40,
      label: "LEVELS",
      variant: "secondary",
      fontSize: 13,
      radius: 12,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.LEVELS);
      }
    });
    drawButton({
      id: "hud_menu",
      x: W - 144,
      y: 650,
      w: 112,
      h: 40,
      label: "MENU",
      variant: "ghost",
      fontSize: 13,
      radius: 12,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.MENU);
      }
    });
  }

  function drawFinalePlayHUD() {
    const coreX = W / 2;
    const coreY = 382;
    const coreR = 72;
    const s = energyLink.stress;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 5.2);

    // Tight glowing conduits from all 4 dials into the central core + perimeter links
    const dialList = [flywheel, partnerFlywheel, thirdFlywheel, fourthFlywheel];
    let r, g, b;
    if (s < 0.5) {
      const t = s * 2;
      r = Math.round(lerp(58, 245, t));
      g = Math.round(lerp(214, 158, t));
      b = Math.round(lerp(163, 11, t));
    } else {
      const t = (s - 0.5) * 2;
      r = Math.round(lerp(245, 255, t));
      g = Math.round(lerp(158, 62, t));
      b = Math.round(lerp(11, 86, t));
    }
    const coreColor = `rgb(${r}, ${g}, ${b})`;
    const glowColor = `rgba(${r}, ${g}, ${b}, ${0.22 + s * 0.25 + pulse * 0.08})`;

    ctx.save();
    ctx.lineCap = "round";
    // Core spokes
    for (let i = 0; i < dialList.length; i++) {
      const d = dialList[i];
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 14 + s * 8;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(coreX, coreY);
      ctx.stroke();

      ctx.strokeStyle = coreColor;
      ctx.lineWidth = 2.6 + s * 1.4;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(coreX, coreY);
      ctx.stroke();

      // Traveling energy spark along each spoke toward the core
      const t = (elapsedTime * (0.7 + s * 0.9) + i * 0.25) % 1;
      ctx.fillStyle = "#fff8e8";
      ctx.beginPath();
      ctx.arc(lerp(d.x, coreX, t), lerp(d.y, coreY, t), 3.4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // Draw the 4 coupled dial panels
    const cards = [
      { fw: flywheel, idx: 0, title: "DIAL 1  •  KEY 1" },
      { fw: partnerFlywheel, idx: 1, title: "DIAL 2  •  KEY 2" },
      { fw: thirdFlywheel, idx: 2, title: "DIAL 3  •  KEY 3" },
      { fw: fourthFlywheel, idx: 3, title: "DIAL 4  •  KEY 4" }
    ];
    for (const c of cards) {
      const p = c.fw.panelBounds;
      const shadowed = getDialShadowCoverage(c.idx) > 0.25;
      drawGlassPanel(
        p.x,
        p.y,
        p.w,
        p.h,
        c.fw.getZone() === "REDLINE"
          ? "rgba(240, 92, 111, 0.72)"
          : shadowed
          ? C.goldBright
          : C.panelBorder,
        20
      );
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = c.fw.getZone() === "REDLINE" ? "#ff8899" : C.gold;
      ctx.font = `700 12px ${CFG.FONTS.display}`;
      ctx.fillText(c.title, p.x + 18, p.y + 14);
      ctx.textAlign = "right";
      ctx.fillStyle = C.crimson;
      ctx.font = `700 11px ${CFG.FONTS.mono}`;
      ctx.fillText("RL 85", p.x + p.w - 18, p.y + 15);
      ctx.textAlign = "left";
      c.fw.draw(ctx, elapsedTime, getDialShadowCoverage(c.idx));
    }

    // Glowing Central Eclipse Core
    const corona = ctx.createRadialGradient(coreX, coreY, coreR * 0.55, coreX, coreY, coreR * 1.9);
    corona.addColorStop(0, run.goldenSparklesActive ? "rgba(255, 232, 148, 0.85)" : "rgba(242, 193, 78, 0.55)");
    corona.addColorStop(0.5, "rgba(242, 193, 78, 0.16)");
    corona.addColorStop(1, "rgba(5, 8, 17, 0)");
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(coreX, coreY, coreR * 1.9, 0, TAU);
    ctx.fill();

    // Progress ring wrapping the central core
    const prog = clamp(run.score / run.level.targetScore, 0, 1);
    ctx.strokeStyle = "rgba(248, 250, 252, 0.14)";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(coreX, coreY, coreR + 8, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = run.goldenSparklesActive ? C.goldBright : C.gold;
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(coreX, coreY, coreR + 8, -Math.PI / 2, -Math.PI / 2 + TAU * prog);
    ctx.stroke();
    ctx.lineCap = "butt";

    // Umbra sphere core
    const coreGrad = ctx.createRadialGradient(coreX - 14, coreY - 18, 8, coreX, coreY, coreR);
    coreGrad.addColorStop(0, "#141d35");
    coreGrad.addColorStop(0.68, "#060912");
    coreGrad.addColorStop(1, "#03050a");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(coreX, coreY, coreR, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = run.goldenSparklesActive ? C.white : C.goldBright;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Core readout (streak & score progress)
    const streakMult = Math.min(1 + Math.floor(Math.max(0, run.safeStreak - 1) / 2) * 0.5, 3.0);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = C.gold;
    ctx.font = `700 10px ${CFG.FONTS.display}`;
    ctx.fillText("CENTRAL CORE", coreX, coreY - 30);

    ctx.fillStyle = C.white;
    ctx.font = `700 22px ${CFG.FONTS.mono}`;
    ctx.fillText(`${Math.round(prog * 100)}%`, coreX, coreY - 4);

    ctx.fillStyle = run.safeStreak > 0 ? C.emerald : C.textMuted;
    ctx.font = `700 11px ${CFG.FONTS.mono}`;
    ctx.fillText(
      run.safeStreak > 0 ? `STREAK x${streakMult.toFixed(1).replace(/\.0$/, "")}` : "COOL ALL",
      coreX,
      coreY + 20
    );

    ctx.fillStyle = C.textSoft;
    ctx.font = `700 9px ${CFG.FONTS.display}`;
    ctx.fillText("CLICK CORE", coreX, coreY + 38);

    // Golden eclipse sparkles after passing 800 score
    if (goldenSparkles.length > 0) {
      for (let i = 0; i < goldenSparkles.length; i++) {
        const gs = goldenSparkles[i];
        const a = clamp(gs.life / gs.maxLife, 0, 1);
        const tw = 0.55 + 0.45 * Math.sin(elapsedTime * 10 + gs.phase);
        ctx.globalAlpha = a * tw;
        ctx.fillStyle = i % 3 === 0 ? C.white : C.goldBright;
        ctx.beginPath();
        ctx.arc(gs.x, gs.y, gs.r, 0, TAU);
        ctx.fill();
        // Tiny 4-point star flare on brightest sparkles
        if (gs.r > 2.6) {
          const len = gs.r * 2.8;
          ctx.strokeStyle = C.goldBright;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(gs.x - len, gs.y);
          ctx.lineTo(gs.x + len, gs.y);
          ctx.moveTo(gs.x, gs.y - len);
          ctx.lineTo(gs.x, gs.y + len);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    // Hint pill below the finale grid
    const hw = 548;
    const hh = 46;
    const hx = (W - hw) / 2;
    const hy = 606;
    roundRectPath(ctx, hx, hy, hw, hh, 23);
    ctx.fillStyle = "rgba(10, 15, 29, 0.92)";
    ctx.fill();
    ctx.strokeStyle = run.goldenSparklesActive ? C.goldBright : C.panelBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = run.goldenSparklesActive ? C.goldBright : C.white;
    ctx.font = `700 17px ${CFG.FONTS.display}`;
    ctx.fillText(
      run.goldenSparklesActive
        ? "✦ GOLDEN TOTALITY ACTIVE — REACH 1000 TO WIN! ✦"
        : run.level.hint || "Keep all 4 safe for combo streaks! Keys 1–4 or click core.",
      W / 2,
      hy + hh / 2 + 1
    );

    ctx.fillStyle = C.textSoft;
    ctx.font = `700 13px ${CFG.FONTS.mono}`;
    ctx.fillText(
      `STREAK ${run.safeStreak}  •  TARGET ${run.level.targetScore}  •  ${run.tideBurstActive > 0 ? "TIDE BURST!" : run.tideState}`,
      W / 2,
      674
    );

    drawButton({
      id: "hud_levels",
      x: W - 266,
      y: 650,
      w: 112,
      h: 40,
      label: "LEVELS",
      variant: "secondary",
      fontSize: 13,
      radius: 12,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.LEVELS);
      }
    });
    drawButton({
      id: "hud_menu",
      x: W - 144,
      y: 650,
      w: 112,
      h: 40,
      label: "MENU",
      variant: "ghost",
      fontSize: 13,
      radius: 12,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.MENU);
      }
    });
  }

  function drawPlayHUD() {
    if (isFinaleMode()) {
      drawFinalePlayHUD();
      return;
    }
    if (isQuadMode()) {
      drawQuadPlayHUD();
      return;
    }
    if (isTriangleMode()) {
      drawTrianglePlayHUD();
      return;
    }
    if (isPairOnlyMode()) {
      drawCenteredPairPlayHUD();
      return;
    }

    // --- LEFT: Paired Flywheel A Panel (RPM 0–100, Redline 85) ---
    drawGlassPanel(
      28,
      108,
      298,
      320,
      flywheel.getZone() === "REDLINE" ? "rgba(240, 92, 111, 0.72)" : C.panelBorderWhite,
      18
    );
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = flywheel.getZone() === "REDLINE" ? "#ff8899" : C.gold;
    ctx.font = `700 12px ${CFG.FONTS.display}`;
    ctx.fillText("FLYWHEEL A • KEYS 1–2", 48, 126);

    ctx.textAlign = "right";
    ctx.fillStyle = C.crimson;
    ctx.font = `700 11px ${CFG.FONTS.mono}`;
    ctx.fillText("RL 85", 306, 127);
    ctx.textAlign = "left";

    flywheel.draw(ctx, elapsedTime, getShadowCoverage(flywheel.x));

    // --- RIGHT: Paired Flywheel B Panel (RPM 0–100, Redline 85) ---
    drawGlassPanel(
      W - 326,
      108,
      298,
      320,
      partnerFlywheel.getZone() === "REDLINE" ? "rgba(240, 92, 111, 0.72)" : C.panelBorderWhite,
      18
    );
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = partnerFlywheel.getZone() === "REDLINE" ? "#ff8899" : C.gold;
    ctx.font = `700 12px ${CFG.FONTS.display}`;
    ctx.fillText("FLYWHEEL B • KEYS 3–4", W - 306, 126);

    ctx.textAlign = "right";
    ctx.fillStyle = C.crimson;
    ctx.font = `700 11px ${CFG.FONTS.mono}`;
    ctx.fillText("RL 85", W - 48, 127);
    ctx.textAlign = "left";

    partnerFlywheel.draw(ctx, elapsedTime, getShadowCoverage(partnerFlywheel.x));

    // --- BOTTOM LEFT: RPM Telemetry & Lock History ---
    drawGlassPanel(28, 448, 298, 182, C.panelBorderWhite, 18);
    ctx.fillStyle = C.gold;
    ctx.font = `700 12px ${CFG.FONTS.display}`;
    ctx.fillText("RPM TELEMETRY", 48, 466);

    const gx = 48;
    const gy = 490;
    const gw = 258;
    const gh = 62;
    roundRectPath(ctx, gx, gy, gw, gh, 10);
    ctx.fillStyle = "rgba(4, 7, 15, 0.72)";
    ctx.fill();
    ctx.strokeStyle = "rgba(248, 250, 252, 0.14)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.strokeStyle = C.gold;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    run.rpmHistory.forEach((v, i) => {
      const px = gx + 6 + (i / (run.rpmHistory.length - 1)) * (gw - 12);
      const py = gy + gh - v * (gh - 12) - 6;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    ctx.fillStyle = C.textMuted;
    ctx.font = `700 11px ${CFG.FONTS.display}`;
    ctx.fillText("LOCK HISTORY", 48, 568);

    const recent = run.shotHistory.slice(-14);
    for (let i = 0; i < 14; i++) {
      const code = recent[i];
      ctx.beginPath();
      ctx.arc(56 + i * 18.5, 598, 5.5, 0, TAU);
      if (code === "P") ctx.fillStyle = C.gold;
      else if (code === "G") ctx.fillStyle = C.white;
      else if (code === "M" || code === "R") ctx.fillStyle = C.crimson;
      else ctx.fillStyle = "rgba(248, 250, 252, 0.16)";
      ctx.fill();
    }

    // --- BOTTOM RIGHT: Integrity Seals, Solar Window & Navigation ---
    drawGlassPanel(W - 326, 448, 298, 182, run.integrity <= 1 ? "rgba(240, 92, 111, 0.65)" : C.panelBorder, 18);

    ctx.fillStyle = C.textMuted;
    ctx.font = `700 12px ${CFG.FONTS.display}`;
    ctx.fillText("INTEGRITY SEALS", W - 306, 466);

    for (let i = 0; i < run.maxIntegrity; i++) {
      drawHexPip(W - 288 + i * 44, 502, 13, i < run.integrity);
    }

    const timerRatio = clamp(run.timeLeft / run.timeLimit, 0, 1);
    const tColor = timerRatio < 0.25 ? C.crimson : timerRatio < 0.5 ? C.goldBright : C.white;
    ctx.fillStyle = C.textMuted;
    ctx.font = `700 11px ${CFG.FONTS.display}`;
    ctx.fillText("SOLAR WINDOW", W - 306, 530);

    ctx.textAlign = "right";
    ctx.fillStyle = tColor;
    ctx.font = `700 20px ${CFG.FONTS.mono}`;
    ctx.fillText(`${run.timeLeft.toFixed(1)}s`, W - 48, 524);
    ctx.textAlign = "left";

    // Rounded timer bar
    roundRectPath(ctx, W - 306, 552, 258, 10, 5);
    ctx.fillStyle = "rgba(248, 250, 252, 0.12)";
    ctx.fill();
    if (timerRatio > 0.01) {
      roundRectPath(ctx, W - 306, 552, Math.max(10, 258 * timerRatio), 10, 5);
      ctx.fillStyle = timerRatio < 0.25 ? C.crimson : C.gold;
      ctx.fill();
    }

    drawButton({
      id: "hud_levels",
      x: W - 306,
      y: 576,
      w: 122,
      h: 36,
      label: "LEVELS",
      variant: "secondary",
      fontSize: 13,
      radius: 10,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.LEVELS);
      }
    });
    drawButton({
      id: "hud_menu",
      x: W - 172,
      y: 576,
      w: 124,
      h: 36,
      label: "MENU",
      variant: "ghost",
      fontSize: 13,
      radius: 10,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.MENU);
      }
    });

    // --- BOTTOM CENTER COMPACT STATUS PILL (Accuracy, Combo & Link Status) ---
    const mult = Math.min(1 + Math.max(0, run.combo - 1) * CFG.SCORING.COMBO_STEP, CFG.SCORING.COMBO_MAX_MULT);
    const pillW = 540;
    const pillH = 38;
    const pillX = (W - pillW) / 2;
    const pillY = 664;
    roundRectPath(ctx, pillX, pillY, pillW, pillH, 14);
    ctx.fillStyle = "rgba(10, 15, 29, 0.88)";
    ctx.fill();
    ctx.strokeStyle = energyLink.stress > 0.7 ? "rgba(240, 92, 111, 0.55)" : C.panelBorderWhite;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 12px ${CFG.FONTS.mono}`;
    ctx.fillStyle = C.textSoft;
    const linkText = energyLink.flowDir > 0
      ? "HEAT A→B"
      : energyLink.flowDir < 0
      ? "HEAT B→A"
      : "LINK BALANCED";
    ctx.fillText(
      `COMBO x${mult.toFixed(1).replace(/\.0$/, "")}   •   P:${run.perfects}  G:${run.goods}  M:${run.misses}   •   ${linkText}`,
      W / 2,
      pillY + pillH / 2 + 0.5
    );
  }

  function drawTideBanner() {
    const bw = 412;
    const bh = 58;
    const bx = (W - bw) / 2;
    const by = 92;
    const isEbb = run.tideState === "EBB";
    const warnThreshold = CFG.TIDE.WARN_BEFORE_FLIP;
    const isWarning = run.tideTimer <= warnThreshold;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 11.5);
    const ratio = clamp(run.tideTimer / run.tideFlipInterval, 0, 1);

    const accent = isWarning ? C.amber : isEbb ? C.white : C.goldBright;
    const waveColor = isWarning ? C.goldBright : isEbb ? "#dbeafe" : C.gold;

    ctx.save();

    // Soft layered glow halo 2 seconds before tide reverses (no heavy shadowBlur)
    if (isWarning || run.tideFlipFlash > 0) {
      const glowStrength = isWarning ? 0.28 + pulse * 0.34 : run.tideFlipFlash * 0.45;
      const glowColor = isWarning ? "245, 158, 11" : "242, 193, 78";
      roundRectPath(ctx, bx - 10, by - 10, bw + 20, bh + 20, 24);
      ctx.strokeStyle = `rgba(${glowColor}, ${glowStrength * 0.42})`;
      ctx.lineWidth = 8;
      ctx.stroke();

      roundRectPath(ctx, bx - 4, by - 4, bw + 8, bh + 8, 20);
      ctx.strokeStyle = `rgba(${glowColor}, ${glowStrength * 0.78})`;
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }

    // Banner glass shell
    roundRectPath(ctx, bx, by, bw, bh, 16);
    ctx.fillStyle = isWarning
      ? `rgba(${Math.round(lerp(18, 42, pulse))}, ${Math.round(lerp(16, 26, pulse))}, 24, 0.94)`
      : "rgba(10, 15, 29, 0.92)";
    ctx.fill();
    ctx.strokeStyle = isWarning
      ? C.goldBright
      : isEbb
      ? "rgba(248, 250, 252, 0.38)"
      : "rgba(242, 193, 78, 0.56)";
    ctx.lineWidth = isWarning ? 2.4 : 1.5;
    ctx.stroke();

    // Top row: Left label (EBB / FLOOD) | Center animated wave arrow | Right countdown text
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = accent;
    ctx.font = `700 17px ${CFG.FONTS.display}`;
    ctx.fillText(isEbb ? "EBB TIDE" : "FLOOD TIDE", bx + 20, by + 22);

    // Animated sine wave + marching chevron arrow in center
    const wx = bx + 148;
    const wy = by + 22;
    const ww = 122;
    const dir = isEbb ? -1 : 1;

    ctx.strokeStyle = waveColor;
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const px = wx + t * ww;
      const py = wy + Math.sin(t * Math.PI * 3.5 - run.tideWaveOffset) * 5.5;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Marching wave arrows showing pull direction (← left for EBB, → right for FLOOD)
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
    for (let k = 0; k < 3; k++) {
      const travel = (((elapsedTime * 1.45) + k / 3) % 1);
      const ax = isEbb ? wx + ww - travel * ww : wx + travel * ww;
      const alpha = Math.sin(travel * Math.PI);
      ctx.globalAlpha = 0.25 + alpha * 0.75;
      ctx.beginPath();
      ctx.moveTo(ax - dir * 5, wy - 5.5);
      ctx.lineTo(ax + dir * 2, wy);
      ctx.lineTo(ax - dir * 5, wy + 5.5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Right countdown readout
    ctx.textAlign = "right";
    ctx.fillStyle = isWarning ? C.goldBright : C.textSoft;
    ctx.font = `700 13px ${CFG.FONTS.mono}`;
    ctx.fillText(
      isWarning ? `FLIP ${run.tideTimer.toFixed(1)}s!` : `${run.tideTimer.toFixed(1)}s`,
      bx + bw - 20,
      by + 22
    );

    // Bottom countdown bar before next tide flip
    const barX = bx + 20;
    const barY = by + bh - 15;
    const barW = bw - 40;
    const barH = 8;
    roundRectPath(ctx, barX, barY, barW, barH, 4);
    ctx.fillStyle = "rgba(248, 250, 252, 0.14)";
    ctx.fill();

    if (ratio > 0.01) {
      roundRectPath(ctx, barX, barY, Math.max(8, barW * ratio), barH, 4);
      ctx.fillStyle = isWarning
        ? pulse > 0.5 ? C.goldBright : C.amber
        : isEbb
        ? C.white
        : C.gold;
      ctx.fill();
    }

    ctx.restore();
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
      ctx.strokeStyle = run.integrity <= 1 ? "#ffb3be" : C.goldBright;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.fillStyle = "rgba(248, 250, 252, 0.06)";
      ctx.fill();
      ctx.strokeStyle = "rgba(248, 250, 252, 0.24)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  /* ------------------------------------------------------------------
   * Rounded Observatory Button Component
   * ------------------------------------------------------------------ */
  function drawButton(btn) {
    buttons.push(btn);
    const hovered = pointer.hoveredId === btn.id;
    const isPrimary = btn.variant === "primary";
    const isGhost = btn.variant === "ghost";
    const rad = btn.radius || 12;

    roundRectPath(ctx, btn.x, btn.y, btn.w, btn.h, rad);

    if (isPrimary) {
      const g = ctx.createLinearGradient(btn.x, btn.y, btn.x + btn.w, btn.y + btn.h);
      g.addColorStop(0, hovered ? "#fff0be" : "#f6cd63");
      g.addColorStop(1, hovered ? "#f2b83e" : "#d89f2c");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = C.white;
      ctx.lineWidth = hovered ? 2.2 : 1.3;
      ctx.stroke();
    } else if (isGhost) {
      ctx.fillStyle = hovered ? "rgba(248, 250, 252, 0.14)" : "rgba(10, 15, 29, 0.78)";
      ctx.fill();
      ctx.strokeStyle = hovered ? C.white : "rgba(248, 250, 252, 0.30)";
      ctx.lineWidth = hovered ? 1.8 : 1.3;
      ctx.stroke();
    } else {
      ctx.fillStyle = hovered ? "rgba(242, 193, 78, 0.22)" : "rgba(12, 18, 34, 0.88)";
      ctx.fill();
      ctx.strokeStyle = hovered ? C.goldBright : "rgba(242, 193, 78, 0.56)";
      ctx.lineWidth = hovered ? 2.1 : 1.4;
      ctx.stroke();
    }

    ctx.fillStyle = isPrimary ? "#110d05" : C.white;
    ctx.font = `700 ${btn.fontSize || 16}px ${CFG.FONTS.display}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
  }

  /* ------------------------------------------------------------------
   * State Windows: MENU, HOW-TO-PLAY, LEVELS, WIN, LOSE
   * ------------------------------------------------------------------ */
  function drawBackdropDim(alpha = 0.56) {
    ctx.fillStyle = `rgba(4, 7, 15, ${alpha})`;
    ctx.fillRect(0, 0, W, H);
  }

  function drawMenuWindow() {
    drawBackdropDim(0.32);

    const cx = W / 2;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Observatory unit badge pill
    roundRectPath(ctx, cx - 122, 88, 244, 28, 14);
    ctx.fillStyle = "rgba(10, 15, 29, 0.82)";
    ctx.fill();
    ctx.strokeStyle = "rgba(242, 193, 78, 0.48)";
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.fillStyle = C.goldBright;
    ctx.font = `700 12px ${CFG.FONTS.mono}`;
    ctx.fillText(`OBSERVATORY  •  ${CFG.VERSION}`, cx, 102);

    // Main Bold Title
    ctx.fillStyle = C.gold;
    ctx.font = `700 78px ${CFG.FONTS.display}`;
    ctx.fillText(CFG.TITLE, cx, 166);

    ctx.fillStyle = C.white;
    ctx.font = `700 32px ${CFG.FONTS.display}`;
    ctx.fillText(CFG.SUBTITLE, cx, 224);

    // Gold hairline divider with center diamond
    ctx.fillStyle = "rgba(242, 193, 78, 0.65)";
    ctx.fillRect(cx - 190, 252, 380, 1.5);
    ctx.save();
    ctx.translate(cx, 252.5);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = C.white;
    ctx.fillRect(-4.5, -4.5, 9, 9);
    ctx.restore();

    ctx.fillStyle = C.textSoft;
    ctx.font = `700 18px ${CFG.FONTS.display}`;
    ctx.fillText("Keep the eclipse dials cool inside the safe zone to reach totality.", cx, 286);

    // Clean Rounded Floating Button Stack (balanced 14px spacing)
    drawGlassPanel(cx - 178, 336, 356, 234, C.panelBorder, 22);

    drawButton({
      id: "menu_play",
      x: cx - 150,
      y: 358,
      w: 300,
      h: 60,
      label: "PLAY",
      variant: "primary",
      fontSize: 22,
      radius: 14,
      onClick: () => {
        Sound.uiClick();
        const highestIdx = clamp(progress.unlockedLevel - 1, 0, CFG.LEVELS.length - 1);
        startLevel(highestIdx);
      }
    });

    drawButton({
      id: "menu_levels",
      x: cx - 150,
      y: 432,
      w: 300,
      h: 52,
      label: "LEVELS",
      variant: "secondary",
      fontSize: 18,
      radius: 12,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.LEVELS);
      }
    });

    drawButton({
      id: "menu_howto",
      x: cx - 150,
      y: 498,
      w: 300,
      h: 50,
      label: "HOW TO PLAY",
      variant: "ghost",
      fontSize: 17,
      radius: 12,
      onClick: () => {
        Sound.uiClick();
        returnState = STATES.MENU;
        setState(STATES.HOW_TO_PLAY);
      }
    });

    // Bottom status line on parapet
    const completedCount = Object.values(progress.levels).filter((l) => l.completed).length;
    ctx.fillStyle = C.textSoft;
    ctx.font = `700 13px ${CFG.FONTS.mono}`;
    ctx.fillText(
      `BEST TOTAL ${progress.bestTotal.toLocaleString()}   •   CLEARED ${completedCount}/${CFG.LEVELS.length}   •   [R] RESTART`,
      cx,
      676
    );

    // Top-right SFX toggle
    drawButton({
      id: "menu_audio",
      x: W - 152,
      y: 32,
      w: 118,
      h: 38,
      label: Sound.enabled ? "SFX: ON" : "SFX: OFF",
      variant: "ghost",
      fontSize: 13,
      radius: 12,
      onClick: () => {
        Sound.enabled = !Sound.enabled;
        if (Sound.enabled) Sound.uiClick();
      }
    });
  }

  function drawHowToPlayWindow() {
    drawBackdropDim(0.7);

    const pw = 940;
    const ph = 568;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;

    drawGlassPanel(px, py, pw, ph, C.panelBorder, 22);

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = C.gold;
    ctx.font = `700 12px ${CFG.FONTS.mono}`;
    ctx.fillText("G1209  •  OBSERVATORY BRIEF", px + 42, py + 32);

    ctx.fillStyle = C.white;
    ctx.font = `700 34px ${CFG.FONTS.display}`;
    ctx.fillText("HOW TO PLAY", px + 42, py + 52);

    // Left diagram illustrating umbra, penumbra, good zone, perfect core & redline
    const dcx = px + 215;
    const dcy = py + 296;
    const dr = 104;

    // Soft penumbra & umbra diagram rings
    const pHalo = ctx.createRadialGradient(dcx, dcy, 44, dcx, dcy, 150);
    pHalo.addColorStop(0, "rgba(242, 193, 78, 0.28)");
    pHalo.addColorStop(0.55, "rgba(248, 250, 252, 0.08)");
    pHalo.addColorStop(1, "rgba(5, 8, 17, 0)");
    ctx.fillStyle = pHalo;
    ctx.beginPath();
    ctx.arc(dcx, dcy, 150, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = "rgba(242, 193, 78, 0.34)";
    ctx.setLineDash([6, 8]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(dcx, dcy, 134, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);

    // Base dial ring
    ctx.strokeStyle = "rgba(248, 250, 252, 0.14)";
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(dcx, dcy, dr, 0, TAU);
    ctx.stroke();

    // Redline example arc
    ctx.strokeStyle = "rgba(240, 92, 111, 0.72)";
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.arc(dcx, dcy, dr, Math.PI * 0.62, Math.PI * 0.96);
    ctx.stroke();

    // GOOD zone (white)
    ctx.strokeStyle = C.white;
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.arc(dcx, dcy, dr, -Math.PI * 0.72, -Math.PI * 0.28);
    ctx.stroke();

    // PERFECT zone (gold)
    ctx.strokeStyle = C.gold;
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.arc(dcx, dcy, dr, -Math.PI * 0.57, -Math.PI * 0.43);
    ctx.stroke();

    // Animated demo needle
    const demoA = -Math.PI / 2 + Math.sin(elapsedTime * 1.8) * 0.55;
    ctx.strokeStyle = C.goldBright;
    ctx.lineWidth = 4.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(dcx + Math.cos(demoA) * 52, dcy + Math.sin(demoA) * 52);
    ctx.lineTo(dcx + Math.cos(demoA) * (dr + 16), dcy + Math.sin(demoA) * (dr + 16));
    ctx.stroke();
    ctx.lineCap = "butt";

    ctx.fillStyle = "#060912";
    ctx.beginPath();
    ctx.arc(dcx, dcy, 56, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = C.gold;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = C.goldBright;
    ctx.font = `700 13px ${CFG.FONTS.display}`;
    ctx.fillText("UMBRA", dcx, dcy - 8);
    ctx.fillStyle = C.textSoft;
    ctx.font = `700 11px ${CFG.FONTS.mono}`;
    ctx.fillText("CORE", dcx, dcy + 10);

    ctx.fillStyle = C.goldBright;
    ctx.font = `700 12px ${CFG.FONTS.display}`;
    ctx.fillText("GOLD = PERFECT  •  WHITE = GOOD", dcx, dcy - 152);
    ctx.fillStyle = C.textSoft;
    ctx.font = `700 11px ${CFG.FONTS.mono}`;
    ctx.fillText("← EBB     TIDE     FLOOD →", dcx, dcy + 132);
    ctx.fillStyle = C.textMuted;
    ctx.fillText("DASHED RING = PENUMBRA BONUS", dcx, dcy + 154);

    // Simple, high-contrast tip cards
    const rx = px + 412;
    const rules = [
      {
        accent: C.gold,
        title: "CONTROLS",
        body: "Click the dial or press keys 1–4 to cool and align the needle."
      },
      {
        accent: C.white,
        title: "TIDE PULL",
        body: "Ebb pulls left (←). Flood pulls right (→). Adjust your timing!"
      },
      {
        accent: C.goldBright,
        title: "PENUMBRA SHADOW SWEEP",
        body: "Time your lock inside the dashed shadow sweep for +100 bonus points."
      },
      {
        accent: C.emerald,
        title: "UNLOCK NEXT LEVEL",
        body: "Hit the level's target score to win and unlock the next level (1–5)."
      }
    ];

    let ry = py + 116;
    for (const item of rules) {
      roundRectPath(ctx, rx, ry, 484, 82, 14);
      ctx.fillStyle = "rgba(18, 26, 46, 0.78)";
      ctx.fill();
      ctx.strokeStyle = "rgba(248, 250, 252, 0.14)";
      ctx.lineWidth = 1;
      ctx.stroke();

      roundRectPath(ctx, rx + 10, ry + 14, 5, 54, 3);
      ctx.fillStyle = item.accent;
      ctx.fill();

      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = item.accent;
      ctx.font = `700 14px ${CFG.FONTS.display}`;
      ctx.fillText(item.title, rx + 28, ry + 16);

      ctx.fillStyle = C.textSoft;
      ctx.font = `600 14px ${CFG.FONTS.display}`;
      wrapText(item.body, rx + 28, ry + 40, 436, 20);
      ry += 94;
    }

    drawButton({
      id: "howto_back",
      x: px + 42,
      y: py + ph - 74,
      w: 168,
      h: 48,
      label: returnState === STATES.PLAY ? "RESUME" : "BACK",
      variant: "ghost",
      fontSize: 16,
      radius: 12,
      onClick: () => {
        Sound.uiClick();
        setState(returnState === STATES.PLAY ? STATES.PLAY : STATES.MENU);
        returnState = STATES.MENU;
      }
    });

    drawButton({
      id: "howto_play",
      x: px + pw - 266,
      y: py + ph - 74,
      w: 224,
      h: 48,
      label: "START MISSION",
      variant: "primary",
      fontSize: 16,
      radius: 12,
      onClick: () => {
        Sound.uiClick();
        startLevel(currentLevelIndex);
      }
    });
  }

  function drawLockIcon(cx, cy, scale = 1, color = C.gold) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Shackle arch
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, -6, 8.5, Math.PI, 0, false);
    ctx.lineTo(8.5, 2);
    ctx.moveTo(-8.5, -6);
    ctx.lineTo(-8.5, 2);
    ctx.stroke();

    // Rounded lock body
    roundRectPath(ctx, -13, 1, 26, 20, 5);
    ctx.fillStyle = "rgba(18, 25, 44, 0.96)";
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Keyhole circle + slot
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 9, 2.8, 0, TAU);
    ctx.fill();
    ctx.fillRect(-1.3, 10.5, 2.6, 5.5);

    ctx.restore();
  }

  function drawLevelsWindow() {
    drawBackdropDim(0.7);

    const pw = 1048;
    const ph = 602;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;

    drawGlassPanel(px, py, pw, ph, C.panelBorder, 22);

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = C.gold;
    ctx.font = `700 12px ${CFG.FONTS.mono}`;
    ctx.fillText("G1209  •  LEVELS 1 – 5", px + 42, py + 30);

    ctx.fillStyle = C.white;
    ctx.font = `700 34px ${CFG.FONTS.display}`;
    ctx.fillText("SELECT LEVEL", px + 42, py + 50);

    ctx.textAlign = "right";
    ctx.fillStyle = C.goldBright;
    ctx.font = `700 13px ${CFG.FONTS.mono}`;
    ctx.fillText(`UNLOCKED: ${progress.unlockedLevel} / ${CFG.LEVELS.length}`, px + pw - 42, py + 62);

    // Symmetrical 3 + 2 layout for Levels 1–5
    const cardW = 306;
    const cardH = 186;
    const gapX = 23;
    const gapY = 24;
    const row1Y = py + 114;
    const row2Y = row1Y + cardH + gapY;
    const row1StartX = px + (pw - (cardW * 3 + gapX * 2)) / 2;
    const row2StartX = px + (pw - (cardW * 2 + gapX)) / 2;

    CFG.LEVELS.forEach((lvl, idx) => {
      const x = idx < 3
        ? row1StartX + idx * (cardW + gapX)
        : row2StartX + (idx - 3) * (cardW + gapX);
      const y = idx < 3 ? row1Y : row2Y;
      const shakeOffset = lockedShakeId === lvl.id && lockedShakeTimer > 0
        ? Math.sin(lockedShakeTimer * 48) * 6
        : 0;
      const cxCard = x + shakeOffset;

      const unlocked = isLevelUnlocked(lvl.id);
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
          if (unlocked) {
            Sound.uiClick();
            startLevel(idx);
          } else {
            lockedNotice = `Win Level ${lvl.id - 1} to unlock Level ${lvl.id}`;
            lockedNoticeTimer = 2.4;
            lockedShakeId = lvl.id;
            lockedShakeTimer = 0.32;
            Sound.locked();
          }
        }
      });

      roundRectPath(ctx, cxCard, y, cardW, cardH, 16);
      if (unlocked) {
        ctx.fillStyle = hovered ? "rgba(30, 40, 68, 0.96)" : "rgba(15, 22, 40, 0.90)";
        ctx.fill();
        ctx.strokeStyle = hovered
          ? C.goldBright
          : saved.completed
          ? "rgba(242, 193, 78, 0.62)"
          : "rgba(248, 250, 252, 0.28)";
        ctx.lineWidth = hovered ? 2.4 : 1.4;
        ctx.stroke();
      } else {
        ctx.fillStyle = hovered ? "rgba(18, 22, 34, 0.88)" : "rgba(10, 14, 24, 0.82)";
        ctx.fill();
        ctx.strokeStyle = hovered ? "rgba(242, 193, 78, 0.35)" : "rgba(248, 250, 252, 0.14)";
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      // Level Code Pill
      drawPill(
        cxCard + 18,
        y + 16,
        lvl.code,
        unlocked ? C.goldBright : C.textDim,
        unlocked ? "rgba(242, 193, 78, 0.14)" : "rgba(248, 250, 252, 0.05)",
        unlocked ? "rgba(242, 193, 78, 0.44)" : "rgba(248, 250, 252, 0.16)"
      );

      // Stars (unlocked) or Lock Badge (locked)
      if (unlocked) {
        drawStars(cxCard + cardW - 68, y + 28, saved.stars, 3, 7.5, 20);
      } else {
        drawLockIcon(cxCard + cardW - 36, y + 32, 0.82, hovered ? C.gold : C.textMuted);
      }

      // Level Title
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = unlocked ? C.white : C.textMuted;
      ctx.font = `700 22px ${CFG.FONTS.display}`;
      ctx.fillText(lvl.name, cxCard + 18, y + 52);

      // Prominent TARGET SCORE band
      roundRectPath(ctx, cxCard + 18, y + 86, cardW - 36, 36, 10);
      ctx.fillStyle = unlocked ? "rgba(242, 193, 78, 0.10)" : "rgba(248, 250, 252, 0.04)";
      ctx.fill();
      ctx.strokeStyle = unlocked ? "rgba(242, 193, 78, 0.34)" : "rgba(248, 250, 252, 0.10)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = unlocked ? C.textSoft : C.textDim;
      ctx.font = `700 12px ${CFG.FONTS.display}`;
      ctx.fillText("TARGET SCORE", cxCard + 30, y + 98);

      ctx.textAlign = "right";
      ctx.fillStyle = unlocked ? C.goldBright : C.textMuted;
      ctx.font = `700 18px ${CFG.FONTS.mono}`;
      ctx.fillText(lvl.targetScore.toLocaleString(), cxCard + cardW - 30, y + 94);

      // Footer info
      ctx.textAlign = "left";
      ctx.fillStyle = unlocked ? C.textMuted : C.textDim;
      ctx.font = `700 11px ${CFG.FONTS.mono}`;
      if (unlocked) {
        ctx.fillText(`${lvl.targetLocks} LOCKS • ${lvl.timeLimit}s`, cxCard + 18, y + 144);
        ctx.textAlign = "right";
        ctx.fillStyle = saved.bestScore > 0 ? C.goldBright : C.white;
        ctx.fillText(
          saved.bestScore > 0 ? `BEST ${saved.bestScore.toLocaleString()}` : "PLAY →",
          cxCard + cardW - 18,
          y + 144
        );
      } else {
        ctx.fillText(`WIN LVL ${lvl.id - 1} TO UNLOCK`, cxCard + 18, y + 144);
        ctx.textAlign = "right";
        ctx.fillStyle = C.textDim;
        ctx.fillText("LOCKED", cxCard + cardW - 18, y + 144);
      }
    });

    // Centered locked feedback toast (if user clicks a locked level)
    if (lockedNoticeTimer > 0 && lockedNotice) {
      ctx.save();
      ctx.globalAlpha = clamp(lockedNoticeTimer, 0, 1);
      roundRectPath(ctx, px + pw / 2 - 190, py + ph - 72, 380, 44, 12);
      ctx.fillStyle = "rgba(240, 92, 111, 0.16)";
      ctx.fill();
      ctx.strokeStyle = "rgba(240, 92, 111, 0.55)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = C.white;
      ctx.font = `700 14px ${CFG.FONTS.display}`;
      ctx.fillText(lockedNotice, px + pw / 2, py + ph - 50);
      ctx.restore();
    }

    // Back Button to return to Menu
    drawButton({
      id: "levels_back",
      x: px + 42,
      y: py + ph - 72,
      w: 168,
      h: 46,
      label: "BACK",
      variant: "ghost",
      fontSize: 16,
      radius: 12,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.MENU);
      }
    });

    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillStyle = C.goldBright;
    ctx.font = `700 13px ${CFG.FONTS.mono}`;
    ctx.fillText(`TOTAL BEST: ${progress.bestTotal.toLocaleString()}`, px + pw - 42, py + ph - 49);
  }

  function drawWinWindow() {
    const isGameComplete = run.level.id === CFG.LEVELS.length;
    drawBackdropDim(isGameComplete ? 0.66 : 0.6);

    const pw = isGameComplete ? 720 : 684;
    const ph = isGameComplete ? 556 : 536;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;

    if (isGameComplete) {
      const gHalo = ctx.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, 460);
      gHalo.addColorStop(0, "rgba(255, 224, 125, 0.28)");
      gHalo.addColorStop(0.55, "rgba(242, 193, 78, 0.12)");
      gHalo.addColorStop(1, "rgba(5, 8, 17, 0)");
      ctx.fillStyle = gHalo;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 460, 0, TAU);
      ctx.fill();
    }

    drawGlassPanel(px, py, pw, ph, isGameComplete ? C.goldBright : "rgba(242, 193, 78, 0.78)", 24);

    const cx = W / 2;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";

    ctx.fillStyle = C.goldBright;
    ctx.font = `700 13px ${CFG.FONTS.mono}`;
    ctx.fillText(
      isGameComplete
        ? "★  G1209 ECLIPSE TACHOMETER  •  ALL 5 LEVELS CLEARED  ★"
        : `${run.level.code}  •  ${run.level.name}`,
      cx,
      py + 30
    );

    ctx.fillStyle = isGameComplete ? C.goldBright : C.white;
    ctx.font = `700 ${isGameComplete ? 50 : 46}px ${CFG.FONTS.display}`;
    ctx.fillText(isGameComplete ? "GAME COMPLETE" : "WIN!", cx, py + 54);

    drawStars(cx - 42, py + 124, run.starsEarned, 3, 15, 42);

    // Highlighted "LEVEL X UNLOCKED!" banner pill whenever a new level opens
    if (isGameComplete) {
      roundRectPath(ctx, cx - 220, py + 150, 440, 34, 17);
      ctx.fillStyle = "rgba(58, 214, 163, 0.18)";
      ctx.fill();
      ctx.strokeStyle = C.emerald;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#a8ffdf";
      ctx.font = `700 13px ${CFG.FONTS.mono}`;
      ctx.fillText("OBSERVATORY SYNCHRONIZED — ALL LEVELS COMPLETE!", cx, py + 167);
    } else if (run.unlockedNextLevel > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 7);
      roundRectPath(ctx, cx - 170, py + 148, 340, 36, 18);
      ctx.fillStyle = `rgba(58, 214, 163, ${0.18 + pulse * 0.14})`;
      ctx.fill();
      ctx.strokeStyle = C.emerald;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#b8ffe5";
      ctx.font = `700 15px ${CFG.FONTS.display}`;
      ctx.fillText(`★  LEVEL ${run.unlockedNextLevel} UNLOCKED!  ★`, cx, py + 166);
    } else if (run.isNewBest) {
      roundRectPath(ctx, cx - 140, py + 150, 280, 32, 16);
      ctx.fillStyle = "rgba(242, 193, 78, 0.16)";
      ctx.fill();
      ctx.strokeStyle = C.goldBright;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.textBaseline = "middle";
      ctx.fillStyle = C.goldBright;
      ctx.font = `700 13px ${CFG.FONTS.mono}`;
      ctx.fillText("★ NEW BEST SCORE ★", cx, py + 166);
    }

    ctx.textBaseline = "top";
    const lvlSaved = progress.levels[String(run.level.id)] || { bestScore: run.score };

    // Clean, balanced stat grid explicitly showing SCORE and TARGET SCORE
    const stats = isGameComplete
      ? [
          ["SCORE", run.score.toLocaleString(), C.goldBright],
          ["TARGET SCORE", run.level.targetScore.toLocaleString(), C.emerald],
          ["BEST SCORE", lvlSaved.bestScore.toLocaleString(), C.white],
          ["CAMPAIGN TOTAL", progress.bestTotal.toLocaleString(), C.goldBright],
          ["MAX SAFE STREAK", `${run.maxSafeStreak}x`, C.emerald],
          ["LEVELS CLEARED", `${CFG.LEVELS.length} / ${CFG.LEVELS.length}`, C.gold]
        ]
      : [
          ["SCORE", run.score.toLocaleString(), C.goldBright],
          ["TARGET SCORE", run.level.targetScore.toLocaleString(), C.emerald],
          ["BEST SCORE", lvlSaved.bestScore.toLocaleString(), C.white],
          ["TIME BONUS", `+${run.timeBonus}`, C.textSoft],
          ["SEAL BONUS", `+${run.integrityBonus}`, C.gold],
          ["MAX SAFE STREAK", `${run.maxSafeStreak}x`, C.emerald]
        ];

    const bw = 276;
    const bh = 66;
    const gapX = 20;
    const bx = px + (pw - (bw * 2 + gapX)) / 2;
    const by = py + 198;
    stats.forEach((s, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const sx = bx + col * (bw + gapX);
      const sy = by + row * (bh + 12);

      roundRectPath(ctx, sx, sy, bw, bh, 14);
      ctx.fillStyle = "rgba(18, 26, 46, 0.84)";
      ctx.fill();
      ctx.strokeStyle = i < 2 ? "rgba(242, 193, 78, 0.34)" : "rgba(248, 250, 252, 0.14)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.fillStyle = C.textMuted;
      ctx.font = `700 11px ${CFG.FONTS.display}`;
      ctx.fillText(s[0], sx + 18, sy + 12);

      ctx.fillStyle = s[2];
      ctx.font = `700 24px ${CFG.FONTS.mono}`;
      ctx.fillText(s[1], sx + 18, sy + 30);
    });

    const hasNext = currentLevelIndex < CFG.LEVELS.length - 1;
    const btnY = py + ph - 82;
    const startBtnX = px + (pw - 572) / 2;
    drawButton({
      id: "win_next",
      x: startBtnX,
      y: btnY,
      w: 224,
      h: 50,
      label: hasNext ? "NEXT LEVEL" : "PLAY AGAIN",
      variant: "primary",
      fontSize: 17,
      radius: 12,
      onClick: () => {
        Sound.uiClick();
        startLevel(hasNext ? currentLevelIndex + 1 : 0);
      }
    });

    drawButton({
      id: "win_retry",
      x: startBtnX + 238,
      y: btnY,
      w: 118,
      h: 50,
      label: "RETRY (R)",
      variant: "secondary",
      fontSize: 14,
      radius: 12,
      onClick: () => restartCurrentLevel()
    });

    drawButton({
      id: "win_levels",
      x: startBtnX + 370,
      y: btnY,
      w: 102,
      h: 50,
      label: "LEVELS",
      variant: "ghost",
      fontSize: 14,
      radius: 12,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.LEVELS);
      }
    });

    drawButton({
      id: "win_menu",
      x: startBtnX + 486,
      y: btnY,
      w: 86,
      h: 50,
      label: "MENU",
      variant: "ghost",
      fontSize: 14,
      radius: 12,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.MENU);
      }
    });
  }

  function drawLoseWindow() {
    drawBackdropDim(0.68);

    const pw = 660;
    const ph = 492;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;

    drawGlassPanel(px, py, pw, ph, "rgba(240, 92, 111, 0.72)", 24);

    const cx = W / 2;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";

    ctx.fillStyle = C.crimson;
    ctx.font = `700 13px ${CFG.FONTS.mono}`;
    ctx.fillText(`${run.level.code}  •  ${run.level.name}`, cx, py + 32);

    ctx.fillStyle = C.white;
    ctx.font = `700 48px ${CFG.FONTS.display}`;
    ctx.fillText("LOSE", cx, py + 56);

    // Determine which dial overheated (explicit tracked dial or hottest active dial fallback)
    const activeDials = getActiveFlywheels();
    let hottestIdx = 0;
    for (let i = 1; i < activeDials.length; i++) {
      if (activeDials[i].rpm > activeDials[hottestIdx].rpm) hottestIdx = i;
    }
    const fallbackDialName = isSplitLaneMode()
      ? (hottestIdx === 0 ? "LEFT DIAL (KEY 1)" : "RIGHT DIAL (KEY 3)")
      : isCenteredPairMode()
      ? (hottestIdx === 0 ? "DIAL A (KEY 1)" : "DIAL B (KEY 2)")
      : `DIAL ${hottestIdx + 1} (KEY ${hottestIdx + 1})`;
    const overheatLabel = run.overheatedDial || fallbackDialName;

    // Prominent crimson overheat alert badge naming the exact dial
    roundRectPath(ctx, cx - 224, py + 122, 448, 42, 21);
    ctx.fillStyle = "rgba(240, 92, 111, 0.20)";
    ctx.fill();
    ctx.strokeStyle = C.crimson;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ff9eab";
    ctx.font = `700 15px ${CFG.FONTS.display}`;
    ctx.fillText(
      run.overheatedDial
        ? `OVERHEATED: ${run.overheatedDial}`
        : `${run.loseReason || "SYSTEM OVERHEAT"}  •  HOTTEST: ${overheatLabel}`,
      cx,
      py + 143
    );

    ctx.textBaseline = "top";
    const lvlSaved = progress.levels[String(run.level.id)] || { bestScore: 0 };
    const stats = [
      ["SCORE", run.score.toLocaleString(), C.white],
      ["TARGET SCORE", run.level.targetScore.toLocaleString(), C.goldBright],
      ["PEAK RPM", `${Math.round(Math.max(run.peakRpmReached, activeDials[hottestIdx].rpm))}%`, "#ff8899"],
      ["BEST SCORE", lvlSaved.bestScore.toLocaleString(), C.gold]
    ];

    const bw = 264;
    const bh = 70;
    const gapX = 20;
    const bx = px + (pw - (bw * 2 + gapX)) / 2;
    const by = py + 186;
    stats.forEach((s, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const sx = bx + col * (bw + gapX);
      const sy = by + row * (bh + 14);
      roundRectPath(ctx, sx, sy, bw, bh, 14);
      ctx.fillStyle = "rgba(26, 16, 26, 0.80)";
      ctx.fill();
      ctx.strokeStyle = "rgba(240, 92, 111, 0.30)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.fillStyle = C.textMuted;
      ctx.font = `700 11px ${CFG.FONTS.display}`;
      ctx.fillText(s[0], sx + 18, sy + 13);

      ctx.fillStyle = s[2];
      ctx.font = `700 26px ${CFG.FONTS.mono}`;
      ctx.fillText(s[1], sx + 18, sy + 32);
    });

    const btnY = py + ph - 88;
    const startBtnX = px + (pw - 548) / 2;
    drawButton({
      id: "lose_retry",
      x: startBtnX,
      y: btnY,
      w: 236,
      h: 50,
      label: "RETRY (R)",
      variant: "primary",
      fontSize: 17,
      radius: 12,
      onClick: () => restartCurrentLevel()
    });

    drawButton({
      id: "lose_levels",
      x: startBtnX + 252,
      y: btnY,
      w: 150,
      h: 50,
      label: "LEVELS",
      variant: "secondary",
      fontSize: 15,
      radius: 12,
      onClick: () => {
        Sound.uiClick();
        setState(STATES.LEVELS);
      }
    });

    drawButton({
      id: "lose_menu",
      x: startBtnX + 418,
      y: btnY,
      w: 130,
      h: 50,
      label: "MENU",
      variant: "ghost",
      fontSize: 15,
      radius: 12,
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
      ctx.fillStyle = i < filled ? C.gold : "rgba(248, 250, 252, 0.16)";
      ctx.fill();
      ctx.strokeStyle = i < filled ? C.goldBright : "rgba(248, 250, 252, 0.28)";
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

  function drawBottomLegend() {
    const lw = 412;
    const lh = 28;
    const lx = 26;
    const ly = H - lh - 12;
    roundRectPath(ctx, lx, ly, lw, lh, 14);
    ctx.fillStyle = "rgba(8, 12, 24, 0.88)";
    ctx.fill();
    ctx.strokeStyle = "rgba(242, 193, 78, 0.34)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 12px ${CFG.FONTS.mono}`;
    ctx.fillStyle = C.goldBright;
    ctx.fillText("[1-4] ALIGN   •   [R] RESTART   •   [M] MUTE", lx + lw / 2, ly + lh / 2 + 0.5);
    ctx.restore();
  }

  function drawCountdownOverlay() {
    if (state !== STATES.PLAY) return;
    if (run.countdown <= 0 && run.goFlash <= 0) return;

    const isGo = run.countdown <= 0;
    const countVal = Math.max(1, Math.ceil(run.countdown));
    const frac = isGo ? 1 - run.goFlash / 0.75 : 1 - (run.countdown - Math.floor(run.countdown));
    const scale = isGo ? 1 + frac * 0.25 : 1.18 - frac * 0.22;
    const alpha = isGo ? clamp(run.goFlash / 0.75, 0, 1) : 1;

    ctx.save();
    ctx.globalAlpha = alpha;
    if (!isGo) {
      ctx.fillStyle = "rgba(4, 7, 15, 0.38)";
      ctx.fillRect(0, 82, W, H - 82);
    }

    ctx.translate(W / 2, H / 2);
    ctx.scale(scale, scale);

    ctx.fillStyle = "rgba(10, 15, 29, 0.92)";
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = isGo ? C.emerald : C.goldBright;
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isGo ? C.emerald : C.goldBright;
    ctx.font = `800 ${isGo ? 42 : 68}px ${CFG.FONTS.display}`;
    ctx.fillText(isGo ? "GO!" : String(countVal), 0, 3);

    if (!isGo) {
      ctx.fillStyle = C.white;
      ctx.font = `700 13px ${CFG.FONTS.mono}`;
      ctx.fillText("GET READY", 0, 102);
    }

    ctx.restore();
  }

  function drawEffects() {
    // Rising soft red steam puffs when a dial hits redline
    for (const sp of steamPuffs) {
      const t = clamp(sp.life / sp.maxLife, 0, 1);
      ctx.globalAlpha = t * 0.38;
      ctx.fillStyle = "#ff5872";
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const s of shockwaves) {
      const t = 1 - s.life / s.maxLife;
      const r = lerp(s.radius, s.targetRadius, 1 - Math.pow(1 - t, 3));
      ctx.globalAlpha = (1 - t) * 0.8;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width * (1 - t * 0.65);
      ctx.beginPath();
      ctx.arc(s.x !== undefined ? s.x : D.CENTER_X, s.y !== undefined ? s.y : D.CENTER_Y, Math.max(2, r), 0, TAU);
      ctx.stroke();
    }

    for (const p of particles) {
      const t = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.45 + 0.55 * t), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const f of floaters) {
      const a = clamp(f.life / f.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.font = `700 22px ${CFG.FONTS.display}`;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      if (f.subtext) {
        ctx.font = `700 14px ${CFG.FONTS.mono}`;
        ctx.fillStyle = C.white;
        ctx.fillText(f.subtext, f.x, f.y + 20);
      }
    }
    ctx.globalAlpha = 1;

    if (flashAlpha > 0 && flashColor) {
      ctx.globalAlpha = flashAlpha;
      ctx.fillStyle = flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  /* ------------------------------------------------------------------
   * Master Render Loop (60FPS Target, Zero Images)
   * ------------------------------------------------------------------ */
  function render() {
    buttons = [];

    ctx.save();
    if (shakeMag > 0.2) {
      ctx.translate((Math.random() - 0.5) * shakeMag * 2, (Math.random() - 0.5) * shakeMag * 2);
    }

    drawObservatoryBackground();
    if (state === STATES.PLAY) {
      if (!isPairOnlyMode()) {
        drawEnergyLinks();
        drawTachometer(true);
      }
      drawPlayHUD();
      // Sweep translucent eclipse shadow softly over the dials (under Top HUD Bar & Tide Banner)
      drawSweepingEclipseShadow();
      // Re-draw glowing outer rims on top so fairness & readability stay 100% crisp
      if (!isPairOnlyMode() && run.shadowEnabled) {
        const cov = getShadowCoverage(D.CENTER_X);
        if (cov > 0.08) {
          ctx.strokeStyle = `rgba(255, 235, 176, ${0.46 + cov * 0.42})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(D.CENTER_X, D.CENTER_Y, D.OUTER_RADIUS, 0, TAU);
          ctx.stroke();
        }
      }
      // Draw Top HUD Bar, Tide Banner & Bottom Legend cleanly above the shadow (no duplicate buttons)
      drawTopHUDBar();
      drawTideBanner();
      drawBottomLegend();
    } else {
      drawTachometer(false);
    }

    drawEffects();
    drawCountdownOverlay();

    if (state === STATES.MENU) drawMenuWindow();
    else if (state === STATES.HOW_TO_PLAY) drawHowToPlayWindow();
    else if (state === STATES.LEVELS) drawLevelsWindow();
    else if (state === STATES.WIN) drawWinWindow();
    else if (state === STATES.LOSE) drawLoseWindow();

    ctx.restore();

    const overDial =
      state === STATES.PLAY &&
      getActiveFlywheels().some((d) => d.containsPoint(pointer.x, pointer.y));
    canvas.style.cursor = pointer.hoveredId || overDial
      ? "pointer"
      : state === STATES.PLAY
      ? "crosshair"
      : "default";
  }

  /* ------------------------------------------------------------------
   * Input Handling
   * ------------------------------------------------------------------ */
  function toCanvasCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const rw = rect.width > 0 ? rect.width : W;
    const rh = rect.height > 0 ? rect.height : H;
    return {
      x: clamp((clientX - rect.left) * (W / rw), 0, W),
      y: clamp((clientY - rect.top) * (H / rh), 0, H)
    };
  }

  window.addEventListener("resize", () => {
    pointer.down = false;
    heldDial = null;
    heldKeys.clear();
  });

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
    pointer.down = true;
    heldDial = null;
    canvas.focus({ preventScroll: true });
    const pos = toCanvasCoords(e.clientX, e.clientY);
    updateHover(pos.x, pos.y);
    Sound.ensure();

    for (let i = buttons.length - 1; i >= 0; i--) {
      const btn = buttons[i];
      if (hitRect(pos.x, pos.y, btn)) {
        btn.onClick();
        return;
      }
    }

    if (state === STATES.PLAY) {
      // During 3-2-1 countdown, allow clicking only HUD buttons (checked above)
      if (run.countdown > 0) return;
      // Clicking or holding any active Flywheel dial cools it smoothly & slightly helps its partners
      for (const d of getActiveFlywheels()) {
        if (d.containsPoint(pos.x, pos.y)) {
          heldDial = d;
          coolFlywheel(d, CFG.FLYWHEEL.COOL_PER_CLICK);
          return;
        }
      }
      if (isPairOnlyMode()) {
        if (isFinaleMode()) {
          for (const d of getActiveFlywheels()) d.cool(9);
          energyLink.calmPulse = 1.0;
          Sound.coolVent();
          spawnBurst(W / 2, 382, "#38e2ff", 14, 55, 160, 0.42);
          spawnShockwave(48, 128, "#38e2ff", 3, 0.42, W / 2, 382);
          spawnFloater(W / 2, 316, "-9 RPM ALL", "CORE VENT", "#38e2ff");
        } else {
          heldDial = flywheel;
          coolFlywheel(flywheel, 8);
        }
        return;
      }
      handlePlayClick();
    }
  });

  window.addEventListener("pointerup", () => {
    pointer.down = false;
    heldDial = null;
  });

  window.addEventListener("keyup", (e) => {
    heldKeys.delete(e.key);
  });

  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();

    if (key === "m") {
      e.preventDefault();
      Sound.enabled = !Sound.enabled;
      if (Sound.enabled) Sound.uiClick();
      return;
    }

    if (key === "r") {
      if (state === STATES.PLAY || state === STATES.WIN || state === STATES.LOSE) {
        e.preventDefault();
        restartCurrentLevel();
      }
      return;
    }

    if (key === "escape") {
      if (state === STATES.HOW_TO_PLAY && returnState === STATES.PLAY) {
        e.preventDefault();
        Sound.uiClick();
        setState(STATES.PLAY);
        returnState = STATES.MENU;
      } else if (state !== STATES.MENU) {
        e.preventDefault();
        Sound.uiClick();
        setState(STATES.MENU);
      }
      return;
    }

    if (key === "1" || key === "2" || key === "3" || key === "4") {
      if (state === STATES.PLAY) {
        e.preventDefault();
        if (run.countdown > 0) return;
        const alreadyHeld = heldKeys.has(key);
        heldKeys.add(key);
        if (alreadyHeld) return; // hold-to-cool handles continuous cooling in update()
        const idx = Number(key) - 1;
        if (isQuadMode() || isFinaleMode()) {
          // Level 4 & Level 5: Keys 1, 2, 3, 4 control the 4 coupled dials directly
          if (idx >= 0 && idx < 4) {
            coolFlywheel(getActiveFlywheels()[idx], CFG.FLYWHEEL.COOL_PER_CLICK);
            run.keyFlash[idx] = 1.0;
          }
        } else if (isTriangleMode()) {
          // Level 3: simple controls — Keys 1, 2, 3 align/cool Dials 1, 2, 3 in the triangle
          if (idx >= 0 && idx < 3) {
            coolFlywheel(getActiveFlywheels()[idx], CFG.FLYWHEEL.COOL_PER_CLICK);
            run.keyFlash[idx] = 1.0;
          }
        } else if (isSplitLaneMode()) {
          // Level 2: simple controls — Key 1 cools Left Lane, Key 3 cools Right Lane (2/4 ignored or gentle)
          if (idx === 0) {
            coolFlywheel(flywheel, CFG.FLYWHEEL.COOL_PER_CLICK);
            run.keyFlash[0] = 1.0;
          } else if (idx === 2) {
            coolFlywheel(partnerFlywheel, CFG.FLYWHEEL.COOL_PER_CLICK);
            run.keyFlash[2] = 1.0;
          }
        } else if (isCenteredPairMode()) {
          // Level 1: 1 cools Dial A, 2 cools Dial B, 3-4 also help smoothly
          const target = idx % 2 === 0 ? flywheel : partnerFlywheel;
          coolFlywheel(target, CFG.FLYWHEEL.COOL_PER_CLICK);
          run.keyFlash[idx] = 1.0;
        } else {
          handlePlayClick(idx);
        }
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
   * Main Game Loop (dt <= 0.05s)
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
    skipCountdown: () => {
      run.countdown = 0;
      run.lastCountdownInt = 0;
      run.goFlash = 0;
    },
    restart: restartCurrentLevel,
    getUnlockedLevel: () => progress.unlockedLevel,
    isLevelUnlocked,
    getFlywheel: () => flywheel,
    getPartnerFlywheel: () => partnerFlywheel,
    getThirdFlywheel: () => thirdFlywheel,
    getFourthFlywheel: () => fourthFlywheel,
    getEnergyLink: () => ({ ...energyLink, sparkCount: linkSparks.length }),
    getShadowState: () => ({
      enabled: run.shadowEnabled,
      mode: run.shadowSweepMode,
      dialIndex: run.shadowDialIndex,
      x: run.shadowX,
      x2: run.shadowX2,
      speed: run.shadowSpeed,
      width: run.shadowWidth,
      centerCoverage: getShadowCoverage(D.CENTER_X)
    }),
    getRunSnapshot: () => ({
      state,
      level: currentLevelIndex + 1,
      targetScore: run.level.targetScore,
      flywheelRpm: flywheel.rpm,
      partnerRpm: partnerFlywheel.rpm,
      flywheelZone: flywheel.getZone(),
      linkStress: energyLink.stress,
      linkFlowDir: energyLink.flowDir,
      shadowEnabled: run.shadowEnabled,
      shadowSpeed: run.shadowSpeed,
      shadowX: run.shadowX,
      shadowBonuses: run.shadowBonuses,
      safeStreak: run.safeStreak,
      maxSafeStreak: run.maxSafeStreak,
      goldenSparklesActive: run.goldenSparklesActive,
      goldenSparkleCount: goldenSparkles.length,
      tideBurstActive: run.tideBurstActive > 0,
      countdown: run.countdown,
      overheatedDial: run.overheatedDial,
      loseReason: run.loseReason,
      tideState: run.tideState,
      tideDir: run.tideDir,
      tideSpeed: run.tideSpeed,
      tideTimer: run.tideTimer,
      tideWarning: run.tideTimer <= CFG.TIDE.WARN_BEFORE_FLIP,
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
