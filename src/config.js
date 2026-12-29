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

    STORAGE_KEY: "g1209_eclipse_tachometer_v2",

    DIAL: {
      CENTER_X: 640,
      CENTER_Y: 418,
      OUTER_RADIUS: 220,
      RING_RADIUS: 186,
      RING_WIDTH: 24,
      SYNC_RADIUS: 150,
      CORE_RADIUS: 110,
      PENUMBRA_RADIUS: 256,
      UMBRA_GLOW_RADIUS: 138,
      TIMER_RADIUS: 207,
      MINOR_TICKS: 72,
      MAJOR_TICKS: 12,
      MAX_RPM: 12000
    },

    FLYWHEEL: {
      CENTER_X: 177,
      CENTER_Y: 284,
      PARTNER_X: 1103,
      PARTNER_Y: 284,
      RADIUS: 96,
      MIN_RPM: 0,
      MAX_RPM: 100,
      WARNING_RPM: 60,
      REDLINE_RPM: 85,
      START_RPM: 42,
      PARTNER_START_RPM: 36,
      COOL_PER_CLICK: 14,
      PARTNER_COOL_SHARE: 0.35, // calming one dial slightly helps its partner too
      HEAT_TRANSFER_THRESHOLD: 55, // when a dial gets hot, push heat to partner
      HEAT_TRANSFER_RATE: 0.22, // heat/sec fraction pushed to cooler partner
      COOL_DAMPING: 6.5,
      BASE_SPIN_RATE: 4.5,
      SPIN_RATE_STEP: 0.9
    },

    TIDE: {
      WARN_BEFORE_FLIP: 2.0,   // glow banner 2 seconds before tide reverses
      PULL_SMOOTHING: 5.5
    },

    COLORS: {
      bg: "#050811",
      bgMid: "#0b1224",
      bgHorizon: "#16213d",
      domeDark: "#060913",
      domeArch: "#18233d",
      domeTrim: "rgba(242, 193, 78, 0.30)",
      domeTrimSoft: "rgba(248, 250, 252, 0.12)",

      panel: "rgba(10, 15, 29, 0.88)",
      panelStrong: "rgba(8, 12, 24, 0.94)",
      panelBorder: "rgba(242, 193, 78, 0.36)",
      panelBorderWhite: "rgba(248, 250, 252, 0.24)",
      panelInner: "rgba(248, 250, 252, 0.08)",

      text: "#f8fafc",
      textSoft: "#e4ecf7",
      textMuted: "#b6c4dc",
      textDim: "#7e8faf",

      gold: "#f2c14e",
      goldBright: "#ffebb0",
      goldDeep: "#c9962b",
      white: "#ffffff",
      ivory: "#eef2f9",
      amber: "#f59e0b",
      emerald: "#3ad6a3",
      crimson: "#f05c6f",
      crimsonSoft: "rgba(240, 92, 111, 0.24)",
      needle: "#fffaf0",
      bezelLight: "#334160",
      bezelDark: "#0a0f1c"
    },

    SCORING: {
      PERFECT_BASE: 250,
      GOOD_BASE: 120,
      SAFE_ZONE_SCORE: 10,
      SAFE_ZONE_INTERVAL: 0.85,
      PENUMBRA_BONUS: 100,
      GATE_HITBOX_PADDING: 0.16, // forgiving extra radians around the gate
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

    /* =====================================================================
     * 5-LEVEL START CONFIGURATION TABLE (1 -> 2 -> 3 -> 4 -> 5 pyrometers)
     * Edit values here to tune starting RPMs, target scores, tides & shadows.
     * ===================================================================== */
    LEVEL_TABLE: [
      // id | name             | target | time | spin | startRpms              | tideSpd | flipSec | shadowMode   | shadowSpd | shadowW | integrity
      { id: 1, name: "FIRST CONTACT",  targetScore: 100,  timeLimit: 60, spinRate: 1.8, startRpms: [34],                tideSpeed: 0.08, tideFlipInterval: 14.0, shadowMode: "none",       shadowSpeed: 0,   shadowWidth: 220, integrity: 5 },
      { id: 2, name: "PENUMBRA DRIFT", targetScore: 250,  timeLimit: 60, spinRate: 2.8, startRpms: [38, 34],            tideSpeed: 0.24, tideFlipInterval: 5.5,  shadowMode: "horizontal", shadowSpeed: 68,  shadowWidth: 260, integrity: 5 },
      { id: 3, name: "TRIANGLE LOCK",  targetScore: 450,  timeLimit: 75, spinRate: 3.1, startRpms: [40, 36, 34],        tideSpeed: 0.36, tideFlipInterval: 4.8,  shadowMode: "single",     shadowSpeed: 110, shadowWidth: 235, integrity: 5 },
      { id: 4, name: "QUAD MATRIX",    targetScore: 700,  timeLimit: 85, spinRate: 3.3, startRpms: [40, 36, 38, 34],    tideSpeed: 0.44, tideFlipInterval: 3.8,  shadowMode: "dual",       shadowSpeed: 155, shadowWidth: 210, integrity: 5 },
      { id: 5, name: "G1209 TOTALITY", targetScore: 1000, timeLimit: 95, spinRate: 3.5, startRpms: [42, 38, 40, 36, 44], tideSpeed: 0.50, tideFlipInterval: 3.4,  shadowMode: "dual",       shadowSpeed: 175, shadowWidth: 220, integrity: 5 }
    ],

    /* 5 Hand-tuned Eclipse Observatory Levels (Level 1 unlocked by default) */
    LEVELS: [
      {
        id: 1,
        code: "LVL 1",
        name: "FIRST CONTACT",
        tag: "1 PYROMETER",
        targetScore: 100,
        speedRating: 1,
        pyrometerCount: 1,
        description: "1 central pyrometer. Slow tide, no shadows.",
        hint: "Click or press 1 to cool!",
        singleMode: true,
        shadowsEnabled: false,
        targetLocks: 6,
        integrity: 5,
        timeLimit: 60,
        baseSpeed: 1.0,
        speedRamp: 0.06,
        flywheelSpinRate: 1.8,     // very slow redline rise so new players win easily
        flywheelStartRpm: 34,
        reverseOnHit: false,
        surgeAmp: 0,
        surgeFreq: 0,
        gateArc: 0.92,
        minGateArc: 0.74,
        gateShrinkPerHit: 0.01,
        perfectRatio: 0.46,
        gateDriftSpeed: 0,
        redlineCount: 0,
        redlineArc: 0,
        redlineSpeed: 0,
        tideSpeed: 0.08,           // slow gentle tide
        tideFlipInterval: 14.0,
        shadowSpeed: 0,            // no sweeping shadow on Level 1
        shadowWidth: 220
      },
      {
        id: 2,
        code: "LVL 2",
        name: "PENUMBRA DRIFT",
        tag: "2 PYROMETERS",
        targetScore: 250,
        speedRating: 2,
        pyrometerCount: 2,
        description: "2 pyrometers on split lanes. Faster tide flips & shadow sweep.",
        hint: "Click or press 1 & 2 to cool!",
        splitLaneMode: true,
        shadowsEnabled: true,
        targetLocks: 8,
        integrity: 5,
        timeLimit: 60,
        baseSpeed: 1.5,
        speedRamp: 0.1,
        flywheelSpinRate: 2.8,
        flywheelStartRpm: 38,
        partnerStartRpm: 34,
        reverseOnHit: true,
        surgeAmp: 0,
        surgeFreq: 0,
        gateArc: 0.78,
        minGateArc: 0.60,
        gateShrinkPerHit: 0.015,
        perfectRatio: 0.42,
        gateDriftSpeed: 0,
        redlineCount: 0,
        redlineArc: 0,
        redlineSpeed: 0,
        tideSpeed: 0.24,           // faster tide pulls
        tideFlipInterval: 5.5,     // faster flips than Level 1 (14.0s)
        shadowSpeed: 68,           // slow horizontal penumbra shadow sweep
        shadowWidth: 260
      },
      {
        id: 3,
        code: "LVL 3",
        name: "TRIANGLE LOCK",
        tag: "3 PYROMETERS",
        targetScore: 450,
        speedRating: 3,
        pyrometerCount: 3,
        description: "3 coupled pyrometers in a triangle. Shadow sweeps 1 at a time.",
        hint: "Click or press 1, 2 & 3 to align!",
        triangleMode: true,
        shadowsEnabled: true,
        shadowSweepMode: "single", // sweeps across one dial at a time
        shadowDwellTime: 3.4,      // seconds per shadowed dial
        targetLocks: 10,
        integrity: 5,
        timeLimit: 75,
        baseSpeed: 1.9,
        speedRamp: 0.12,
        flywheelSpinRate: 3.1,
        flywheelStartRpm: 40,
        partnerStartRpm: 36,
        thirdStartRpm: 34,
        reverseOnHit: false,
        surgeAmp: 0.12,
        surgeFreq: 1.2,
        gateArc: 0.72,
        minGateArc: 0.54,
        gateShrinkPerHit: 0.014,
        perfectRatio: 0.40,
        gateDriftSpeed: 0.32,
        redlineCount: 1,
        redlineArc: 0.28,
        redlineSpeed: -0.45,
        tideSpeed: 0.36,           // stronger tide reversals than Level 2 (0.24)
        tideFlipInterval: 4.8,     // snappier reversals than Level 2 (5.5s)
        shadowSpeed: 110,
        shadowWidth: 235
      },
      {
        id: 4,
        code: "LVL 4",
        name: "QUAD MATRIX",
        tag: "4 PYROMETERS",
        targetScore: 700,
        speedRating: 4,
        pyrometerCount: 4,
        description: "4 coupled pyrometers in 2 rows. Quick flips & dual shadows.",
        hint: "Click or press 1, 2, 3 & 4 to cool!",
        quadMode: true,
        shadowsEnabled: true,
        shadowSweepMode: "dual",   // dual shadow waves at steady intervals
        targetLocks: 12,
        integrity: 5,
        timeLimit: 85,
        baseSpeed: 2.1,
        speedRamp: 0.13,
        flywheelSpinRate: 3.3,
        flywheelStartRpm: 40,
        partnerStartRpm: 36,
        thirdStartRpm: 38,
        fourthStartRpm: 34,
        reverseOnHit: true,
        surgeAmp: 0.32,
        surgeFreq: 2.0,
        gateArc: 0.68,
        minGateArc: 0.50,
        gateShrinkPerHit: 0.012,
        perfectRatio: 0.38,
        gateDriftSpeed: -0.28,
        redlineCount: 1,
        redlineArc: 0.30,
        redlineSpeed: 0.62,
        tideSpeed: 0.44,           // stronger tide than Level 3 (0.36)
        tideFlipInterval: 3.8,     // quick EBB/FLOOD flips (faster than Level 3's 4.8s)
        shadowSpeed: 155,          // steady dual shadow wave speed
        shadowWidth: 210
      },
      {
        id: 5,
        code: "LVL 5",
        name: "G1209 TOTALITY",
        tag: "5 PYROMETERS",
        targetScore: 1000,
        speedRating: 5,
        pyrometerCount: 5,
        description: "5 coupled pyrometers with center pyrometer #5. Tide bursts!",
        hint: "Keys 1–5 or click! Keep all 5 safe for streaks.",
        finaleMode: true,
        shadowsEnabled: true,
        shadowSweepMode: "dual",
        tideBurstEnabled: true,    // dynamic tide bursts!
        sparkleThreshold: 800,     // golden eclipse sparkles after passing 800 score
        targetLocks: 14,
        integrity: 5,
        timeLimit: 95,
        baseSpeed: 2.35,
        speedRamp: 0.14,
        flywheelSpinRate: 3.5,
        flywheelStartRpm: 42,
        partnerStartRpm: 38,
        thirdStartRpm: 40,
        fourthStartRpm: 36,
        fifthStartRpm: 44,
        reverseOnHit: true,
        surgeAmp: 0.34,
        surgeFreq: 2.45,
        gateArc: 0.64,
        minGateArc: 0.46,
        gateShrinkPerHit: 0.012,
        perfectRatio: 0.36,
        gateDriftSpeed: 0.38,
        redlineCount: 2,
        redlineArc: 0.24,
        redlineSpeed: -0.78,
        tideSpeed: 0.50,
        tideFlipInterval: 3.4,
        shadowSpeed: 175,
        shadowWidth: 220
      }
    ]
  };

  global.G1209_CONFIG = CONFIG;
})(window);
