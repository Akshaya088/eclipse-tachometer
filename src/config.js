/* G1209 — Eclipse Tachometer Configuration */
(function (global) {
  "use strict";

  const STATES = Object.freeze({
    MENU: "MENU",
    HOW_TO_PLAY: "HOW-TO-PLAY",
    LEVELS: "LEVELS",
    PLAY: "PLAY",
    WIN: "WIN",
    LOSE: "LOSE"
  });

  const CONFIG = {
    TITLE: "G1209",
    SUBTITLE: "ECLIPSE TACHOMETER",
    VERSION: "REV 1.0",

    WIDTH: 1280,
    HEIGHT: 720,
    MAX_DT: 0.05,

    STATES,

    STORAGE_KEY: "g1209_eclipse_tachometer_v1",

    DIAL: {
      CENTER_X: 640,
      CENTER_Y: 368,
      OUTER_RADIUS: 252,
      RING_RADIUS: 214,
      RING_WIDTH: 26,
      SYNC_RADIUS: 174,
      CORE_RADIUS: 132,
      TIMER_RADIUS: 238,
      MINOR_TICKS: 72,
      MAJOR_TICKS: 12,
      MAX_RPM: 12000
    },

    COLORS: {
      bg: "#05070e",
      bgInner: "#0c1224",
      panel: "rgba(10, 16, 30, 0.84)",
      panelStrong: "rgba(8, 12, 24, 0.94)",
      panelBorder: "rgba(245, 185, 66, 0.28)",
      panelBorderCyan: "rgba(56, 226, 255, 0.28)",
      text: "#edf2fb",
      textMuted: "#8d9bb8",
      textDim: "#56637e",
      gold: "#f5b942",
      goldBright: "#ffe291",
      amber: "#ff8c2b",
      cyan: "#38e2ff",
      cyanSoft: "rgba(56, 226, 255, 0.24)",
      emerald: "#2ce69b",
      crimson: "#ff4466",
      crimsonDark: "rgba(255, 68, 102, 0.22)",
      needle: "#fff6dd",
      bezelLight: "#2a3550",
      bezelDark: "#0b101d"
    },

    SCORING: {
      PERFECT_BASE: 250,
      GOOD_BASE: 120,
      COMBO_STEP: 0.25,
      COMBO_MAX_MULT: 4.0,
      TIME_BONUS_PER_SEC: 18,
      INTEGRITY_BONUS: 200,
      HITSTOP_PERFECT: 0.065,
      HITSTOP_GOOD: 0.032,
      HITSTOP_MISS: 0.09
    },

    FONTS: {
      display: '"Bahnschrift", "Segoe UI", "Helvetica Neue", Arial, sans-serif',
      mono: '"Consolas", "Cascadia Mono", "Courier New", monospace'
    },

    /* 6 Hand-tuned Eclipse Missions */
    LEVELS: [
      {
        id: 1,
        code: "L-01",
        name: "FIRST CONTACT",
        tag: "CALIBRATION",
        speedRating: 1,
        description: "Steady clockwise sweep. Lock 6 golden gates.",
        targetLocks: 6,
        integrity: 4,
        timeLimit: 45,
        baseSpeed: 1.55,          // rad/s
        speedRamp: 0.14,          // +rad/s per lock
        reverseOnHit: false,
        surgeAmp: 0,              // sinusoidal speed modulation
        surgeFreq: 0,
        gateArc: 0.62,            // radians (~35.5 deg)
        minGateArc: 0.48,
        gateShrinkPerHit: 0.02,
        perfectRatio: 0.34,       // fraction of gateArc
        gateDriftSpeed: 0,        // rad/s
        redlineCount: 0,
        redlineArc: 0,
        redlineSpeed: 0
      },
      {
        id: 2,
        code: "L-02",
        name: "PENUMBRA DRIFT",
        tag: "REVERSE LOCK",
        speedRating: 2,
        description: "Needle reverses direction after every lock.",
        targetLocks: 8,
        integrity: 4,
        timeLimit: 50,
        baseSpeed: 1.85,
        speedRamp: 0.14,
        reverseOnHit: true,
        surgeAmp: 0,
        surgeFreq: 0,
        gateArc: 0.56,
        minGateArc: 0.40,
        gateShrinkPerHit: 0.02,
        perfectRatio: 0.32,
        gateDriftSpeed: 0,
        redlineCount: 0,
        redlineArc: 0,
        redlineSpeed: 0
      },
      {
        id: 3,
        code: "L-03",
        name: "TWIN CORONA",
        tag: "MOVING GATE",
        speedRating: 3,
        description: "Drifting corona gate with an active redline arc.",
        targetLocks: 10,
        integrity: 4,
        timeLimit: 55,
        baseSpeed: 2.05,
        speedRamp: 0.13,
        reverseOnHit: false,
        surgeAmp: 0.12,
        surgeFreq: 1.2,
        gateArc: 0.52,
        minGateArc: 0.36,
        gateShrinkPerHit: 0.018,
        perfectRatio: 0.31,
        gateDriftSpeed: 0.36,
        redlineCount: 1,
        redlineArc: 0.38,
        redlineSpeed: -0.45
      },
      {
        id: 4,
        code: "L-04",
        name: "SOLAR SHEAR",
        tag: "SURGE RPM",
        speedRating: 4,
        description: "Variable RPM surges demand sharp anticipation.",
        targetLocks: 12,
        integrity: 3,
        timeLimit: 58,
        baseSpeed: 2.2,
        speedRamp: 0.14,
        reverseOnHit: true,
        surgeAmp: 0.34,
        surgeFreq: 2.0,
        gateArc: 0.48,
        minGateArc: 0.33,
        gateShrinkPerHit: 0.016,
        perfectRatio: 0.30,
        gateDriftSpeed: -0.32,
        redlineCount: 1,
        redlineArc: 0.42,
        redlineSpeed: 0.62
      },
      {
        id: 5,
        code: "L-05",
        name: "UMBRA CASCADE",
        tag: "DUAL HAZARD",
        speedRating: 5,
        description: "Twin orbiting redlines and high-speed reversals.",
        targetLocks: 14,
        integrity: 3,
        timeLimit: 62,
        baseSpeed: 2.45,
        speedRamp: 0.15,
        reverseOnHit: true,
        surgeAmp: 0.28,
        surgeFreq: 2.4,
        gateArc: 0.45,
        minGateArc: 0.30,
        gateShrinkPerHit: 0.014,
        perfectRatio: 0.29,
        gateDriftSpeed: 0.48,
        redlineCount: 2,
        redlineArc: 0.34,
        redlineSpeed: -0.78
      },
      {
        id: 6,
        code: "L-06",
        name: "G1209 TOTALITY",
        tag: "FINAL PHASE",
        speedRating: 5,
        description: "Peak eclipse convergence. Zero margin for drift.",
        targetLocks: 16,
        integrity: 3,
        timeLimit: 68,
        baseSpeed: 2.65,
        speedRamp: 0.16,
        reverseOnHit: true,
        surgeAmp: 0.38,
        surgeFreq: 2.75,
        gateArc: 0.42,
        minGateArc: 0.27,
        gateShrinkPerHit: 0.013,
        perfectRatio: 0.28,
        gateDriftSpeed: -0.58,
        redlineCount: 2,
        redlineArc: 0.38,
        redlineSpeed: 0.92
      }
    ]
  };

  global.G1209_CONFIG = CONFIG;
})(window);
