"use strict";

(() => {
  const canvas = document.getElementById("gameCanvas");
  const context = canvas && canvas.getContext("2d");
  const appShell = document.getElementById("appShell");
  const video = document.getElementById("demoVideo");
  const videoFrame = document.getElementById("videoFrame");
  const videoPlaceholder = document.getElementById("videoPlaceholder");
  const videoControls = document.getElementById("videoControls");
  const videoStatus = document.getElementById("videoStatus");
  const chapterDetailLabel = document.getElementById("chapterDetailLabel");
  const chapterDetailCopy = document.getElementById("chapterDetailCopy");
  const settingsStatus = document.getElementById("settingsStatus");
  const hudPreviewScreen = document.getElementById("hudPreviewScreen");
  const flywheelList = document.getElementById("flywheelList");
  const environmentStationGrid = document.getElementById("environmentStationGrid");
  const environmentStage = document.getElementById("environmentStage");
  const tachometerTicks = document.getElementById("tachometerTicks");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const pauseActionStatus = document.getElementById("pauseActionStatus");
  const resumePreviewButton = document.getElementById("resumePreviewButton");
  const manualControlPanel = document.getElementById("manualControlPanel");
  const manualControlDirection = document.getElementById("manualControlDirection");
  const manualControlStatus = document.getElementById("manualControlStatus");
  const manualControlStatusTitle = document.getElementById("manualControlStatusTitle");
  const manualControlStatusDetail = document.getElementById("manualControlStatusDetail");
  const manualControlFeedback = document.getElementById("manualControlFeedback");
  const selectedFlywheelDirection = document.getElementById("selectedFlywheelDirection");
  const gameplayStateOverlay = document.getElementById("gameplayStateOverlay");
  const environmentGameplayPanel = document.getElementById("environmentGameplayPanel");
  const verifyMissionButtons = document.querySelectorAll('[data-game-action="verify-objective"]');
  const launchLevelButton = document.getElementById("launchLevelButton");
  const scoreHistoryList = document.getElementById("scoreHistoryList");
  const scoreHistoryStatus = document.getElementById("scoreHistoryStatus");
  const levelTargetInstructionList = document.getElementById("levelTargetInstructionList");
  const liveScoreHistoryPanel = document.getElementById("liveScoreHistoryPanel");
  const liveScoreHistoryList = document.getElementById("liveScoreHistoryList");
  const scoreAwardToast = document.getElementById("scoreAwardToast");
  const scoreAwardToastText = document.getElementById("scoreAwardToastText");

  if (
    !canvas || !context || !appShell || !video || !videoFrame || !videoPlaceholder
    || !videoControls || !videoStatus || !chapterDetailLabel || !chapterDetailCopy
    || !hudPreviewScreen || !flywheelList || !environmentStationGrid || !environmentStage
    || !tachometerTicks || !pauseOverlay
    || !pauseActionStatus || !resumePreviewButton || !manualControlPanel
    || !manualControlDirection || !manualControlStatus || !manualControlStatusTitle
    || !manualControlStatusDetail || !manualControlFeedback || !selectedFlywheelDirection
    || !gameplayStateOverlay || !environmentGameplayPanel || verifyMissionButtons.length !== 2
    || !launchLevelButton || !scoreHistoryList || !scoreHistoryStatus
    || !levelTargetInstructionList
    || !liveScoreHistoryPanel || !liveScoreHistoryList
    || !scoreAwardToast || !scoreAwardToastText
  ) {
    throw new Error("Eclipse Tachometer could not initialize its interface.");
  }

  const TAU = Math.PI * 2;
  const SPEED_ADJUSTMENT_STEP = 100;
  const LEVEL_ONE_SPEED_STEP = 5;
  const MAX_FLYWHEEL_ANGULAR_SPEED = 1.8;
  const NETWORK_STABILITY_TARGET = 85;
  const REDLINE_FAILURE_DURATION_MS = 4000;
  const NETWORK_FAILURE_DURATION_MS = 6000;
  const LIVE_SCORE_HISTORY_LIMIT = 5;
  const LEVEL_ONE_STABILITY_DURATION_MS = 5000;
  const MAX_GAMEPLAY_EVENTS = 500;
  const SCORE_HISTORY_STORAGE_KEY = "eclipse-tachometer-score-history";
  const SCORE_HISTORY_VERSION = 2;
  const LEVEL_ONE_ID = "solar-calibration";
  const LEVEL_ONE_PROGRESS_VERSION = 1;
  const LEVEL_FOUR_ID = "tidal-reversal";
  const LEVEL_FIVE_ID = "orbital-synchronization";
  const SCORING_RULES = Object.freeze({
    accurateAdjustment: Object.freeze({ points: 20, label: "ACCURATE ADJUSTMENT" }),
    safetyRecovery: Object.freeze({ points: 30, label: "SAFETY RECOVERED" }),
    networkStabilized: Object.freeze({ points: 40, label: "NETWORK STABLE" }),
    objectiveCompletion: Object.freeze({ points: 100, label: "OBJECTIVE COMPLETED" }),
    levelCompletion: Object.freeze({ points: 150, label: "LEVEL COMPLETED" })
  });
  const PERFORMANCE_RATINGS = Object.freeze([
    Object.freeze({ rating: "S", label: "Excellent", minimumRatio: 0.85 }),
    Object.freeze({ rating: "A", label: "Very Good", minimumRatio: 0.7 }),
    Object.freeze({ rating: "B", label: "Good", minimumRatio: 0.55 }),
    Object.freeze({ rating: "C", label: "Needs Improvement", minimumRatio: 0 })
  ]);
  const SCORE_CATEGORY_LABELS = Object.freeze({
    accurateAdjustment: "Accurate adjustments",
    safetyRecovery: "Safety recoveries",
    networkStabilized: "Network stabilization",
    objectiveCompletion: "Objective completion",
    levelCompletion: "Level completion"
  });
  const GAMEPLAY_TRANSITIONS = Object.freeze({
    READY: Object.freeze(["PLAYING"]),
    PLAYING: Object.freeze(["PAUSED", "FAILED", "COMPLETED", "READY"]),
    PAUSED: Object.freeze(["PLAYING", "READY"]),
    FAILED: Object.freeze(["READY"]),
    COMPLETED: Object.freeze(["READY"])
  });
  const VIDEO_SOURCE = video.dataset.videoSrc;
  const VIDEO_POSTER = video.dataset.posterSrc;
  const VIDEO_AVAILABLE = video.dataset.videoAvailable === "true";
  const VIDEO_POSTER_AVAILABLE = video.dataset.posterAvailable === "true";
  const VIDEO_SCREEN_ID = "demoScreen";
  const ENVIRONMENT_SCREEN_ID = "environmentPreviewScreen";
  const STAR_LAYER_SETTINGS = [
    { count: 92, minRadius: 0.35, maxRadius: 0.8, speed: 2, brightness: 0.22, twinkle: 0.08, parallax: 2, glow: 0 },
    { count: 48, minRadius: 0.75, maxRadius: 1.35, speed: 5, brightness: 0.32, twinkle: 0.18, parallax: 5, glow: 3 },
    { count: 20, minRadius: 1.3, maxRadius: 2.2, speed: 9, brightness: 0.48, twinkle: 0.28, parallax: 9, glow: 6 }
  ];
  const PARTICLE_COUNT = 34;
  const ORBITAL_PARTICLE_COUNT = 7;
  const NEBULA_PAD = 72;
  const NEBULA_PIXEL_RATIO = 0.75;
  const NEBULA_LAYER_SETTINGS = [
    { color: "rgba(98, 48, 177, 0.32)", x: 0.19, y: 0.42, size: 0.68, alpha: 0.88, drift: 0.045, phase: 0.1, parallax: 0.8 },
    { color: "rgba(29, 88, 184, 0.27)", x: 0.78, y: 0.55, size: 0.62, alpha: 0.82, drift: 0.033, phase: 2.1, parallax: 1.25 },
    { color: "rgba(20, 151, 177, 0.13)", x: 0.48, y: 0.35, size: 0.43, alpha: 0.73, drift: 0.052, phase: 4.1, parallax: 1.6 },
    { color: "rgba(168, 70, 155, 0.12)", x: 0.88, y: 0.3, size: 0.38, alpha: 0.68, drift: 0.027, phase: 5.3, parallax: 2 }
  ];
  const STORAGE_KEY = "eclipse-tachometer-settings";
  const HOME_SCREEN_ID = "homeScreen";
  const DEFAULT_SETTINGS = Object.freeze({
    musicEnabled: true,
    effectsEnabled: true,
    musicVolume: 60,
    effectsVolume: 75,
    reducedMotion: false
  });
  const LEVELS = Object.freeze([
    { number: 1, name: "Solar Calibration", description: "Learn basic tachometer control.", difficulty: "Easy", targetScore: 500 },
    { number: 2, name: "Dual Orbit Challenge", description: "Manage two flywheels.", difficulty: "Medium", targetScore: 1000 },
    { number: 3, name: "Penumbra Shift", description: "Adapt to moving solar shadows.", difficulty: "Medium", targetScore: 1500 },
    { number: 4, name: "Tidal Reversal", description: "Handle changing tidal currents.", difficulty: "Hard", targetScore: 2000 },
    { number: 5, name: "Orbital Synchronization", description: "Coordinate three coupled flywheels.", difficulty: "Hard", targetScore: 2500 },
    { number: 6, name: "Eclipse Master", description: "Gameplay is not implemented; this level is unavailable.", difficulty: "Expert", targetScore: 3500 }
  ]);
  function getLevelTargetScore(levelNumber) {
    const level = LEVELS.find((item) => item.number === levelNumber);
    if (!level) {
      throw new Error(`Unknown Eclipse Tachometer level: ${levelNumber}`);
    }
    return level.targetScore;
  }

  function getTargetScoreObjectiveLabel(levelNumber) {
    return `Reach the ${getLevelTargetScore(levelNumber).toLocaleString("en-US")}-point target`;
  }
  levelTargetInstructionList.textContent = LEVELS
    .map((level) => level.targetScore.toLocaleString("en-US"))
    .join(", ");

  const FLYWHEELS = [
    {
      id: "A",
      name: "FLYWHEEL A",
      rotationAngle: 0,
      angularSpeed: 0,
      direction: "clockwise",
      currentSpeed: 1460,
      maxSpeed: 4000,
      safeMin: 900,
      safeLimit: 1850,
      redlineLimit: 2600,
      status: "safe",
      selected: true,
      spokeCount: 6,
      outerMarkCount: 0,
      outerMetal: "#bac7d5",
      rotorMetal: "#526c82",
      innerMetal: "#1d3448",
      centerGlow: "#68e9ff"
    },
    {
      id: "B",
      name: "FLYWHEEL B",
      rotationAngle: 0.4,
      angularSpeed: 0,
      direction: "counterclockwise",
      currentSpeed: 2080,
      maxSpeed: 4000,
      safeMin: 1000,
      safeLimit: 1950,
      redlineLimit: 2800,
      status: "caution",
      selected: false,
      spokeCount: 8,
      outerMarkCount: 0,
      outerMetal: "#68788d",
      rotorMetal: "#354b64",
      innerMetal: "#16283e",
      centerGlow: "#679dff"
    },
    {
      id: "C",
      name: "FLYWHEEL C",
      rotationAngle: 1.1,
      angularSpeed: 0,
      direction: "clockwise",
      currentSpeed: 2880,
      maxSpeed: 4000,
      safeMin: 1200,
      safeLimit: 2250,
      redlineLimit: 3000,
      status: "critical",
      selected: false,
      spokeCount: 6,
      outerMarkCount: 24,
      outerMetal: "#beb5d1",
      rotorMetal: "#7a6a93",
      innerMetal: "#302743",
      centerGlow: "#bd8cff"
    }
  ];
  const FLYWHEEL_STATUS_COLORS = Object.freeze({
    safe: "#71edb7",
    caution: "#f0d477",
    critical: "#ff8299"
  });
  const LEVEL_ONE_CONFIG = Object.freeze({
    targetScore: getLevelTargetScore(1),
    flywheelId: "A",
    initialSpeed: 30,
    minSpeed: 0,
    maxSpeed: 100,
    safeMin: 20,
    safeLimit: 70,
    cautionLimit: 85,
    redlineLimit: 100,
    initialDirection: "clockwise",
    speedStep: LEVEL_ONE_SPEED_STEP,
    stabilityDurationMs: LEVEL_ONE_STABILITY_DURATION_MS
  });
  const LEVEL_ONE_OBJECTIVES = Object.freeze([
    Object.freeze({ id: "start", label: "Start Flywheel A manually" }),
    Object.freeze({ id: "adjust", label: "Adjust speed with the manual controls" }),
    Object.freeze({ id: "safe-range", label: "Bring Flywheel A into its safe range" }),
    Object.freeze({ id: "stability", label: "Pass the safe-operation stability check" }),
    Object.freeze({ id: "target-score", label: getTargetScoreObjectiveLabel(1) })
  ]);
  const LEVEL_ONE_FLYWHEELS = [FLYWHEELS[0]];
  const LEVEL_TWO_ID = "dual-orbit-challenge";
  const LEVEL_THREE_ID = "penumbra-shift";
  const LEVEL_TWO_CONFIG = Object.freeze({
    targetScore: getLevelTargetScore(2),
    speedStep: LEVEL_ONE_SPEED_STEP,
    stabilityDurationMs: LEVEL_ONE_STABILITY_DURATION_MS,
    flywheels: Object.freeze([
      Object.freeze({
        id: "A",
        initialSpeed: 35,
        minSpeed: 0,
        maxSpeed: 100,
        safeMin: 20,
        safeLimit: 70,
        cautionLimit: 85,
        redlineLimit: 100,
        initialDirection: "clockwise"
      }),
      Object.freeze({
        id: "B",
        initialSpeed: 45,
        minSpeed: 0,
        maxSpeed: 100,
        safeMin: 20,
        safeLimit: 70,
        cautionLimit: 85,
        redlineLimit: 100,
        initialDirection: "counterclockwise"
      })
    ])
  });
  const LEVEL_TWO_OBJECTIVES = Object.freeze([
    Object.freeze({ id: "start", label: "Start Flywheels A and B manually" }),
    Object.freeze({ id: "adjust-a", label: "Adjust Flywheel A manually" }),
    Object.freeze({ id: "adjust-b", label: "Adjust Flywheel B manually" }),
    Object.freeze({ id: "safe-ranges", label: "Bring both flywheels into their safe ranges" }),
    Object.freeze({ id: "network-stable", label: "Verify stable network operation" }),
    Object.freeze({ id: "stability", label: "Pass the dual-flywheel stability check" }),
    Object.freeze({ id: "target-score", label: getTargetScoreObjectiveLabel(2) })
  ]);
  const LEVEL_TWO_FLYWHEELS = [FLYWHEELS[0], FLYWHEELS[1]];
  const LEVEL_THREE_CONFIG = Object.freeze({
    targetScore: getLevelTargetScore(3),
    speedStep: LEVEL_ONE_SPEED_STEP,
    stabilityDurationMs: LEVEL_ONE_STABILITY_DURATION_MS,
    penumbraCycleDurationMs: 30000,
    flywheels: Object.freeze([
      Object.freeze({
        id: "A",
        initialSpeed: 40,
        minSpeed: 0,
        maxSpeed: 100,
        safeMin: 20,
        safeLimit: 70,
        cautionLimit: 85,
        redlineLimit: 100,
        initialDirection: "clockwise"
      }),
      Object.freeze({
        id: "B",
        initialSpeed: 50,
        minSpeed: 0,
        maxSpeed: 100,
        safeMin: 20,
        safeLimit: 70,
        cautionLimit: 85,
        redlineLimit: 100,
        initialDirection: "counterclockwise"
      })
    ])
  });
  const LEVEL_THREE_OBJECTIVES = Object.freeze([
    Object.freeze({ id: "start", label: "Start Penumbra Shift manually" }),
    Object.freeze({ id: "adjust-a", label: "Select and adjust Flywheel A" }),
    Object.freeze({ id: "adjust-b", label: "Select and adjust Flywheel B" }),
    Object.freeze({ id: "safe-ranges", label: "Bring both flywheels into their safe ranges" }),
    Object.freeze({ id: "observe-shadow", label: "Observe the moving penumbral shadow" }),
    Object.freeze({ id: "respond-pressure", label: "Respond to changing environmental pressure" }),
    Object.freeze({ id: "network-stable", label: "Maintain network stability" }),
    Object.freeze({ id: "stability", label: "Complete the stability verification" }),
    Object.freeze({ id: "target-score", label: getTargetScoreObjectiveLabel(3) })
  ]);
  const LEVEL_THREE_FLYWHEELS = [FLYWHEELS[0], FLYWHEELS[1]];
  const LEVEL_FOUR_CONFIG = Object.freeze({
    targetScore: getLevelTargetScore(4),
    speedStep: LEVEL_ONE_SPEED_STEP,
    stabilityDurationMs: LEVEL_ONE_STABILITY_DURATION_MS,
    ebbDurationMs: 20000,
    transitionDurationMs: 3000,
    floodDurationMs: 20000,
    responsePressureThreshold: 55,
    minimumStablePhaseMs: 1000,
    flywheels: Object.freeze([
      Object.freeze({
        id: "A",
        initialSpeed: 45,
        minSpeed: 0,
        maxSpeed: 100,
        safeMin: 20,
        safeLimit: 70,
        cautionLimit: 85,
        redlineLimit: 100,
        initialDirection: "clockwise"
      }),
      Object.freeze({
        id: "B",
        initialSpeed: 55,
        minSpeed: 0,
        maxSpeed: 100,
        safeMin: 20,
        safeLimit: 70,
        cautionLimit: 85,
        redlineLimit: 100,
        initialDirection: "counterclockwise"
      })
    ])
  });
  const LEVEL_FOUR_OBJECTIVES = Object.freeze([
    Object.freeze({ id: "start", label: "Start Tidal Reversal manually" }),
    Object.freeze({ id: "adjust-a", label: "Select and adjust Flywheel A" }),
    Object.freeze({ id: "adjust-b", label: "Select and adjust Flywheel B" }),
    Object.freeze({ id: "safe-ranges", label: "Bring both flywheels into their safe ranges" }),
    Object.freeze({ id: "observe-ebb", label: "Observe the EBB CURRENT phase" }),
    Object.freeze({ id: "observe-flood", label: "Observe the FLOOD CURRENT phase" }),
    Object.freeze({ id: "respond-pressure", label: "Respond to tidal pressure changes" }),
    Object.freeze({ id: "network-stable", label: "Maintain network stability during the tidal cycle" }),
    Object.freeze({ id: "stability", label: "Complete stability verification" }),
    Object.freeze({ id: "target-score", label: getTargetScoreObjectiveLabel(4) })
  ]);
  const LEVEL_FOUR_FLYWHEELS = [FLYWHEELS[0], FLYWHEELS[1]];
  const LEVEL_FIVE_CONFIG = Object.freeze({
    targetScore: getLevelTargetScore(5),
    speedStep: LEVEL_ONE_SPEED_STEP,
    stabilityDurationMs: LEVEL_ONE_STABILITY_DURATION_MS,
    synchronizationTolerance: 5,
    minimumSynchronizationScore: 75,
    synchronizationTargets: Object.freeze([
      Object.freeze({ id: "A", speed: 50, direction: "clockwise" }),
      Object.freeze({ id: "B", speed: 55, direction: "counterclockwise" }),
      Object.freeze({ id: "C", speed: 45, direction: "clockwise" })
    ]),
    flywheels: Object.freeze([
      Object.freeze({
        id: "A",
        initialSpeed: 40,
        minSpeed: 0,
        maxSpeed: 100,
        safeMin: 20,
        safeLimit: 70,
        cautionLimit: 85,
        redlineLimit: 100,
        initialDirection: "clockwise"
      }),
      Object.freeze({
        id: "B",
        initialSpeed: 50,
        minSpeed: 0,
        maxSpeed: 100,
        safeMin: 20,
        safeLimit: 70,
        cautionLimit: 85,
        redlineLimit: 100,
        initialDirection: "counterclockwise"
      }),
      Object.freeze({
        id: "C",
        initialSpeed: 35,
        minSpeed: 0,
        maxSpeed: 100,
        safeMin: 20,
        safeLimit: 70,
        cautionLimit: 85,
        redlineLimit: 100,
        initialDirection: "clockwise"
      })
    ])
  });
  const LEVEL_FIVE_OBJECTIVES = Object.freeze([
    Object.freeze({ id: "start", label: "Start Orbital Synchronization manually" }),
    Object.freeze({ id: "adjust-a", label: "Select and adjust Flywheel A" }),
    Object.freeze({ id: "adjust-b", label: "Select and adjust Flywheel B" }),
    Object.freeze({ id: "adjust-c", label: "Select and adjust Flywheel C" }),
    Object.freeze({ id: "safe-ranges", label: "Bring all three flywheels into safe ranges" }),
    Object.freeze({ id: "configure-network", label: "Configure the three-flywheel network manually" }),
    Object.freeze({ id: "synchronized", label: "Achieve the required synchronization state" }),
    Object.freeze({ id: "network-stable", label: "Maintain network stability" }),
    Object.freeze({ id: "stability", label: "Complete stability verification" }),
    Object.freeze({ id: "target-score", label: getTargetScoreObjectiveLabel(5) })
  ]);
  const LEVEL_FIVE_FLYWHEELS = [FLYWHEELS[0], FLYWHEELS[1], FLYWHEELS[2]];
  for (const flywheel of FLYWHEELS) {
    synchronizeFlywheelAngularSpeed(flywheel);
  }

  const HUD_PREVIEW_SCORE = Object.freeze({
    current: 250,
    target: getLevelTargetScore(1)
  });
  const TUTORIAL_CHAPTERS = Object.freeze([
    {
      title: "GAME INTRODUCTION",
      description: "Explore the observatory and learn how coupled flywheels create the orbit-balancing challenge."
    },
    {
      title: "UNDERSTANDING TACHOMETERS",
      description: "Read RPM indicators and keep each flywheel within its designated safe operating zone."
    },
    {
      title: "MANUAL CONTROLS",
      description: "Select a flywheel and use the Observatory controls to change its speed in 100 RPM steps or reverse its direction. Keys 1–3 select; Arrow Up/Down adjust speed; R reverses direction."
    },
    {
      title: "EARNING POINTS",
      description: "Earn points for meaningful safe-range adjustments, safety recovery, network stabilization, and manually verified objectives."
    },
    {
      title: "LEVEL PROGRESSION",
      description: "Score targets are benchmarks, not unlock conditions. Complete each level objective manually to progress."
    },
    {
      title: "WINNING THE GAME",
      description: "Manually satisfy every objective and verify it yourself. Scores never complete objectives or levels automatically."
    }
  ]);
  const starLayers = STAR_LAYER_SETTINGS.map((layer) => ({
    ...layer,
    stars: []
  }));
  const particles = [];
  const shootingStars = [];
  const orbitalParticles = [];
  const eclipseRays = [];
  const screenHistory = [];
  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const nebulaLayers = NEBULA_LAYER_SETTINGS.map((layer) => {
    const layerCanvas = document.createElement("canvas");
    const layerContext = layerCanvas.getContext("2d");
    if (!layerContext) {
      throw new Error("Eclipse Tachometer could not initialize its nebula canvas.");
    }
    return { ...layer, canvas: layerCanvas, context: layerContext };
  });
  const eclipseCanvas = document.createElement("canvas");
  const eclipseContext = eclipseCanvas.getContext("2d");
  if (!eclipseContext) {
    throw new Error("Eclipse Tachometer could not initialize its eclipse canvas.");
  }

  let width = 0;
  let height = 0;
  let observatoryStageTop = 0;
  let observatoryStageHeight = 0;
  let pixelRatio = 1;
  let eclipseRadius = 0;
  let eclipseCanvasSize = 0;
  let previousTime = 0;
  let elapsedTime = 0;
  let tidalVisualElapsed = 0;
  let animationFrameId = 0;
  let currentScreenId = HOME_SCREEN_ID;
  let briefingLevelNumber = 1;
  let settings = { ...DEFAULT_SETTINGS };
  let audioManager = null;
  let visualEffects = null;
  let environmentFeedbackState = null;
  let presentedTerminalFeedback = "";
  let pointerTargetX = 0;
  let pointerTargetY = 0;
  let parallaxX = 0;
  let parallaxY = 0;
  let videoLoadState = "unchecked";
  let pauseReturnFocus = null;
  let gameplayMode = "preview";
  let gameplayState = "READY";
  let gameplayFailureReason = "";
  let gameplayFailureDetails = null;
  let gameplayPausedByNavigation = false;
  let gameplayLevelNumber = 1;
  let previewFlywheelStates = null;
  let scoreHistoryNotice = "";
  let levelOneCompletionRecord = null;
  let levelTwoCompletionRecord = null;
  let levelThreeCompletionRecord = null;
  let levelFourCompletionRecord = null;
  let completedScoreSummaries = readSavedScoreHistory();
  let scoreToastTimeoutId = 0;
  let scoreToastEntries = [];
  let scoreToastLastAt = 0;
  let completionAnimationKey = "";
  let completionAnimationFrameId = 0;
  let gameplaySession = createGameplaySession();

  function createGameplaySession() {
    const pointsByCategory = {};
    for (const category of Object.keys(SCORING_RULES)) {
      pointsByCategory[category] = 0;
    }

    const level = LEVELS.find((item) => item.number === gameplayLevelNumber);
    if (!level) {
      throw new Error(`Unknown Eclipse Tachometer level: ${gameplayLevelNumber}`);
    }

    return {
      elapsedMs: 0,
      safeOperationMs: 0,
      redlineTimes: new Map(FLYWHEELS.map((flywheel) => [flywheel.id, 0])),
      networkCriticalMs: 0,
      uiRefreshMs: 0,
      events: [],
      previousConditions: null,
      manualSpeedAdjustments: 0,
      manuallyAdjustedFlywheelIds: new Set(),
      safeRangeEnteredAfterAdjustment: false,
      safeRangeEnteredFlywheelIds: new Set(),
      stabilityCheckActive: false,
      stabilityCheckMs: 0,
      stabilityCheckCompleted: false,
      respondedToPenumbra: false,
      respondedToTidalPressure: false,
      tidalObservedPhases: new Set(),
      tidalStableMsByPhase: new Map([
        ["EBB CURRENT", 0],
        ["FLOOD CURRENT", 0]
      ]),
      levelThreeResultsVisible: false,
      levelFourCompletionVerified: false,
      levelFourResultsVisible: false,
      levelFiveCompletionVerified: false,
      levelFiveResultsVisible: false,
      levelFiveSummary: null,
      score: 0,
      targetScore: level.targetScore,
      pointsByCategory,
      scoringEvents: [],
      scoringEventKeys: new Set(),
      completedScoringObjectives: new Map(),
      performanceRating: null,
      scoreSummarySaved: false,
      completionSummaryPersisted: false,
      completionSummary: null
    };
  }

  function isValidScoreSummary(summary) {
    if (
      !summary
      || typeof summary !== "object"
      || !Number.isInteger(summary.levelNumber)
      || !LEVELS.some((level) => level.number === summary.levelNumber)
      || typeof summary.levelName !== "string"
      || !Number.isInteger(summary.finalScore)
      || summary.finalScore < 0
      || !Number.isInteger(summary.targetScore)
      || summary.targetScore <= 0
      || !PERFORMANCE_RATINGS.some((rating) => rating.rating === summary.performanceRating)
      || typeof summary.completedAt !== "string"
      || Number.isNaN(Date.parse(summary.completedAt))
      || !Array.isArray(summary.completedObjectives)
      || !summary.completedObjectives.every((objective) => typeof objective === "string")
      || !Array.isArray(summary.scoringEvents)
      || !summary.pointsByCategory
      || typeof summary.pointsByCategory !== "object"
    ) {
      return false;
    }

    let categoryTotal = 0;
    for (const category of Object.keys(SCORING_RULES)) {
      const points = summary.pointsByCategory[category];
      if (!Number.isInteger(points) || points < 0) {
        return false;
      }
      categoryTotal += points;
    }
    if (categoryTotal !== summary.finalScore) {
      return false;
    }

    const eventKeys = new Set();
    const eventTotals = {};
    for (const category of Object.keys(SCORING_RULES)) {
      eventTotals[category] = 0;
    }
    let eventScore = 0;
    for (const event of summary.scoringEvents) {
      if (
        !event
        || typeof event !== "object"
        || typeof event.eventKey !== "string"
        || eventKeys.has(event.eventKey)
        || !Object.prototype.hasOwnProperty.call(SCORING_RULES, event.category)
        || event.points !== SCORING_RULES[event.category].points
        || typeof event.reason !== "string"
        || !Number.isInteger(event.elapsedMs)
      ) {
        return false;
      }
      eventKeys.add(event.eventKey);
      eventTotals[event.category] += event.points;
      eventScore += event.points;
    }
    return eventScore === summary.finalScore
      && Object.keys(SCORING_RULES).every(
        (category) => eventTotals[category] === summary.pointsByCategory[category]
      );
  }

  function isValidLevelOneCompletionRecord(record) {
    if (
      !isValidScoreSummary(record)
      || record.levelNumber !== 1
      || record.levelId !== LEVEL_ONE_ID
      || record.levelName !== "Solar Calibration"
      || record.targetScore !== 500
      || record.finalScore < record.targetScore
      || record.completionStatus !== "VERIFIED"
      || record.levelUnlockStatus !== "LEVEL_2_UNLOCKED"
      || record.stabilityCheckCompleted !== true
      || record.networkStatus !== "SAFE"
      || !Number.isInteger(record.networkStability)
      || record.networkStability < NETWORK_STABILITY_TARGET
      || record.networkStability > 100
      || !Number.isFinite(record.flywheelFinalSpeed)
      || record.flywheelFinalSpeed < LEVEL_ONE_CONFIG.safeMin
      || record.flywheelFinalSpeed > LEVEL_ONE_CONFIG.safeLimit
      || !Array.isArray(record.unlockedLevelIds)
      || record.unlockedLevelIds.length !== 2
      || record.unlockedLevelIds[0] !== 1
      || record.unlockedLevelIds[1] !== 2
      || !Array.isArray(record.completedObjectiveIds)
      || record.completedObjectiveIds.length !== LEVEL_ONE_OBJECTIVES.length
      || !Array.isArray(record.completedObjectives)
      || record.completedObjectives.length !== LEVEL_ONE_OBJECTIVES.length
      || record.performanceRating !== getPerformanceRating(
        record.finalScore,
        record.targetScore
      ).rating
    ) {
      return false;
    }

    return LEVEL_ONE_OBJECTIVES.every((objective, index) =>
      record.completedObjectiveIds[index] === objective.id
      && record.completedObjectives[index] === objective.label
    );
  }

  function isValidLevelTwoCompletionRecord(record) {
    const flywheelIds = ["A", "B"];
    const levelThreeUnlocked = record
      && record.levelUnlockStatus === "LEVEL_3_UNLOCKED"
      && Array.isArray(record.unlockedLevelIds)
      && record.unlockedLevelIds.length === 3
      && record.unlockedLevelIds[0] === 1
      && record.unlockedLevelIds[1] === 2
      && record.unlockedLevelIds[2] === 3;
    const phaseFourteenRecord = record
      && record.levelUnlockStatus === "LEVEL_3_LOCKED"
      && Array.isArray(record.unlockedLevelIds)
      && record.unlockedLevelIds.length === 2
      && record.unlockedLevelIds[0] === 1
      && record.unlockedLevelIds[1] === 2;
    if (
      !isValidScoreSummary(record)
      || record.levelNumber !== 2
      || record.levelId !== LEVEL_TWO_ID
      || record.levelName !== "Dual Orbit Challenge"
      || record.targetScore !== LEVEL_TWO_CONFIG.targetScore
      || record.finalScore < record.targetScore
      || record.completionStatus !== "VERIFIED"
      || !(levelThreeUnlocked || phaseFourteenRecord)
      || record.stabilityCheckCompleted !== true
      || record.networkStatus !== "SAFE"
      || !Number.isInteger(record.networkStability)
      || record.networkStability < NETWORK_STABILITY_TARGET
      || record.networkStability > 100
      || !record.flywheelFinalSpeeds
      || !record.flywheelFinalStatuses
      || !Array.isArray(record.activeFlywheelIds)
      || record.activeFlywheelIds.length !== flywheelIds.length
      || !Array.isArray(record.completedObjectiveIds)
      || record.completedObjectiveIds.length !== LEVEL_TWO_OBJECTIVES.length
      || !Array.isArray(record.completedObjectives)
      || record.completedObjectives.length !== LEVEL_TWO_OBJECTIVES.length
      || record.performanceRating !== getPerformanceRating(
        record.finalScore,
        record.targetScore
      ).rating
    ) {
      return false;
    }

    return flywheelIds.every((id, index) =>
      record.activeFlywheelIds[index] === id
      && Number.isFinite(record.flywheelFinalSpeeds[id])
      && record.flywheelFinalSpeeds[id] >= 20
      && record.flywheelFinalSpeeds[id] <= 70
      && record.flywheelFinalStatuses[id] === "SAFE"
    ) && LEVEL_TWO_OBJECTIVES.every((objective, index) =>
      record.completedObjectiveIds[index] === objective.id
      && record.completedObjectives[index] === objective.label
    );
  }

  function isValidLevelThreeCompletionRecord(record) {
    const flywheelIds = ["A", "B"];
    const levelFourUnlocked = record
      && record.levelUnlockStatus === "LEVEL_4_UNLOCKED"
      && Array.isArray(record.unlockedLevelIds)
      && record.unlockedLevelIds.length === 4
      && record.unlockedLevelIds[0] === 1
      && record.unlockedLevelIds[1] === 2
      && record.unlockedLevelIds[2] === 3
      && record.unlockedLevelIds[3] === 4;
    const phaseSixteenRecord = record
      && record.levelUnlockStatus === "LEVEL_4_LOCKED"
      && Array.isArray(record.unlockedLevelIds)
      && record.unlockedLevelIds.length === 3
      && record.unlockedLevelIds[0] === 1
      && record.unlockedLevelIds[1] === 2
      && record.unlockedLevelIds[2] === 3;
    if (
      !isValidScoreSummary(record)
      || record.levelNumber !== 3
      || record.levelId !== LEVEL_THREE_ID
      || record.levelName !== "Penumbra Shift"
      || record.targetScore !== LEVEL_THREE_CONFIG.targetScore
      || record.finalScore < record.targetScore
      || record.completionStatus !== "VERIFIED"
      || !(levelFourUnlocked || phaseSixteenRecord)
      || record.stabilityCheckCompleted !== true
      || !["STABLE", "WARNING"].includes(record.networkStatus)
      || !Number.isInteger(record.networkStability)
      || record.networkStability < NETWORK_STABILITY_TARGET
      || record.networkStability > 100
      || !["CLEAR LIGHT", "PARTIAL PENUMBRA", "DEEP PENUMBRA"].includes(record.penumbraState)
      || !Number.isInteger(record.environmentalPressure)
      || record.environmentalPressure < 15
      || record.environmentalPressure > 90
      || !record.flywheelFinalSpeeds
      || !record.flywheelFinalStatuses
      || !Array.isArray(record.activeFlywheelIds)
      || record.activeFlywheelIds.length !== flywheelIds.length
      || !Array.isArray(record.completedObjectiveIds)
      || record.completedObjectiveIds.length !== LEVEL_THREE_OBJECTIVES.length
      || !Array.isArray(record.completedObjectives)
      || record.completedObjectives.length !== LEVEL_THREE_OBJECTIVES.length
      || record.performanceRating !== getPerformanceRating(
        record.finalScore,
        record.targetScore
      ).rating
    ) {
      return false;
    }

    return flywheelIds.every((id, index) =>
      record.activeFlywheelIds[index] === id
      && Number.isFinite(record.flywheelFinalSpeeds[id])
      && record.flywheelFinalSpeeds[id] >= 20
      && record.flywheelFinalSpeeds[id] <= 70
      && record.flywheelFinalStatuses[id] === "SAFE"
    ) && LEVEL_THREE_OBJECTIVES.every((objective, index) =>
      record.completedObjectiveIds[index] === objective.id
      && record.completedObjectives[index] === objective.label
    );
  }

  function isValidLevelFourCompletionRecord(record) {
    const flywheelIds = ["A", "B"];
    const unlocksLevelFive = record
      && record.levelUnlockStatus === "LEVEL_5_UNLOCKED"
      && Array.isArray(record.unlockedLevelIds)
      && record.unlockedLevelIds.length === 5
      && record.unlockedLevelIds.every((levelId, index) => levelId === index + 1);
    if (
      !isValidScoreSummary(record)
      || record.levelNumber !== 4
      || record.levelId !== LEVEL_FOUR_ID
      || record.levelName !== "Tidal Reversal"
      || record.targetScore !== LEVEL_FOUR_CONFIG.targetScore
      || record.finalScore < record.targetScore
      || record.completionStatus !== "VERIFIED"
      || !unlocksLevelFive
      || record.stabilityCheckCompleted !== true
      || record.networkStatus !== "STABLE"
      || !Number.isInteger(record.networkStability)
      || record.networkStability < NETWORK_STABILITY_TARGET
      || record.networkStability > 100
      || record.ebbPhaseObserved !== true
      || record.floodPhaseObserved !== true
      || !["EBB CURRENT", "TRANSITION TO FLOOD", "FLOOD CURRENT", "TRANSITION TO EBB"]
        .includes(record.finalTidalPhase)
      || !Number.isInteger(record.environmentalPressure)
      || record.environmentalPressure < 35
      || record.environmentalPressure > 75
      || !record.flywheelFinalSpeeds
      || !record.flywheelFinalStatuses
      || !Array.isArray(record.activeFlywheelIds)
      || record.activeFlywheelIds.length !== flywheelIds.length
      || !Array.isArray(record.completedObjectiveIds)
      || record.completedObjectiveIds.length !== LEVEL_FOUR_OBJECTIVES.length
      || !Array.isArray(record.completedObjectives)
      || record.completedObjectives.length !== LEVEL_FOUR_OBJECTIVES.length
      || record.performanceRating !== getPerformanceRating(
        record.finalScore,
        record.targetScore
      ).rating
    ) {
      return false;
    }

    return flywheelIds.every((id, index) => {
      const configuration = LEVEL_FOUR_CONFIG.flywheels[index];
      return record.activeFlywheelIds[index] === id
        && Number.isFinite(record.flywheelFinalSpeeds[id])
        && record.flywheelFinalSpeeds[id] >= configuration.safeMin
        && record.flywheelFinalSpeeds[id] <= configuration.safeLimit
        && record.flywheelFinalStatuses[id] === "SAFE";
    }) && LEVEL_FOUR_OBJECTIVES.every((objective, index) =>
      record.completedObjectiveIds[index] === objective.id
      && record.completedObjectives[index] === objective.label
    );
  }

  function promoteLevelThreeCompletionRecord(record) {
    if (!isValidLevelThreeCompletionRecord(record)) {
      return null;
    }
    return record.levelUnlockStatus === "LEVEL_4_UNLOCKED"
      ? record
      : {
        ...record,
        levelUnlockStatus: "LEVEL_4_UNLOCKED",
        unlockedLevelIds: [1, 2, 3, 4]
      };
  }

  function promoteLevelTwoCompletionRecord(record) {
    if (!isValidLevelTwoCompletionRecord(record)) {
      return null;
    }
    return record.levelUnlockStatus === "LEVEL_3_UNLOCKED"
      ? record
      : {
        ...record,
        levelUnlockStatus: "LEVEL_3_UNLOCKED",
        unlockedLevelIds: [1, 2, 3]
      };
  }

  function isValidCurrentLevelCompletionRecord(record) {
    if (gameplayLevelNumber === 1) {
      return isValidLevelOneCompletionRecord(record);
    }
    if (gameplayLevelNumber === 2) {
      return isValidLevelTwoCompletionRecord(record);
    }
    if (gameplayLevelNumber === 3) {
      return isValidLevelThreeCompletionRecord(record);
    }
    if (gameplayLevelNumber === 4) {
      return isValidLevelFourCompletionRecord(record);
    }
    return false;
  }

  function readSavedScoreHistory() {
    let stored;
    let progressionNeedsUpgrade = false;
    try {
      stored = window.localStorage.getItem(SCORE_HISTORY_STORAGE_KEY);
    } catch (error) {
      scoreHistoryNotice = "Saved score history could not be read from browser storage.";
      return [];
    }

    if (stored === null) {
      return [];
    }

    let saved;
    try {
      saved = JSON.parse(stored);
    } catch (error) {
      scoreHistoryNotice = "Saved score history was invalid and has been ignored.";
      return [];
    }

    if (
      !saved
      || ![1, SCORE_HISTORY_VERSION].includes(saved.version)
      || !Array.isArray(saved.summaries)
    ) {
      scoreHistoryNotice = "Saved score history had an unsupported format and has been ignored.";
      return [];
    }

    if (saved.version === SCORE_HISTORY_VERSION) {
      const savedProgression = saved.progression;
      if (savedProgression
        && savedProgression.version === LEVEL_ONE_PROGRESS_VERSION
        && isValidLevelOneCompletionRecord(savedProgression.levelOneResult)) {
        levelOneCompletionRecord = savedProgression.levelOneResult;
        if (savedProgression.levelTwoResult == null) {
          levelTwoCompletionRecord = null;
        } else if (isValidLevelTwoCompletionRecord(savedProgression.levelTwoResult)) {
          levelTwoCompletionRecord = promoteLevelTwoCompletionRecord(
            savedProgression.levelTwoResult
          );
          progressionNeedsUpgrade =
            savedProgression.levelTwoResult.levelUnlockStatus !== "LEVEL_3_UNLOCKED";
        } else {
          scoreHistoryNotice = "Invalid saved Level 2 results were ignored.";
        }
      } else if (savedProgression !== null) {
        scoreHistoryNotice = "Invalid saved level progression was ignored.";
      }
    }

    let validSummaries = saved.summaries.filter(isValidScoreSummary);
    if (validSummaries.length !== saved.summaries.length) {
      scoreHistoryNotice = "Invalid saved score summaries were ignored.";
    }
    const savedLevelThreeResult = saved.version === SCORE_HISTORY_VERSION
      && saved.progression
      && isValidLevelThreeCompletionRecord(saved.progression.levelThreeResult)
      ? saved.progression.levelThreeResult
      : null;
    const summarizedLevelThreeResult = validSummaries.find(
      (summary) => isValidLevelThreeCompletionRecord(summary)
    );
    const savedLevelThreeCandidate = savedLevelThreeResult || summarizedLevelThreeResult;
    if (
      isValidLevelOneCompletionRecord(levelOneCompletionRecord)
      && isValidLevelTwoCompletionRecord(levelTwoCompletionRecord)
      && savedLevelThreeCandidate
    ) {
      levelThreeCompletionRecord =
        promoteLevelThreeCompletionRecord(savedLevelThreeCandidate);
      if (savedLevelThreeCandidate !== levelThreeCompletionRecord) {
        progressionNeedsUpgrade = true;
      }
      validSummaries = validSummaries.map((summary) =>
        summary.levelNumber === 3 && isValidLevelThreeCompletionRecord(summary)
          ? levelThreeCompletionRecord
          : summary
      );
    } else if (savedLevelThreeResult || summarizedLevelThreeResult) {
      scoreHistoryNotice = "Level 3 results without valid Levels 1–2 progression were ignored.";
    }
    const savedLevelFourResult = saved.version === SCORE_HISTORY_VERSION
      && saved.progression
      && isValidLevelFourCompletionRecord(saved.progression.levelFourResult)
      ? saved.progression.levelFourResult
      : null;
    const summarizedLevelFourResult = validSummaries.find(
      (summary) => isValidLevelFourCompletionRecord(summary)
    );
    const savedLevelFourCandidate = savedLevelFourResult || summarizedLevelFourResult;
    const hasLevelFourSummary = validSummaries.some(
      (summary) => summary.levelNumber === 4
    );
    if (
      isValidLevelOneCompletionRecord(levelOneCompletionRecord)
      && isValidLevelTwoCompletionRecord(levelTwoCompletionRecord)
      && isValidLevelThreeCompletionRecord(levelThreeCompletionRecord)
      && savedLevelFourCandidate
    ) {
      levelFourCompletionRecord = savedLevelFourCandidate;
      const summaryAlreadyPresent = validSummaries.some(
        (summary) => summary.levelNumber === 4
      );
      validSummaries = [
        ...validSummaries.filter((summary) => summary.levelNumber !== 4),
        levelFourCompletionRecord
      ];
      if (!summaryAlreadyPresent) {
        progressionNeedsUpgrade = true;
      }
    } else {
      if (savedLevelFourResult || summarizedLevelFourResult || hasLevelFourSummary) {
        scoreHistoryNotice = "Level 4 results without valid Levels 1–3 progression were ignored.";
      }
      validSummaries = validSummaries.filter((summary) => summary.levelNumber !== 4);
    }
    if (progressionNeedsUpgrade) {
      try {
        window.localStorage.setItem(
          SCORE_HISTORY_STORAGE_KEY,
          JSON.stringify({
            version: SCORE_HISTORY_VERSION,
            summaries: validSummaries,
            progression: {
              version: LEVEL_ONE_PROGRESS_VERSION,
              levelOneResult: levelOneCompletionRecord,
              levelTwoResult: levelTwoCompletionRecord,
              levelThreeResult: levelThreeCompletionRecord,
              levelFourResult: levelFourCompletionRecord
            }
          })
        );
      } catch (error) {
        scoreHistoryNotice =
          "Validated progression could not save its unlock update to browser storage.";
      }
    }
    return validSummaries;
  }

  function getPerformanceRating(score, targetScore) {
    if (!Number.isFinite(score) || !Number.isFinite(targetScore) || targetScore <= 0) {
      throw new Error("Cannot calculate a performance rating without a valid score target.");
    }
    const ratio = score / targetScore;
    const rating = PERFORMANCE_RATINGS.find((item) => ratio >= item.minimumRatio);
    if (!rating) {
      throw new Error("No performance rating matched the completed score.");
    }
    return rating;
  }

  function renderScoreHistory() {
    scoreHistoryList.replaceChildren();
    if (completedScoreSummaries.length === 0) {
      const empty = document.createElement("li");
      empty.className = "score-history-empty";
      empty.textContent = "No completed level runs are saved on this device yet.";
      scoreHistoryList.append(empty);
    } else {
      for (const summary of [...completedScoreSummaries].reverse()) {
        const entry = document.createElement("li");
        entry.className = "score-history-entry";
        const rating = PERFORMANCE_RATINGS.find(
          (item) => item.rating === summary.performanceRating
        );
        const title = document.createElement("strong");
        title.textContent =
          `LEVEL ${String(summary.levelNumber).padStart(2, "0")} · ${summary.levelName}`;
        const result = document.createElement("span");
        result.textContent =
          `FINAL ${formatRpm(summary.finalScore)} / ${formatRpm(summary.targetScore)} · RATING ${summary.performanceRating} — ${rating.label} · ${new Date(summary.completedAt).toLocaleDateString()}`;
        const categories = document.createElement("ul");
        categories.className = "score-history-categories";
        for (const category of Object.keys(SCORING_RULES)) {
          const item = document.createElement("li");
          item.textContent =
            `${SCORE_CATEGORY_LABELS[category]}: ${formatRpm(summary.pointsByCategory[category])}`;
          categories.append(item);
        }
        const reasons = document.createElement("span");
        reasons.textContent = `AWARD REASONS: ${
          summary.scoringEvents.length > 0
            ? summary.scoringEvents.map((event) => `+${event.points} ${event.reason}`).join(" · ")
            : "NONE"
        }`;
        const objectives = document.createElement("span");
        objectives.textContent =
          `OBJECTIVES: ${summary.completedObjectives.length > 0 ? summary.completedObjectives.join(", ") : "NONE"}`;
        entry.append(title, result, categories, reasons, objectives);
        scoreHistoryList.append(entry);
      }
    }
    scoreHistoryStatus.textContent = scoreHistoryNotice;
  }

  function renderLiveScoreHistory() {
    liveScoreHistoryPanel.hidden = gameplayMode !== "gameplay";
    liveScoreHistoryList.replaceChildren();
    if (gameplayMode !== "gameplay") {
      return;
    }

    const scoringEvents = gameplaySession.scoringEvents;
    const recentEvents = [...scoringEvents]
      .slice(-LIVE_SCORE_HISTORY_LIMIT)
      .reverse();
    if (recentEvents.length === 0) {
      const empty = document.createElement("li");
      empty.className = "live-score-history-empty";
      empty.textContent = "No points earned this attempt yet.";
      liveScoreHistoryList.append(empty);
      return;
    }

    for (const [index, event] of recentEvents.entries()) {
      const entry = document.createElement("li");
      entry.className = "live-score-history-entry";
      const description = document.createElement("span");
      description.className = "live-score-history-description";
      description.textContent = event.reason;
      const order = document.createElement("small");
      const elapsedSeconds = Math.floor(event.elapsedMs / 1000);
      const timestamp =
        `${Math.floor(elapsedSeconds / 60)}:${String(elapsedSeconds % 60).padStart(2, "0")}`;
      order.textContent = `#${scoringEvents.length - index} · ${timestamp}`;
      const points = document.createElement("strong");
      points.textContent = `+${formatRpm(event.points)}`;
      entry.append(description, order, points);
      liveScoreHistoryList.append(entry);
    }
  }

  function updateScoreDisplay() {
    const level = LEVELS.find((item) => item.number === gameplayLevelNumber);
    if (!level) {
      throw new Error(`Unknown Eclipse Tachometer level: ${gameplayLevelNumber}`);
    }
    const currentScore = gameplayMode === "gameplay"
      ? gameplaySession.score
      : HUD_PREVIEW_SCORE.current;
    const targetScore = gameplayMode === "gameplay"
      ? level.targetScore
      : HUD_PREVIEW_SCORE.target;
    const remaining = Math.max(0, targetScore - currentScore);
    const progress = targetScore > 0
      ? Math.min(Math.max(currentScore / targetScore, 0), 1) * 100
      : 0;
    const progressState = progress >= 100
      ? "target"
      : progress >= 70
        ? "near"
        : progress >= 40
          ? "developing"
          : "early";
    const progressStateLabel = progress >= 100
      ? "TARGET REACHED"
      : progress >= 70
        ? "NEAR TARGET"
        : progress >= 40
          ? "DEVELOPING PROGRESS"
          : "EARLY PROGRESS";
    const rating = gameplayMode === "gameplay"
      ? getPerformanceRating(currentScore, targetScore)
      : null;
    const ratingLabel = rating
      ? `${rating.rating} · ${rating.label.toUpperCase()}`
      : "PREVIEW";
    const progressBar = document.getElementById("scoreProgress");
    const environmentProgressBar = document.getElementById("environmentScoreProgress");
    const ariaScore = Math.min(currentScore, targetScore);

    document.getElementById("hudCurrentScore").textContent = formatRpm(currentScore);
    document.getElementById("hudTargetScore").textContent = formatRpm(targetScore);
    document.getElementById("hudRemainingPoints").textContent = formatRpm(remaining);
    document.getElementById("hudPerformanceRating").textContent = ratingLabel;
    progressBar.dataset.progressState = progressState;
    document.getElementById("scoreProgressFill").style.width = `${progress}%`;
    progressBar.setAttribute(
      "aria-label",
      gameplayMode === "gameplay" ? "Live score progress" : "Preview score progress"
    );
    progressBar.setAttribute("aria-valuemax", String(targetScore));
    progressBar.setAttribute("aria-valuenow", String(ariaScore));
    document.getElementById("scoreProgressCaption").textContent =
      `${Math.round(progress)}% OF TARGET · ${progressStateLabel} · ${gameplayMode === "gameplay" ? "LIVE EARNED SCORE" : "PREVIEW DATA"}`;
    document.getElementById("environmentCurrentScore").textContent = formatRpm(currentScore);
    document.getElementById("environmentTargetScore").textContent = formatRpm(targetScore);
    document.getElementById("environmentRemainingPoints").textContent = formatRpm(remaining);
    document.getElementById("environmentPerformanceRating").textContent = ratingLabel;
    environmentProgressBar.dataset.progressState = progressState;
    document.getElementById("environmentScoreProgressFill").style.width = `${progress}%`;
    environmentProgressBar.setAttribute(
      "aria-label",
      gameplayMode === "gameplay" ? "Live score progress" : "Preview score progress"
    );
    environmentProgressBar.setAttribute("aria-valuemax", String(targetScore));
    environmentProgressBar.setAttribute("aria-valuenow", String(ariaScore));
    document.getElementById("environmentScoreCaption").textContent =
      gameplayMode === "gameplay"
        ? `${Math.round(progress)}% OF TARGET · ${progressStateLabel} · LIVE GAMEPLAY SCORE`
        : `${Math.round(progress)}% OF TARGET · ${progressStateLabel} · STATIC DEMONSTRATION DATA`;
    renderLiveScoreHistory();
  }

  function renderCompletedScoreSummary() {
    const summaryPanel = document.getElementById("completedScoreSummary");
    const isLevelThree = gameplayLevelNumber === 3;
    const isLevelFour = gameplayLevelNumber === 4;
    summaryPanel.dataset.level = String(gameplayLevelNumber);
    const isCompleted = gameplayMode === "gameplay"
      && gameplayState === "COMPLETED"
      && gameplayLevelNumber !== 5
      && (!isLevelFour || gameplaySession.levelFourResultsVisible)
      && (!isLevelThree || gameplaySession.levelThreeResultsVisible);
    summaryPanel.hidden = !isCompleted;
    if (!isCompleted) {
      return;
    }

    const result = gameplaySession.completionSummary;
    if (!result || !isValidCurrentLevelCompletionRecord(result)) {
      throw new Error("The completed level is missing a valid mission result.");
    }
    const isDualOrbit = result.levelNumber === 2;
    const isDualFlywheelLevel = isDualOrbit
      || result.levelNumber === 3
      || result.levelNumber === 4;
    const level = LEVELS.find((item) => item.number === result.levelNumber);
    if (!level) {
      throw new Error(`Unknown completed level: ${result.levelNumber}`);
    }
    document.getElementById("completedScoreHeadline").textContent =
      result.levelNumber === 4
        ? "TIDAL REVERSAL COMPLETE"
        : result.levelNumber === 3
        ? "PENUMBRA SHIFT COMPLETE"
        : isDualOrbit
          ? "DUAL ORBIT CHALLENGE COMPLETE"
          : "SOLAR CALIBRATION COMPLETE";
    document.getElementById("completedScoreSubtitle").textContent =
      result.levelNumber === 4
        ? "YOU HELD THE NETWORK STEADY THROUGH BOTH TIDAL CURRENTS."
        : result.levelNumber === 3
        ? "YOU HELD THE NETWORK STEADY THROUGH THE ECLIPSE."
        : isDualOrbit
          ? "YOU HAVE STABILIZED BOTH ORBITS."
          : "YOU HAVE MASTERED THE FIRST ORBIT.";
    document.getElementById("completedLevelName").textContent =
      `LEVEL: ${String(result.levelNumber).padStart(2, "0")} / ${String(LEVELS.length).padStart(2, "0")} – ${result.levelName.toUpperCase()}`;
    document.getElementById("completedDifficulty").textContent =
      level.difficulty.toUpperCase();
    document.getElementById("completedScoreTarget").textContent =
      formatRpm(result.targetScore);
    const scoreProgress = Math.min(result.finalScore / result.targetScore * 100, 100);
    const scoreProgressTrack = document.getElementById("completedScoreProgressTrack");
    document.getElementById("completedScoreProgressFill").style.width =
      `${scoreProgress}%`;
    scoreProgressTrack.setAttribute("aria-valuenow", String(Math.round(scoreProgress)));
    document.getElementById("completedScoreProgressCaption").textContent =
      `${Math.round(scoreProgress)}% OF TARGET · ${formatRpm(result.finalScore)} / ${formatRpm(result.targetScore)} POINTS`;
    const rating = PERFORMANCE_RATINGS.find(
      (item) => item.rating === result.performanceRating
    );
    document.getElementById("completedPerformanceRating").textContent =
      `${rating.rating} – ${rating.label.toUpperCase()}`;
    const bestScore = getSavedBestScore(result.levelNumber);
    document.getElementById("completedBestScore").textContent =
      bestScore === null ? "NO SAVED SCORE" : formatRpm(bestScore);
    const speedA = isDualFlywheelLevel ? result.flywheelFinalSpeeds.A : result.flywheelFinalSpeed;
    const statusA = isDualFlywheelLevel ? result.flywheelFinalStatuses.A : "SAFE";
    document.getElementById("completedFlywheelSpeed").textContent =
      `${formatRpm(speedA)} UNITS · ${statusA}`;
    document.getElementById("completedFlywheelBResult").hidden = !isDualFlywheelLevel;
    if (isDualFlywheelLevel) {
      document.getElementById("completedFlywheelBSpeed").textContent =
        `${formatRpm(result.flywheelFinalSpeeds.B)} UNITS · ${result.flywheelFinalStatuses.B}`;
    }
    document.getElementById("completedNetworkStatus").textContent =
      `${result.networkStatus} · ${result.networkStability}%`;
    document.getElementById("completedStatus").textContent =
      `COMPLETED · ${result.completionStatus}`;
    document.getElementById("completedPenumbraResult").hidden = !isLevelThree;
    if (isLevelThree) {
      document.getElementById("completedPenumbraState").textContent =
        `${result.penumbraState} · ${result.environmentalPressure} PRESSURE`;
    }
    document.getElementById("completedTidalObservations").hidden = !isLevelFour;
    document.getElementById("completedTidalState").hidden = !isLevelFour;
    if (isLevelFour) {
      document.getElementById("completedTidalObservationState").textContent =
        `EBB ${result.ebbPhaseObserved ? "OBSERVED" : "NOT OBSERVED"} · FLOOD ${result.floodPhaseObserved ? "OBSERVED" : "NOT OBSERVED"}`;
      document.getElementById("completedTidalPhaseState").textContent =
        `${result.finalTidalPhase} · ${result.environmentalPressure} PRESSURE`;
    }
    document.getElementById("completedDate").textContent =
      new Date(result.completedAt).toLocaleString();
    document.getElementById("completedSaveStatus").textContent =
      gameplaySession.completionSummaryPersisted
        ? "RESULTS SAVED ON THIS DEVICE"
        : "RESULTS VERIFIED FOR THIS VISIT, BUT COULD NOT BE SAVED";

    animateCompletionScore(
      result.finalScore,
      `${result.completedAt}:${result.finalScore}`
    );

    const objectiveList = document.getElementById("completedObjectiveList");
    objectiveList.replaceChildren();
    for (const objective of getCurrentLevelObjectives()) {
      const item = document.createElement("li");
      const complete = result.completedObjectiveIds.includes(objective.id);
      item.dataset.complete = String(complete);
      item.textContent = `${complete ? "COMPLETE" : "INCOMPLETE"} — ${objective.label}`;
      objectiveList.append(item);
    }

    const returnButton = document.getElementById("completedReturnButton");
    delete returnButton.dataset.gameAction;
    returnButton.setAttribute("data-home", "");
    returnButton.textContent = isDualFlywheelLevel ? "HOME" : "RETURN HOME";
    document.getElementById("completedReplayButton").textContent =
      result.levelNumber === 4
        ? "REPLAY LEVEL 4"
        : result.levelNumber === 3
          ? "REPLAY LEVEL 3"
          : isDualOrbit
          ? "REPLAY LEVEL 2"
          : "REPLAY LEVEL";

    const categoryList = document.getElementById("completedScoreCategories");
    categoryList.replaceChildren();
    for (const category of Object.keys(SCORING_RULES)) {
      const item = document.createElement("li");
      item.textContent =
        `${SCORE_CATEGORY_LABELS[category]}: ${formatRpm(result.pointsByCategory[category])} points`;
      categoryList.append(item);
    }
    const eventList = document.getElementById("completedScoreEvents");
    eventList.replaceChildren();
    for (const event of result.scoringEvents) {
      const item = document.createElement("li");
      item.textContent = `+${formatRpm(event.points)} ${SCORING_RULES[event.category].label}: ${event.reason}`;
      eventList.append(item);
    }
  }

  function renderLevelFiveSessionResults() {
    const summary = gameplaySession.levelFiveSummary;
    if (!summary) {
      return;
    }
    if (!isValidLevelFiveSessionSummary(summary)) {
      throw new Error("Orbital Synchronization is missing a valid session summary.");
    }

    document.getElementById("levelFiveTransitionScore").textContent =
      formatRpm(summary.finalScore);
    document.getElementById("levelFiveTransitionTargetScore").textContent =
      formatRpm(summary.targetScore);
    document.getElementById("levelFiveResultScore").textContent =
      formatRpm(summary.finalScore);
    document.getElementById("levelFiveResultTargetScore").textContent =
      formatRpm(summary.targetScore);
    document.getElementById("levelFiveResultBestScore").textContent =
      "NOT SAVED · SESSION ONLY";
    document.getElementById("levelFiveResultRating").textContent =
      `${summary.performanceRating} · ${getPerformanceRating(
        summary.finalScore,
        summary.targetScore
      ).label.toUpperCase()}`;
    document.getElementById("levelFiveResultStability").textContent =
      `${summary.networkStatus} · ${summary.networkStability}%`;
    document.getElementById("levelFiveResultSync").textContent =
      `SYNCHRONIZED · ${summary.synchronizationScore}%`;
    const rating = getPerformanceRating(summary.finalScore, summary.targetScore);
    document.getElementById("levelFiveVictoryData").textContent =
      `PERFORMANCE ${summary.performanceRating} · ${rating.label.toUpperCase()} · NETWORK ${summary.networkStatus} (${summary.networkStability}%) · SYNCHRONIZATION ${summary.synchronizationScore}% · ${LEVEL_FIVE_CONFIG.flywheels.map((configuration) =>
        `${configuration.id} ${formatRpm(summary.flywheelFinalSpeeds[configuration.id])} ${summary.flywheelFinalStatuses[configuration.id]}`
      ).join(" · ")}`;
    renderVictoryObjectiveList(
      "levelFiveVictoryObjectives",
      summary.completedObjectiveIds
    );

    for (const configuration of LEVEL_FIVE_CONFIG.flywheels) {
      const direction = summary.flywheelFinalDirections[configuration.id]
        .toUpperCase();
      const result = document.getElementById(`levelFiveResult${configuration.id}`);
      result.textContent =
        `${formatRpm(summary.flywheelFinalSpeeds[configuration.id])} UNITS · ${summary.flywheelFinalStatuses[configuration.id]} · ${direction}`;
    }

    const objectiveList = document.getElementById("levelFiveResultObjectives");
    objectiveList.replaceChildren();
    for (const objective of LEVEL_FIVE_OBJECTIVES) {
      const item = document.createElement("li");
      item.textContent = `${summary.completedObjectiveIds.includes(objective.id) ? "COMPLETE" : "INCOMPLETE"} — ${objective.label}`;
      objectiveList.append(item);
    }
  }

  function renderFailedScoreSummary() {
    const summaryPanel = document.getElementById("failedScoreSummary");
    const isFailed = gameplayMode === "gameplay" && gameplayState === "FAILED";
    summaryPanel.hidden = !isFailed;
    if (!isFailed) {
      return;
    }

    const level = LEVELS.find((item) => item.number === gameplayLevelNumber);
    if (!level) {
      throw new Error(`Unknown failed level: ${gameplayLevelNumber}`);
    }
    const network = calculateNetworkState();
    const activeFlywheels = getActiveFlywheels();
    const rating = getPerformanceRating(
      gameplaySession.score,
      gameplaySession.targetScore
    );
    const progress = Math.round(
      gameplaySession.score / gameplaySession.targetScore * 100
    );
    const affectedFlywheel = gameplayFailureDetails
      && gameplayFailureDetails.flywheelId
      ? activeFlywheels.find((flywheel) =>
        flywheel.id === gameplayFailureDetails.flywheelId
      )
      : null;

    document.getElementById("failedLevelName").textContent =
      `LEVEL ${String(level.number).padStart(2, "0")} / ${level.name.toUpperCase()}`;
    document.getElementById("failedFinalScore").textContent =
      formatRpm(gameplaySession.score);
    document.getElementById("failedTargetScore").textContent =
      formatRpm(gameplaySession.targetScore);
    document.getElementById("failedReason").textContent =
      gameplayFailureReason || "The attempt ended due to a critical safety condition.";
    document.getElementById("failedAffectedFlywheel").textContent =
      affectedFlywheel
        ? affectedFlywheel.name
        : gameplayFailureDetails
          && gameplayFailureDetails.condition === "NETWORK_CRITICAL"
          ? "NETWORK"
          : "NONE";
    document.getElementById("failedSafetyStatus").textContent =
      `${activeFlywheels.map((flywheel) =>
        `${flywheel.name}: ${getFlywheelStatus(flywheel).toUpperCase()} (${formatRpm(flywheel.currentSpeed)} UNITS)`
      ).join(" · ")} · NETWORK ${network.status.toUpperCase()} (${network.stability}%)`;
    document.getElementById("failedPerformanceSummary").textContent =
      `${rating.rating} · ${rating.label.toUpperCase()} · ${progress}% OF TARGET`;

    const objectiveList = document.getElementById("failedObjectiveList");
    objectiveList.replaceChildren();
    for (const objective of getCurrentLevelObjectives()) {
      const complete = gameplaySession.completedScoringObjectives.has(objective.id);
      const item = document.createElement("li");
      item.dataset.complete = String(complete);
      item.textContent = `${complete ? "COMPLETE" : "INCOMPLETE"} — ${objective.label}`;
      objectiveList.append(item);
    }
  }

  function renderLevelThreeFourVictorySummaries() {
    if (
      gameplayMode !== "gameplay"
      || gameplayState !== "COMPLETED"
      || ![3, 4].includes(gameplayLevelNumber)
    ) {
      return;
    }

    const result = gameplaySession.completionSummary;
    if (!result || !isValidCurrentLevelCompletionRecord(result)) {
      throw new Error("The completed level is missing a valid victory summary.");
    }
    const isPenumbra = gameplayLevelNumber === 3;
    const levelFourEnvironmentalResult = isPenumbra
      ? `${result.penumbraState} · ${result.environmentalPressure} PRESSURE`
      : `${result.finalTidalPhase} · ${result.environmentalPressure} PRESSURE · EBB AND FLOOD OBSERVED`;
    const rating = getPerformanceRating(result.finalScore, result.targetScore);
    const flywheelResults = ["A", "B"].map((id) =>
      `${id} ${formatRpm(result.flywheelFinalSpeeds[id])} UNITS · ${result.flywheelFinalStatuses[id]}`
    ).join(" · ");
    const victoryData =
      `FINAL SCORE ${formatRpm(result.finalScore)} / ${formatRpm(result.targetScore)} · PERFORMANCE ${result.performanceRating} (${rating.label.toUpperCase()}) · ${flywheelResults} · NETWORK ${result.networkStatus} (${result.networkStability}%) · ${levelFourEnvironmentalResult}`;
    const objectiveListId = isPenumbra
      ? "levelThreeVictoryObjectives"
      : "levelFourVictoryObjectives";
    document.getElementById(
      isPenumbra ? "levelThreeVictoryData" : "levelFourVictoryData"
    ).textContent = victoryData;
    renderVictoryObjectiveList(objectiveListId, result.completedObjectiveIds);
  }

  function renderVictoryObjectiveList(listId, completedObjectiveIds) {
    const list = document.getElementById(listId);
    list.replaceChildren();
    for (const objective of getCurrentLevelObjectives()) {
      const complete = completedObjectiveIds.includes(objective.id);
      const item = document.createElement("li");
      item.dataset.complete = String(complete);
      item.textContent = `${complete ? "COMPLETE" : "INCOMPLETE"} — ${objective.label}`;
      list.append(item);
    }
  }

  function animateCompletionScore(finalScore, animationKey) {
    const scoreDisplay = document.getElementById("completedScoreDisplay");
    if (completionAnimationKey === animationKey) {
      return;
    }
    completionAnimationKey = animationKey;
    if (completionAnimationFrameId) {
      window.cancelAnimationFrame(completionAnimationFrameId);
      completionAnimationFrameId = 0;
    }

    if (isMotionReduced()) {
      scoreDisplay.textContent = formatRpm(finalScore);
      return;
    }

    const durationMs = 900;
    let startedAt = 0;
    const updateCounter = (timestamp) => {
      if (!startedAt) {
        startedAt = timestamp;
      }
      const progress = Math.min((timestamp - startedAt) / durationMs, 1);
      const easedProgress = 1 - ((1 - progress) ** 3);
      scoreDisplay.textContent = formatRpm(Math.round(finalScore * easedProgress));
      if (progress < 1) {
        completionAnimationFrameId = window.requestAnimationFrame(updateCounter);
      } else {
        completionAnimationFrameId = 0;
      }
    };
    completionAnimationFrameId = window.requestAnimationFrame(updateCounter);
  }

  function resetLevelScore() {
    const level = LEVELS.find((item) => item.number === gameplayLevelNumber);
    if (!level) {
      throw new Error(`Unknown Eclipse Tachometer level: ${gameplayLevelNumber}`);
    }
    gameplaySession.score = 0;
    gameplaySession.targetScore = level.targetScore;
    gameplaySession.pointsByCategory = {};
    for (const category of Object.keys(SCORING_RULES)) {
      gameplaySession.pointsByCategory[category] = 0;
    }
    gameplaySession.scoringEvents = [];
    gameplaySession.scoringEventKeys.clear();
    gameplaySession.completedScoringObjectives.clear();
    gameplaySession.performanceRating = null;
    gameplaySession.scoreSummarySaved = false;
    clearScoreAwardToast();
    updateScoreDisplay();
  }

  function randomBetween(min, max) {
    return min + Math.random() * (max - min);
  }

  function isMotionReduced() {
    return settings.reducedMotion || reducedMotionQuery.matches;
  }

  function createBackgroundObjects() {
    for (const layer of starLayers) {
      layer.stars.length = 0;

      for (let index = 0; index < layer.count; index += 1) {
        const angle = randomBetween(0, TAU);
        layer.stars.push({
          x: Math.random(),
          y: Math.random(),
          radius: randomBetween(layer.minRadius, layer.maxRadius),
          phase: randomBetween(0, TAU),
          twinkleSpeed: randomBetween(0.35, 1.1),
          vx: Math.cos(angle) * layer.speed,
          vy: Math.sin(angle) * layer.speed * 0.55,
          color: Math.random() > 0.95 ? "#ffe1aa" : "#d6eaff",
          cross: layer.glow > 0 && Math.random() > 0.9
        });
      }
    }

    particles.length = 0;
    shootingStars.length = 0;
    orbitalParticles.length = 0;
    eclipseRays.length = 0;

    for (let index = 0; index < PARTICLE_COUNT; index += 1) {
      const hue = [190, 255, 42][Math.floor(Math.random() * 3)];
      particles.push({
        x: Math.random(),
        y: Math.random(),
        radius: randomBetween(0.8, 2.2),
        drift: randomBetween(3, 12),
        phase: randomBetween(0, TAU),
        driftX: randomBetween(0.002, 0.009),
        baseAlpha: randomBetween(0.15, 0.34),
        fillColor: hue === 42 ? "#ffe0a6" : hue === 190 ? "#9af1ff" : "#c4aaff",
        glowColor: hue === 42 ? "rgba(255, 209, 137, 0.65)" : "rgba(107, 195, 255, 0.65)"
      });
    }

    for (let index = 0; index < 3; index += 1) {
      shootingStars.push({
        x: 0,
        y: 0,
        life: 0,
        age: 0,
        duration: 0,
        wait: randomBetween(1, 7),
        dx: 0,
        dy: 0,
        speed: 0,
        length: 0,
        active: false
      });
    }

    for (let index = 0; index < ORBITAL_PARTICLE_COUNT; index += 1) {
      orbitalParticles.push({
        angle: randomBetween(0, TAU),
        speed: randomBetween(0.045, 0.12) * (Math.random() > 0.5 ? 1 : -1),
        radiusX: randomBetween(0.8, 1.13),
        radiusY: randomBetween(0.8, 1.18),
        size: randomBetween(1.1, 2.1),
        color: Math.random() > 0.55 ? "#9deaff" : "#f1d091",
        phase: randomBetween(0, TAU)
      });
    }

    for (let index = 0; index < 18; index += 1) {
      eclipseRays.push({
        angle: (TAU * index) / 18 + randomBetween(-0.08, 0.08),
        length: randomBetween(1.46, 1.88),
        phase: randomBetween(0, TAU),
        warm: Math.random() > 0.7
      });
    }
  }

  function resizeCanvas() {
    const bounds = canvas.getBoundingClientRect();
    width = Math.max(1, bounds.width);
    height = Math.max(1, bounds.height);
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    rebuildNebulaLayers();
    rebuildEclipse();
    updateObservatoryLayout();
  }

  function updateObservatoryLayout() {
    const bounds = environmentStage.getBoundingClientRect();
    if (bounds.height > 0) {
      observatoryStageTop = bounds.top;
      observatoryStageHeight = bounds.height;
    }
  }

  function rebuildNebulaLayers() {
    const offscreenWidth = width + NEBULA_PAD * 2;
    const offscreenHeight = height + NEBULA_PAD * 2;

    for (const layer of nebulaLayers) {
      layer.canvas.width = Math.ceil(offscreenWidth * NEBULA_PIXEL_RATIO);
      layer.canvas.height = Math.ceil(offscreenHeight * NEBULA_PIXEL_RATIO);
      layer.context.setTransform(NEBULA_PIXEL_RATIO, 0, 0, NEBULA_PIXEL_RATIO, 0, 0);

      const centerX = NEBULA_PAD + width * layer.x;
      const centerY = NEBULA_PAD + height * layer.y;
      const radius = Math.max(width, height) * layer.size;
      const cloud = layer.context.createRadialGradient(
        centerX, centerY, 0,
        centerX, centerY, radius
      );
      cloud.addColorStop(0, layer.color);
      cloud.addColorStop(0.52, layer.color.replace(/[\d.]+\)$/, "0.07)"));
      cloud.addColorStop(1, "rgba(7, 10, 24, 0)");
      layer.context.clearRect(0, 0, offscreenWidth, offscreenHeight);
      layer.context.fillStyle = cloud;
      layer.context.fillRect(0, 0, offscreenWidth, offscreenHeight);
    }
  }

  function rebuildEclipse() {
    eclipseRadius = Math.max(28, Math.min(width * 0.115, height * 0.13, 94));
    eclipseCanvasSize = eclipseRadius * 6.2;
    eclipseCanvas.width = Math.ceil(eclipseCanvasSize * pixelRatio);
    eclipseCanvas.height = Math.ceil(eclipseCanvasSize * pixelRatio);
    eclipseContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    const center = eclipseCanvasSize / 2;
    const radius = eclipseRadius;
    const halo = eclipseContext.createRadialGradient(
      center, center, radius * 0.45,
      center, center, radius * 2.85
    );
    halo.addColorStop(0, "rgba(88, 72, 209, 0.28)");
    halo.addColorStop(0.46, "rgba(48, 82, 181, 0.16)");
    halo.addColorStop(0.76, "rgba(205, 157, 90, 0.065)");
    halo.addColorStop(1, "rgba(16, 25, 68, 0)");
    eclipseContext.fillStyle = halo;
    eclipseContext.fillRect(0, 0, eclipseCanvasSize, eclipseCanvasSize);

    const corona = eclipseContext.createRadialGradient(
      center, center, radius * 0.79,
      center, center, radius * 1.23
    );
    corona.addColorStop(0, "rgba(18, 19, 51, 0)");
    corona.addColorStop(0.68, "rgba(84, 98, 255, 0.37)");
    corona.addColorStop(0.87, "rgba(89, 231, 255, 0.96)");
    corona.addColorStop(0.96, "rgba(240, 197, 126, 0.55)");
    corona.addColorStop(1, "rgba(157, 111, 255, 0.08)");
    eclipseContext.fillStyle = corona;
    eclipseContext.beginPath();
    eclipseContext.arc(center, center, radius * 1.24, 0, TAU);
    eclipseContext.fill();

    const sun = eclipseContext.createRadialGradient(
      center - radius * 0.25, center - radius * 0.3, radius * 0.08,
      center, center, radius
    );
    sun.addColorStop(0, "#d5b9ff");
    sun.addColorStop(0.48, "#806fff");
    sun.addColorStop(1, "#438de4");
    eclipseContext.fillStyle = sun;
    eclipseContext.beginPath();
    eclipseContext.arc(center, center, radius, 0, TAU);
    eclipseContext.fill();

    eclipseContext.fillStyle = "#080a1b";
    eclipseContext.shadowColor = "rgba(4, 7, 21, 0.8)";
    eclipseContext.shadowBlur = radius * 0.16;
    eclipseContext.beginPath();
    eclipseContext.arc(center + radius * 0.17, center - radius * 0.02, radius * 0.84, 0, TAU);
    eclipseContext.fill();
    eclipseContext.shadowBlur = 0;

    eclipseContext.strokeStyle = "rgba(120, 226, 255, 0.72)";
    eclipseContext.lineWidth = 1;
    eclipseContext.beginPath();
    eclipseContext.arc(center, center, radius * 1.34, 0, TAU);
    eclipseContext.stroke();
  }

  function drawNebula() {
    context.fillStyle = "#080b1b";
    context.fillRect(0, 0, width, height);

    for (const layer of nebulaLayers) {
      const driftX = Math.sin(elapsedTime * layer.drift + layer.phase) * 24;
      const driftY = Math.cos(elapsedTime * layer.drift * 0.72 + layer.phase) * 18;
      const sourceX = (NEBULA_PAD + driftX + parallaxX * layer.parallax) * NEBULA_PIXEL_RATIO;
      const sourceY = (NEBULA_PAD + driftY + parallaxY * layer.parallax) * NEBULA_PIXEL_RATIO;
      const opacity = layer.alpha + Math.sin(elapsedTime * 0.075 + layer.phase) * 0.055;

      context.globalAlpha = opacity;
      context.drawImage(
        layer.canvas,
        sourceX,
        sourceY,
        width * NEBULA_PIXEL_RATIO,
        height * NEBULA_PIXEL_RATIO,
        0,
        0,
        width,
        height
      );
    }
    context.globalAlpha = 1;
  }

  function drawStars(deltaTime) {
    for (const layer of starLayers) {
      for (const star of layer.stars) {
        star.x += (star.vx * deltaTime) / width;
        star.y += (star.vy * deltaTime) / height;
        if (star.x < 0) star.x += 1;
        else if (star.x > 1) star.x -= 1;
        if (star.y < 0) star.y += 1;
        else if (star.y > 1) star.y -= 1;

        star.phase += deltaTime * star.twinkleSpeed;
        const opacity = layer.brightness + (Math.sin(star.phase) + 1) * layer.twinkle;
        const x = star.x * width + parallaxX * layer.parallax;
        const y = star.y * height + parallaxY * layer.parallax;

        context.globalAlpha = Math.min(1, opacity);
        context.fillStyle = star.color;
        context.shadowBlur = layer.glow;
        context.shadowColor = star.color;
        context.beginPath();
        context.arc(x, y, star.radius, 0, TAU);
        context.fill();

        if (star.cross) {
          context.globalAlpha = opacity * 0.45;
          context.lineWidth = 0.65;
          context.beginPath();
          context.moveTo(x - star.radius * 2.4, y);
          context.lineTo(x + star.radius * 2.4, y);
          context.moveTo(x, y - star.radius * 2.4);
          context.lineTo(x, y + star.radius * 2.4);
          context.strokeStyle = star.color;
          context.stroke();
        }
      }
    }
    context.globalAlpha = 1;
    context.shadowBlur = 0;
  }

  function drawFloatingParticles(deltaTime) {
    for (const particle of particles) {
      particle.y -= (particle.drift * deltaTime) / height;
      particle.phase += deltaTime * 0.75;
      if (particle.y < -0.03) {
        particle.y = 1.03;
        particle.x = Math.random();
      }

      const fadeIn = Math.max(0, Math.min(1, (particle.y + 0.04) / 0.16));
      const fadeOut = Math.max(0, Math.min(1, (1.04 - particle.y) / 0.16));
      const opacity = (particle.baseAlpha + (Math.sin(particle.phase) + 1) * 0.12) * fadeIn * fadeOut;
      const x = (particle.x + Math.sin(particle.phase) * particle.driftX) * width
        + parallaxX * 1.8;
      const y = particle.y * height + parallaxY * 1.8;

      context.globalAlpha = opacity;
      context.fillStyle = particle.fillColor;
      context.shadowColor = particle.glowColor;
      context.shadowBlur = 8;
      context.beginPath();
      context.arc(x, y, particle.radius, 0, TAU);
      context.fill();
    }

    context.globalAlpha = 1;
    context.shadowBlur = 0;
  }

  function drawShootingStars(deltaTime) {
    if (isMotionReduced()) {
      return;
    }

    let activeCount = 0;
    for (const shootingStar of shootingStars) {
      if (shootingStar.active) activeCount += 1;
    }

    for (const shootingStar of shootingStars) {
      if (!shootingStar.active) {
        shootingStar.wait -= deltaTime;
        if (shootingStar.wait <= 0 && activeCount === 0) {
          const direction = Math.random() > 0.5 ? 1 : -1;
          const verticalDirection = Math.random() > 0.5 ? 1 : -1;
          shootingStar.active = true;
          shootingStar.dx = direction / Math.SQRT2;
          shootingStar.dy = verticalDirection / Math.SQRT2;
          shootingStar.x = direction > 0
            ? randomBetween(-0.12, 0.35)
            : randomBetween(0.65, 1.12);
          shootingStar.y = verticalDirection > 0
            ? randomBetween(-0.12, 0.35)
            : randomBetween(0.65, 1.12);
          shootingStar.duration = randomBetween(0.75, 1.15);
          shootingStar.life = shootingStar.duration;
          shootingStar.age = 0;
          shootingStar.speed = randomBetween(230, 390);
          shootingStar.length = randomBetween(64, 126);
          activeCount += 1;
        }
        continue;
      }

      shootingStar.x += (shootingStar.dx * shootingStar.speed * deltaTime) / width;
      shootingStar.y += (shootingStar.dy * shootingStar.speed * deltaTime) / height;
      shootingStar.life -= deltaTime;
      shootingStar.age += deltaTime;

      const headX = shootingStar.x * width;
      const headY = shootingStar.y * height;
      const tailX = headX - shootingStar.dx * shootingStar.length;
      const tailY = headY - shootingStar.dy * shootingStar.length;
      const fadeIn = Math.min(1, shootingStar.age / 0.14);
      const fadeOut = Math.min(1, shootingStar.life / 0.2);
      context.globalAlpha = fadeIn * fadeOut * 0.8;
      context.shadowColor = "rgba(144, 206, 255, 0.8)";
      context.shadowBlur = 7;
      context.beginPath();
      context.moveTo(tailX, tailY);
      context.lineTo(headX, headY);
      context.strokeStyle = "#dceeff";
      context.lineWidth = 1.4;
      context.stroke();
      context.shadowBlur = 0;
      context.globalAlpha = 1;

      if (
        shootingStar.life <= 0
        || shootingStar.x < -0.2
        || shootingStar.x > 1.2
        || shootingStar.y < -0.2
        || shootingStar.y > 1.2
      ) {
        shootingStar.active = false;
        shootingStar.wait = randomBetween(2, 8);
        activeCount -= 1;
      }
    }
  }

  function drawOrbitalRings(deltaTime) {
    const centerX = width * 0.5 + parallaxX * 2.4;
    const centerY = height * 0.365 + parallaxY * 2.4;
    const radiusX = Math.min(width * 0.36, 290);
    const radiusY = Math.min(height * 0.125, radiusX * 0.39);

    context.save();
    context.translate(centerX, centerY);
    context.save();
    context.rotate(elapsedTime * 0.035);
    context.beginPath();
    context.ellipse(0, 0, radiusX, radiusY, -0.16, 0, TAU);
    context.shadowColor = "rgba(86, 169, 255, 0.35)";
    context.shadowBlur = 5;
    context.strokeStyle = "rgba(112, 183, 255, 0.22)";
    context.lineWidth = 1;
    context.stroke();
    context.shadowBlur = 0;
    context.beginPath();
    context.ellipse(0, 0, radiusX * 0.9, radiusY * 1.3, 0.12, 0, TAU);
    context.strokeStyle = "rgba(173, 131, 255, 0.16)";
    context.stroke();
    context.restore();

    context.save();
    context.rotate(-elapsedTime * 0.022 + 0.5);
    context.beginPath();
    context.ellipse(0, 0, radiusX * 1.1, radiusY * 0.78, 0.12, 0, TAU * 0.42);
    context.strokeStyle = "rgba(239, 199, 123, 0.26)";
    context.lineWidth = 1.2;
    context.stroke();
    context.restore();

    context.save();
    context.rotate(elapsedTime * 0.014);
    context.beginPath();
    context.arc(0, 0, radiusX * 0.76, 0, TAU);
    context.strokeStyle = "rgba(116, 218, 237, 0.12)";
    context.lineWidth = 0.8;
    context.stroke();
    context.restore();
    context.restore();

    for (const particle of orbitalParticles) {
      particle.angle += particle.speed * deltaTime;
      particle.phase += deltaTime * 0.6;
      const particleX = centerX + Math.cos(particle.angle) * radiusX * particle.radiusX;
      const particleY = centerY + Math.sin(particle.angle) * radiusY * particle.radiusY;
      context.globalAlpha = 0.42 + (Math.sin(particle.phase) + 1) * 0.19;
      context.fillStyle = particle.color;
      context.shadowColor = particle.color;
      context.shadowBlur = 7;
      context.beginPath();
      context.arc(particleX, particleY, particle.size, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;
    context.shadowBlur = 0;
  }

  function drawEclipse() {
    const centerX = width * 0.5 + parallaxX * 1.4;
    const isObservatoryScene = currentScreenId === ENVIRONMENT_SCREEN_ID;
    const centerY = height * (isObservatoryScene ? 0.22 : 0.365) + parallaxY * 1.4;
    const sceneScale = isObservatoryScene ? 0.68 : 1;
    if (
      isObservatoryScene
      && gameplayMode === "gameplay"
      && gameplayLevelNumber === 3
    ) {
      drawPenumbraEclipse(centerX, centerY, sceneScale);
      return;
    }
    const pulse = 1 + Math.sin(elapsedTime * 0.24) * 0.009;
    const coronaIntensity = 0.95 + Math.sin(elapsedTime * 0.31 + 0.4) * 0.045;
    context.save();
    context.translate(centerX, centerY);
    context.scale(pulse * sceneScale, pulse * sceneScale);
    context.globalAlpha = coronaIntensity;
    context.drawImage(
      eclipseCanvas,
      -eclipseCanvasSize / 2,
      -eclipseCanvasSize / 2,
      eclipseCanvasSize,
      eclipseCanvasSize
    );

    context.rotate(elapsedTime * 0.009);
    context.shadowBlur = 4;
    for (const ray of eclipseRays) {
      const rayOpacity = (0.035 + (Math.sin(elapsedTime * 0.38 + ray.phase) + 1) * 0.022)
        * coronaIntensity;
      context.globalAlpha = rayOpacity;
      context.strokeStyle = ray.warm
        ? "rgba(255, 216, 158, 0.95)"
        : "rgba(151, 223, 255, 0.9)";
      context.lineWidth = ray.warm ? 1.2 : 0.9;
      context.beginPath();
      context.moveTo(
        Math.cos(ray.angle) * eclipseRadius * 1.32,
        Math.sin(ray.angle) * eclipseRadius * 1.32
      );
      context.lineTo(
        Math.cos(ray.angle) * eclipseRadius * ray.length,
        Math.sin(ray.angle) * eclipseRadius * ray.length
      );
      context.stroke();
    }
    context.shadowBlur = 0;
    context.restore();
  }

  function drawPenumbraEclipse(centerX, centerY, sceneScale) {
    const penumbra = getPenumbraEnvironment(gameplaySession.elapsedMs);
    const radius = eclipseRadius * 0.7 * sceneScale;
    const moonX = (penumbra.phase - 0.5) * radius * 3.4;
    context.save();
    context.translate(centerX, centerY);

    const corona = context.createRadialGradient(0, 0, radius * 0.55, 0, 0, radius * 2.8);
    corona.addColorStop(0, `rgba(255, 216, 145, ${0.33 * (1 - penumbra.intensity * 0.55)})`);
    corona.addColorStop(0.42, `rgba(255, 166, 80, ${0.17 * (1 - penumbra.intensity * 0.35)})`);
    corona.addColorStop(1, "rgba(255, 166, 80, 0)");
    context.fillStyle = corona;
    context.beginPath();
    context.arc(0, 0, radius * 2.8, 0, TAU);
    context.fill();

    context.save();
    context.rotate(elapsedTime * 0.006);
    for (const ray of eclipseRays) {
      context.globalAlpha = (0.045 + (Math.sin(elapsedTime * 0.35 + ray.phase) + 1) * 0.025)
        * (1 - penumbra.intensity * 0.48);
      context.strokeStyle = ray.warm
        ? "rgba(255, 222, 155, 0.95)"
        : "rgba(154, 222, 255, 0.82)";
      context.lineWidth = ray.warm ? 1.5 : 1;
      context.beginPath();
      context.moveTo(
        Math.cos(ray.angle) * radius * 1.1,
        Math.sin(ray.angle) * radius * 1.1
      );
      context.lineTo(
        Math.cos(ray.angle) * radius * ray.length * 1.8,
        Math.sin(ray.angle) * radius * ray.length * 1.8
      );
      context.stroke();
    }
    context.restore();

    context.globalAlpha = 1;
    const sun = context.createRadialGradient(
      -radius * 0.2,
      -radius * 0.24,
      radius * 0.08,
      0,
      0,
      radius
    );
    sun.addColorStop(0, "#fff8d8");
    sun.addColorStop(0.58, "#ffd77e");
    sun.addColorStop(1, "#e88e47");
    context.fillStyle = sun;
    context.shadowColor = "rgba(255, 194, 104, 0.8)";
    context.shadowBlur = radius * 0.55;
    context.beginPath();
    context.arc(0, 0, radius, 0, TAU);
    context.fill();
    context.shadowBlur = 0;

    const moon = context.createRadialGradient(
      moonX - radius * 0.16,
      -radius * 0.23,
      radius * 0.05,
      moonX,
      0,
      radius * 0.82
    );
    moon.addColorStop(0, "#1a2038");
    moon.addColorStop(0.76, "#080d1e");
    moon.addColorStop(1, "rgba(64, 82, 116, 0.96)");
    context.fillStyle = moon;
    context.shadowColor = "rgba(108, 187, 255, 0.55)";
    context.shadowBlur = radius * 0.24;
    context.beginPath();
    context.arc(moonX, 0, radius * 0.82, 0, TAU);
    context.fill();
    context.shadowBlur = 0;
    context.restore();
  }

  function drawInstrument(centerX, centerY, radius, needleAngle) {
    context.save();
    context.translate(centerX, centerY);

    context.beginPath();
    context.arc(0, 0, radius, Math.PI * 0.72, Math.PI * 2.28);
    context.strokeStyle = "rgba(125, 181, 239, 0.25)";
    context.lineWidth = 1;
    context.stroke();

    for (let tick = 0; tick <= 8; tick += 1) {
      const angle = Math.PI * 0.78 + (Math.PI * 1.44 * tick) / 8;
      const innerRadius = radius * (tick % 2 === 0 ? 0.78 : 0.84);
      context.beginPath();
      context.moveTo(Math.cos(angle) * innerRadius, Math.sin(angle) * innerRadius);
      context.lineTo(Math.cos(angle) * radius * 0.94, Math.sin(angle) * radius * 0.94);
      context.strokeStyle = tick === 6
        ? "rgba(239, 199, 123, 0.47)"
        : "rgba(157, 199, 236, 0.34)";
      context.stroke();
    }

    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(Math.cos(needleAngle) * radius * 0.67, Math.sin(needleAngle) * radius * 0.67);
    context.strokeStyle = "rgba(122, 224, 255, 0.62)";
    context.lineWidth = 1.4;
    context.stroke();
    context.beginPath();
    context.arc(0, 0, 2.2, 0, TAU);
    context.fillStyle = "rgba(226, 241, 255, 0.7)";
    context.fill();
    context.restore();
  }

  function drawMechanicalDecorations() {
    if (width < 400 || height < 460) {
      return;
    }

    const radius = Math.max(17, Math.min(width * 0.045, 36));
    const y = height * 0.84;
    drawInstrument(width * 0.09 + parallaxX * 3, y + parallaxY * 3, radius, Math.PI * 1.28);
    drawInstrument(width * 0.91 + parallaxX * 3, y + parallaxY * 3, radius, Math.PI * 1.68);
  }

  function drawDistantPlanet(centerX, centerY, radius, color) {
    context.save();
    context.fillStyle = "rgba(34, 79, 131, 0.2)";
    context.beginPath();
    context.arc(centerX, centerY, radius * 1.2, 0, TAU);
    context.fill();

    context.fillStyle = color;
    context.beginPath();
    context.arc(centerX, centerY, radius, 0, TAU);
    context.fill();

    context.strokeStyle = "rgba(183, 210, 255, 0.28)";
    context.lineWidth = Math.max(1, radius * 0.06);
    context.beginPath();
    context.ellipse(centerX, centerY, radius * 1.45, radius * 0.34, -0.22, 0, TAU);
    context.stroke();

    context.fillStyle = "rgba(171, 204, 255, 0.18)";
    context.beginPath();
    context.ellipse(centerX - radius * 0.25, centerY - radius * 0.2, radius * 0.28, radius * 0.16, -0.4, 0, TAU);
    context.fill();
    context.restore();
  }

  function traceObservatoryDome() {
    context.beginPath();
    context.moveTo(width * 0.045, height * 0.72);
    context.quadraticCurveTo(width * 0.5, -height * 0.14, width * 0.955, height * 0.72);
    context.lineTo(width * 0.955, height * 0.735);
    context.quadraticCurveTo(width * 0.5, -height * 0.12, width * 0.045, height * 0.735);
    context.closePath();
  }

  function drawObservatoryDome() {
    context.save();
    traceObservatoryDome();
    context.fillStyle = "rgba(45, 99, 145, 0.12)";
    context.fill();
    context.clip();

    context.lineWidth = Math.max(1, Math.min(width * 0.002, 2));
    for (let index = 0; index <= 10; index += 1) {
      const progress = index / 10;
      const x = width * (0.045 + progress * 0.91);
      const curve = progress * 2 - 1;
      const roofY = height * (0.15 + 0.57 * curve * curve);
      context.strokeStyle = index % 2 === 0
        ? "rgba(151, 197, 230, 0.3)"
        : "rgba(89, 205, 235, 0.2)";
      context.beginPath();
      context.moveTo(x, roofY);
      context.lineTo(x, height * 0.735);
      context.stroke();
    }

    for (let band = 0; band < 5; band += 1) {
      context.strokeStyle = band === 0
        ? "rgba(211, 183, 132, 0.28)"
        : "rgba(108, 175, 217, 0.2)";
      context.lineWidth = band === 0 ? 2 : 1;
      context.beginPath();
      context.moveTo(width * 0.045, height * 0.72);
      context.quadraticCurveTo(
        width * 0.5,
        height * (-0.14 + band * 0.16),
        width * 0.955,
        height * 0.72
      );
      context.stroke();
    }
    context.restore();

    context.save();
    traceObservatoryDome();
    context.strokeStyle = "rgba(167, 213, 244, 0.66)";
    context.lineWidth = Math.max(2, Math.min(width * 0.006, 7));
    context.shadowColor = "rgba(61, 190, 245, 0.28)";
    context.shadowBlur = 14;
    context.stroke();
    context.restore();

    context.save();
    context.strokeStyle = "rgba(212, 180, 125, 0.48)";
    context.lineWidth = Math.max(2, Math.min(width * 0.003, 4));
    context.beginPath();
    context.moveTo(width * 0.055, height * 0.725);
    context.lineTo(width * 0.055, height * 0.86);
    context.moveTo(width * 0.945, height * 0.725);
    context.lineTo(width * 0.945, height * 0.86);
    context.stroke();
    context.restore();
  }

  function drawPenumbralShadow() {
    const penumbra = getPenumbraEnvironment(gameplaySession.elapsedMs);
    const centerX = width * (0.12 + penumbra.phase * 0.76);
    const halfWidth = width * (0.1 + penumbra.intensity * 0.15);
    const opacity = 0.06 + penumbra.intensity * 0.43;
    context.save();
    context.beginPath();
    context.moveTo(width * 0.045, height * 0.735);
    context.quadraticCurveTo(width * 0.5, -height * 0.12, width * 0.955, height * 0.735);
    context.lineTo(width * 0.955, height * 0.79);
    context.lineTo(width * 0.045, height * 0.79);
    context.closePath();
    context.clip();
    const shadow = context.createLinearGradient(
      centerX - halfWidth * 2.1,
      0,
      centerX + halfWidth * 2.1,
      0
    );
    shadow.addColorStop(0, "rgba(10, 12, 38, 0)");
    shadow.addColorStop(0.3, `rgba(13, 15, 42, ${opacity * 0.34})`);
    shadow.addColorStop(0.5, `rgba(10, 12, 38, ${opacity})`);
    shadow.addColorStop(0.7, `rgba(13, 15, 42, ${opacity * 0.34})`);
    shadow.addColorStop(1, "rgba(10, 12, 38, 0)");
    context.fillStyle = shadow;
    context.fillRect(0, 0, width, height * 0.74);
    context.restore();
  }

  function drawObservatoryFloor(floorTop) {
    context.save();
    context.fillStyle = "rgba(8, 18, 37, 0.92)";
    context.fillRect(0, floorTop, width, height - floorTop);

    context.strokeStyle = "rgba(93, 174, 218, 0.2)";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(0, floorTop);
    context.lineTo(width, floorTop);
    context.moveTo(width * 0.5, floorTop);
    context.lineTo(width * 0.5, height);
    context.moveTo(width * 0.24, floorTop);
    context.lineTo(width * 0.08, height);
    context.moveTo(width * 0.76, floorTop);
    context.lineTo(width * 0.92, height);
    context.stroke();

    context.strokeStyle = "rgba(102, 206, 232, 0.12)";
    context.beginPath();
    context.ellipse(width * 0.5, floorTop + height * 0.055, width * 0.34, height * 0.045, 0, 0, TAU);
    context.stroke();
    context.restore();
  }

  function drawObservatoryWalkways(sideDeck, centerDeck) {
    const stationWidth = Math.min(width * 0.285, 340);
    const leftStart = width * 0.18 + stationWidth * 0.5;
    const leftEnd = width * 0.5 - stationWidth * 0.5;
    const rightStart = width * 0.5 + stationWidth * 0.5;
    const rightEnd = width * 0.82 - stationWidth * 0.5;

    context.save();
    context.lineCap = "round";
    context.strokeStyle = "rgba(10, 25, 45, 0.98)";
    context.lineWidth = Math.max(10, Math.min(width * 0.023, 28));
    context.beginPath();
    context.moveTo(leftStart, sideDeck + height * 0.015);
    context.lineTo(leftEnd, centerDeck + height * 0.015);
    context.moveTo(rightStart, centerDeck + height * 0.015);
    context.lineTo(rightEnd, sideDeck + height * 0.015);
    context.stroke();

    context.strokeStyle = "rgba(100, 203, 231, 0.52)";
    context.lineWidth = 1.4;
    context.beginPath();
    context.moveTo(leftStart, sideDeck + height * 0.015);
    context.lineTo(leftEnd, centerDeck + height * 0.015);
    context.moveTo(rightStart, centerDeck + height * 0.015);
    context.lineTo(rightEnd, sideDeck + height * 0.015);
    context.stroke();

    context.strokeStyle = "rgba(135, 174, 202, 0.32)";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(leftStart, sideDeck - height * 0.035);
    context.lineTo(leftEnd, centerDeck - height * 0.035);
    context.moveTo(rightStart, centerDeck - height * 0.035);
    context.lineTo(rightEnd, sideDeck - height * 0.035);
    context.stroke();
    context.restore();
  }

  function drawBalconyPlatform(centerX, deckY, stationWidth) {
    const halfWidth = stationWidth * 0.5;
    const depth = Math.max(13, height * 0.035);

    context.save();
    context.fillStyle = "rgba(17, 38, 63, 0.96)";
    context.beginPath();
    context.moveTo(centerX - halfWidth, deckY);
    context.lineTo(centerX + halfWidth, deckY);
    context.lineTo(centerX + halfWidth * 0.83, deckY + depth);
    context.lineTo(centerX - halfWidth * 0.83, deckY + depth);
    context.closePath();
    context.fill();
    context.strokeStyle = "rgba(119, 191, 226, 0.72)";
    context.lineWidth = 2;
    context.stroke();

    context.fillStyle = "rgba(79, 160, 191, 0.11)";
    context.fillRect(centerX - halfWidth * 0.82, deckY - height * 0.055, stationWidth * 0.82, height * 0.052);
    context.strokeStyle = "rgba(127, 210, 234, 0.43)";
    context.lineWidth = 1.2;
    context.beginPath();
    context.moveTo(centerX - halfWidth * 0.84, deckY - height * 0.055);
    context.lineTo(centerX + halfWidth * 0.84, deckY - height * 0.055);
    context.moveTo(centerX - halfWidth * 0.84, deckY - height * 0.055);
    context.lineTo(centerX - halfWidth * 0.84, deckY);
    context.moveTo(centerX + halfWidth * 0.84, deckY - height * 0.055);
    context.lineTo(centerX + halfWidth * 0.84, deckY);
    context.stroke();

    for (let post = -1; post <= 1; post += 1) {
      const postX = centerX + post * halfWidth * 0.76;
      context.beginPath();
      context.moveTo(postX, deckY - height * 0.055);
      context.lineTo(postX, deckY);
      context.stroke();
    }

    context.strokeStyle = "rgba(240, 199, 123, 0.48)";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(centerX - halfWidth * 0.83, deckY + depth);
    context.lineTo(centerX + halfWidth * 0.83, deckY + depth);
    context.stroke();
    context.restore();
  }

  function drawStationWheelArea(centerX, centerY, radius, flywheel) {
    const statusColor = getFlywheelStatusColor(flywheel.status);
    const directionSign = flywheel.direction === "clockwise" ? 1 : -1;
    const boltRadius = Math.max(1.4, radius * 0.055);
    const spokeWidth = Math.max(2, radius * 0.13);

    context.save();
    context.translate(centerX, centerY);

    context.fillStyle = "#0a1422";
    context.shadowColor = flywheel.centerGlow;
    context.shadowBlur = flywheel.selected ? 12 : 4;
    context.beginPath();
    context.arc(0, 0, radius * 1.12, 0, TAU);
    context.fill();
    context.shadowBlur = 0;

    context.strokeStyle = flywheel.outerMetal;
    context.lineWidth = Math.max(3, radius * 0.15);
    context.beginPath();
    context.arc(0, 0, radius * 0.91, 0, TAU);
    context.stroke();

    context.strokeStyle = "rgba(232, 243, 255, 0.56)";
    context.lineWidth = Math.max(1, radius * 0.035);
    context.beginPath();
    context.arc(0, 0, radius * 0.99, Math.PI * 1.08, Math.PI * 1.88);
    context.stroke();

    context.strokeStyle = flywheel.rotorMetal;
    context.lineWidth = Math.max(1, radius * 0.035);
    context.beginPath();
    context.arc(0, 0, radius * 0.79, 0, TAU);
    context.stroke();

    if (flywheel.outerMarkCount > 0) {
      context.strokeStyle = "rgba(195, 176, 227, 0.78)";
      context.lineWidth = Math.max(0.8, radius * 0.025);
      for (let mark = 0; mark < flywheel.outerMarkCount; mark += 1) {
        const angle = (TAU * mark) / flywheel.outerMarkCount;
        const innerRadius = mark % 3 === 0 ? radius * 1.03 : radius * 1.07;
        const outerRadius = radius * 1.14;
        context.beginPath();
        context.moveTo(Math.cos(angle) * innerRadius, Math.sin(angle) * innerRadius);
        context.lineTo(Math.cos(angle) * outerRadius, Math.sin(angle) * outerRadius);
        context.stroke();
      }
    }

    for (let bolt = 0; bolt < 8; bolt += 1) {
      const angle = (TAU * bolt) / 8;
      const boltX = Math.cos(angle) * radius * 0.91;
      const boltY = Math.sin(angle) * radius * 0.91;
      context.fillStyle = "#d9e3ed";
      context.beginPath();
      context.arc(boltX, boltY, boltRadius, 0, TAU);
      context.fill();
      context.fillStyle = "rgba(30, 45, 63, 0.9)";
      context.beginPath();
      context.arc(boltX, boltY, Math.max(0.6, boltRadius * 0.36), 0, TAU);
      context.fill();
    }

    context.fillStyle = flywheel.innerMetal;
    context.beginPath();
    context.arc(0, 0, radius * 0.75, 0, TAU);
    context.fill();

    context.save();
    context.rotate(flywheel.rotationAngle);
    context.strokeStyle = flywheel.rotorMetal;
    context.lineWidth = Math.max(1, radius * 0.045);
    context.beginPath();
    context.arc(0, 0, radius * 0.49, 0, TAU);
    context.stroke();

    for (let spoke = 0; spoke < flywheel.spokeCount; spoke += 1) {
      context.save();
      context.rotate((TAU * spoke) / flywheel.spokeCount);
      context.beginPath();
      context.moveTo(radius * 0.16, -spokeWidth * 0.38);
      context.lineTo(radius * 0.69, -spokeWidth * 0.5);
      context.lineTo(radius * 0.83, 0);
      context.lineTo(radius * 0.69, spokeWidth * 0.5);
      context.lineTo(radius * 0.16, spokeWidth * 0.38);
      context.closePath();
      context.fillStyle = flywheel.rotorMetal;
      context.fill();
      context.strokeStyle = "rgba(218, 234, 248, 0.68)";
      context.lineWidth = Math.max(0.8, radius * 0.025);
      context.stroke();

      context.strokeStyle = "rgba(235, 244, 255, 0.42)";
      context.lineWidth = Math.max(0.7, radius * 0.018);
      context.beginPath();
      context.moveTo(radius * 0.28, 0);
      context.lineTo(radius * 0.72, 0);
      context.stroke();
      context.restore();
    }
    context.restore();

    context.save();
    context.rotate(flywheel.rotationAngle);
    context.strokeStyle = statusColor;
    context.lineWidth = Math.max(1.5, radius * 0.055);
    context.shadowColor = statusColor;
    context.shadowBlur = flywheel.selected ? 10 : 5;
    context.beginPath();
    context.arc(0, 0, radius * 1.025, -0.22, 0.44);
    context.stroke();
    context.restore();

    context.shadowColor = flywheel.centerGlow;
    context.shadowBlur = flywheel.selected ? 11 : 4;
    context.fillStyle = flywheel.outerMetal;
    context.beginPath();
    context.arc(0, 0, radius * 0.23, 0, TAU);
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = "#111b2a";
    context.beginPath();
    context.arc(0, 0, radius * 0.14, 0, TAU);
    context.fill();
    context.fillStyle = flywheel.centerGlow;
    context.beginPath();
    context.arc(0, 0, Math.max(1.3, radius * 0.045), 0, TAU);
    context.fill();

    context.save();
    context.translate(0, -radius * 1.35);
    context.strokeStyle = flywheel.centerGlow;
    context.fillStyle = flywheel.centerGlow;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(-radius * 0.18, 0);
    context.lineTo(radius * 0.18, 0);
    context.stroke();
    context.beginPath();
    if (directionSign > 0) {
      context.moveTo(radius * 0.19, 0);
      context.lineTo(radius * 0.06, -radius * 0.09);
      context.lineTo(radius * 0.06, radius * 0.09);
    } else {
      context.moveTo(-radius * 0.19, 0);
      context.lineTo(-radius * 0.06, -radius * 0.09);
      context.lineTo(-radius * 0.06, radius * 0.09);
    }
    context.closePath();
    context.fill();
    context.restore();
    context.restore();
  }

  function drawStationConsole(centerX, deckY, stationWidth, flywheel, stationIndex) {
    const consoleWidth = Math.max(48, stationWidth * 0.46);
    const consoleHeight = Math.max(42, Math.min(height * 0.105, 76));
    const consoleX = centerX + stationWidth * 0.22;
    const consoleTop = deckY - consoleHeight;
    const screenX = consoleX - consoleWidth * 0.43;
    const screenY = consoleTop + consoleHeight * 0.11;
    const screenWidth = consoleWidth * 0.86;
    const screenHeight = consoleHeight * 0.62;
    const indicator = 0.68 + Math.sin(elapsedTime * 1.4 + stationIndex) * 0.08;

    context.save();
    context.fillStyle = "rgba(17, 34, 56, 0.98)";
    context.fillRect(consoleX - consoleWidth * 0.5, consoleTop, consoleWidth, consoleHeight);
    context.strokeStyle = flywheel.centerGlow;
    context.lineWidth = 1.5;
    context.strokeRect(consoleX - consoleWidth * 0.5, consoleTop, consoleWidth, consoleHeight);
    context.fillStyle = "rgba(21, 60, 82, 0.94)";
    context.fillRect(screenX, screenY, screenWidth, screenHeight);
    context.globalAlpha = 0.55;
    context.strokeStyle = flywheel.centerGlow;
    context.lineWidth = 1;
    context.strokeRect(screenX, screenY, screenWidth, screenHeight);
    context.globalAlpha = 1;

    const dialX = screenX + screenWidth * 0.31;
    const dialY = screenY + screenHeight * 0.53;
    const dialRadius = Math.max(8, Math.min(screenWidth * 0.19, screenHeight * 0.37));
    context.strokeStyle = getFlywheelStatusColor(flywheel.status);
    context.lineWidth = 1.4;
    context.beginPath();
    context.arc(dialX, dialY, dialRadius, Math.PI * 1.12, Math.PI * 1.88);
    context.stroke();
    const speedRatio = Math.min(flywheel.currentSpeed / flywheel.redlineLimit, 1);
    const needleAngle = Math.PI * 1.12 + speedRatio * Math.PI * 0.76;
    context.beginPath();
    context.moveTo(dialX, dialY);
    context.lineTo(
      dialX + Math.cos(needleAngle) * dialRadius * 0.7,
      dialY + Math.sin(needleAngle) * dialRadius * 0.7
    );
    context.stroke();
    context.fillStyle = "rgba(241, 199, 119, 0.62)";
    context.beginPath();
    context.arc(screenX + screenWidth * 0.2, screenY + screenHeight * 0.22, Math.max(1.5, consoleWidth * 0.025), 0, TAU);
    context.fill();
    context.globalAlpha = indicator;
    context.fillStyle = "#6ee7f4";
    context.beginPath();
    context.arc(screenX + screenWidth * 0.79, screenY + screenHeight * 0.22, Math.max(2, consoleWidth * 0.035), 0, TAU);
    context.fill();
    context.globalAlpha = 1;

    context.fillStyle = "rgba(195, 220, 238, 0.76)";
    context.font = `700 ${Math.max(6, Math.min(9, width * 0.007))}px Segoe UI, sans-serif`;
    context.textAlign = "center";
    context.fillText(flywheel.currentSpeed, screenX + screenWidth * 0.74, screenY + screenHeight * 0.78);

    context.strokeStyle = "rgba(109, 172, 207, 0.68)";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(consoleX - consoleWidth * 0.22, deckY);
    context.lineTo(consoleX - consoleWidth * 0.15, consoleTop + consoleHeight);
    context.moveTo(consoleX + consoleWidth * 0.22, deckY);
    context.lineTo(consoleX + consoleWidth * 0.15, consoleTop + consoleHeight);
    context.stroke();
    context.restore();
  }

  function drawObservatoryStation(centerX, deckY, flywheel, stationIndex) {
    const stationWidth = Math.min(width * 0.285, 340);
    const wheelRadius = Math.max(24, Math.min(stationWidth * 0.14, 48));
    const wheelX = centerX - stationWidth * 0.29;
    const deckDepth = Math.max(13, height * 0.035);

    drawBalconyPlatform(centerX, deckY, stationWidth);
    drawStationWheelArea(wheelX, deckY + deckDepth * 0.08, wheelRadius, flywheel);
    drawStationConsole(centerX, deckY, stationWidth, flywheel, stationIndex);
  }

  function updateFlywheelRotations(deltaTime) {
    for (const flywheel of getActiveFlywheels()) {
      const directionSign = flywheel.direction === "clockwise" ? 1 : -1;
      flywheel.rotationAngle =
        (flywheel.rotationAngle + flywheel.angularSpeed * deltaTime * directionSign) % TAU;
      if (flywheel.rotationAngle < 0) {
        flywheel.rotationAngle += TAU;
      }
    }
  }

  function synchronizeFlywheelAngularSpeed(flywheel) {
    if (
      !Number.isFinite(flywheel.currentSpeed)
      || !Number.isFinite(flywheel.maxSpeed)
      || flywheel.maxSpeed <= 0
    ) {
      throw new RangeError(`Invalid speed configuration for ${flywheel.name}.`);
    }

    flywheel.angularSpeed =
      (flywheel.currentSpeed / flywheel.maxSpeed) * MAX_FLYWHEEL_ANGULAR_SPEED;
  }

  function drawObservatoryNetworkLinks(sideDeck, centerDeck) {
    const stationWidth = Math.min(width * 0.285, 340);
    const wheelOffset = stationWidth * 0.29;
    const wheelDepth = Math.max(13, height * 0.035) * 0.08;
    const isDualOrbit = gameplayMode === "gameplay"
      && [2, 3, 4].includes(gameplayLevelNumber);
    const points = isDualOrbit
      ? [
        { x: width * 0.34 - wheelOffset, y: centerDeck + wheelDepth },
        { x: width * 0.66 - wheelOffset, y: centerDeck + wheelDepth }
      ]
      : [
        { x: width * 0.18 - wheelOffset, y: sideDeck + wheelDepth },
        { x: width * 0.5 - wheelOffset, y: centerDeck + wheelDepth },
        { x: width * 0.82 - wheelOffset, y: sideDeck + wheelDepth }
      ];
    const network = calculateNetworkState();
    const color = gameplayMode === "preview"
      ? "#73dff2"
      : getFlywheelStatusColor(network.status);

    context.save();
    context.lineCap = "round";
    context.strokeStyle = color;
    context.globalAlpha = 0.18;
    context.lineWidth = Math.max(5, width * 0.006);
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) {
      context.lineTo(point.x, point.y);
    }
    context.stroke();
    context.globalAlpha = 0.74;
    context.setLineDash([6, 8]);
    context.lineWidth = 1.5;
    context.shadowColor = color;
    context.shadowBlur = 8;
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) {
      context.lineTo(point.x, point.y);
    }
    context.stroke();
    context.setLineDash([]);
    context.shadowBlur = 0;
    context.globalAlpha = 0.9;
    context.fillStyle = color;
    for (const point of points) {
      context.beginPath();
      context.arc(point.x, point.y, Math.max(2, width * 0.004), 0, TAU);
      context.fill();
    }
    context.restore();
  }

  function drawTidalCurrents(deltaTime) {
    if (gameplayMode !== "gameplay" || gameplayLevelNumber !== 4) {
      return;
    }

    if (gameplayState === "PLAYING") {
      tidalVisualElapsed += deltaTime;
    }
    const tidal = getTidalEnvironment(gameplaySession.elapsedMs);
    const top = observatoryStageTop || height * 0.15;
    const sceneHeight = observatoryStageHeight || height * 0.3;
    const waterTop = top + sceneHeight * 0.22;
    const waterHeight = sceneHeight * 0.72;
    context.save();
    const water = context.createLinearGradient(0, waterTop, 0, waterTop + waterHeight);
    water.addColorStop(0, `rgba(15, 110, 178, ${0.08 + tidal.ebbWeight * 0.04})`);
    water.addColorStop(0.55, "rgba(8, 61, 122, 0.34)");
    water.addColorStop(1, "rgba(8, 25, 71, 0.12)");
    context.fillStyle = water;
    context.fillRect(0, waterTop, width, waterHeight);

    const drawFlow = (outward, opacity) => {
      if (opacity <= 0.01) {
        return;
      }
      const color = outward ? "91, 174, 255" : "71, 238, 255";
      context.globalAlpha = opacity;
      context.strokeStyle = `rgba(${color}, 0.64)`;
      context.fillStyle = `rgba(${color}, 0.82)`;
      context.lineWidth = Math.max(1, width * 0.0011);
      for (let row = 0; row < 6; row += 1) {
        const baseY = waterTop + waterHeight * (0.18 + row * 0.13);
        const span = width * 0.3;
        const speed = width * (0.025 + row * 0.0025);
        for (const side of [-1, 1]) {
          const direction = outward ? side : -side;
          const centerBase = side < 0 ? width * 0.28 : width * 0.72;
          const travelRange = width * 0.12;
          const travel = (
            tidalVisualElapsed * speed + row * span * 0.72
          ) % travelRange - travelRange / 2;
          const centerX = centerBase + direction * travel;
          const startX = centerX - span / 2;
          const endX = centerX + span / 2;
          context.beginPath();
          context.moveTo(startX, baseY);
          context.bezierCurveTo(
            startX + span * 0.32,
            baseY - Math.sin(tidalVisualElapsed * 0.8 + row) * waterHeight * 0.06,
            startX + span * 0.68,
            baseY + Math.cos(tidalVisualElapsed * 0.65 + row) * waterHeight * 0.06,
            endX,
            baseY
          );
          context.stroke();
          const tipX = direction > 0 ? endX : startX;
          context.beginPath();
          context.moveTo(tipX, baseY);
          context.lineTo(tipX - direction * 7, baseY - 4);
          context.lineTo(tipX - direction * 7, baseY + 4);
          context.closePath();
          context.fill();
        }
      }
    };

    drawFlow(true, tidal.ebbWeight);
    drawFlow(false, 1 - tidal.ebbWeight);
    context.globalAlpha = 1;
    context.strokeStyle = "rgba(99, 222, 255, 0.23)";
    context.shadowColor = "rgba(86, 204, 255, 0.54)";
    context.shadowBlur = 12;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(width * 0.21, waterTop + waterHeight * 0.78);
    context.bezierCurveTo(
      width * 0.38, waterTop + waterHeight * 0.5,
      width * 0.62, waterTop + waterHeight * 0.5,
      width * 0.79, waterTop + waterHeight * 0.78
    );
    context.stroke();
    context.restore();
  }

  function drawObservatoryEnvironment(deltaTime) {
    const planetRadius = Math.max(11, Math.min(width * 0.026, height * 0.045, 34));
    const stageHeight = observatoryStageHeight || height * 0.3;
    const stageTop = observatoryStageHeight ? observatoryStageTop : height * 0.15;
    const deckCenter = stageTop + stageHeight * 0.56;
    const sideDeck = stageTop + stageHeight * 0.68;
    drawNebula();
    drawStars(deltaTime);
    drawFloatingParticles(deltaTime);
    drawDistantPlanet(width * 0.13, height * 0.38, planetRadius, "#465e94");
    drawDistantPlanet(width * 0.88, height * 0.3, planetRadius * 0.74, "#5b4f87");
    drawTidalCurrents(deltaTime);
    drawOrbitalRings(deltaTime);
    drawEclipse();
    drawObservatoryDome();
    if (gameplayMode === "gameplay" && gameplayLevelNumber === 3) {
      drawPenumbralShadow();
    }
    drawObservatoryFloor(stageTop + stageHeight);
    drawObservatoryWalkways(sideDeck, deckCenter);
    if (gameplayMode === "gameplay") {
      if (gameplayLevelNumber === 5) {
        drawObservatoryNetworkLinks(sideDeck, deckCenter);
        drawObservatoryStation(width * 0.18, sideDeck, FLYWHEELS[0], 0);
        drawObservatoryStation(width * 0.5, deckCenter, FLYWHEELS[1], 1);
        drawObservatoryStation(width * 0.82, sideDeck, FLYWHEELS[2], 2);
      } else if ([2, 3, 4].includes(gameplayLevelNumber)) {
        drawObservatoryNetworkLinks(sideDeck, deckCenter);
        drawObservatoryStation(width * 0.34, deckCenter, FLYWHEELS[0], 0);
        drawObservatoryStation(width * 0.66, deckCenter, FLYWHEELS[1], 1);
      } else {
        drawObservatoryStation(width * 0.5, deckCenter, FLYWHEELS[0], 0);
      }
    } else {
      drawObservatoryNetworkLinks(sideDeck, deckCenter);
      drawObservatoryStation(width * 0.18, sideDeck, FLYWHEELS[0], 0);
      drawObservatoryStation(width * 0.5, deckCenter, FLYWHEELS[1], 1);
      drawObservatoryStation(width * 0.82, sideDeck, FLYWHEELS[2], 2);
    }
  }

  function renderBackground(deltaTime) {
    drawNebula();
    drawStars(deltaTime);
    drawFloatingParticles(deltaTime);
    drawShootingStars(deltaTime);
    drawOrbitalRings(deltaTime);
    drawEclipse();
    drawMechanicalDecorations();
  }

  function renderFrame(time) {
    animationFrameId = 0;
    if (document.hidden) {
      return;
    }

    const deltaTime = previousTime === 0
      ? 0
      : Math.min((time - previousTime) / 1000, 0.05);
    previousTime = time;
    const motionScale = isMotionReduced() ? 0.14 : 1;
    const animationDelta = deltaTime * motionScale;
    const parallaxEase = 1 - Math.exp(-deltaTime * 2.4);
    parallaxX += (pointerTargetX * motionScale - parallaxX) * parallaxEase;
    parallaxY += (pointerTargetY * motionScale - parallaxY) * parallaxEase;
    elapsedTime += animationDelta;

    const isGameplayScreen = currentScreenId === ENVIRONMENT_SCREEN_ID
      || currentScreenId === "hudPreviewScreen";
    const simulationActive = pauseOverlay.hidden
      && (gameplayMode === "preview"
        ? currentScreenId === ENVIRONMENT_SCREEN_ID
        : isGameplayScreen && gameplayState === "PLAYING");
    if (gameplayMode === "gameplay" && simulationActive) {
      updateGameplay(deltaTime);
    }
    if (simulationActive) {
      updateFlywheelRotations(animationDelta);
    }

    if (currentScreenId === ENVIRONMENT_SCREEN_ID) {
      drawObservatoryEnvironment(animationDelta);
    } else {
      renderBackground(animationDelta);
    }
    if (visualEffects) {
      visualEffects.update(deltaTime);
    }
    animationFrameId = window.requestAnimationFrame(renderFrame);
  }

  function startBackgroundAnimation() {
    if (!document.hidden && animationFrameId === 0) {
      animationFrameId = window.requestAnimationFrame(renderFrame);
    }
  }

  function setSettingsStatus(message, isError) {
    settingsStatus.textContent = message;
    settingsStatus.dataset.error = String(isError);
  }

  function readSavedSettings() {
    let stored;
    try {
      stored = window.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      setSettingsStatus("Browser storage could not be read. Preferences may not persist in this browsing mode.", true);
      return { ...DEFAULT_SETTINGS };
    }

    if (stored === null) {
      return { ...DEFAULT_SETTINGS };
    }

    let saved;
    try {
      saved = JSON.parse(stored);
    } catch (error) {
      setSettingsStatus("Saved preferences were invalid. Defaults are active; change a setting to save them.", true);
      return { ...DEFAULT_SETTINGS };
    }

    const valid = saved
      && (
        (typeof saved.musicEnabled === "boolean"
          && typeof saved.effectsEnabled === "boolean")
        || typeof saved.soundEnabled === "boolean"
      )
      && Number.isInteger(saved.musicVolume)
      && saved.musicVolume >= 0
      && saved.musicVolume <= 100
      && Number.isInteger(saved.effectsVolume)
      && saved.effectsVolume >= 0
      && saved.effectsVolume <= 100
      && typeof saved.reducedMotion === "boolean";

    if (!valid) {
      setSettingsStatus("Saved preferences were invalid. Defaults are active; change a setting to save them.", true);
      return { ...DEFAULT_SETTINGS };
    }

    return {
      musicEnabled: typeof saved.musicEnabled === "boolean"
        ? saved.musicEnabled
        : saved.soundEnabled,
      effectsEnabled: typeof saved.effectsEnabled === "boolean"
        ? saved.effectsEnabled
        : saved.soundEnabled,
      musicVolume: saved.musicVolume,
      effectsVolume: saved.effectsVolume,
      reducedMotion: saved.reducedMotion
    };
  }

  function saveSettings() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      setSettingsStatus("Preferences saved on this device.", false);
      return true;
    } catch (error) {
      setSettingsStatus("Browser storage could not save your preferences. Changes are active for this visit only.", true);
      return false;
    }
  }

  function syncSettingsInterface() {
    document.getElementById("musicEnabled").checked = settings.musicEnabled;
    document.getElementById("effectsEnabled").checked = settings.effectsEnabled;
    document.getElementById("musicVolume").value = String(settings.musicVolume);
    document.getElementById("effectsVolume").value = String(settings.effectsVolume);
    document.getElementById("reducedMotion").checked = settings.reducedMotion;
    document.getElementById("musicVolumeValue").value = `${settings.musicVolume}%`;
    document.getElementById("effectsVolumeValue").value = `${settings.effectsVolume}%`;
    document.getElementById("musicVolume").disabled = !settings.musicEnabled;
    document.getElementById("effectsVolume").disabled = !settings.effectsEnabled;
    document.documentElement.classList.toggle("reduced-motion", settings.reducedMotion);
    if (audioManager) {
      audioManager.setPreferences(settings);
    }
    if (visualEffects) {
      visualEffects.setReducedMotion(isMotionReduced());
    }
  }

  function updateSettingFromControl(control) {
    const key = control.dataset.setting;
    if (!Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key)) {
      throw new Error(`Unknown Eclipse Tachometer setting: ${key}`);
    }

    if (typeof DEFAULT_SETTINGS[key] === "boolean") {
      settings[key] = control.checked;
    } else {
      const value = Number(control.value);
      if (!Number.isInteger(value) || value < 0 || value > 100) {
        setSettingsStatus("Volume must be a whole number from 0 to 100.", true);
        syncSettingsInterface();
        return;
      }
      settings[key] = value;
      document.getElementById(`${key}Value`).value = `${value}%`;
    }

    syncSettingsInterface();
    saveSettings();
  }

  function setActiveScreen(screenId, shouldFocus) {
    const targetScreen = document.getElementById(screenId);
    if (!targetScreen || !targetScreen.classList.contains("screen")) {
      throw new Error(`Unknown Eclipse Tachometer screen: ${screenId}`);
    }

    for (const screen of document.querySelectorAll(".screen")) {
      screen.hidden = screen !== targetScreen;
    }
    currentScreenId = screenId;
    if (audioManager) {
      audioManager.setMusicScene(screenId === VIDEO_SCREEN_ID ? null : "observatory");
    }
    appShell.scrollTop = 0;
    if (
      gameplayPausedByNavigation
      && gameplayMode === "gameplay"
      && (screenId === ENVIRONMENT_SCREEN_ID || screenId === "hudPreviewScreen")
    ) {
      gameplayPausedByNavigation = false;
      pauseOverlay.hidden = false;
      const pauseButton = targetScreen.querySelector('[data-hud-action="pause"]');
      if (pauseButton) {
        pauseButton.setAttribute("aria-expanded", "true");
      }
    }
    updateObservatoryLayout();
    const selectedFlywheel = FLYWHEELS.find((flywheel) => flywheel.selected);
    if (selectedFlywheel) {
      renderManualControlState(selectedFlywheel, getFlywheelStatus(selectedFlywheel));
    }
    renderGameplayInterface();

    if (shouldFocus) {
      const heading = targetScreen.querySelector(".game-title, .screen-title");
      if (heading) {
        heading.focus({ preventScroll: true });
      }
    }
  }

  function renderHomePage(shouldFocus) {
    setActiveScreen(HOME_SCREEN_ID, shouldFocus);
  }

  function showScreen(screenId, shouldFocus) {
    setActiveScreen(screenId, shouldFocus);
  }

  function isLevelUnlocked(levelNumber) {
    if (levelNumber === 1) {
      return true;
    }
    if (levelNumber === 2) {
      return isValidLevelOneCompletionRecord(levelOneCompletionRecord);
    }
    if (levelNumber === 3) {
      return isValidLevelOneCompletionRecord(levelOneCompletionRecord)
        && isValidLevelTwoCompletionRecord(levelTwoCompletionRecord);
    }
    if (levelNumber === 4) {
      return isValidLevelOneCompletionRecord(levelOneCompletionRecord)
        && isValidLevelTwoCompletionRecord(levelTwoCompletionRecord)
        && isValidLevelThreeCompletionRecord(levelThreeCompletionRecord);
    }
    return levelNumber === 5
      && isValidLevelOneCompletionRecord(levelOneCompletionRecord)
      && isValidLevelTwoCompletionRecord(levelTwoCompletionRecord)
      && isValidLevelThreeCompletionRecord(levelThreeCompletionRecord)
      && isValidLevelFourCompletionRecord(levelFourCompletionRecord);
  }

  function getLevelProgressLabel(levelNumber) {
    if (levelNumber === 1 && isValidLevelOneCompletionRecord(levelOneCompletionRecord)) {
      return "COMPLETED";
    }
    if (levelNumber === 2 && isValidLevelTwoCompletionRecord(levelTwoCompletionRecord)) {
      return "COMPLETED";
    }
    if (levelNumber === 3 && isValidLevelThreeCompletionRecord(levelThreeCompletionRecord)) {
      return "COMPLETED";
    }
    if (levelNumber === 4 && isValidLevelFourCompletionRecord(levelFourCompletionRecord)) {
      return "COMPLETED";
    }
    if (
      levelNumber === 5
      && gameplayMode === "gameplay"
      && gameplayLevelNumber === 5
      && gameplayState === "COMPLETED"
      && gameplaySession.levelFiveCompletionVerified
      && isValidLevelFiveSessionSummary(gameplaySession.levelFiveSummary)
    ) {
      return "COMPLETED";
    }
    return isLevelUnlocked(levelNumber) ? "UNLOCKED" : "LOCKED";
  }

  function getSavedBestScore(levelNumber) {
    let isValidRecord;
    if (levelNumber === 1) {
      isValidRecord = isValidLevelOneCompletionRecord;
    } else if (levelNumber === 2) {
      isValidRecord = isValidLevelTwoCompletionRecord;
    } else if (levelNumber === 3) {
      isValidRecord = isValidLevelThreeCompletionRecord;
    } else if (levelNumber === 4) {
      isValidRecord = isValidLevelFourCompletionRecord;
    } else {
      return null;
    }

    const validScores = completedScoreSummaries
      .filter((summary) =>
        summary.levelNumber === levelNumber && isValidRecord(summary)
      )
      .map((summary) => summary.finalScore);
    return validScores.length > 0
      ? validScores.reduce((bestScore, score) => Math.max(bestScore, score))
      : null;
  }

  function renderLevelSelection() {
    const levelGrid = document.getElementById("levelGrid");
    levelGrid.replaceChildren();
    renderScoreHistory();

    for (const level of LEVELS) {
      const unlocked = isLevelUnlocked(level.number);
      const progressLabel = getLevelProgressLabel(level.number);
      const unavailable = level.number === 6;
      const sessionOnlyLevelFiveCompletion =
        level.number === 5 && progressLabel === "COMPLETED";
      const bestScore = getSavedBestScore(level.number);
      const button = document.createElement("button");
      button.className = `level-card${progressLabel === "COMPLETED" ? " level-card-completed" : ""}${unavailable ? " level-card-unavailable" : ""}`;
      button.type = "button";
      button.dataset.level = String(level.number);
      button.dataset.unlocked = String(unlocked);
      button.dataset.progress = progressLabel.toLowerCase();
      button.dataset.availability = unavailable ? "not-implemented" : "implemented";
      button.disabled = unavailable;
      button.setAttribute(
        "aria-label",
        `Level ${level.number}: ${level.name}, ${level.difficulty}, target ${formatRpm(level.targetScore)} points, ${progressLabel.toLowerCase()}${bestScore === null ? "" : `, best score ${formatRpm(bestScore)}`}${unavailable ? ", gameplay not implemented" : sessionOnlyLevelFiveCompletion ? ", completed this session, result not saved, replay available" : progressLabel === "COMPLETED" ? ", replay available" : ""}`
      );

      const topLine = document.createElement("span");
      topLine.className = "level-card-topline";
      const number = document.createElement("span");
      number.className = "level-number";
      number.textContent = `LEVEL ${String(level.number).padStart(2, "0")}`;
      const state = document.createElement("span");
      state.className = "level-lock-state";
      state.textContent = progressLabel;
      topLine.append(number, state);

      const name = document.createElement("h3");
      name.textContent = level.name;
      const difficulty = document.createElement("p");
      difficulty.className = "level-difficulty";
      difficulty.textContent =
        `Difficulty: ${level.difficulty} · Target: ${formatRpm(level.targetScore)} points`;
      const best = document.createElement("p");
      best.className = "level-card-best";
      best.textContent = bestScore === null
        ? level.number === 5
          ? "Best score: Not saved"
          : "Best score: —"
        : `Best score: ${formatRpm(bestScore)} points`;
      const availability = document.createElement("span");
      availability.className = "level-card-availability";
      if (unavailable) {
        availability.textContent = "GAMEPLAY NOT IMPLEMENTED";
      } else if (sessionOnlyLevelFiveCompletion) {
        availability.textContent = "COMPLETED THIS SESSION · REPLAY AVAILABLE";
      } else if (progressLabel === "COMPLETED") {
        availability.textContent = "REPLAY AVAILABLE · SELECT TO PLAY AGAIN";
      } else if (level.number === 5 && unlocked) {
        availability.textContent = "PLAYABLE · RESULTS ARE SESSION-ONLY";
      } else {
        availability.textContent = unlocked
          ? "SELECT TO VIEW BRIEFING"
          : "COMPLETE THE PREVIOUS LEVEL TO UNLOCK";
      }
      button.append(topLine, name, difficulty, best, availability);
      levelGrid.append(button);
    }
    const levelFiveStatus = getLevelProgressLabel(5);
    let levelSelectionMessage;
    if (levelFiveStatus === "COMPLETED") {
      levelSelectionMessage =
        "Orbital Synchronization was completed this session. Its result is not saved; Eclipse Master is locked and gameplay is not implemented.";
    } else if (levelFiveStatus === "UNLOCKED") {
      levelSelectionMessage =
        "Tidal Reversal is verified. Orbital Synchronization is playable with session-only results; Eclipse Master is locked and gameplay is not implemented.";
    } else if (getLevelProgressLabel(4) === "UNLOCKED") {
      levelSelectionMessage =
        "Penumbra Shift is verified. Tidal Reversal is unlocked; Levels 5–6 remain locked. Eclipse Master gameplay is not implemented.";
    } else if (getLevelProgressLabel(3) === "COMPLETED") {
      levelSelectionMessage =
        "Penumbra Shift is verified. Tidal Reversal remains locked until its result is validated; Level 6 gameplay is not implemented.";
    } else if (isValidLevelTwoCompletionRecord(levelTwoCompletionRecord)) {
      levelSelectionMessage =
        "Dual Orbit Challenge is verified. Penumbra Shift is unlocked; Levels 4–6 remain locked. Level 6 gameplay is not implemented.";
    } else if (isLevelUnlocked(2)) {
      levelSelectionMessage =
        "Solar Calibration is verified. Level 2 is unlocked; Levels 3–6 remain locked. Level 6 gameplay is not implemented.";
    } else {
      levelSelectionMessage =
        "Level 1 is unlocked. Complete Solar Calibration to unlock Level 2; Level 6 gameplay is not implemented.";
    }
    document.getElementById("levelSelectionStatus").textContent =
      levelSelectionMessage;
  }

  function renderInstructionLevels() {
    const levelGrid = document.getElementById("instructionLevelGrid");
    const startButton = document.getElementById("startLevelOneButton");
    const levelOne = LEVELS.find((level) => level.number === 1);
    if (!levelOne) {
      throw new Error("Eclipse Tachometer is missing Level 1.");
    }

    levelGrid.replaceChildren();
    for (const level of LEVELS) {
      const unlocked = isLevelUnlocked(level.number);
      const progressLabel = getLevelProgressLabel(level.number);
      const card = document.createElement("article");
      card.className = `challenge-card${unlocked ? "" : " challenge-card-locked"}`;
      card.dataset.unlocked = String(unlocked);
      card.dataset.progress = progressLabel.toLowerCase();

      const topLine = document.createElement("div");
      topLine.className = "challenge-card-topline";
      const number = document.createElement("span");
      number.textContent = `LEVEL ${String(level.number).padStart(2, "0")}`;
      const state = document.createElement("span");
      state.className = "challenge-card-status";
      state.textContent = progressLabel;
      topLine.append(number, state);

      const title = document.createElement("h4");
      title.textContent = level.name;
      const description = document.createElement("p");
      description.textContent =
        `${level.description} Target score: ${formatRpm(level.targetScore)} points.`;
      card.append(topLine, title, description);
      levelGrid.append(card);
    }

    startButton.disabled = !isLevelUnlocked(levelOne.number);
  }

  function getFlywheelStatus(flywheel) {
    if (flywheel.currentSpeed >= flywheel.redlineLimit) {
      flywheel.status = "critical";
    } else if (
      Number.isFinite(flywheel.cautionLimit)
      && flywheel.currentSpeed > flywheel.cautionLimit
    ) {
      flywheel.status = "critical";
    } else if (
      flywheel.currentSpeed < flywheel.safeMin
      || flywheel.currentSpeed > flywheel.safeLimit
    ) {
      flywheel.status = "caution";
    } else {
      flywheel.status = "safe";
    }
    return flywheel.status;
  }

  function getFlywheelStatusColor(status) {
    const color = FLYWHEEL_STATUS_COLORS[status];
    if (!color) {
      throw new Error(`Unknown flywheel status: ${status}`);
    }
    return color;
  }

  function formatRpm(value) {
    return value.toLocaleString("en-US");
  }

  function getCurrentLevelConfig() {
    if (gameplayLevelNumber === 1) {
      return LEVEL_ONE_CONFIG;
    }
    if (gameplayLevelNumber === 2) {
      return LEVEL_TWO_CONFIG;
    }
    if (gameplayLevelNumber === 3) {
      return LEVEL_THREE_CONFIG;
    }
    if (gameplayLevelNumber === 4) {
      return LEVEL_FOUR_CONFIG;
    }
    if (gameplayLevelNumber === 5) {
      return LEVEL_FIVE_CONFIG;
    }
    throw new Error(`No playable configuration exists for level ${gameplayLevelNumber}.`);
  }

  function getCurrentLevelObjectives() {
    if (gameplayLevelNumber === 1) {
      return LEVEL_ONE_OBJECTIVES;
    }
    if (gameplayLevelNumber === 2) {
      return LEVEL_TWO_OBJECTIVES;
    }
    if (gameplayLevelNumber === 3) {
      return LEVEL_THREE_OBJECTIVES;
    }
    if (gameplayLevelNumber === 4) {
      return LEVEL_FOUR_OBJECTIVES;
    }
    if (gameplayLevelNumber === 5) {
      return LEVEL_FIVE_OBJECTIVES;
    }
    throw new Error(`No mission objectives exist for level ${gameplayLevelNumber}.`);
  }

  function getActiveFlywheels() {
    if (gameplayMode !== "gameplay") {
      return FLYWHEELS;
    }
    if (gameplayLevelNumber === 2) {
      return LEVEL_TWO_FLYWHEELS;
    }
    if (gameplayLevelNumber === 3) {
      return LEVEL_THREE_FLYWHEELS;
    }
    if (gameplayLevelNumber === 4) {
      return LEVEL_FOUR_FLYWHEELS;
    }
    if (gameplayLevelNumber === 5) {
      return LEVEL_FIVE_FLYWHEELS;
    }
    return LEVEL_ONE_FLYWHEELS;
  }

  function getPenumbraEnvironment(elapsedMs = 0) {
    const cyclePosition =
      (Math.max(0, elapsedMs) % LEVEL_THREE_CONFIG.penumbraCycleDurationMs)
      / LEVEL_THREE_CONFIG.penumbraCycleDurationMs;
    const phase = cyclePosition <= 0.5
      ? cyclePosition * 2
      : (1 - cyclePosition) * 2;
    const intensity = Math.sin(phase * Math.PI);
    const pressure = Math.round(15 + intensity * 75);
    const state = intensity < 0.35
      ? "CLEAR LIGHT"
      : intensity < 0.76
        ? "PARTIAL PENUMBRA"
        : "DEEP PENUMBRA";
    return {
      phase,
      intensity,
      pressure,
      state,
      movement: cyclePosition <= 0.5 ? "ADVANCING →" : "RECEDING ←",
      pressurePenalty: Math.round((pressure - 15) / 75 * 12)
    };
  }

  function getTidalEnvironment(elapsedMs = 0) {
    const config = LEVEL_FOUR_CONFIG;
    const cycleDurationMs = config.ebbDurationMs
      + config.transitionDurationMs
      + config.floodDurationMs
      + config.transitionDurationMs;
    let remainingMs = Math.max(0, elapsedMs) % cycleDurationMs;
    let phase;
    let phaseDurationMs;
    let phaseElapsedMs;
    let ebbWeight;
    let direction;

    if (remainingMs < config.ebbDurationMs) {
      phase = "EBB CURRENT";
      phaseDurationMs = config.ebbDurationMs;
      phaseElapsedMs = remainingMs;
      ebbWeight = 1;
      direction = "OUTWARD";
    } else if ((remainingMs -= config.ebbDurationMs) < config.transitionDurationMs) {
      phase = "TRANSITION TO FLOOD";
      phaseDurationMs = config.transitionDurationMs;
      phaseElapsedMs = remainingMs;
      const progress = phaseElapsedMs / phaseDurationMs;
      const easedProgress = progress * progress * (3 - 2 * progress);
      ebbWeight = 1 - easedProgress;
      direction = "EBB → FLOOD";
    } else if ((remainingMs -= config.transitionDurationMs) < config.floodDurationMs) {
      phase = "FLOOD CURRENT";
      phaseDurationMs = config.floodDurationMs;
      phaseElapsedMs = remainingMs;
      ebbWeight = 0;
      direction = "INWARD";
    } else {
      remainingMs -= config.floodDurationMs;
      phase = "TRANSITION TO EBB";
      phaseDurationMs = config.transitionDurationMs;
      phaseElapsedMs = remainingMs;
      const progress = phaseElapsedMs / phaseDurationMs;
      const easedProgress = progress * progress * (3 - 2 * progress);
      ebbWeight = easedProgress;
      direction = "FLOOD → EBB";
    }

    const pressure = Math.round(75 - ebbWeight * 40);
    return {
      phase,
      direction,
      pressure,
      pressurePenalty: Math.round(((pressure - 35) / 40) * 12),
      ebbWeight,
      phaseProgress: phaseElapsedMs / phaseDurationMs,
      remainingMs: phaseDurationMs - phaseElapsedMs,
      cycleProgress: (Math.max(0, elapsedMs) % cycleDurationMs) / cycleDurationMs
    };
  }

  function getSpeedUnitLabel() {
    return gameplayMode === "gameplay" ? "UNITS" : "RPM";
  }

  function getSpeedAdjustmentStep() {
    return gameplayMode === "gameplay"
      ? getCurrentLevelConfig().speedStep
      : SPEED_ADJUSTMENT_STEP;
  }

  function getOrbitalSynchronizationState() {
    const config = LEVEL_FIVE_CONFIG;
    const activeFlywheels = getActiveFlywheels();
    const speedDeviations = {};
    let totalDeviation = 0;
    let maximumDeviation = 0;
    let directionsMatch = true;

    for (const target of config.synchronizationTargets) {
      const flywheel = activeFlywheels.find((item) => item.id === target.id);
      if (!flywheel) {
        throw new Error(`Orbital Synchronization is missing Flywheel ${target.id}.`);
      }
      const deviation = Math.abs(flywheel.currentSpeed - target.speed);
      speedDeviations[target.id] = deviation;
      totalDeviation += deviation;
      maximumDeviation = Math.max(maximumDeviation, deviation);
      directionsMatch = directionsMatch && flywheel.direction === target.direction;
    }

    const meanDeviation = totalDeviation / config.synchronizationTargets.length;
    const directionErrors = directionsMatch
      ? 0
      : config.synchronizationTargets.filter((target) => {
        const flywheel = activeFlywheels.find((item) => item.id === target.id);
        return flywheel.direction !== target.direction;
      }).length;
    const score = Math.max(
      0,
      Math.min(100, Math.round(100 - meanDeviation * 5 - directionErrors * 15))
    );
    const allSafe = activeFlywheels.every(
      (flywheel) => getFlywheelStatus(flywheel) === "safe"
    );

    return {
      score,
      meanDeviation,
      maximumDeviation,
      speedDeviations,
      directionsMatch,
      allSafe,
      isSynchronized: allSafe
        && directionsMatch
        && maximumDeviation <= config.synchronizationTolerance
        && score >= config.minimumSynchronizationScore
    };
  }

  function calculateNetworkState() {
    let minimumSpeed = Infinity;
    let maximumSpeed = -Infinity;
    let safeCount = 0;
    let clockwiseCount = 0;
    let counterclockwiseCount = 0;
    const activeFlywheels = getActiveFlywheels();
    for (const flywheel of activeFlywheels) {
      minimumSpeed = Math.min(minimumSpeed, flywheel.currentSpeed);
      maximumSpeed = Math.max(maximumSpeed, flywheel.currentSpeed);
      if (getFlywheelStatus(flywheel) === "safe") {
        safeCount += 1;
      }
      if (flywheel.direction === "clockwise") {
        clockwiseCount += 1;
      } else {
        counterclockwiseCount += 1;
      }
    }
    const spread = maximumSpeed - minimumSpeed;
    const directionDisagreement = activeFlywheels.length
      - Math.max(clockwiseCount, counterclockwiseCount);
    const safeStatuses = activeFlywheels.map((flywheel) => getFlywheelStatus(flywheel));
    const isDualFlywheelLevel = gameplayMode === "gameplay"
      && [2, 3, 4, 5].includes(gameplayLevelNumber);
    const isOrbitalSynchronization = gameplayMode === "gameplay"
      && gameplayLevelNumber === 5;
    const synchronization = isOrbitalSynchronization
      ? getOrbitalSynchronizationState()
      : null;
    const penumbra = gameplayMode === "gameplay" && gameplayLevelNumber === 3
      ? getPenumbraEnvironment(gameplaySession.elapsedMs)
      : null;
    const tidal = gameplayMode === "gameplay" && gameplayLevelNumber === 4
      ? getTidalEnvironment(gameplaySession.elapsedMs)
      : null;
    const stability = isOrbitalSynchronization
      ? Math.max(
        0,
        Math.min(
          100,
          Math.round(
            100
            - synchronization.meanDeviation * 3
            - (activeFlywheels.length - safeCount) * 35
            - (synchronization.directionsMatch ? 0 : 8)
          )
        )
      )
      : isDualFlywheelLevel
      ? Math.max(
        0,
        Math.min(
          100,
          Math.round(
            100
            - Math.abs(spread - 10) * 1.5
            - (activeFlywheels.length - safeCount) * 35
            - (activeFlywheels[0].direction === activeFlywheels[1].direction ? 12 : 0)
            - (penumbra ? penumbra.pressurePenalty : tidal ? tidal.pressurePenalty : 0)
          )
        )
      )
      : gameplayMode === "gameplay"
        ? safeStatuses[0] === "safe"
          ? 100
          : safeStatuses[0] === "critical"
            ? 0
            : 60
        : Math.max(
          0,
          Math.min(100, Math.round(100 - spread / 10 - directionDisagreement * 20))
        );
    const directionsAligned = synchronization
      ? synchronization.directionsMatch
      : directionDisagreement === 0;
    const objectiveMet = safeCount === activeFlywheels.length
      && (isOrbitalSynchronization
        ? synchronization.isSynchronized
        : isDualFlywheelLevel || directionsAligned)
      && stability >= NETWORK_STABILITY_TARGET;
    const status = gameplayMode === "preview"
      ? stability <= 20
        ? "critical"
        : objectiveMet
          ? "safe"
          : "caution"
      : safeStatuses.includes("critical")
        || (gameplayMode === "gameplay" && [3, 4, 5].includes(gameplayLevelNumber) && stability <= 15)
        ? "critical"
        : penumbra && penumbra.state === "DEEP PENUMBRA" && objectiveMet
          ? "caution"
          : tidal && !objectiveMet
            ? "caution"
        : objectiveMet
          ? "safe"
          : "caution";

    return {
      spread,
      stability,
      safeCount,
      directionsAligned,
      objectiveMet,
      synchronizationScore: synchronization ? synchronization.score : null,
      synchronized: synchronization ? synchronization.isSynchronized : null,
      synchronization,
      tidalPhase: tidal ? tidal.phase : null,
      environmentalPressure: penumbra ? penumbra.pressure : tidal ? tidal.pressure : null,
      pressurePenalty: penumbra ? penumbra.pressurePenalty : tidal ? tidal.pressurePenalty : 0,
      status
    };
  }

  function recordGameplayEvent(type, flywheel, details) {
    if (gameplayMode !== "gameplay") {
      return;
    }

    gameplaySession.events.push({
      type,
      flywheelId: flywheel ? flywheel.id : null,
      elapsedMs: Math.round(gameplaySession.elapsedMs),
      details: details || {}
    });
    if (gameplaySession.events.length > MAX_GAMEPLAY_EVENTS) {
      gameplaySession.events.shift();
    }
  }

  function recordScoringEvent(category, eventKey, flywheel, reason) {
    const rule = SCORING_RULES[category];
    if (!rule) {
      throw new Error(`Unknown scoring category: ${category}`);
    }
    if (typeof eventKey !== "string" || eventKey.length === 0 || typeof reason !== "string") {
      throw new Error("Scoring events require a unique key and an explanation.");
    }
    if (gameplaySession.scoringEventKeys.has(eventKey)) {
      return null;
    }

    const scoringEvent = {
      eventKey,
      category,
      points: rule.points,
      reason,
      flywheelId: flywheel ? flywheel.id : null,
      elapsedMs: Math.round(gameplaySession.elapsedMs)
    };
    gameplaySession.scoringEventKeys.add(eventKey);
    gameplaySession.scoringEvents.push(scoringEvent);
    gameplaySession.pointsByCategory[category] += rule.points;
    gameplaySession.score += rule.points;
    recordGameplayEvent("points-awarded", flywheel, scoringEvent);
    return scoringEvent;
  }

  function showScoreAward(scoringEvent) {
    const now = performance.now();
    if (now - scoreToastLastAt > 500) {
      scoreToastEntries = [];
    }
    scoreToastEntries.push(`+${scoringEvent.points} ${scoringEvent.reason}`);
    scoreToastLastAt = now;
    scoreAwardToastText.textContent = scoreToastEntries.join(" · ");
    scoreAwardToast.hidden = false;
    scoreAwardToast.classList.remove("is-visible");
    void scoreAwardToast.offsetWidth;
    scoreAwardToast.classList.add("is-visible");
    if (visualEffects) {
      visualEffects.showScore(scoringEvent.points);
    }
    if (audioManager) {
      audioManager.playSfx("scoreEarned");
    }
    window.clearTimeout(scoreToastTimeoutId);
    scoreToastTimeoutId = window.setTimeout(() => {
      scoreAwardToast.hidden = true;
      scoreAwardToast.classList.remove("is-visible");
      scoreToastEntries = [];
      scoreToastTimeoutId = 0;
    }, 2400);
  }

  function clearScoreAwardToast() {
    window.clearTimeout(scoreToastTimeoutId);
    scoreToastTimeoutId = 0;
    scoreToastEntries = [];
    scoreToastLastAt = 0;
    scoreAwardToast.hidden = true;
    scoreAwardToast.classList.remove("is-visible");
    scoreAwardToastText.textContent = "";
  }

  function awardPoints(category, eventKey, flywheel, reason) {
    if (gameplayMode !== "gameplay" || gameplayState !== "PLAYING") {
      return false;
    }
    const scoringEvent = recordScoringEvent(category, eventKey, flywheel, reason);
    if (!scoringEvent) {
      return false;
    }
    updateScoreDisplay();
    showScoreAward(scoringEvent);
    return true;
  }

  function completeScoringObjective(objectiveId, objectiveLabel, conditionMet) {
    if (
      gameplayMode !== "gameplay"
      || gameplayState !== "PLAYING"
      || !conditionMet
      || gameplaySession.completedScoringObjectives.has(objectiveId)
    ) {
      return false;
    }
    const completed = awardPoints(
      "objectiveCompletion",
      `objective:${gameplayLevelNumber}:${objectiveId}`,
      null,
      objectiveLabel
    );
    if (!completed) {
      return false;
    }
    gameplaySession.completedScoringObjectives.set(objectiveId, objectiveLabel);
    recordGameplayEvent("scoring-objective-completed", null, { objectiveId, objectiveLabel });
    renderMissionObjectiveProgress();
    const objectiveItem = [
      document.getElementById("missionObjectiveChecks"),
      document.getElementById("hudMissionObjectiveChecks")
    ]
      .map((list) => list.querySelector(`[data-mission-objective="${objectiveId}"]`))
      .find((item) => item && item.getClientRects().length > 0);
    if (visualEffects) {
      visualEffects.completeObjective(objectiveItem);
    }
    if (audioManager) {
      audioManager.playSfx("objectiveCompleted");
    }
    return true;
  }

  function getCurrentLevelName() {
    const level = LEVELS.find((item) => item.number === gameplayLevelNumber);
    if (!level) {
      throw new Error(`Unknown Eclipse Tachometer level: ${gameplayLevelNumber}`);
    }
    return level.name;
  }

  function getStabilityPrerequisiteObjectiveId() {
    return [2, 3, 4, 5].includes(gameplayLevelNumber)
      ? "network-stable"
      : "safe-range";
  }

  function areActiveFlywheelsSafe() {
    return getActiveFlywheels().every(
      (flywheel) => getFlywheelStatus(flywheel) === "safe"
    );
  }

  function canMaintainStabilityCheck() {
    const network = calculateNetworkState();
    return areActiveFlywheelsSafe()
      && (gameplayLevelNumber === 1
        || (network.objectiveMet
          && network.stability >= NETWORK_STABILITY_TARGET
          && (gameplayLevelNumber === 3 || network.status === "safe")));
  }

  function getCurrentLevelObjectiveCondition(objectiveId) {
    const allSafe = areActiveFlywheelsSafe();
    switch (objectiveId) {
      case "start":
        return false;
      case "adjust":
        return gameplaySession.manualSpeedAdjustments > 0;
      case "safe-range":
        return gameplayLevelNumber === 1
          ? gameplaySession.safeRangeEnteredAfterAdjustment && allSafe
          : ["A", "B"].every((id) =>
            gameplaySession.safeRangeEnteredFlywheelIds.has(id)
          ) && allSafe;
      case "adjust-a":
        return [2, 3, 4, 5].includes(gameplayLevelNumber)
          && gameplaySession.manuallyAdjustedFlywheelIds.has("A");
      case "adjust-b":
        return [2, 3, 4, 5].includes(gameplayLevelNumber)
          && gameplaySession.manuallyAdjustedFlywheelIds.has("B");
      case "adjust-c":
        return gameplayLevelNumber === 5
          && gameplaySession.manuallyAdjustedFlywheelIds.has("C");
      case "safe-ranges":
        return ([4, 5].includes(gameplayLevelNumber)
          ? ["A", "B"].every((id) =>
            gameplaySession.manuallyAdjustedFlywheelIds.has(id)
          ) && (gameplayLevelNumber !== 5
            || gameplaySession.manuallyAdjustedFlywheelIds.has("C"))
          : ["A", "B"].every((id) =>
            gameplaySession.safeRangeEnteredFlywheelIds.has(id)
          )) && allSafe;
      case "configure-network":
        return gameplayLevelNumber === 5
          && LEVEL_FIVE_FLYWHEELS.every((flywheel) =>
            gameplaySession.manuallyAdjustedFlywheelIds.has(flywheel.id)
          )
          && getOrbitalSynchronizationState().directionsMatch;
      case "synchronized":
        return gameplayLevelNumber === 5
          && getOrbitalSynchronizationState().isSynchronized;
      case "network-stable": {
        const network = calculateNetworkState();
        return [2, 3, 4, 5].includes(gameplayLevelNumber)
          && gameplaySession.completedScoringObjectives.has("safe-ranges")
          && (gameplayLevelNumber === 3
            ? gameplaySession.completedScoringObjectives.has("respond-pressure")
              && network.objectiveMet
              && network.status !== "critical"
            : gameplayLevelNumber === 4
              ? gameplaySession.respondedToTidalPressure
                && ["EBB CURRENT", "FLOOD CURRENT"].every((phase) =>
                  gameplaySession.tidalStableMsByPhase.get(phase)
                    >= LEVEL_FOUR_CONFIG.minimumStablePhaseMs
                )
                && network.status === "safe"
              : gameplayLevelNumber === 5
                ? gameplaySession.completedScoringObjectives.has("synchronized")
                  && network.objectiveMet
                  && network.status === "safe"
                : network.status === "safe")
          && network.stability >= NETWORK_STABILITY_TARGET;
      }
      case "observe-shadow":
        return gameplayLevelNumber === 3
          && getPenumbraEnvironment(gameplaySession.elapsedMs).intensity >= 0.25;
      case "respond-pressure":
        return gameplayLevelNumber === 3
          ? gameplaySession.respondedToPenumbra
          : gameplayLevelNumber === 4 && gameplaySession.respondedToTidalPressure;
      case "observe-ebb":
        return gameplayLevelNumber === 4
          && gameplaySession.tidalObservedPhases.has("EBB CURRENT");
      case "observe-flood":
        return gameplayLevelNumber === 4
          && gameplaySession.tidalObservedPhases.has("FLOOD CURRENT");
      case "stability":
        return gameplaySession.stabilityCheckCompleted
          && gameplaySession.completedScoringObjectives.has(
            getStabilityPrerequisiteObjectiveId()
          )
          && canMaintainStabilityCheck();
      case "target-score":
        return gameplaySession.score >= gameplaySession.targetScore
          && gameplaySession.completedScoringObjectives.has("stability");
      default:
        throw new Error(`Unknown mission objective: ${objectiveId}`);
    }
  }

  function getNextReadyMissionObjective() {
    const objective = getCurrentLevelObjectives().find((entry) =>
      !gameplaySession.completedScoringObjectives.has(entry.id)
    );
    return objective && getCurrentLevelObjectiveCondition(objective.id)
      ? objective
      : null;
  }

  function createLevelOneCompletionRecord() {
    const level = LEVELS.find((item) => item.number === 1);
    const flywheel = LEVEL_ONE_FLYWHEELS[0];
    const network = calculateNetworkState();
    const completedObjectives = LEVEL_ONE_OBJECTIVES
      .filter((objective) => gameplaySession.completedScoringObjectives.has(objective.id));
    const result = {
      levelId: LEVEL_ONE_ID,
      levelNumber: 1,
      levelName: level.name,
      finalScore: gameplaySession.score,
      targetScore: level.targetScore,
      pointsByCategory: { ...gameplaySession.pointsByCategory },
      completedObjectives: completedObjectives.map((objective) => objective.label),
      completedObjectiveIds: completedObjectives.map((objective) => objective.id),
      performanceRating: gameplaySession.performanceRating.rating,
      completedAt: new Date().toISOString(),
      scoringEvents: gameplaySession.scoringEvents.map((event) => ({ ...event })),
      completionStatus: "VERIFIED",
      flywheelFinalSpeed: flywheel.currentSpeed,
      networkStatus: network.status.toUpperCase(),
      networkStability: network.stability,
      stabilityCheckCompleted: gameplaySession.stabilityCheckCompleted,
      levelUnlockStatus: "LEVEL_2_UNLOCKED",
      unlockedLevelIds: [1, 2]
    };
    if (!isValidLevelOneCompletionRecord(result)) {
      throw new Error("Solar Calibration completion did not satisfy its progression requirements.");
    }
    return result;
  }

  function createLevelTwoCompletionRecord() {
    const level = LEVELS.find((item) => item.number === 2);
    const network = calculateNetworkState();
    const activeFlywheels = getActiveFlywheels();
    const completedObjectives = LEVEL_TWO_OBJECTIVES.filter((objective) =>
      gameplaySession.completedScoringObjectives.has(objective.id)
    );
    const result = {
      levelId: LEVEL_TWO_ID,
      levelNumber: 2,
      levelName: level.name,
      finalScore: gameplaySession.score,
      targetScore: level.targetScore,
      pointsByCategory: { ...gameplaySession.pointsByCategory },
      completedObjectives: completedObjectives.map((objective) => objective.label),
      completedObjectiveIds: completedObjectives.map((objective) => objective.id),
      performanceRating: gameplaySession.performanceRating.rating,
      completedAt: new Date().toISOString(),
      scoringEvents: gameplaySession.scoringEvents.map((event) => ({ ...event })),
      completionStatus: "VERIFIED",
      activeFlywheelIds: activeFlywheels.map((flywheel) => flywheel.id),
      flywheelFinalSpeeds: Object.fromEntries(
        activeFlywheels.map((flywheel) => [flywheel.id, flywheel.currentSpeed])
      ),
      flywheelFinalStatuses: Object.fromEntries(
        activeFlywheels.map((flywheel) => [
          flywheel.id,
          getFlywheelStatus(flywheel).toUpperCase()
        ])
      ),
      networkStatus: network.status.toUpperCase(),
      networkStability: network.stability,
      stabilityCheckCompleted: gameplaySession.stabilityCheckCompleted,
      levelUnlockStatus: "LEVEL_3_UNLOCKED",
      unlockedLevelIds: [1, 2, 3]
    };
    if (!isValidLevelTwoCompletionRecord(result)) {
      throw new Error("Dual Orbit Challenge completion did not satisfy its mission requirements.");
    }
    return result;
  }

  function createLevelThreeCompletionRecord() {
    const level = LEVELS.find((item) => item.number === 3);
    const network = calculateNetworkState();
    const penumbra = getPenumbraEnvironment(gameplaySession.elapsedMs);
    const activeFlywheels = getActiveFlywheels();
    const completedObjectives = LEVEL_THREE_OBJECTIVES.filter((objective) =>
      gameplaySession.completedScoringObjectives.has(objective.id)
    );
    const result = {
      levelId: LEVEL_THREE_ID,
      levelNumber: 3,
      levelName: level.name,
      finalScore: gameplaySession.score,
      targetScore: level.targetScore,
      pointsByCategory: { ...gameplaySession.pointsByCategory },
      completedObjectives: completedObjectives.map((objective) => objective.label),
      completedObjectiveIds: completedObjectives.map((objective) => objective.id),
      performanceRating: gameplaySession.performanceRating.rating,
      completedAt: new Date().toISOString(),
      scoringEvents: gameplaySession.scoringEvents.map((event) => ({ ...event })),
      completionStatus: "VERIFIED",
      activeFlywheelIds: activeFlywheels.map((flywheel) => flywheel.id),
      flywheelFinalSpeeds: Object.fromEntries(
        activeFlywheels.map((flywheel) => [flywheel.id, flywheel.currentSpeed])
      ),
      flywheelFinalStatuses: Object.fromEntries(
        activeFlywheels.map((flywheel) => [
          flywheel.id,
          getFlywheelStatus(flywheel).toUpperCase()
        ])
      ),
      networkStatus: network.status === "safe" ? "STABLE" : "WARNING",
      networkStability: network.stability,
      stabilityCheckCompleted: gameplaySession.stabilityCheckCompleted,
      environmentalPressure: penumbra.pressure,
      penumbraState: penumbra.state,
      levelUnlockStatus: "LEVEL_4_UNLOCKED",
      unlockedLevelIds: [1, 2, 3, 4]
    };
    if (!isValidLevelThreeCompletionRecord(result)) {
      throw new Error("Penumbra Shift completion did not satisfy its mission requirements.");
    }
    return result;
  }

  function createLevelFourCompletionRecord() {
    const level = LEVELS.find((item) => item.number === 4);
    const network = calculateNetworkState();
    const tidal = getTidalEnvironment(gameplaySession.elapsedMs);
    const activeFlywheels = getActiveFlywheels();
    const completedObjectives = LEVEL_FOUR_OBJECTIVES.filter((objective) =>
      gameplaySession.completedScoringObjectives.has(objective.id)
    );
    const result = {
      levelId: LEVEL_FOUR_ID,
      levelNumber: 4,
      levelName: level.name,
      finalScore: gameplaySession.score,
      targetScore: level.targetScore,
      pointsByCategory: { ...gameplaySession.pointsByCategory },
      completedObjectives: completedObjectives.map((objective) => objective.label),
      completedObjectiveIds: completedObjectives.map((objective) => objective.id),
      performanceRating: gameplaySession.performanceRating.rating,
      completedAt: new Date().toISOString(),
      scoringEvents: gameplaySession.scoringEvents.map((event) => ({ ...event })),
      completionStatus: "VERIFIED",
      activeFlywheelIds: activeFlywheels.map((flywheel) => flywheel.id),
      flywheelFinalSpeeds: Object.fromEntries(
        activeFlywheels.map((flywheel) => [flywheel.id, flywheel.currentSpeed])
      ),
      flywheelFinalStatuses: Object.fromEntries(
        activeFlywheels.map((flywheel) => [
          flywheel.id,
          getFlywheelStatus(flywheel).toUpperCase()
        ])
      ),
      networkStatus: network.status === "safe" ? "STABLE" : "WARNING",
      networkStability: network.stability,
      stabilityCheckCompleted: gameplaySession.stabilityCheckCompleted,
      ebbPhaseObserved: gameplaySession.tidalObservedPhases.has("EBB CURRENT"),
      floodPhaseObserved: gameplaySession.tidalObservedPhases.has("FLOOD CURRENT"),
      finalTidalPhase: tidal.phase,
      environmentalPressure: tidal.pressure,
      levelUnlockStatus: "LEVEL_5_UNLOCKED",
      unlockedLevelIds: [1, 2, 3, 4, 5]
    };
    if (!isValidLevelFourCompletionRecord(result)) {
      throw new Error("Tidal Reversal completion did not satisfy its mission requirements.");
    }
    return result;
  }

  function createLevelFiveSessionSummary() {
    const network = calculateNetworkState();
    const synchronization = getOrbitalSynchronizationState();
    const activeFlywheels = getActiveFlywheels();
    const completedObjectives = LEVEL_FIVE_OBJECTIVES.filter((objective) =>
      gameplaySession.completedScoringObjectives.has(objective.id)
    );
    const summary = {
      levelId: LEVEL_FIVE_ID,
      levelNumber: 5,
      levelName: getCurrentLevelName(),
      finalScore: gameplaySession.score,
      targetScore: LEVEL_FIVE_CONFIG.targetScore,
      performanceRating: gameplaySession.performanceRating.rating,
      completionStatus: "VERIFIED",
      completedObjectiveIds: completedObjectives.map((objective) => objective.id),
      completedObjectives: completedObjectives.map((objective) => objective.label),
      activeFlywheelIds: activeFlywheels.map((flywheel) => flywheel.id),
      flywheelFinalSpeeds: Object.fromEntries(
        activeFlywheels.map((flywheel) => [flywheel.id, flywheel.currentSpeed])
      ),
      flywheelFinalStatuses: Object.fromEntries(
        activeFlywheels.map((flywheel) => [
          flywheel.id,
          getFlywheelStatus(flywheel).toUpperCase()
        ])
      ),
      flywheelFinalDirections: Object.fromEntries(
        activeFlywheels.map((flywheel) => [flywheel.id, flywheel.direction])
      ),
      networkStatus: network.status === "safe" ? "STABLE" : "WARNING",
      networkStability: network.stability,
      synchronizationScore: synchronization.score,
      synchronized: synchronization.isSynchronized,
      stabilityCheckCompleted: gameplaySession.stabilityCheckCompleted
    };
    if (!isValidLevelFiveSessionSummary(summary)) {
      throw new Error("Orbital Synchronization did not satisfy its mission requirements.");
    }
    return summary;
  }

  function isValidLevelFiveSessionSummary(summary) {
    if (
      !summary
      || summary.levelId !== LEVEL_FIVE_ID
      || summary.levelNumber !== 5
      || summary.levelName !== "Orbital Synchronization"
      || summary.targetScore !== LEVEL_FIVE_CONFIG.targetScore
      || !Number.isInteger(summary.finalScore)
      || summary.finalScore < summary.targetScore
      || summary.completionStatus !== "VERIFIED"
      || summary.networkStatus !== "STABLE"
      || !Number.isInteger(summary.networkStability)
      || summary.networkStability < NETWORK_STABILITY_TARGET
      || !Number.isInteger(summary.synchronizationScore)
      || summary.synchronizationScore < LEVEL_FIVE_CONFIG.minimumSynchronizationScore
      || summary.synchronized !== true
      || summary.stabilityCheckCompleted !== true
      || !summary.flywheelFinalSpeeds
      || !summary.flywheelFinalStatuses
      || !summary.flywheelFinalDirections
      || !Array.isArray(summary.activeFlywheelIds)
      || !Array.isArray(summary.completedObjectiveIds)
      || !Array.isArray(summary.completedObjectives)
      || summary.activeFlywheelIds.length !== LEVEL_FIVE_CONFIG.flywheels.length
      || summary.completedObjectiveIds.length !== LEVEL_FIVE_OBJECTIVES.length
      || summary.completedObjectives.length !== LEVEL_FIVE_OBJECTIVES.length
      || summary.performanceRating !== getPerformanceRating(
        summary.finalScore,
        summary.targetScore
      ).rating
    ) {
      return false;
    }

    const activeWheelValuesValid = LEVEL_FIVE_CONFIG.flywheels.every((configuration, index) =>
      summary.activeFlywheelIds[index] === configuration.id
      && Number.isFinite(summary.flywheelFinalSpeeds[configuration.id])
      && summary.flywheelFinalSpeeds[configuration.id] >= configuration.safeMin
      && summary.flywheelFinalSpeeds[configuration.id] <= configuration.safeLimit
      && summary.flywheelFinalStatuses[configuration.id] === "SAFE"
      && summary.flywheelFinalDirections[configuration.id] === configuration.initialDirection
    );
    const meanDeviation = LEVEL_FIVE_CONFIG.synchronizationTargets.reduce(
      (total, target) =>
        total + Math.abs(summary.flywheelFinalSpeeds[target.id] - target.speed),
      0
    ) / LEVEL_FIVE_CONFIG.synchronizationTargets.length;
    return activeWheelValuesValid
      && LEVEL_FIVE_CONFIG.synchronizationTargets.every((target) =>
        Math.abs(summary.flywheelFinalSpeeds[target.id] - target.speed)
          <= LEVEL_FIVE_CONFIG.synchronizationTolerance
        && summary.flywheelFinalDirections[target.id] === target.direction
      )
      && summary.synchronizationScore === Math.max(
        0,
        Math.min(100, Math.round(100 - meanDeviation * 5))
      )
      && summary.networkStability === Math.max(
        0,
        Math.min(100, Math.round(100 - meanDeviation * 3))
      )
      && LEVEL_FIVE_OBJECTIVES.every((objective, index) =>
      summary.completedObjectiveIds[index] === objective.id
      && summary.completedObjectives[index] === objective.label
      );
  }

  function createCurrentLevelCompletionRecord() {
    if (gameplayLevelNumber === 1) {
      return createLevelOneCompletionRecord();
    }
    if (gameplayLevelNumber === 2) {
      return createLevelTwoCompletionRecord();
    }
    if (gameplayLevelNumber === 3) {
      return createLevelThreeCompletionRecord();
    }
    if (gameplayLevelNumber === 4) {
      return createLevelFourCompletionRecord();
    }
    throw new Error(`Cannot complete unsupported level ${gameplayLevelNumber}.`);
  }

  function hasLevelSpecificCompletionRequirements(network) {
    switch (gameplayLevelNumber) {
      case 1:
        return true;
      case 2:
      case 5:
        return network.status === "safe"
          && network.objectiveMet
          && network.stability >= NETWORK_STABILITY_TARGET;
      case 3:
        return network.objectiveMet
          && network.status !== "critical"
          && network.stability >= NETWORK_STABILITY_TARGET;
      case 4:
        return network.status === "safe"
          && network.objectiveMet
          && network.stability >= NETWORK_STABILITY_TARGET
          && ["EBB CURRENT", "FLOOD CURRENT"].every((phase) =>
            gameplaySession.tidalObservedPhases.has(phase))
          && ["EBB CURRENT", "FLOOD CURRENT"].every((phase) =>
            gameplaySession.tidalStableMsByPhase.get(phase)
              >= LEVEL_FOUR_CONFIG.minimumStablePhaseMs)
          && gameplaySession.respondedToTidalPressure;
      case 6:
        return false;
      default:
        return false;
    }
  }

  function canCompleteCurrentLevel() {
    if (
      gameplayLevelNumber < 1
      || gameplayLevelNumber > 5
      || gameplayMode !== "gameplay"
      || gameplayState !== "PLAYING"
      || gameplaySession.score < gameplaySession.targetScore
      || gameplayFailureReason !== ""
      || !gameplaySession.stabilityCheckCompleted
    ) {
      return false;
    }

    const activeFlywheels = getActiveFlywheels();
    const network = calculateNetworkState();
    return activeFlywheels.length > 0
      && getCurrentLevelObjectives().every((objective) =>
        gameplaySession.completedScoringObjectives.has(objective.id)
      )
      && activeFlywheels.every((flywheel) =>
        getFlywheelStatus(flywheel) === "safe"
        && flywheel.currentSpeed < flywheel.redlineLimit
      )
      && hasLevelSpecificCompletionRequirements(network);
  }

  function renderMissionObjectiveProgress() {
    const lists = [
      document.getElementById("missionObjectiveChecks"),
      document.getElementById("hudMissionObjectiveChecks")
    ];
    const objectives = getCurrentLevelObjectives();
    for (const list of lists) {
      const currentIds = Array.from(
        list.querySelectorAll("[data-mission-objective]"),
        (item) => item.dataset.missionObjective
      );
      if (currentIds.length !== objectives.length
        || !objectives.every((objective, index) => currentIds[index] === objective.id)) {
        list.replaceChildren();
        for (const objective of objectives) {
          const item = document.createElement("li");
          item.dataset.missionObjective = objective.id;
          item.append(document.createTextNode(objective.label));
          const state = document.createElement("strong");
          state.className = "solar-objective-state";
          item.append(state);
          list.append(item);
        }
      }
      for (const item of list.querySelectorAll("[data-mission-objective]")) {
        const objective = objectives.find(
          (entry) => entry.id === item.dataset.missionObjective
        );
        if (!objective) {
          throw new Error(`Unknown mission objective element: ${item.dataset.missionObjective}`);
        }
        const objectiveId = objective.id;
        const complete = gameplaySession.completedScoringObjectives.has(objectiveId);
        const index = objectives.indexOf(objective);
        const locked = index > 0
          && !gameplaySession.completedScoringObjectives.has(objectives[index - 1].id);
        const ready = !complete
          && !locked
          && getCurrentLevelObjectiveCondition(objectiveId);
        const state = item.querySelector(".solar-objective-state");
        item.dataset.complete = String(complete);
        item.dataset.ready = String(ready);
        item.dataset.locked = String(locked);
        state.textContent = complete
          ? "COMPLETE"
          : locked
            ? "LOCKED"
            : ready
              ? "READY TO VERIFY"
              : "IN PROGRESS";
      }
    }

    const isPlaying = gameplayMode === "gameplay" && gameplayState === "PLAYING";
    const nextObjective = getNextReadyMissionObjective();
    for (const button of verifyMissionButtons) {
      button.disabled = !isPlaying || !nextObjective;
    }

    const isSafe = canMaintainStabilityCheck();
    const durationMs = getCurrentLevelConfig().stabilityDurationMs;
    const checkProgress = Math.min(gameplaySession.stabilityCheckMs / durationMs, 1);
    const checkValue = document.getElementById("stabilityCheckValue");
    const checkTrack = document.getElementById("stabilityCheckTrack");
    const checkDurationSeconds = (durationMs / 1000).toFixed(0);
    const stabilityPrerequisiteMet = gameplaySession.completedScoringObjectives.has(
      getStabilityPrerequisiteObjectiveId()
    );
    document.getElementById("stabilityCheckLabel").textContent =
      gameplayMode === "gameplay"
      && gameplayLevelNumber === 4
        ? "TIDAL NETWORK CHECK"
        : gameplayMode === "gameplay" && gameplayLevelNumber === 5
          ? "ORBITAL SYNCHRONIZATION CHECK"
        : gameplayLevelNumber === 3
          ? "PENUMBRA NETWORK CHECK"
        : gameplayLevelNumber === 2
          ? "DUAL NETWORK CHECK"
          : "SAFE-OPERATION CHECK";
    checkValue.textContent = gameplaySession.stabilityCheckCompleted
      ? "PASSED"
      : `${(gameplaySession.stabilityCheckMs / 1000).toFixed(1)} / ${checkDurationSeconds} S`;
    document.getElementById("stabilityCheckFill").style.width = `${checkProgress * 100}%`;
    checkTrack.setAttribute("aria-valuenow", String(Math.round(checkProgress * 100)));
    checkTrack.setAttribute(
      "aria-label",
      [2, 3, 4, 5].includes(gameplayLevelNumber)
        ? gameplayLevelNumber === 4
          ? "Tidal network stability check"
          : gameplayLevelNumber === 5
            ? "Orbital synchronization stability check"
            : gameplayLevelNumber === 3
            ? "Penumbra network stability check"
            : "Dual flywheel network stability check"
        : "Safe-operation stability check"
    );

    const startCheckButton = document.getElementById("startStabilityCheck");
    startCheckButton.disabled = !isPlaying
      || !stabilityPrerequisiteMet
      || !isSafe
      || gameplaySession.stabilityCheckActive
      || gameplaySession.stabilityCheckCompleted;
    startCheckButton.textContent = gameplaySession.stabilityCheckCompleted
      ? "STABILITY CHECK PASSED"
      : gameplaySession.stabilityCheckActive
        ? "STABILITY CHECK IN PROGRESS"
        : `BEGIN ${checkDurationSeconds}-SECOND ${[2, 3, 4, 5].includes(gameplayLevelNumber) ? "NETWORK" : "STABILITY"} CHECK`;
    document.getElementById("completeSolarLevel").disabled = !canCompleteCurrentLevel();
    document.getElementById("completeSolarLevel").textContent =
      `VERIFY & COMPLETE ${getCurrentLevelName().toUpperCase()}`;

    const message = gameplayMode !== "gameplay"
      ? "Preview data only. Mission objectives are not evaluated."
      : gameplayState === "FAILED"
        ? "Gameplay has stopped. Review the final safety report before choosing a retry."
        : gameplayState === "COMPLETED"
          ? `${getCurrentLevelName()} completed after all required objectives were verified.`
          : gameplayState === "PAUSED"
            ? "Simulation paused. Objective and stability-check progress are preserved."
            : gameplaySession.stabilityCheckActive
              ? "Keep every active flywheel and the network stable until the check completes."
              : nextObjective
                ? `Ready to verify: ${nextObjective.label}.`
                : canCompleteCurrentLevel()
                  ? `All requirements are met. Verify and complete ${getCurrentLevelName()}.`
                  : "Complete each objective manually. Speed, stability, and score do not complete objectives automatically.";
    document.getElementById("environmentObjectiveMessage").textContent = message;
    document.getElementById("hudObjectiveMessage").textContent = message;
  }

  function awardNetworkRestoration(networkBefore, networkAfter, flywheel) {
    if (networkBefore.status !== "safe" && networkAfter.status === "safe") {
      awardPoints(
        "networkStabilized",
        `network-stable:${gameplayLevelNumber}`,
        flywheel,
        `Network restored to safe status at ${networkAfter.stability}% stability.`
      );
    }
  }

  function saveCompletedScoreSummary(summary) {
    if (
      gameplayMode !== "gameplay"
      || gameplayState !== "COMPLETED"
      || gameplaySession.scoreSummarySaved
      || summary !== gameplaySession.completionSummary
      || !isValidCurrentLevelCompletionRecord(summary)
      || (gameplayLevelNumber === 2
        && !isValidLevelOneCompletionRecord(levelOneCompletionRecord))
      || (gameplayLevelNumber === 3
        && (!isValidLevelOneCompletionRecord(levelOneCompletionRecord)
          || !isValidLevelTwoCompletionRecord(levelTwoCompletionRecord)))
      || (gameplayLevelNumber === 4
        && (!isValidLevelOneCompletionRecord(levelOneCompletionRecord)
          || !isValidLevelTwoCompletionRecord(levelTwoCompletionRecord)
          || !isValidLevelThreeCompletionRecord(levelThreeCompletionRecord)))
    ) {
      return false;
    }
    gameplaySession.scoreSummarySaved = true;
    gameplaySession.completionSummaryPersisted = false;

    const previousBest = completedScoreSummaries.find((savedSummary) =>
      savedSummary.levelNumber === summary.levelNumber
      && (gameplayLevelNumber === 1
        ? isValidLevelOneCompletionRecord(savedSummary)
        : gameplayLevelNumber === 2
          ? isValidLevelTwoCompletionRecord(savedSummary)
          : gameplayLevelNumber === 3
            ? isValidLevelThreeCompletionRecord(savedSummary)
            : isValidLevelFourCompletionRecord(savedSummary))
    );
    let bestSummary = previousBest && previousBest.finalScore >= summary.finalScore
      ? previousBest
      : summary;
    if (gameplayLevelNumber === 3 && isValidLevelThreeCompletionRecord(bestSummary)) {
      bestSummary = promoteLevelThreeCompletionRecord(bestSummary);
      levelThreeCompletionRecord = bestSummary;
    }
    if (gameplayLevelNumber === 4 && isValidLevelFourCompletionRecord(bestSummary)) {
      levelFourCompletionRecord = bestSummary;
    }
    completedScoreSummaries = [
      ...completedScoreSummaries.filter(
        (savedSummary) => savedSummary.levelNumber !== summary.levelNumber
      ),
      bestSummary
    ];
    if (gameplayLevelNumber === 1) {
      if (
        !isValidLevelOneCompletionRecord(levelOneCompletionRecord)
        || summary.finalScore > levelOneCompletionRecord.finalScore
      ) {
        levelOneCompletionRecord = summary;
      }
    } else if (gameplayLevelNumber === 2) {
      if (
        !isValidLevelTwoCompletionRecord(levelTwoCompletionRecord)
        || summary.finalScore > levelTwoCompletionRecord.finalScore
      ) {
        levelTwoCompletionRecord = summary;
      }
    } else if (gameplayLevelNumber === 3) {
      levelThreeCompletionRecord = promoteLevelThreeCompletionRecord(bestSummary);
    } else if (gameplayLevelNumber === 4) {
      levelFourCompletionRecord = bestSummary;
    }

    scoreHistoryNotice = "";
    try {
      window.localStorage.setItem(
        SCORE_HISTORY_STORAGE_KEY,
        JSON.stringify({
          version: SCORE_HISTORY_VERSION,
          summaries: completedScoreSummaries,
          progression: {
            version: LEVEL_ONE_PROGRESS_VERSION,
            levelOneResult: levelOneCompletionRecord,
            levelTwoResult: levelTwoCompletionRecord,
            levelThreeResult: levelThreeCompletionRecord,
            levelFourResult: levelFourCompletionRecord
          }
        })
      );
      gameplaySession.completionSummaryPersisted = true;
    } catch (error) {
      scoreHistoryNotice =
        "Progress is available for this visit, but browser storage could not preserve the result.";
    }
    renderScoreHistory();
    return gameplaySession.completionSummaryPersisted;
  }

  function trackObjectiveProgress(network) {
    if (gameplayMode !== "gameplay" || gameplayState !== "PLAYING") {
      return;
    }

    const conditions = {
      safe: network.safeCount === getActiveFlywheels().length,
      aligned: network.directionsAligned,
      stability: network.stability >= NETWORK_STABILITY_TARGET
    };
    if (gameplaySession.previousConditions) {
      for (const [condition, achieved] of Object.entries(conditions)) {
        if (achieved && !gameplaySession.previousConditions[condition]) {
          recordGameplayEvent("objective-progress", null, { condition });
        }
      }
    }
    gameplaySession.previousConditions = conditions;
  }

  function trackTidalProgress(network, deltaMs = 0) {
    if (
      gameplayMode !== "gameplay"
      || gameplayLevelNumber !== 4
      || gameplayState !== "PLAYING"
    ) {
      return;
    }

    const tidal = getTidalEnvironment(gameplaySession.elapsedMs);
    if (tidal.phase === "EBB CURRENT" || tidal.phase === "FLOOD CURRENT") {
      gameplaySession.tidalObservedPhases.add(tidal.phase);
      if (
        network.status === "safe"
        && network.stability >= NETWORK_STABILITY_TARGET
        && areActiveFlywheelsSafe()
      ) {
        gameplaySession.tidalStableMsByPhase.set(
          tidal.phase,
          gameplaySession.tidalStableMsByPhase.get(tidal.phase) + deltaMs
        );
      }
    }
  }

  function tachometerPoint(radius, angle) {
    const radians = (angle * Math.PI) / 180;
    return {
      x: 180 + radius * Math.cos(radians),
      y: 180 + radius * Math.sin(radians)
    };
  }

  function tachometerArcBandPath(startRatio, endRatio) {
    if (endRatio <= startRatio) {
      return "";
    }

    const startAngle = 180 + startRatio * 180;
    const endAngle = 180 + endRatio * 180;
    const outerRadius = 126;
    const innerRadius = 108;
    const largeArc = endAngle - startAngle > 180 ? 1 : 0;
    const outerStart = tachometerPoint(outerRadius, startAngle);
    const outerEnd = tachometerPoint(outerRadius, endAngle);
    const innerEnd = tachometerPoint(innerRadius, endAngle);
    const innerStart = tachometerPoint(innerRadius, startAngle);
    const coordinate = (point) => `${point.x.toFixed(2)} ${point.y.toFixed(2)}`;

    return [
      `M ${coordinate(outerStart)}`,
      `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${coordinate(outerEnd)}`,
      `L ${coordinate(innerEnd)}`,
      `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${coordinate(innerStart)}`,
      "Z"
    ].join(" ");
  }

  function renderTachometerTicks() {
    tachometerTicks.replaceChildren();

    for (let step = 0; step <= 4; step += 1) {
      const ratio = step / 4;
      const angle = 180 + ratio * 180;
      const inner = tachometerPoint(105, angle);
      const outer = tachometerPoint(122, angle);
      const labelPoint = tachometerPoint(147, angle);
      const tick = document.createElementNS("http://www.w3.org/2000/svg", "line");
      tick.setAttribute("x1", inner.x.toFixed(2));
      tick.setAttribute("y1", inner.y.toFixed(2));
      tick.setAttribute("x2", outer.x.toFixed(2));
      tick.setAttribute("y2", outer.y.toFixed(2));
      const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
      label.setAttribute("x", labelPoint.x.toFixed(2));
      label.setAttribute("y", labelPoint.y.toFixed(2));
      label.setAttribute("text-anchor", "middle");
      label.textContent = String(step * 25);
      tachometerTicks.append(tick, label);
    }
  }

  function renderHudFlywheelCards() {
    flywheelList.replaceChildren();

    for (const flywheel of getActiveFlywheels()) {
      const status = getFlywheelStatus(flywheel);
      const card = document.createElement("button");
      card.className = "flywheel-card";
      card.type = "button";
      card.dataset.flywheel = flywheel.id;
      card.dataset.status = status;
      const feedback = visualEffects
        ? visualEffects.getFlywheelFeedback(flywheel.id)
        : "";
      if (feedback) {
        card.dataset.feedback = feedback;
      }
      card.dataset.selected = String(flywheel.selected);
      card.setAttribute("aria-pressed", String(flywheel.selected));
      card.setAttribute(
        "aria-label",
        `${flywheel.name}, ${formatRpm(flywheel.currentSpeed)} ${getSpeedUnitLabel()}, ${flywheel.direction}, ${status}`
      );

      const topLine = document.createElement("span");
      topLine.className = "flywheel-card-topline";
      const name = document.createElement("span");
      name.className = "flywheel-card-name";
      name.textContent = flywheel.name;
      const state = document.createElement("span");
      state.className = "flywheel-card-status";
      state.textContent = status.toUpperCase();
      topLine.append(name, state);

      const speedRow = document.createElement("span");
      speedRow.className = "flywheel-speed-row";
      const speed = document.createElement("strong");
      speed.textContent = formatRpm(flywheel.currentSpeed);
      const unit = document.createElement("span");
      unit.textContent = getSpeedUnitLabel();
      speedRow.append(speed, unit);

      const safeRange = document.createElement("span");
      safeRange.className = "flywheel-card-detail";
      const safeRangeLabel = document.createElement("span");
      safeRangeLabel.textContent = "SAFE RANGE";
      const safeRangeValue = document.createElement("strong");
      safeRangeValue.textContent =
        `${formatRpm(flywheel.safeMin)}–${formatRpm(flywheel.safeLimit)} ${getSpeedUnitLabel()}`;
      safeRange.append(safeRangeLabel, safeRangeValue);
      const redline = document.createElement("span");
      redline.className = "flywheel-card-detail";
      const redlineLabel = document.createElement("span");
      redlineLabel.textContent = "REDLINE";
      const redlineValue = document.createElement("strong");
      redlineValue.textContent = `${formatRpm(flywheel.redlineLimit)} ${getSpeedUnitLabel()}`;
      redline.append(redlineLabel, redlineValue);
      card.append(topLine, speedRow, safeRange, redline);
      flywheelList.append(card);
    }
  }

  function renderEnvironmentFlywheelCards() {
    environmentStationGrid.replaceChildren();
    const synchronization = gameplayMode === "gameplay" && gameplayLevelNumber === 5
      ? getOrbitalSynchronizationState()
      : null;

    for (const flywheel of getActiveFlywheels()) {
      const status = getFlywheelStatus(flywheel);
      const card = document.createElement("button");
      card.className = "environment-station-card";
      card.type = "button";
      card.dataset.flywheel = flywheel.id;
      card.dataset.status = status;
      card.dataset.synchronized = String(
        Boolean(synchronization && synchronization.isSynchronized)
      );
      const feedback = visualEffects
        ? visualEffects.getFlywheelFeedback(flywheel.id)
        : "";
      if (feedback) {
        card.dataset.feedback = feedback;
      }
      card.dataset.selected = String(flywheel.selected);
      card.setAttribute("aria-pressed", String(flywheel.selected));
      card.setAttribute(
        "aria-label",
        `${flywheel.name}, ${formatRpm(flywheel.currentSpeed)} ${getSpeedUnitLabel()}, ${flywheel.direction}, safe range ${formatRpm(flywheel.safeMin)} to ${formatRpm(flywheel.safeLimit)} ${getSpeedUnitLabel()}, redline ${formatRpm(flywheel.redlineLimit)} ${getSpeedUnitLabel()}, ${status}`
      );

      const light = document.createElement("span");
      light.className = "environment-station-light";
      light.setAttribute("aria-hidden", "true");
      const content = document.createElement("span");
      content.className = "environment-station-copy";

      const titleLine = document.createElement("span");
      titleLine.className = "environment-station-titleline";
      const name = document.createElement("span");
      name.className = "environment-station-name";
      name.textContent = `FLYWHEEL STATION ${flywheel.id}`;
      const statusLabel = document.createElement("span");
      statusLabel.className = "environment-station-state";
      statusLabel.textContent = status.toUpperCase();
      titleLine.append(name, statusLabel);

      const readout = document.createElement("span");
      readout.className = "environment-station-readout";
      const speed = document.createElement("strong");
      speed.textContent = formatRpm(flywheel.currentSpeed);
      const unit = document.createElement("span");
      unit.textContent = getSpeedUnitLabel();
      const direction = document.createElement("span");
      direction.className = "environment-station-direction";
      direction.textContent = flywheel.direction === "clockwise" ? "CW" : "CCW";
      readout.append(speed, unit, direction);

      const limits = document.createElement("span");
      limits.className = "environment-station-limits";
      limits.textContent =
        `SAFE ${formatRpm(flywheel.safeMin)}–${formatRpm(flywheel.safeLimit)} · REDLINE ${formatRpm(flywheel.redlineLimit)} ${getSpeedUnitLabel()}`;

      content.append(titleLine, readout, limits);
      card.append(light, content);
      environmentStationGrid.append(card);
    }
  }

  function renderRedlineWatch() {
    const watchList = document.getElementById("redlineWatchList");
    watchList.replaceChildren();

    for (const flywheel of getActiveFlywheels()) {
      const belowRedline = flywheel.currentSpeed < flywheel.redlineLimit;
      const item = document.createElement("li");
      item.className = belowRedline ? "redline-watch-safe" : "redline-watch-critical";
      const name = document.createElement("span");
      name.textContent = flywheel.name;
      const state = document.createElement("strong");
      state.textContent = belowRedline ? "BELOW REDLINE" : "AT / ABOVE REDLINE";
      item.append(name, state);
      watchList.append(item);
    }
  }

  function renderDualTachometers() {
    const panel = document.getElementById("dualTachometerPanel");
    const isDualFlywheelLevel = gameplayMode === "gameplay"
      && [2, 3, 4, 5].includes(gameplayLevelNumber);
    panel.hidden = !isDualFlywheelLevel;
    const activeFlywheels = isDualFlywheelLevel ? getActiveFlywheels() : [];
    const activeFlywheelIds = new Set(activeFlywheels.map((flywheel) => flywheel.id));
    const grid = document.getElementById("dualTachometerGrid");
    for (const card of grid.querySelectorAll("[data-dual-tachometer]")) {
      card.hidden = !activeFlywheelIds.has(card.dataset.dualTachometer);
    }
    if (!isDualFlywheelLevel) {
      return;
    }
    const synchronized = gameplayLevelNumber === 5
      && getOrbitalSynchronizationState().isSynchronized;

    for (const flywheel of activeFlywheels) {
      const card = panel.querySelector(`[data-dual-tachometer="${flywheel.id}"]`);
      const status = getFlywheelStatus(flywheel);
      card.dataset.status = status;
      card.dataset.synchronized = String(synchronized);
      const feedback = visualEffects
        ? visualEffects.getFlywheelFeedback(flywheel.id)
        : "";
      if (feedback) {
        card.dataset.feedback = feedback;
      }
      card.dataset.selected = String(flywheel.selected);
      card.querySelector("[data-dual-status]").textContent = status.toUpperCase();
      card.querySelector("[data-dual-status]").dataset.status = status;
      card.querySelector("[data-dual-speed]").textContent =
        formatRpm(flywheel.currentSpeed);
      card.querySelector("[data-dual-direction]").textContent =
        flywheel.direction === "clockwise" ? "CLOCKWISE" : "COUNTERCLOCKWISE";
      card.querySelector("[data-dual-safe-range]").textContent =
        `${formatRpm(flywheel.safeMin)}–${formatRpm(flywheel.safeLimit)} ${getSpeedUnitLabel()}`;
      card.querySelector("[data-dual-caution-range]").textContent =
        `${formatRpm(flywheel.safeLimit)}–${formatRpm(flywheel.cautionLimit)} ${getSpeedUnitLabel()}`;
      card.querySelector("[data-dual-redline-value]").textContent =
        `${formatRpm(flywheel.redlineLimit)} ${getSpeedUnitLabel()}`;

      const safeStart = Math.min(flywheel.safeMin / flywheel.redlineLimit, 1);
      const safeEnd = Math.min(flywheel.safeLimit / flywheel.redlineLimit, 1);
      const cautionEnd = Math.max(
        safeEnd,
        Math.min(flywheel.cautionLimit / flywheel.redlineLimit, 1)
      );
      card.querySelector('[data-dual-zone="safe"]')
        .setAttribute("d", tachometerArcBandPath(safeStart, safeEnd));
      card.querySelector('[data-dual-zone="caution"]')
        .setAttribute(
          "d",
          [
            tachometerArcBandPath(0, safeStart),
            tachometerArcBandPath(safeEnd, cautionEnd)
          ].filter(Boolean).join(" ")
        );
      card.querySelector('[data-dual-zone="critical"]')
        .setAttribute("d", tachometerArcBandPath(cautionEnd, 1));

      const markerInner = tachometerPoint(106, 360);
      const markerOuter = tachometerPoint(129, 360);
      const redlineMarker = card.querySelector("[data-dual-redline]");
      redlineMarker.setAttribute("x1", markerInner.x.toFixed(2));
      redlineMarker.setAttribute("y1", markerInner.y.toFixed(2));
      redlineMarker.setAttribute("x2", markerOuter.x.toFixed(2));
      redlineMarker.setAttribute("y2", markerOuter.y.toFixed(2));
      const speedRatio = Math.min(
        Math.max(flywheel.currentSpeed / flywheel.redlineLimit, 0),
        1
      );
      card.querySelector("[data-dual-needle]").style.transform =
        `rotate(${(speedRatio - 0.5) * 180}deg)`;
    }
  }

  function renderSelectedFlywheel() {
    const flywheel = FLYWHEELS.find((item) => item.selected);
    if (!flywheel) {
      throw new Error("No flywheel is selected for the preview.");
    }

    for (const item of FLYWHEELS) {
      item.selected = item === flywheel;
      const status = getFlywheelStatus(item);
      const hudCard = flywheelList.querySelector(`[data-flywheel="${item.id}"]`);
      const stationCard = environmentStationGrid.querySelector(`[data-flywheel="${item.id}"]`);
      const controlCard = manualControlPanel.querySelector(`[data-flywheel="${item.id}"]`);
      const selected = item.selected;
      const direction = item.direction === "clockwise" ? "CLOCKWISE" : "COUNTERCLOCKWISE";
      const cardLabel =
        `${item.name}, ${formatRpm(item.currentSpeed)} ${getSpeedUnitLabel()}, ${direction}, safe range ${formatRpm(item.safeMin)} to ${formatRpm(item.safeLimit)} ${getSpeedUnitLabel()}, redline ${formatRpm(item.redlineLimit)} ${getSpeedUnitLabel()}, ${status}`;

      for (const card of [hudCard, stationCard, controlCard]) {
        if (!card) {
          continue;
        }
        card.setAttribute("aria-pressed", String(selected));
        card.dataset.selected = String(selected);
        card.dataset.status = status;
        card.setAttribute("aria-label", cardLabel);
      }

      if (hudCard) {
        hudCard.querySelector(".flywheel-card-status").textContent = status.toUpperCase();
        hudCard.querySelector(".flywheel-speed-row strong").textContent =
          formatRpm(item.currentSpeed);
      }
      if (stationCard) {
        stationCard.querySelector(".environment-station-state").textContent = status.toUpperCase();
        stationCard.querySelector(".environment-station-readout strong").textContent =
          formatRpm(item.currentSpeed);
        stationCard.querySelector(".environment-station-direction").textContent =
          item.direction === "clockwise" ? "CW" : "CCW";
      }
    }

    renderDualTachometers();
    document.getElementById("selectedFlywheelName").textContent = flywheel.name;
    document.getElementById("selectedFlywheelSpeed").value = formatRpm(flywheel.currentSpeed);
    document.getElementById("tachometerSpeedUnit").textContent = getSpeedUnitLabel();
    document.getElementById("selectedSafeRange").textContent =
      `SAFE RANGE ${formatRpm(flywheel.safeMin)}–${formatRpm(flywheel.safeLimit)} ${getSpeedUnitLabel()}`;
    document.getElementById("selectedRedline").textContent =
      `REDLINE ${formatRpm(flywheel.redlineLimit)} ${getSpeedUnitLabel()}`;
    selectedFlywheelDirection.textContent =
      `ROTATION · ${flywheel.direction === "clockwise" ? "CLOCKWISE" : "COUNTERCLOCKWISE"}`;

    const status = getFlywheelStatus(flywheel);
    const statusElement = document.getElementById("selectedFlywheelStatus");
    statusElement.textContent = status.toUpperCase();
    statusElement.dataset.status = status;
    const safeStart = Math.min(flywheel.safeMin / flywheel.redlineLimit, 1);
    const safeEnd = Math.min(flywheel.safeLimit / flywheel.redlineLimit, 1);
    const criticalStart = Number.isFinite(flywheel.cautionLimit)
      ? Math.max(safeEnd, Math.min(flywheel.cautionLimit / flywheel.redlineLimit, 1))
      : Math.max(safeEnd, 0.9);
    document.getElementById("tachometerSafeZone")
      .setAttribute("d", tachometerArcBandPath(safeStart, safeEnd));
    document.getElementById("tachometerCautionZone")
      .setAttribute(
        "d",
        [
          tachometerArcBandPath(0, safeStart),
          tachometerArcBandPath(safeEnd, criticalStart)
        ].filter(Boolean).join(" ")
      );
    document.getElementById("tachometerCriticalZone")
      .setAttribute("d", tachometerArcBandPath(criticalStart, 1));

    const markerInner = tachometerPoint(106, 360);
    const markerOuter = tachometerPoint(129, 360);
    const redlineMarker = document.getElementById("tachometerRedlineMarker");
    redlineMarker.setAttribute("x1", markerInner.x.toFixed(2));
    redlineMarker.setAttribute("y1", markerInner.y.toFixed(2));
    redlineMarker.setAttribute("x2", markerOuter.x.toFixed(2));
    redlineMarker.setAttribute("y2", markerOuter.y.toFixed(2));

    const speedRatio = Math.min(Math.max(flywheel.currentSpeed / flywheel.redlineLimit, 0), 1);
    document.getElementById("tachometerNeedle").style.transform =
      `rotate(${(speedRatio - 0.5) * 180}deg)`;
    document.getElementById("tachometerSvgTitle").textContent =
      `${flywheel.name} ${gameplayMode === "preview" ? "tachometer preview" : "live tachometer"}`;
    document.getElementById("tachometerSvgDescription").textContent =
      `${formatRpm(flywheel.currentSpeed)} ${getSpeedUnitLabel()}, rotating ${flywheel.direction}. Safe range ${formatRpm(flywheel.safeMin)} to ${formatRpm(flywheel.safeLimit)} ${getSpeedUnitLabel()}. Redline ${formatRpm(flywheel.redlineLimit)} ${getSpeedUnitLabel()}.`;
    renderManualControlState(flywheel, status);
    renderRedlineWatch();
    renderGameplayTelemetry();
    renderGameplayInterface();
  }

  function updateEnvironmentalFeedback(penumbra, tidal, synchronization) {
    const synchronized = gameplayMode === "gameplay" && gameplayLevelNumber === 5
      ? Boolean(synchronization && synchronization.isSynchronized)
      : null;
    const nextState = {
      penumbra: penumbra ? penumbra.state : "",
      tidal: tidal ? tidal.phase : "",
      synchronized
    };

    if (nextState.penumbra) {
      environmentStage.dataset.penumbraState =
        nextState.penumbra.toLowerCase().replace(/ /g, "-");
    } else {
      delete environmentStage.dataset.penumbraState;
    }
    if (nextState.synchronized === null) {
      delete environmentStage.dataset.synchronization;
    } else {
      environmentStage.dataset.synchronization =
        nextState.synchronized ? "synchronized" : "unstable";
    }

    const previousState = environmentFeedbackState;
    environmentFeedbackState = nextState;
    if (!previousState || gameplayMode !== "gameplay" || gameplayState !== "PLAYING") {
      return;
    }

    if (
      nextState.penumbra
      && previousState.penumbra
      && nextState.penumbra !== previousState.penumbra
    ) {
      if (visualEffects) {
        visualEffects.triggerEnvironmentChange(environmentStage, "penumbra");
      }
      if (audioManager) {
        audioManager.playSfx("environmentShift");
      }
    }

    if (
      nextState.tidal !== previousState.tidal
      && (nextState.tidal === "TRANSITION TO FLOOD"
        || nextState.tidal === "TRANSITION TO EBB")
    ) {
      const direction = nextState.tidal === "TRANSITION TO FLOOD" ? "flood" : "ebb";
      if (visualEffects) {
        visualEffects.triggerEnvironmentChange(environmentStage, `tidal-${direction}`);
      }
      if (audioManager) {
        audioManager.playSfx("environmentShift");
      }
    }

    if (
      nextState.synchronized !== null
      && previousState.synchronized !== null
      && nextState.synchronized !== previousState.synchronized
    ) {
      if (visualEffects) {
        visualEffects.triggerEnvironmentChange(
          environmentStage,
          nextState.synchronized ? "synchronized" : "synchronization-lost"
        );
      }
      if (audioManager) {
        audioManager.playSfx(
          nextState.synchronized ? "synchronizationAchieved" : "synchronizationLost"
        );
      }
    }
  }

  function renderGameplayTelemetry() {
    const network = calculateNetworkState();
    const isDualFlywheelLevel = gameplayMode === "gameplay"
      && [2, 3, 4, 5].includes(gameplayLevelNumber);
    const isPenumbraShift = gameplayMode === "gameplay" && gameplayLevelNumber === 3;
    const isTidalReversal = gameplayMode === "gameplay" && gameplayLevelNumber === 4;
    const isOrbitalSynchronization = gameplayMode === "gameplay"
      && gameplayLevelNumber === 5;
    const synchronization = network.synchronization;
    const penumbra = isPenumbraShift
      ? getPenumbraEnvironment(gameplaySession.elapsedMs)
      : null;
    const tidal = isTidalReversal
      ? getTidalEnvironment(gameplaySession.elapsedMs)
      : null;
    const displayStatus = gameplayMode === "preview" ? "safe" : network.status;
    const networkStateText = gameplayMode === "preview"
      ? "LINK STABLE · PREVIEW"
      : isPenumbraShift || isTidalReversal || isOrbitalSynchronization
        ? network.status === "critical"
          ? `CRITICAL · ${network.stability}%`
          : network.status === "caution"
            ? `WARNING · ${network.stability}%`
            : `STABLE · ${network.stability}%`
      : network.status === "safe"
        ? `SYSTEM STABLE · ${network.stability}%`
        : network.status === "critical"
          ? `REDLINE WARNING · ${network.stability}%`
          : `CAUTION · ${network.stability}%`;

    document.getElementById("environmentNetworkStatus").dataset.status = displayStatus;
    document.getElementById("environmentNetworkState").textContent = networkStateText;
    document.getElementById("hudNetworkConditionState").textContent = networkStateText;
    document.getElementById("hudNetworkConditionMessage").textContent =
      gameplayMode === "preview"
        ? "All three sample flywheels are reporting."
        : getActiveFlywheels().map((flywheel) =>
          `${flywheel.name} · SAFE ${formatRpm(flywheel.safeMin)}–${formatRpm(flywheel.safeLimit)} ${getSpeedUnitLabel()} · REDLINE ${formatRpm(flywheel.redlineLimit)} ${getSpeedUnitLabel()}`
        ).join(" · ");
    document.getElementById("hudNetworkSignal").className =
      `status-signal ${displayStatus === "safe" ? "signal-safe" : displayStatus === "critical" ? "signal-critical" : "signal-caution"}`;
    document.getElementById("hudNetworkStabilityValue").textContent =
      `${network.stability}%`;
    document.getElementById("environmentStabilityValue").textContent =
      `${network.stability}%`;
    document.getElementById("environmentStabilityFill").style.width =
      `${network.stability}%`;
    const stabilityTrack = document.getElementById("environmentStabilityTrack");
    stabilityTrack.setAttribute("aria-valuenow", String(network.stability));
    stabilityTrack.dataset.status = network.status;
    document.getElementById("environmentStabilityLabel").textContent =
      isDualFlywheelLevel ? "OVERALL NETWORK STABILITY" : "OPERATING STATUS";
    const dualNetworkStatus = document.getElementById("dualNetworkStatus");
    dualNetworkStatus.hidden = !isDualFlywheelLevel;
    document.getElementById("dualTachometerKicker").innerHTML =
      `${isOrbitalSynchronization ? "ORBITAL SYNCHRONIZATION" : isTidalReversal ? "TIDAL REVERSAL" : isPenumbraShift ? "PENUMBRA SHIFT" : "DUAL ORBIT"} <span>/</span> LIVE TACHOMETERS`;
    document.getElementById("dualNetworkHeading").textContent =
      isOrbitalSynchronization
        ? "THREE-FLYWHEEL SYNCHRONIZATION STATUS"
        : isTidalReversal
        ? "TIDAL ENERGY NETWORK STATUS"
        : isPenumbraShift
          ? "PENUMBRA NETWORK STATUS"
          : "CONNECTED OBSERVATORY NETWORK";
    document.getElementById("dualTachometerPanel").setAttribute(
      "aria-label",
      isTidalReversal
        ? "Tidal Reversal live tachometers"
        : isPenumbraShift
          ? "Penumbra Shift live tachometers"
          : isOrbitalSynchronization
            ? "Orbital Synchronization live tachometers"
            : "Dual Orbit live tachometers"
    );
    dualNetworkStatus.setAttribute(
      "aria-label",
      isTidalReversal
        ? "Tidal Reversal network stability"
        : isPenumbraShift
          ? "Penumbra Shift network stability"
          : isOrbitalSynchronization
            ? "Orbital Synchronization network stability"
            : "Dual flywheel network status"
    );
    document.getElementById("dualNetworkCStatusRow").hidden = !isOrbitalSynchronization;
    document.getElementById("orbitalSynchronizationPanel").hidden =
      !isOrbitalSynchronization;
    document.getElementById("dualTachometerGrid").dataset.count =
      isOrbitalSynchronization ? "3" : "2";
    document.getElementById("dualTachometerPanel").dataset.level =
      isOrbitalSynchronization ? "5" : "dual";
    document.getElementById("orbitalSynchronizationState").textContent =
      synchronization && synchronization.isSynchronized
        ? "SYNCHRONIZED"
        : network.status === "critical"
          ? "CRITICAL"
          : "UNSTABLE";
    document.getElementById("orbitalSynchronizationState").dataset.status =
      synchronization && synchronization.isSynchronized
        ? "safe"
        : network.status === "critical" ? "critical" : "caution";
    if (synchronization) {
      document.getElementById("orbitalSynchronizationFill").style.width =
        `${synchronization.score}%`;
      const synchronizationMeter = document.getElementById("orbitalSynchronizationMeter");
      synchronizationMeter.setAttribute("aria-valuenow", String(synchronization.score));
      synchronizationMeter.dataset.status = network.status;
      document.getElementById("orbitalSynchronizationReadout").textContent =
        `ALIGNMENT ${synchronization.score}% · TARGETS A 50 CW · B 55 CCW · C 45 CW · WITHIN ±${LEVEL_FIVE_CONFIG.synchronizationTolerance} UNITS`;
    }
    if (isDualFlywheelLevel) {
      for (const flywheel of getActiveFlywheels()) {
        const status = getFlywheelStatus(flywheel);
        const statusElement = document.getElementById(`dualNetwork${flywheel.id}Status`);
        statusElement.textContent = status.toUpperCase();
        statusElement.dataset.status = status;
      }
      document.getElementById("dualNetworkOverallStatus").textContent =
        `${network.status === "safe"
          ? isOrbitalSynchronization ? "SYNCHRONIZED" : "STABLE"
          : network.status === "critical"
            ? "CRITICAL"
            : isPenumbraShift || isTidalReversal
              ? "WARNING"
              : isOrbitalSynchronization ? "UNSTABLE" : "UNBALANCED"} · ${network.stability}%`;
      document.getElementById("dualNetworkOverallStatus").dataset.status =
        network.status === "caution" && isPenumbraShift && network.objectiveMet
          ? "caution"
          : network.status;
    }

    const penumbraPanel = document.getElementById("penumbraHudPanel");
    penumbraPanel.hidden = !isPenumbraShift;
    if (penumbra) {
      const stateKey = penumbra.state === "CLEAR LIGHT"
        ? "clear"
        : penumbra.state === "PARTIAL PENUMBRA"
          ? "partial"
          : "deep";
      const solarMessage = penumbra.state === "CLEAR LIGHT"
        ? "Solar light is strong. Environmental pressure is low."
        : penumbra.state === "PARTIAL PENUMBRA"
          ? "A moving shadow is changing conditions. Monitor both flywheels."
          : "Deep penumbra: pressure is high. Manually monitor both flywheels.";
      document.getElementById("penumbraStateBadge").textContent = penumbra.state;
      document.getElementById("penumbraStateBadge").dataset.state = stateKey;
      penumbraPanel.dataset.state = stateKey;
      document.getElementById("penumbraStateMessage").textContent = solarMessage;
      document.getElementById("penumbraMovement").textContent = penumbra.movement;
      const shadowTrack = document.getElementById("penumbraShadowTrack");
      shadowTrack.setAttribute("aria-valuenow", String(Math.round(penumbra.phase * 100)));
      shadowTrack.querySelector(".penumbra-track-fill").style.width =
        `${penumbra.phase * 100}%`;
      document.getElementById("penumbraShadowMarker").style.left =
        `${penumbra.phase * 100}%`;
      const eclipseProgress = Math.round(penumbra.intensity * 100);
      document.getElementById("penumbraEclipseProgress").textContent =
        `${eclipseProgress}%`;
      document.getElementById("penumbraEclipseFill").style.width =
        `${eclipseProgress}%`;
      document.getElementById("penumbraEclipseTrack")
        .setAttribute("aria-valuenow", String(eclipseProgress));
      document.getElementById("environmentPressureValue").textContent =
        `${penumbra.pressure} / 100`;
      document.getElementById("environmentPressureFill").style.width =
        `${penumbra.pressure}%`;
      document.getElementById("environmentPressureTrack")
        .setAttribute("aria-valuenow", String(penumbra.pressure));
      document.getElementById("solarConditionState").textContent = penumbra.state;
      document.getElementById("solarConditionState").dataset.state = stateKey;
      document.getElementById("solarConditionMessage").textContent = solarMessage;
      const solarSignal = document.getElementById("solarConditionState")
        .closest(".environment-status-card")
        .querySelector(".status-signal");
      solarSignal.className = `status-signal ${stateKey === "clear" ? "signal-safe" : "signal-caution"}`;
    }

    const tidalPanel = document.getElementById("tidalHudPanel");
    tidalPanel.hidden = !isTidalReversal;
    if (tidal) {
      const phaseKey = tidal.phase === "EBB CURRENT"
        ? "ebb"
        : tidal.phase === "FLOOD CURRENT"
          ? "flood"
          : tidal.phase === "TRANSITION TO FLOOD"
            ? "transition-to-flood"
            : "transition-to-ebb";
      tidalPanel.dataset.phase = phaseKey;
      document.getElementById("tidalPhaseLabel").textContent = tidal.phase;
      document.getElementById("tidalCurrentDirection").textContent =
        tidal.phase === "EBB CURRENT"
          ? "← OUTWARD · EBB CURRENT"
          : tidal.phase === "FLOOD CURRENT"
            ? "→ INWARD · FLOOD CURRENT"
            : tidal.phase === "TRANSITION TO FLOOD"
              ? "REVERSING · OUTWARD → INWARD"
              : "REVERSING · INWARD → OUTWARD";
      const cycleProgress = Math.round(tidal.cycleProgress * 100);
      document.getElementById("tidalCycleProgress").textContent = `${cycleProgress}%`;
      document.getElementById("tidalCycleFill").style.width = `${cycleProgress}%`;
      const cycleTrack = document.getElementById("tidalCycleTrack");
      cycleTrack.setAttribute("aria-valuenow", String(cycleProgress));
      const phaseProgress = Math.round(tidal.phaseProgress * 100);
      document.getElementById("tidalPhaseRemaining").textContent =
        `${(tidal.remainingMs / 1000).toFixed(1)} S`;
      document.getElementById("tidalPhaseFill").style.width = `${phaseProgress}%`;
      const phaseTrack = document.getElementById("tidalPhaseTrack");
      phaseTrack.setAttribute("aria-valuenow", String(phaseProgress));
      document.getElementById("tidalPressureValue").textContent =
        `${tidal.pressure} / 100 · ${tidal.pressure < 55 ? "MODERATE" : tidal.pressure < 70 ? "ELEVATED" : "HIGH"}`;
      document.getElementById("tidalPressureFill").style.width = `${tidal.pressure}%`;
      document.getElementById("tidalPressureTrack")
        .setAttribute("aria-valuenow", String(tidal.pressure));
      document.getElementById("tidalConditionState").textContent = tidal.phase;
      document.getElementById("tidalConditionState").dataset.state =
        phaseKey === "ebb" ? "ebb" : phaseKey === "flood" ? "flood" : "transition";
      document.getElementById("tidalConditionMessage").textContent =
        `Direction ${tidal.direction.toLowerCase()} · environmental pressure ${tidal.pressure}/100.`;
      document.getElementById("environmentStage").dataset.tidal = "true";
      document.getElementById("environmentStage").dataset.tidalPhase = phaseKey;
    } else {
      document.getElementById("environmentStage").removeAttribute("data-tidal");
      document.getElementById("environmentStage").removeAttribute("data-tidal-phase");
    }
    updateEnvironmentalFeedback(penumbra, tidal, synchronization);

    if (gameplayMode === "gameplay") {
      trackObjectiveProgress(network);
      trackTidalProgress(network);
    }
    renderMissionObjectiveProgress();
    return network;
  }

  function renderGameplayInterface() {
    if (gameplayLevelNumber > 5) {
      gameplayStateOverlay.hidden = true;
      document.getElementById("completedScoreSummary").hidden = true;
      return;
    }
    const isGameplay = gameplayMode === "gameplay";
    const level = LEVELS.find((item) => item.number === gameplayLevelNumber);
    if (!level) {
      throw new Error(`Unknown Eclipse Tachometer level: ${gameplayLevelNumber}`);
    }
    const isGameplayScreen = currentScreenId === ENVIRONMENT_SCREEN_ID
      || currentScreenId === "hudPreviewScreen";
    const stateOverlayVisible = isGameplay
      && isGameplayScreen
      && ["READY", "FAILED", "COMPLETED"].includes(gameplayState);
    const flywheelSelectionEnabled = pauseOverlay.hidden
      && (!isGameplay || gameplayState === "PLAYING");
    const environmentNetworkTitle = document.getElementById("environmentNetworkTitle");
    const pauseButtons = appShell.querySelectorAll('[data-hud-action="pause"]');

    for (const button of appShell.querySelectorAll(".flywheel-card, .environment-station-card")) {
      button.disabled = !flywheelSelectionEnabled;
    }
    const isDualOrbit = isGameplay && gameplayLevelNumber === 2;
    const isDualFlywheelLevel = isGameplay && [2, 3, 4, 5].includes(gameplayLevelNumber);
    const isPenumbraShift = isGameplay && gameplayLevelNumber === 3;
    const isTidalReversal = isGameplay && gameplayLevelNumber === 4;
    const isOrbitalSynchronization = isGameplay && gameplayLevelNumber === 5;
    const briefingIsDualOrbit = level.number === 2;
    const briefingIsPenumbraShift = level.number === 3;
    const briefingIsTidalReversal = level.number === 4;
    const briefingIsOrbitalSynchronization = level.number === 5;
    const activeFlywheelNames = getActiveFlywheels()
      .map((flywheel) => flywheel.name)
      .join(" and ");
    environmentStationGrid.dataset.mode = isGameplay
      ? isOrbitalSynchronization ? "triple" : isDualFlywheelLevel ? "dual" : "single"
      : "network";
    environmentStationGrid.setAttribute(
      "aria-label",
      isGameplay ? `Active ${activeFlywheelNames} tachometer stations` : "Select a flywheel station"
    );
    document.getElementById("flywheelList").setAttribute(
      "aria-label",
      isGameplay ? `Active ${activeFlywheelNames} telemetry` : "Select a flywheel"
    );
    document.getElementById("flywheelNetworkTitle").textContent =
      isGameplay
        ? isOrbitalSynchronization
          ? "FLYWHEELS A + B + C · ACTIVE"
          : isDualFlywheelLevel ? "FLYWHEELS A + B · ACTIVE" : "FLYWHEEL A · ACTIVE"
        : "FLYWHEEL NETWORK";
    document.getElementById("manualControlSelector").hidden = isGameplay;
    environmentGameplayPanel.hidden = !isGameplay;
    document.getElementById("environmentPreviewScore").hidden = false;
    document.querySelector("#environmentMissionStrip .environment-objective").hidden = isGameplay;
    document.getElementById("hudLiveObjective").hidden = !isGameplay;
    document.getElementById("objectivePreviewStatus").hidden = isGameplay;
    document.getElementById("hudModeBannerLabel").textContent =
      isGameplay ? `LIVE SIMULATION · ${gameplayState}` : "MANUAL CONTROL MODE";
    document.getElementById("hudModeBannerCopy").textContent = isGameplay
      ? "Points follow qualifying manual actions only. Waiting, reaching the target, and time alone never complete a level."
      : "Flywheel speed and direction are player-controlled; score and objectives remain preview-only.";
    document.getElementById("hudTelemetryKicker").textContent =
      isGameplay ? "SELECTED TELEMETRY / LIVE" : "SELECTED TELEMETRY / PREVIEW";
    document.getElementById("hudNetworkHelpText").textContent = isGameplay
      ? isOrbitalSynchronization
        ? "Keys 1–3 select Flywheels A, B, and C independently. Up/down adjusts speed; R reverses direction."
        : isDualFlywheelLevel
        ? "Keys 1 and 2 select independent active flywheels A and B. Flywheel C is inactive."
        : "Flywheel A is the only active unit in Solar Calibration."
      : "Select a flywheel to view its shared preview state.";
    document.getElementById("hudMissionKicker").textContent =
      isGameplay
        ? `LEVEL ${String(level.number).padStart(2, "0")} / LIVE OBJECTIVE`
        : "LEVEL 01 / PREVIEW";
    document.getElementById("hudObjectivePreviewText").textContent = isGameplay
      ? `Complete all ${getCurrentLevelObjectives().length} ${level.name} objectives manually. Keep active flywheels in their safe ranges and reach ${formatRpm(level.targetScore)} points.`
      : "Keep every flywheel below its redline while responding to environmental changes.";
    if (!isPenumbraShift) {
      document.getElementById("solarConditionState").textContent =
        isGameplay ? "PENUMBRA CALM · STATIC" : "SHIFTING · PREVIEW";
      document.getElementById("solarConditionState").dataset.state =
        isGameplay ? "clear" : "preview";
      document.getElementById("solarConditionMessage").textContent = isGameplay
        ? "Solar penumbra remains steady during this mission."
        : "A shadow band is crossing the observatory.";
      document.getElementById("solarConditionState")
        .closest(".environment-status-card")
        .querySelector(".status-signal").className =
          `status-signal ${isGameplay ? "signal-safe" : "signal-cyan"}`;
    }
    const briefingTide = isTidalReversal
      ? getTidalEnvironment(gameplaySession.elapsedMs)
      : null;
    document.getElementById("tidalConditionState").textContent = briefingTide
      ? briefingTide.phase
      : isGameplay ? "TIDAL CURRENT STEADY · STATIC" : "FLOOD · PREVIEW";
    document.getElementById("tidalConditionMessage").textContent = briefingTide
      ? `Direction ${briefingTide.direction.toLowerCase()} · environmental pressure ${briefingTide.pressure}/100.`
      : isGameplay
        ? "Tidal current remains steady during this mission."
        : "The sample current is flowing inward.";
    document.getElementById("environmentSessionMode").textContent =
      isGameplay
        ? `${isOrbitalSynchronization ? "ORBITAL SYNCHRONIZATION DECK" : isTidalReversal ? "TIDAL OBSERVATORY" : isPenumbraShift ? "PENUMBRA OBSERVATORY" : isDualOrbit ? "DUAL ORBIT BALCONY" : "MAIN OBSERVATORY"} / LIVE SIMULATION`
        : "MAIN OBSERVATORY / PREVIEW MODE";
    document.getElementById("environmentHudButton").textContent =
      isGameplay ? "LIVE HUD" : "HUD PREVIEW";
    document.getElementById("environmentMissionStrip").setAttribute(
      "aria-label",
      isGameplay ? "Live mission objective and score" : "Mission and score preview"
    );
    document.getElementById("environmentObjectiveKicker").textContent =
      isGameplay ? "MISSION OBJECTIVE / LIVE" : "MISSION OBJECTIVE / PREVIEW";
    document.getElementById("environmentObjectiveText").textContent = isGameplay
      ? isOrbitalSynchronization
        ? `Manually tune all three flywheels to their orbital targets, verify stable synchronization, and reach ${formatRpm(level.targetScore)} points.`
        : isTidalReversal
        ? `Monitor ebb and flood pressure, manually stabilize both tachometers, and reach ${formatRpm(level.targetScore)} points.`
        : isPenumbraShift
          ? `Manually manage both tachometers through changing penumbral pressure and reach ${formatRpm(level.targetScore)} points.`
          : isDualOrbit
            ? `Operate Flywheels A and B independently, stabilize the connected network, and reach ${formatRpm(level.targetScore)} points.`
            : `Operate Flywheel A manually, complete the safe-range stability check, and reach ${formatRpm(level.targetScore)} points.`
      : "Monitor the flywheel network and keep each unit below its redline.";
    document.getElementById("manualControlHelp").textContent = isGameplay
      ? isOrbitalSynchronization
        ? "KEYS: 1–3 SELECT A/B/C · ARROW UP/DOWN SPEED · R REVERSE"
        : isDualFlywheelLevel
        ? "KEYS: 1 SELECT A · 2 SELECT B · ARROW UP/DOWN SPEED · R REVERSE"
        : "KEYS: ARROW UP / ARROW DOWN SPEED · R REVERSE"
      : "KEYS: 1–3 SELECT · ARROW UP/DOWN SPEED · R REVERSE";
    document.getElementById("environmentStageMode").textContent = isGameplay
      ? `${level.name.toUpperCase()} · ${isOrbitalSynchronization ? "FLYWHEELS A + B + C" : isDualFlywheelLevel ? "FLYWHEELS A + B" : "FLYWHEEL A"} ${gameplayState}`
      : "OBSERVATORY NETWORK · PREVIEW ONLY";
    document.getElementById("environmentStage").setAttribute(
      "aria-label",
      isGameplay
        ? isOrbitalSynchronization
          ? "Three-flywheel orbital observatory with independent active Flywheels A, B, and C. All speeds and directions are controlled manually."
          : isTidalReversal
          ? "Observatory dome above deep blue tidal energy currents with directional arrows, glowing conduits, pressure indicator, and independent active Flywheel A and B stations. Flywheel C is inactive."
          : isPenumbraShift
            ? "Observatory dome during a solar eclipse with a moving penumbral shadow, pressure indicator, and independent active Flywheel A and B stations. Flywheel C is inactive."
            : isDualOrbit
              ? "Dual Orbit observatory balcony with solar eclipse, two independent active Flywheel A and B stations, and an inactive Flywheel C."
              : "Solar Calibration observatory with a solar eclipse, monitoring balcony, and one active Flywheel A tachometer station."
        : "A glass observatory dome overlooking a solar eclipse, with three balcony control stations and three animated mechanical flywheels."
    );
    environmentNetworkTitle.textContent =
      isGameplay ? level.name.toUpperCase() : "TIDAL CONTROL NETWORK";
    document.getElementById("environmentStatusKicker").textContent = isGameplay
      ? `OBSERVATORY CONDITIONS / LEVEL ${String(level.number).padStart(2, "0")}`
      : "OBSERVATORY CONDITIONS / PREVIEW DATA";
    document.getElementById("hudLevelNumber").textContent =
      `LEVEL ${String(level.number).padStart(2, "0")} / ${String(LEVELS.length).padStart(2, "0")}`;
    document.getElementById("hudLevelName").textContent = level.name.toUpperCase();
    document.getElementById("environmentLevelNumber").textContent =
      `LEVEL ${String(level.number).padStart(2, "0")} / ${String(LEVELS.length).padStart(2, "0")}`;
    document.getElementById("environmentLevelName").textContent = level.name.toUpperCase();
    document.getElementById("environmentLiveObjectiveKicker").innerHTML =
      `LIVE OBJECTIVE <span>/</span> LEVEL ${String(level.number).padStart(2, "0")}`;
    document.getElementById("environmentMissionTitle").textContent =
      isOrbitalSynchronization
        ? "ORBITAL SYNCHRONIZATION · FLYWHEELS A + B + C"
        : isTidalReversal
        ? "TIDAL REVERSAL · FLYWHEELS A + B"
        : isPenumbraShift
          ? "PENUMBRA SHIFT · FLYWHEELS A + B"
          : isDualOrbit
            ? "DUAL ORBIT · FLYWHEELS A + B"
            : "SOLAR CALIBRATION · FLYWHEEL A";
    document.getElementById("environmentObjectiveInstructions").textContent = isOrbitalSynchronization
      ? "Select A, B, or C to tune each wheel manually to its target speed and direction. Keep all three within 20–70 safe units; synchronization never changes speeds automatically."
      : isDualFlywheelLevel
      ? `Select A or B to adjust independently. Safe: 20–70 units · Caution: 70–85 units · Redline: 100 units${isPenumbraShift || isTidalReversal ? ". Environmental pressure never changes speeds automatically." : "."}`
      : "Adjust Flywheel A manually. Safe: 20–70 units · Caution: 70–85 units · Redline: 100 units.";
    document.querySelector(".environment-deck-label").textContent =
      isOrbitalSynchronization
        ? "ORBITAL SYNCHRONIZATION DECK"
        : isTidalReversal
        ? "TIDAL ENERGY OBSERVATORY"
        : isPenumbraShift
          ? "PENUMBRA OBSERVATORY"
          : isDualOrbit ? "DUAL ORBIT BALCONY" : "SOLAR MONITORING DECK";
    document.getElementById("dualTachometerPanel").hidden = !isDualFlywheelLevel;
    document.getElementById("dualNetworkStatus").hidden = !isDualFlywheelLevel;
    document.getElementById("orbitalSynchronizationPanel").hidden =
      !isOrbitalSynchronization;
    document.getElementById("penumbraHudPanel").hidden = !isPenumbraShift;
    document.getElementById("tidalHudPanel").hidden = !isTidalReversal;
    document.getElementById("levelBriefingCalloutTitle").textContent =
      briefingIsOrbitalSynchronization
        ? "Orbital Synchronization mission briefing"
        : briefingIsTidalReversal
        ? "Tidal Reversal mission briefing"
        : briefingIsPenumbraShift
          ? "Penumbra Shift mission briefing"
          : briefingIsDualOrbit
            ? "Dual Orbit Challenge mission briefing"
            : "Solar Calibration mission briefing";
    document.getElementById("levelBriefingCalloutNumber").textContent =
      String(level.number).padStart(2, "0");
    document.getElementById("levelBriefingIntro").textContent = briefingIsOrbitalSynchronization
      ? "Three orbital flywheels must be manually tuned into a shared synchronization envelope. Monitor every tachometer, keep the network stable, and verify the orbital alignment without automated assistance."
      : briefingIsTidalReversal
      ? "The observatory's tidal energy network is entering an unstable cycle. Ocean currents are reversing between ebb and flood, changing the pressure around the coupled flywheel system. Monitor the current direction, adjust both tachometers manually, and keep the network below its redline limits."
      : briefingIsPenumbraShift
        ? "The solar eclipse is advancing across the observatory dome. Moving penumbral shadows are changing the environmental conditions around the flywheel network. Carefully adjust both tachometers and maintain a stable operating range."
        : briefingIsDualOrbit
          ? "Welcome to Dual Orbit Challenge. The observatory now requires two flywheels to operate together. Manage their speeds independently, monitor both tachometers, and maintain a safe and stable network."
          : "Welcome to Solar Calibration. Your first mission is to operate the observatory's primary flywheel. Learn to control its speed, monitor the tachometer, and maintain a stable operating condition.";
    document.getElementById("levelBriefingDetails").textContent = briefingIsOrbitalSynchronization
      ? `LEVEL 05 / 06 · DIFFICULTY: HARD · TARGET: ${formatRpm(level.targetScore)} POINTS · ACTIVE FLYWHEELS: A + B + C · ENVIRONMENT: ORBITAL SYNCHRONIZATION DECK. Initial speeds: A 40 clockwise, B 50 counterclockwise, C 35 clockwise. Targets: A 50 clockwise, B 55 counterclockwise, C 45 clockwise. Safe: 20–70 · Caution: 70–85 · Redline: 100.`
      : briefingIsTidalReversal
      ? `LEVEL 04 / 06 · DIFFICULTY: HARD · TARGET: ${formatRpm(level.targetScore)} POINTS · ACTIVE FLYWHEELS: A + B · ENVIRONMENT: OBSERVATORY DOME WITH TIDAL ENERGY CURRENTS. Ebb: 20 seconds · Transition: 3 seconds · Flood: 20 seconds · Transition: 3 seconds. A starts at 45 clockwise; B starts at 55 counterclockwise. Safe: 20–70 · Caution: 70–85 · Redline: 100.`
      : briefingIsPenumbraShift
        ? `Difficulty: MEDIUM · Target: ${formatRpm(level.targetScore)} points · Environment: Observatory Dome During a Solar Eclipse. Flywheel A starts at 40 units clockwise and Flywheel B at 50 units counterclockwise. Keep both in the 20–70 safe range; pressure changes the stability reading, never the wheel speeds.`
        : briefingIsDualOrbit
          ? `Flywheel A starts at 35 units clockwise; Flywheel B starts at 45 units counterclockwise. Keep both in the safe range of 20–70 units and reach ${formatRpm(level.targetScore)} points. Each control action affects only the selected wheel.`
          : `Flywheel A starts at 30 units. Keep it within the safe range of 20–70 units, complete each objective manually, and earn ${formatRpm(level.targetScore)} points. A speed at or above 100 units for 4 seconds fails the mission.`;
    document.getElementById("levelBriefingStartNote").textContent =
      briefingIsOrbitalSynchronization || briefingIsTidalReversal || briefingIsDualOrbit || briefingIsPenumbraShift
        ? "All active flywheels activate only after you confirm"
        : "Flywheel A starts only after you confirm";
    document.getElementById("levelBriefingLockedCopy").textContent =
      level.number === 5
        ? "Complete Tidal Reversal successfully to unlock Orbital Synchronization. Saved Level 4 progression is validated before Level 5 can start."
        : level.number === 4
        ? "Complete Penumbra Shift successfully to unlock Tidal Reversal. Saved Level 3 progression is validated before Level 4 can start."
        : "Complete Dual Orbit Challenge successfully to unlock Penumbra Shift. Your saved progression is checked before Level 3 can start.";
    document.getElementById("completedResultsKicker").textContent =
      `MISSION RESULTS / LEVEL ${String(level.number).padStart(2, "0")}`;

    const stateBadge = document.getElementById("environmentStateBadge");
    stateBadge.textContent = gameplayState;
    stateBadge.dataset.state = gameplayState.toLowerCase();
    gameplayStateOverlay.hidden = !stateOverlayVisible;
    document.getElementById("readyGameplayActions").hidden = gameplayState !== "READY";
    document.getElementById("failedGameplayActions").hidden = gameplayState !== "FAILED";
    document.getElementById("levelThreeTransitionActions").hidden =
      gameplayState !== "COMPLETED"
      || !isPenumbraShift
      || gameplaySession.levelThreeResultsVisible;
    document.getElementById("levelFourTransitionActions").hidden =
      gameplayState !== "COMPLETED"
      || !isTidalReversal
      || gameplaySession.levelFourResultsVisible;
    document.getElementById("levelFiveTransitionActions").hidden =
      gameplayState !== "COMPLETED"
      || !isOrbitalSynchronization
      || gameplaySession.levelFiveResultsVisible;
    document.getElementById("levelFiveResultsActions").hidden =
      gameplayState !== "COMPLETED"
      || !isOrbitalSynchronization
      || !gameplaySession.levelFiveResultsVisible;
    document.getElementById("completedGameplayActions").hidden =
      gameplayState !== "COMPLETED"
      || (isTidalReversal && !gameplaySession.levelFourResultsVisible)
      || (isPenumbraShift && !gameplaySession.levelThreeResultsVisible)
      || isOrbitalSynchronization;
    document.getElementById("gameplayOverlayKicker").textContent =
      `LEVEL ${String(level.number).padStart(2, "0")} / ${gameplayState}`;
    document.getElementById("gameplayOverlayTitle").textContent =
      gameplayState === "READY"
        ? `READY FOR ${level.name.toUpperCase()}`
        : gameplayState === "FAILED"
          ? "LEVEL FAILED"
          : "LEVEL COMPLETED";
    document.getElementById("gameplayOverlayMessage").textContent =
      gameplayState === "READY"
        ? isOrbitalSynchronization
          ? "The orbital network is ready. Tune each flywheel manually after pressing START LEVEL."
          : isTidalReversal
          ? "The tidal cycle is ready. Both flywheels remain still until you press START LEVEL."
          : isDualFlywheelLevel
          ? "Use the manual controls to select and operate Flywheels A and B independently. Both activate only when you choose START LEVEL."
          : "Use the manual controls to operate Flywheel A. The simulation begins only when you choose START LEVEL."
        : gameplayState === "FAILED"
          ? "Gameplay has stopped. Review the final safety report before choosing a retry."
          : isOrbitalSynchronization
            ? gameplaySession.levelFiveResultsVisible
                ? "This session summary is not saved. Level 6 remains locked because its gameplay is not implemented."
              : "All three flywheels are synchronized and the network passed verification. Continue to the session results."
            : isTidalReversal
            ? gameplaySession.levelFourResultsVisible
                ? "Tidal Reversal is verified. Review the saved mission record and the newly unlocked Level 5 introduction."
              : "Both tidal directions and the stability requirements were verified. Continue to the Level 4 results summary."
          : isPenumbraShift
            ? gameplaySession.levelThreeResultsVisible
              ? "All completion requirements were verified. Level 4 is unlocked; Levels 5–6 remain locked."
              : "All completion requirements were verified. Continue to the detailed mission results."
            : "All completion requirements were verified. Continue to level selection; no next level will start automatically.";
    document.querySelector('#readyGameplayActions [data-game-action="start"]').textContent =
      "START LEVEL";
    for (const button of pauseButtons) {
      button.disabled = isGameplay && gameplayState !== "PLAYING";
    }
    if (isGameplay) {
      const restartMessage = isTidalReversal
        ? "Restart returns to READY with fresh Level 4 flywheel speeds and an initial ebb phase."
        : isOrbitalSynchronization
          ? "Restart returns to READY with fresh Level 5 speeds, directions, objectives, and synchronization state."
        : isPenumbraShift
        ? "Restart returns to READY with fresh Level 3 flywheel and penumbra states."
        : isDualOrbit
          ? "Restart returns to READY with fresh Level 2 flywheel states."
          : "Restart returns to READY with fresh Level 1 state.";
      document.getElementById("pauseDialogTitle").textContent = "PAUSED";
      document.getElementById("resumePreviewButton").textContent = "RESUME";
      document.getElementById("pauseActionStatus").textContent =
        `Resume continues the simulation; ${restartMessage}`;
    } else {
      document.getElementById("pauseDialogTitle").textContent = "PAUSE";
      document.getElementById("resumePreviewButton").textContent = "RESUME";
      document.getElementById("pauseActionStatus").textContent =
        "Restart remains a UI-only action in preview mode.";
    }
    updateScoreDisplay();
    renderFailedScoreSummary();
    renderCompletedScoreSummary();
    renderLevelFiveSessionResults();
    renderMissionObjectiveProgress();
    renderLevelThreeFourVictorySummaries();
    if (
      stateOverlayVisible
      && (gameplayState === "FAILED" || gameplayState === "COMPLETED")
      && presentedTerminalFeedback !== gameplayState
    ) {
      if (visualEffects) {
        visualEffects.triggerTerminalState(
          gameplayState,
          gameplayStateOverlay.querySelector(".gameplay-state-dialog")
        );
      }
      presentedTerminalFeedback = gameplayState;
    }
    if (currentScreenId === "levelBriefingScreen" && briefingLevelNumber === 5) {
      renderLevelFiveIntroduction();
    }
  }

  function renderLevelFiveIntroduction() {
    const level = LEVELS.find((item) => item.number === 5);
    if (!level) {
      throw new Error("Eclipse Tachometer is missing Level 5.");
    }
    const unlocked = isLevelUnlocked(5);
    document.getElementById("levelBriefingKicker").innerHTML =
      `LEVEL 05 <span>/</span> ${unlocked ? "UNLOCKED" : "LOCKED"}`;
    document.getElementById("levelBriefingTitle").textContent = level.name;
    document.getElementById("levelBriefingDifficulty").textContent =
      `Difficulty: ${level.difficulty.toUpperCase()} · Target score: ${formatRpm(level.targetScore)} points`;
    document.getElementById("levelBriefingCalloutNumber").textContent = "05";
    document.getElementById("levelBriefingCalloutTitle").textContent =
      "Orbital Synchronization mission briefing";
    document.getElementById("levelBriefingIntro").textContent =
      "Three orbital flywheels must be manually tuned into a shared synchronization envelope. Monitor every tachometer, keep the network stable, and verify the orbital alignment without automated assistance.";
    document.getElementById("levelBriefingDetails").textContent =
      `LEVEL 05 / 06 · DIFFICULTY: HARD · TARGET: ${formatRpm(level.targetScore)} POINTS · ACTIVE FLYWHEELS: A + B + C · ENVIRONMENT: ORBITAL SYNCHRONIZATION DECK. Initial speeds: A 40 clockwise, B 50 counterclockwise, C 35 clockwise. Targets: A 50 clockwise, B 55 counterclockwise, C 45 clockwise. Safe: 20–70 · Caution: 70–85 · Redline: 100.`;
    document.getElementById("levelBriefingStartNote").textContent =
      "All three flywheels remain idle until you press START LEVEL";
    document.getElementById("levelBriefingLockedMessage").hidden = unlocked;
    document.getElementById("levelBriefingLockedTitle").textContent =
      "LEVEL LOCKED";
    document.getElementById("levelBriefingLockedCopy").textContent =
      "Complete Tidal Reversal successfully to unlock Orbital Synchronization. Saved Level 4 progression is validated before Level 5 can start.";
    document.getElementById("launchLevelButton").hidden = !unlocked;
  }

  function renderManualControlState(flywheel, status) {
    const controlsActive = currentScreenId === ENVIRONMENT_SCREEN_ID
      && pauseOverlay.hidden
      && (gameplayMode === "preview" || gameplayState === "PLAYING");
    const network = calculateNetworkState();
    const redlineFlywheel = gameplayMode === "gameplay"
      ? getActiveFlywheels().find((item) => item.currentSpeed >= item.redlineLimit)
      : null;
    const approachingRedline = gameplayMode === "gameplay"
      && status === "critical"
      && !redlineFlywheel;
    const criticalNetwork = gameplayMode === "gameplay"
      && getActiveFlywheels().length > 1
      && network.status === "critical";
    const warningStatus = status === "critical"
      || (gameplayMode === "gameplay" && redlineFlywheel)
      || criticalNetwork
      ? "critical"
      : status === "caution" || (gameplayMode === "gameplay" && network.status === "caution")
        ? "caution"
        : "safe";
    let warning = "SYSTEM STABLE";
    let detail = `${flywheel.name} · ${formatRpm(flywheel.currentSpeed)} ${getSpeedUnitLabel()} · ${flywheel.direction.toUpperCase()}`;
    if (gameplayMode === "gameplay") {
      if (redlineFlywheel) {
        warning = "REDLINE WARNING";
        const remaining = Math.max(
          0,
          REDLINE_FAILURE_DURATION_MS - gameplaySession.redlineTimes.get(redlineFlywheel.id)
        );
        detail = `${redlineFlywheel.name} · FAILURE IN ${Math.ceil(remaining / 1000)} S`;
      } else if (approachingRedline) {
        warning = "REDLINE APPROACHING";
        detail = `${flywheel.name} · REDLINE ${formatRpm(flywheel.redlineLimit)} ${getSpeedUnitLabel()}`;
      } else if (criticalNetwork) {
        warning = "CRITICAL: NETWORK INSTABILITY";
        const remaining = Math.max(
          0,
          NETWORK_FAILURE_DURATION_MS - gameplaySession.networkCriticalMs
        );
        detail = `RECOVER NETWORK WITHIN ${Math.ceil(remaining / 1000)} S`;
      } else if (
        gameplayLevelNumber === 3
        && getPenumbraEnvironment(gameplaySession.elapsedMs).state === "DEEP PENUMBRA"
      ) {
        warning = "PENUMBRA PRESSURE HIGH";
        detail = `PRESSURE ${getPenumbraEnvironment(gameplaySession.elapsedMs).pressure} / 100 · MONITOR BOTH WHEELS`;
      } else if (
        gameplayLevelNumber === 4
        && getTidalEnvironment(gameplaySession.elapsedMs).pressure
          >= LEVEL_FOUR_CONFIG.responsePressureThreshold
      ) {
        warning = getTidalEnvironment(gameplaySession.elapsedMs).phase === "FLOOD CURRENT"
          ? "FLOOD PRESSURE HIGH"
          : "TIDAL PRESSURE ELEVATED";
        detail = `PRESSURE ${getTidalEnvironment(gameplaySession.elapsedMs).pressure} / 100 · ADJUST BOTH WHEELS MANUALLY`;
      } else if (
        gameplayLevelNumber === 5
        && network.status !== "safe"
      ) {
        const synchronization = getOrbitalSynchronizationState();
        warning = "ORBITAL ALIGNMENT WARNING";
        detail = `ALIGNMENT ${synchronization.score}% · TUNE A/B/C TO THEIR MANUAL TARGETS`;
      } else if (status === "caution" && flywheel.currentSpeed > flywheel.safeLimit) {
        warning = "CAUTION: SPEED APPROACHING LIMIT";
      } else if (status === "caution") {
        warning = flywheel.currentSpeed < flywheel.safeMin
          ? "CAUTION: BELOW SAFE RANGE"
          : "CAUTION: SPEED APPROACHING LIMIT";
      } else if (network.status === "caution") {
        warning = "NETWORK UNBALANCED";
        detail = `STABILITY ${network.stability}% · ADJUST FLYWHEELS MANUALLY`;
      }
    } else if (status === "critical") {
      warning = "REDLINE WARNING";
    } else if (status === "caution") {
      warning = flywheel.currentSpeed < flywheel.safeMin
        ? "SPEED OUTSIDE SAFE RANGE"
        : "SPEED APPROACHING LIMIT";
    }

    const direction = flywheel.direction === "clockwise" ? "CLOCKWISE" : "COUNTERCLOCKWISE";

    manualControlDirection.textContent = direction;
    manualControlStatus.dataset.status = warningStatus;
    manualControlStatusTitle.textContent = warning;
    manualControlStatusDetail.textContent = detail;
    manualControlPanel.querySelector(".manual-control-step").textContent =
      `STEP ${getSpeedAdjustmentStep()} ${getSpeedUnitLabel()}`;
    manualControlPanel.querySelectorAll("button").forEach((button) => {
      const action = button.dataset.controlAction;
      const selectedFlywheelButton = button.dataset.flywheel !== undefined;
      button.disabled = !controlsActive
        || (action === "increase" && flywheel.currentSpeed >= flywheel.maxSpeed)
        || (action === "decrease"
          && flywheel.currentSpeed <= (Number.isFinite(flywheel.minSpeed) ? flywheel.minSpeed : 0));
      if (selectedFlywheelButton) {
        button.disabled = !controlsActive
          || (gameplayMode === "gameplay"
            && !getActiveFlywheels().some((activeFlywheel) =>
              activeFlywheel.id === button.dataset.flywheel
            ));
      }
    });
  }

  function pulseManualControlButton(button) {
    if (!button) {
      return;
    }

    button.classList.remove("control-button-pulse");
    void button.offsetWidth;
    button.classList.add("control-button-pulse");
    window.setTimeout(() => button.classList.remove("control-button-pulse"), 300);
  }

  function selectPreviewFlywheel(flywheelId, sourceButton) {
    const selectableScreen = currentScreenId === ENVIRONMENT_SCREEN_ID
      || currentScreenId === "hudPreviewScreen";
    const activeFlywheelIds = getActiveFlywheels().map((flywheel) => flywheel.id);
    if (
      !selectableScreen
      || !pauseOverlay.hidden
      || (gameplayMode === "gameplay" && gameplayState !== "PLAYING")
      || (gameplayMode === "gameplay" && !activeFlywheelIds.includes(flywheelId))
    ) {
      return;
    }
    const selectedFlywheel = FLYWHEELS.find((flywheel) => flywheel.id === flywheelId);
    if (!selectedFlywheel) {
      throw new Error(`Unknown preview flywheel: ${flywheelId}`);
    }
    for (const flywheel of FLYWHEELS) {
      flywheel.selected = flywheel === selectedFlywheel;
    }
    renderSelectedFlywheel();
    manualControlFeedback.textContent =
      `${selectedFlywheel.name} selected · ${formatRpm(selectedFlywheel.currentSpeed)} ${getSpeedUnitLabel()}.`;
    recordGameplayEvent("flywheel-selected", selectedFlywheel);
    pulseManualControlButton(sourceButton);
  }

  function handleManualControlAction(action, sourceButton) {
    const controlScreen = currentScreenId === ENVIRONMENT_SCREEN_ID;
    if (
      !controlScreen
      || !pauseOverlay.hidden
      || (gameplayMode === "gameplay" && gameplayState !== "PLAYING")
    ) {
      return;
    }

    const flywheel = FLYWHEELS.find((item) => item.selected);
    if (!flywheel) {
      throw new Error("No flywheel is selected for manual control.");
    }

    if (action === "increase" || action === "decrease") {
      const previousSpeed = flywheel.currentSpeed;
      const previousStatus = getFlywheelStatus(flywheel);
      const networkBefore = calculateNetworkState();
      const adjustment = action === "increase"
        ? getSpeedAdjustmentStep()
        : -getSpeedAdjustmentStep();
      const minimumSpeed = Number.isFinite(flywheel.minSpeed) ? flywheel.minSpeed : 0;
      flywheel.currentSpeed = Math.min(
        flywheel.maxSpeed,
        Math.max(minimumSpeed, flywheel.currentSpeed + adjustment)
      );
      synchronizeFlywheelAngularSpeed(flywheel);
      const appliedAdjustment = flywheel.currentSpeed - previousSpeed;
      manualControlFeedback.textContent = appliedAdjustment === 0
        ? action === "increase"
          ? `MAXIMUM SPEED ${formatRpm(flywheel.maxSpeed)} ${getSpeedUnitLabel()} REACHED.`
          : `SPEED IS ALREADY AT ${formatRpm(minimumSpeed)} ${getSpeedUnitLabel()}.`
        : `${flywheel.name} ${appliedAdjustment > 0 ? "+" : "−"}${formatRpm(Math.abs(appliedAdjustment))} ${getSpeedUnitLabel()} · ${formatRpm(flywheel.currentSpeed)} ${getSpeedUnitLabel()}.`;
      if (appliedAdjustment !== 0) {
        if (audioManager) {
          audioManager.playSfx("speedAdjust");
        }
        if (gameplayMode === "gameplay") {
          gameplaySession.manualSpeedAdjustments += 1;
          gameplaySession.manuallyAdjustedFlywheelIds.add(flywheel.id);
          if (
            gameplayLevelNumber === 3
            && gameplaySession.completedScoringObjectives.has("observe-shadow")
            && getPenumbraEnvironment(gameplaySession.elapsedMs).state !== "CLEAR LIGHT"
          ) {
            gameplaySession.respondedToPenumbra = true;
          }
        }
        recordGameplayEvent("speed-adjustment", flywheel, {
          change: appliedAdjustment,
          speed: flywheel.currentSpeed,
          stabilityBefore: networkBefore.stability
        });
        const status = getFlywheelStatus(flywheel);
        const enteredRedline =
          previousSpeed < flywheel.redlineLimit
          && flywheel.currentSpeed >= flywheel.redlineLimit;
        if (previousStatus !== status && gameplayMode === "gameplay") {
          if (visualEffects) {
            visualEffects.triggerFlywheel(flywheel.id, status);
          }
          if (status === "safe" && previousStatus !== "safe" && audioManager) {
            audioManager.playSfx("safeZone");
          } else if (status === "caution") {
            if (audioManager) {
              audioManager.playSfx("warning");
            }
            manualControlFeedback.textContent =
              `FLYWHEEL WARNING: ${flywheel.name} is outside its safe range. Adjust speed manually.`;
          } else if (status === "critical" && !enteredRedline) {
            if (audioManager) {
              audioManager.playSfx("warning");
            }
            manualControlFeedback.textContent =
              `${flywheel.name} is in the critical speed zone below redline. Reduce speed manually.`;
          }
        }
        if (enteredRedline && gameplayMode === "gameplay") {
          if (audioManager) {
            audioManager.playSfx("criticalAlert");
          }
          if (visualEffects) {
            visualEffects.triggerCritical(environmentStage);
            visualEffects.triggerFlywheel(flywheel.id, "critical");
          }
          manualControlFeedback.textContent =
            `CRITICAL REDLINE: ${flywheel.name} reached ${formatRpm(flywheel.redlineLimit)} ${getSpeedUnitLabel()}. Reduce speed manually; sustained exposure will fail this run.`;
        }
        if (previousSpeed >= flywheel.redlineLimit && flywheel.currentSpeed < flywheel.redlineLimit) {
          recordGameplayEvent("redline-recovery", flywheel, {
            speed: flywheel.currentSpeed
          });
        } else if (previousStatus !== "safe" && status === "safe") {
          recordGameplayEvent("safe-range-recovery", flywheel, {
            speed: flywheel.currentSpeed
          });
        }
        if (previousStatus !== "safe" && status === "safe") {
          gameplaySession.safeRangeEnteredFlywheelIds.add(flywheel.id);
          if (
            gameplayLevelNumber === 1
            && gameplaySession.manualSpeedAdjustments > 0
          ) {
            gameplaySession.safeRangeEnteredAfterAdjustment = true;
          }
          manualControlFeedback.textContent =
            `${flywheel.name} SAFE OPERATING RANGE RESTORED · ${formatRpm(flywheel.currentSpeed)} ${getSpeedUnitLabel()}.`;
        }
        const networkAfter = calculateNetworkState();
        const safeRangeAdjustment = gameplayMode === "gameplay"
          && gameplayLevelNumber !== 4
          && previousStatus !== "safe"
          && status === "safe"
          && networkAfter.stability >= networkBefore.stability;
        const dualNetworkAdjustment = gameplayMode === "gameplay"
          && [2, 3, 4, 5].includes(gameplayLevelNumber)
          && areActiveFlywheelsSafe()
          && networkAfter.stability > networkBefore.stability;
        if ([4, 5].includes(gameplayLevelNumber)) {
          awardPoints(
            "accurateAdjustment",
            `manual-adjustment:${gameplayLevelNumber}:${flywheel.id}:${previousSpeed}->${flywheel.currentSpeed}`,
            flywheel,
            `${flywheel.name} manually adjusted from ${formatRpm(previousSpeed)} to ${formatRpm(flywheel.currentSpeed)} ${getSpeedUnitLabel()}.`
          );
        }
        if (safeRangeAdjustment) {
          awardPoints(
            "accurateAdjustment",
            `safe-adjustment:${gameplayLevelNumber}:${flywheel.id}:${previousSpeed}-${flywheel.currentSpeed}`,
            flywheel,
            `${flywheel.name} manually adjusted from ${formatRpm(previousSpeed)} to ${formatRpm(flywheel.currentSpeed)} ${getSpeedUnitLabel()} within its safe range.`
          );
          if (previousStatus === "caution") {
            awardPoints(
              "safetyRecovery",
              `caution-recovery:${gameplayLevelNumber}:${flywheel.id}`,
              flywheel,
              `${flywheel.name} recovered from caution into its safe range.`
            );
          }
        } else if (dualNetworkAdjustment) {
          awardPoints(
            "accurateAdjustment",
            `network-adjustment:${gameplayLevelNumber}:${flywheel.id}:${previousSpeed}-${flywheel.currentSpeed}`,
            flywheel,
            `${flywheel.name} was manually adjusted from ${formatRpm(previousSpeed)} to ${formatRpm(flywheel.currentSpeed)} ${getSpeedUnitLabel()}, improving safe network stability from ${networkBefore.stability}% to ${networkAfter.stability}%.`
          );
        }
        const tidalPressure = gameplayMode === "gameplay" && gameplayLevelNumber === 4
          ? getTidalEnvironment(gameplaySession.elapsedMs).pressure
          : 0;
        if (
          tidalPressure >= LEVEL_FOUR_CONFIG.responsePressureThreshold
          && (networkAfter.stability > networkBefore.stability
            || (previousStatus !== "safe" && status === "safe"))
        ) {
          gameplaySession.respondedToTidalPressure = true;
          recordGameplayEvent("tidal-pressure-response", flywheel, {
            pressure: tidalPressure,
            stabilityBefore: networkBefore.stability,
            stabilityAfter: networkAfter.stability
          });
        }
        if (networkBefore.status !== "safe" && networkAfter.status === "safe") {
          recordGameplayEvent("network-stabilized", null, {
            stability: networkAfter.stability
          });
        }
        awardNetworkRestoration(networkBefore, networkAfter, flywheel);
        if (gameplayMode === "gameplay" && networkAfter.stability > networkBefore.stability) {
          recordGameplayEvent("network-stability-improved", flywheel, {
            from: networkBefore.stability,
            to: networkAfter.stability
          });
          manualControlFeedback.textContent +=
            ` Network stability improved ${networkBefore.stability}% → ${networkAfter.stability}%.`;
        }
        if (
          gameplayMode === "gameplay"
          && !canMaintainStabilityCheck()
          && (gameplaySession.stabilityCheckActive
            || (gameplaySession.stabilityCheckCompleted
              && !gameplaySession.completedScoringObjectives.has("stability")))
        ) {
          resetStabilityCheck(
            `${flywheel.name} adjustment made the required operating conditions unstable. The stability check has reset.`
          );
        }
      }
    } else if (action === "reverse") {
      const networkBefore = calculateNetworkState();
      flywheel.direction =
        flywheel.direction === "clockwise" ? "counterclockwise" : "clockwise";
      const direction = flywheel.direction === "clockwise" ? "CLOCKWISE" : "COUNTERCLOCKWISE";
      manualControlFeedback.textContent =
        `${flywheel.name} DIRECTION REVERSED · ${direction}.`;
      recordGameplayEvent("direction-reversed", flywheel, {
        direction: flywheel.direction
      });
      const networkAfter = calculateNetworkState();
      awardNetworkRestoration(networkBefore, networkAfter, flywheel);
      if (gameplayMode === "gameplay" && networkAfter.stability > networkBefore.stability) {
        recordGameplayEvent("network-stability-improved", flywheel, {
          from: networkBefore.stability,
          to: networkAfter.stability
        });
        manualControlFeedback.textContent +=
          ` Network stability improved ${networkBefore.stability}% → ${networkAfter.stability}%.`;
      }
      if (
        gameplayMode === "gameplay"
        && !canMaintainStabilityCheck()
        && (gameplaySession.stabilityCheckActive
          || (gameplaySession.stabilityCheckCompleted
            && !gameplaySession.completedScoringObjectives.has("stability")))
      ) {
        resetStabilityCheck(
          `${flywheel.name} direction change destabilized the network. The stability check has reset.`
        );
      }
    } else {
      throw new Error(`Unknown manual flywheel control: ${action}`);
    }

    renderSelectedFlywheel();
    pulseManualControlButton(sourceButton);
  }

  function handleManualControlKeydown(event) {
    const controlScreen = currentScreenId === ENVIRONMENT_SCREEN_ID;
    if (
      !controlScreen
      || !pauseOverlay.hidden
      || (gameplayMode === "gameplay" && gameplayState !== "PLAYING")
      || event.altKey || event.ctrlKey || event.metaKey
      || (event.target instanceof HTMLElement
        && (event.target.isContentEditable || event.target.closest("input, textarea, select")))
    ) {
      return;
    }

    const key = event.key.toLowerCase();
    const flywheelId = { "1": "A", "2": "B", "3": "C" }[key];
    if (key !== "arrowup" && key !== "arrowdown" && key !== "r" && !flywheelId) {
      return;
    }
    if (key === "arrowup" || key === "arrowdown") {
      event.preventDefault();
    }
    if (event.repeat) {
      return;
    }

    if (flywheelId) {
      if (
        gameplayMode === "gameplay"
        && !getActiveFlywheels().some((flywheel) => flywheel.id === flywheelId)
      ) {
        return;
      }
      const selectButton = manualControlPanel.querySelector(`[data-flywheel="${flywheelId}"]`);
      selectPreviewFlywheel(flywheelId, selectButton);
      return;
    }

    const action = key === "arrowup"
      ? "increase"
      : key === "arrowdown"
        ? "decrease"
        : "reverse";
    const controlButton = manualControlPanel.querySelector(`[data-control-action="${action}"]`);
    handleManualControlAction(action, controlButton);
  }

  function transitionGameplay(nextState) {
    const allowedStates = GAMEPLAY_TRANSITIONS[gameplayState];
    if (!allowedStates || !allowedStates.includes(nextState)) {
      throw new Error(`Invalid gameplay state transition: ${gameplayState} -> ${nextState}.`);
    }

    const previousState = gameplayState;
    gameplayState = nextState;
    recordGameplayEvent("state-change", null, {
      from: previousState,
      to: nextState
    });
    if (audioManager) {
      if (nextState === "FAILED" || nextState === "COMPLETED" || nextState === "READY") {
        audioManager.stopActiveEffects();
      }
      if (nextState === "PLAYING" && previousState === "READY") {
        audioManager.playSfx("levelStart");
      } else if (nextState === "FAILED") {
        audioManager.playSfx("levelFailed");
      } else if (nextState === "COMPLETED") {
        audioManager.playSfx("levelComplete");
      }
      audioManager.setGameplayPaused(nextState === "PAUSED");
    }
    if (visualEffects) {
      visualEffects.setPaused(nextState === "PAUSED");
    }
    if (nextState === "READY") {
      presentedTerminalFeedback = "";
    }
  }

  function capturePreviewFlywheelStates() {
    const fields = [
      "currentSpeed",
      "direction",
      "rotationAngle",
      "angularSpeed",
      "minSpeed",
      "maxSpeed",
      "safeMin",
      "safeLimit",
      "cautionLimit",
      "redlineLimit",
      "status",
      "selected"
    ];
    previewFlywheelStates = FLYWHEELS.map((flywheel) => {
      const state = { id: flywheel.id };
      for (const field of fields) {
        state[field] = flywheel[field];
      }
      return state;
    });
  }

  function restorePreviewFlywheelStates() {
    if (!previewFlywheelStates) {
      return;
    }
    for (const state of previewFlywheelStates) {
      const flywheel = FLYWHEELS.find((item) => item.id === state.id);
      if (!flywheel) {
        throw new Error(`Preview state is missing ${state.id}.`);
      }
      Object.assign(flywheel, state);
    }
    previewFlywheelStates = null;
  }

  function resetStabilityCheck(reason) {
    const objectiveAlreadyVerified =
      gameplaySession.completedScoringObjectives.has("stability");
    const hasProgress = gameplaySession.stabilityCheckActive
      || gameplaySession.stabilityCheckMs > 0
      || (gameplaySession.stabilityCheckCompleted && !objectiveAlreadyVerified);
    if (!hasProgress) {
      return false;
    }
    gameplaySession.stabilityCheckActive = false;
    gameplaySession.stabilityCheckMs = 0;
    if (!objectiveAlreadyVerified) {
      gameplaySession.stabilityCheckCompleted = false;
    }
    if (reason) {
      manualControlFeedback.textContent = reason;
      recordGameplayEvent("stability-check-reset", getActiveFlywheels()[0], { reason });
    }
    renderMissionObjectiveProgress();
    return true;
  }

  function resetCurrentLevel(levelNumber) {
    if (levelNumber > 5 || !isLevelUnlocked(levelNumber)) {
      return false;
    }
    if (visualEffects) {
      visualEffects.clear();
    }
    environmentFeedbackState = null;
    delete environmentStage.dataset.environmentFeedback;
    if (gameplayState !== "READY") {
      transitionGameplay("READY");
    }
    gameplayMode = "gameplay";
    gameplayLevelNumber = levelNumber;
    gameplayFailureReason = "";
    gameplayFailureDetails = null;
    gameplayPausedByNavigation = false;
    gameplaySession = createGameplaySession();
    if (levelNumber === 4) {
      tidalVisualElapsed = 0;
    }
    completionAnimationKey = "";
    if (completionAnimationFrameId) {
      window.cancelAnimationFrame(completionAnimationFrameId);
      completionAnimationFrameId = 0;
    }
    resetLevelScore();
    const activeConfigurations = levelNumber === 1
      ? [{
        id: LEVEL_ONE_CONFIG.flywheelId,
        initialSpeed: LEVEL_ONE_CONFIG.initialSpeed,
        initialDirection: LEVEL_ONE_CONFIG.initialDirection,
        minSpeed: LEVEL_ONE_CONFIG.minSpeed,
        maxSpeed: LEVEL_ONE_CONFIG.maxSpeed,
        safeMin: LEVEL_ONE_CONFIG.safeMin,
        safeLimit: LEVEL_ONE_CONFIG.safeLimit,
        cautionLimit: LEVEL_ONE_CONFIG.cautionLimit,
        redlineLimit: LEVEL_ONE_CONFIG.redlineLimit
      }]
      : levelNumber === 2
        ? LEVEL_TWO_CONFIG.flywheels
        : levelNumber === 3
          ? LEVEL_THREE_CONFIG.flywheels
          : levelNumber === 4
            ? LEVEL_FOUR_CONFIG.flywheels
            : LEVEL_FIVE_CONFIG.flywheels;
    for (const flywheel of FLYWHEELS) {
      flywheel.selected = false;
    }
    for (const [index, configuration] of activeConfigurations.entries()) {
      const flywheel = FLYWHEELS.find((item) => item.id === configuration.id);
      if (!flywheel) {
        throw new Error(`Level ${levelNumber} is missing Flywheel ${configuration.id}.`);
      }
      Object.assign(flywheel, {
        currentSpeed: configuration.initialSpeed,
        direction: configuration.initialDirection,
        minSpeed: configuration.minSpeed,
        maxSpeed: configuration.maxSpeed,
        safeMin: configuration.safeMin,
        safeLimit: configuration.safeLimit,
        cautionLimit: configuration.cautionLimit,
        redlineLimit: configuration.redlineLimit,
        rotationAngle: 0,
        selected: index === 0
      });
      synchronizeFlywheelAngularSpeed(flywheel);
      getFlywheelStatus(flywheel);
    }
    renderHudFlywheelCards();
    renderEnvironmentFlywheelCards();
    recordGameplayEvent("level-reset");

    renderSelectedFlywheel();
    renderGameplayInterface();
    return true;
  }

  function launchCurrentLevel(sourceButton) {
    if (
      currentScreenId !== "levelBriefingScreen"
      || document.getElementById("launchLevelButton").hidden
      || gameplayLevelNumber > 5
      || !isLevelUnlocked(gameplayLevelNumber)
    ) {
      return;
    }
    if (!previewFlywheelStates) {
      capturePreviewFlywheelStates();
    }
    if (!resetCurrentLevel(gameplayLevelNumber)) {
      restorePreviewFlywheelStates();
      return;
    }
    navigateTo(ENVIRONMENT_SCREEN_ID, sourceButton);
    manualControlPanel.querySelector('[data-control-action="increase"]')
      .focus({ preventScroll: true });
  }

  function failGameplay(reason, details) {
    if (gameplayState !== "PLAYING") {
      return;
    }
    gameplayFailureReason = reason;
    gameplayFailureDetails = details || null;
    transitionGameplay("FAILED");
    manualControlFeedback.textContent = reason;
    renderSelectedFlywheel();
  }

  function updateGameplay(deltaTime) {
    if (gameplayMode !== "gameplay" || gameplayState !== "PLAYING" || deltaTime <= 0) {
      return;
    }

    const elapsedMs = deltaTime * 1000;
    gameplaySession.elapsedMs += elapsedMs;
    gameplaySession.uiRefreshMs += elapsedMs;
    const network = calculateNetworkState();
    trackObjectiveProgress(network);
    trackTidalProgress(network, elapsedMs);
    if (network.safeCount === getActiveFlywheels().length) {
      const previousSafeSeconds = Math.floor(gameplaySession.safeOperationMs / 1000);
      gameplaySession.safeOperationMs += elapsedMs;
      const currentSafeSeconds = Math.floor(gameplaySession.safeOperationMs / 1000);
      if (currentSafeSeconds > previousSafeSeconds) {
        recordGameplayEvent("safe-operation-time", null, {
          durationMs: currentSafeSeconds * 1000
        });
      }
    }

    const activeFlywheel = getActiveFlywheels()[0];
    if (canMaintainStabilityCheck()) {
      if (gameplaySession.stabilityCheckActive) {
        gameplaySession.stabilityCheckMs += elapsedMs;
        const stabilityDurationMs = getCurrentLevelConfig().stabilityDurationMs;
        if (gameplaySession.stabilityCheckMs >= stabilityDurationMs) {
          gameplaySession.stabilityCheckMs = stabilityDurationMs;
          gameplaySession.stabilityCheckActive = false;
          gameplaySession.stabilityCheckCompleted = true;
          recordGameplayEvent("stability-check-passed", activeFlywheel, {
            durationMs: stabilityDurationMs
          });
        }
      }
    } else if (
      gameplaySession.stabilityCheckActive
      || (gameplaySession.stabilityCheckCompleted
        && !gameplaySession.completedScoringObjectives.has("stability"))
    ) {
      resetStabilityCheck(
        "Required safe-operation conditions were lost. The stability check has reset."
      );
    }

    for (const flywheel of getActiveFlywheels()) {
      const elapsed = flywheel.currentSpeed >= flywheel.redlineLimit
        ? gameplaySession.redlineTimes.get(flywheel.id) + elapsedMs
        : 0;
      gameplaySession.redlineTimes.set(flywheel.id, elapsed);
      if (elapsed >= REDLINE_FAILURE_DURATION_MS) {
        failGameplay(
          `${flywheel.name} remained at or above its ${formatRpm(flywheel.redlineLimit)} ${getSpeedUnitLabel()} redline for 4 seconds. The run has failed; speed was not corrected automatically.`,
          { condition: "REDLINE", flywheelId: flywheel.id }
        );
        return;
      }
    }

    if (getActiveFlywheels().length > 1) {
      gameplaySession.networkCriticalMs = network.stability <= 15
        ? gameplaySession.networkCriticalMs + elapsedMs
        : 0;
      if (gameplaySession.networkCriticalMs >= NETWORK_FAILURE_DURATION_MS) {
        failGameplay(
          "Network stability remained at or below 15% for 6 seconds. The run has failed; no flywheel was adjusted automatically.",
          { condition: "NETWORK_CRITICAL" }
        );
        return;
      }
    }

    if (gameplaySession.uiRefreshMs >= 100) {
      gameplaySession.uiRefreshMs %= 100;
      const selectedFlywheel = FLYWHEELS.find((flywheel) => flywheel.selected);
      if (selectedFlywheel) {
        renderManualControlState(selectedFlywheel, getFlywheelStatus(selectedFlywheel));
      }
      renderGameplayTelemetry();
    }
  }

  function handleGameplayAction(action, sourceButton) {
    if (action === "launch-level") {
      launchCurrentLevel(sourceButton);
      return;
    }

    if (action === "start") {
      if (gameplayMode !== "gameplay" || gameplayState !== "READY") {
        return;
      }
      if (currentScreenId !== ENVIRONMENT_SCREEN_ID) {
        navigateTo(ENVIRONMENT_SCREEN_ID, sourceButton);
      }
      transitionGameplay("PLAYING");
      completeScoringObjective("start", getCurrentLevelObjectives()[0].label, true);
      renderSelectedFlywheel();
      manualControlPanel.querySelector(`[data-flywheel="${getActiveFlywheels()[0].id}"]`)
        .focus({ preventScroll: true });
      return;
    }

    if (action === "retry") {
      if (gameplayState !== "FAILED" && gameplayState !== "COMPLETED") {
        return;
      }
      resetCurrentLevel(gameplayLevelNumber);
      if (currentScreenId !== ENVIRONMENT_SCREEN_ID) {
        navigateTo(ENVIRONMENT_SCREEN_ID, sourceButton);
      }
      manualControlFeedback.textContent =
        `${getCurrentLevelName()} reset. Press START LEVEL to begin the fresh attempt.`;
      return;
    }

    if (action === "verify-objective") {
      if (gameplayMode !== "gameplay" || gameplayState !== "PLAYING") {
        return;
      }
      const objective = getNextReadyMissionObjective();
      if (!objective) {
        renderMissionObjectiveProgress();
        return;
      }
      const objectiveCompleted = completeScoringObjective(
        objective.id,
        objective.label,
        getCurrentLevelObjectiveCondition(objective.id)
      );
      if (!objectiveCompleted) {
        return;
      }
      manualControlFeedback.textContent = `${objective.label} verified manually.`;
      renderSelectedFlywheel();
      return;
    }

    if (action === "start-stability-check") {
      const flywheel = getActiveFlywheels()[0];
      if (
        gameplayMode !== "gameplay"
        || gameplayState !== "PLAYING"
        || !gameplaySession.completedScoringObjectives.has(
          getStabilityPrerequisiteObjectiveId()
        )
        || !canMaintainStabilityCheck()
        || gameplaySession.stabilityCheckActive
        || gameplaySession.stabilityCheckCompleted
      ) {
        return;
      }
      gameplaySession.stabilityCheckActive = true;
      gameplaySession.stabilityCheckMs = 0;
      recordGameplayEvent("stability-check-started", flywheel, {
        durationMs: getCurrentLevelConfig().stabilityDurationMs
      });
      manualControlFeedback.textContent =
        [2, 3, 4, 5].includes(gameplayLevelNumber)
          ? gameplayLevelNumber === 5
            ? "Synchronization check started. Keep all three flywheels safe and their network stable."
            : "Network stability check started. Keep both flywheels safe and the network stable."
          : "Stability check started. Keep Flywheel A between 20 and 70 units.";
      renderMissionObjectiveProgress();
      return;
    }

    if (action === "complete-level") {
      if (!canCompleteCurrentLevel()) {
        renderMissionObjectiveProgress();
        return;
      }
      const levelName = getCurrentLevelName();
      awardPoints(
        "levelCompletion",
        `level-completion:${gameplayLevelNumber}`,
        null,
        `${levelName} completed after all requirements were verified by the operator.`
      );
      gameplaySession.performanceRating = getPerformanceRating(
        gameplaySession.score,
        gameplaySession.targetScore
      );
      transitionGameplay("COMPLETED");
      recordGameplayEvent("level-completed", null, {
        score: gameplaySession.score,
        targetScore: gameplaySession.targetScore,
        rating: gameplaySession.performanceRating.rating
      });
      if (gameplayLevelNumber === 4) {
        gameplaySession.levelFourCompletionVerified = true;
      }
      if (gameplayLevelNumber === 5) {
        gameplaySession.levelFiveCompletionVerified = true;
        gameplaySession.levelFiveSummary = createLevelFiveSessionSummary();
      } else {
        gameplaySession.completionSummary = createCurrentLevelCompletionRecord();
        saveCompletedScoreSummary(gameplaySession.completionSummary);
      }
      const nextLevel = LEVELS.find(
        (level) => level.number === gameplayLevelNumber + 1
      );
      manualControlFeedback.textContent =
        `${levelName} complete. ${formatRpm(gameplaySession.score)} points earned. ${
          nextLevel && isLevelUnlocked(nextLevel.number)
            ? `Level ${nextLevel.number} unlocked; it has not been started.`
            : "No additional level was unlocked or started."
        }`;
      if (scoreHistoryNotice) {
        manualControlFeedback.textContent += ` ${scoreHistoryNotice}`;
      }
      renderSelectedFlywheel();
      return;
    }

    if (action === "show-level-five-results") {
      if (
        gameplayMode !== "gameplay"
        || gameplayLevelNumber !== 5
        || gameplayState !== "COMPLETED"
        || !gameplaySession.levelFiveCompletionVerified
        || !isValidLevelFiveSessionSummary(gameplaySession.levelFiveSummary)
      ) {
        return;
      }
      gameplaySession.levelFiveResultsVisible = true;
      renderSelectedFlywheel();
      document.getElementById("levelFiveResultsSummary").focus({ preventScroll: true });
      return;
    }

    if (action === "continue-level-five") {
      if (
        gameplayMode !== "gameplay"
        || gameplayLevelNumber !== 5
        || gameplayState !== "COMPLETED"
        || !gameplaySession.levelFiveCompletionVerified
        || !gameplaySession.levelFiveResultsVisible
        || !isValidLevelFiveSessionSummary(gameplaySession.levelFiveSummary)
      ) {
        return;
      }
      navigateTo("levelSelectionScreen", sourceButton);
      return;
    }

    if (action === "continue") {
      const completionRecordIsValid = isValidCurrentLevelCompletionRecord(
        gameplaySession.completionSummary
      );
      const progressionIsValid = gameplayLevelNumber === 1
        ? isLevelUnlocked(2)
        : gameplayLevelNumber === 2
          ? isLevelUnlocked(3)
          : gameplayLevelNumber === 3
            ? isLevelUnlocked(4)
            : gameplayLevelNumber === 4 && isLevelUnlocked(5);
      if (
        gameplayMode !== "gameplay"
        || gameplayState !== "COMPLETED"
        || !completionRecordIsValid
        || !progressionIsValid
      ) {
        return;
      }
      navigateTo("levelSelectionScreen", sourceButton);
      return;
    }

    if (action === "show-results") {
      if (
        gameplayMode === "gameplay"
        && gameplayLevelNumber === 4
        && gameplayState === "COMPLETED"
        && gameplaySession.levelFourCompletionVerified
        && isValidLevelFourCompletionRecord(gameplaySession.completionSummary)
      ) {
        gameplaySession.levelFourResultsVisible = true;
        renderSelectedFlywheel();
        document.getElementById("completedScoreSummary").focus({ preventScroll: true });
        return;
      }
      if (
        gameplayMode !== "gameplay"
        || gameplayLevelNumber !== 3
        || gameplayState !== "COMPLETED"
        || !isValidCurrentLevelCompletionRecord(gameplaySession.completionSummary)
      ) {
        return;
      }
      gameplaySession.levelThreeResultsVisible = true;
      renderSelectedFlywheel();
      document.getElementById("completedScoreSummary").focus({ preventScroll: true });
      return;
    }

    if (action === "return-level-selection") {
      if (
        gameplayMode === "gameplay"
        && gameplayLevelNumber === 4
        && gameplayState === "COMPLETED"
        && gameplaySession.levelFourCompletionVerified
        && isValidLevelFourCompletionRecord(gameplaySession.completionSummary)
      ) {
        navigateTo("levelSelectionScreen", sourceButton);
        return;
      }
      if (
        gameplayMode !== "gameplay"
        || gameplayState !== "COMPLETED"
        || !isValidCurrentLevelCompletionRecord(gameplaySession.completionSummary)
      ) {
        return;
      }
      navigateTo("levelSelectionScreen", sourceButton);
      return;
    }

    throw new Error(`Unknown gameplay action: ${action}`);
  }

  function renderHudPreview() {
    const currentLevel = LEVELS.find((level) => level.number === 1);
    if (!currentLevel) {
      throw new Error("Eclipse Tachometer is missing the HUD preview level.");
    }

    document.getElementById("hudLevelNumber").textContent =
      `LEVEL ${String(currentLevel.number).padStart(2, "0")} / ${String(LEVELS.length).padStart(2, "0")}`;
    document.getElementById("hudLevelName").textContent = currentLevel.name.toUpperCase();
    document.getElementById("environmentLevelNumber").textContent =
      `LEVEL ${String(currentLevel.number).padStart(2, "0")} / ${String(LEVELS.length).padStart(2, "0")}`;
    document.getElementById("environmentLevelName").textContent = currentLevel.name.toUpperCase();
    renderHudFlywheelCards();
    renderEnvironmentFlywheelCards();
    renderTachometerTicks();
    renderRedlineWatch();
    updateScoreDisplay();
    renderSelectedFlywheel();
  }

  function renderLevelBriefing(levelNumber) {
    const level = LEVELS.find((item) => item.number === levelNumber);
    if (!level) {
      throw new Error(`Unknown Eclipse Tachometer level: ${levelNumber}`);
    }

    const levelIsLocked = !isLevelUnlocked(level.number);
    if (levelIsLocked && ![3, 4, 5].includes(level.number)) {
      document.getElementById("levelSelectionStatus").textContent =
        "That level is locked. Complete the preceding level manually to unlock it.";
      return false;
    }
    if (level.number > 5) {
      document.getElementById("levelSelectionStatus").textContent =
        `${level.name} remains locked until Orbital Synchronization is completed.`;
      return false;
    }

    if (gameplayMode === "gameplay" && gameplayState !== "READY") {
      transitionGameplay("READY");
    }
    gameplayMode = "preview";
    briefingLevelNumber = level.number;
    gameplayLevelNumber = level.number;
    gameplayFailureReason = "";
    gameplayFailureDetails = null;
    gameplaySession = createGameplaySession();
    document.getElementById("levelBriefingKicker").innerHTML =
      `LEVEL ${String(level.number).padStart(2, "0")} <span>/</span> ${getLevelProgressLabel(level.number)}`;
    document.getElementById("levelBriefingTitle").textContent = level.name;
    document.getElementById("levelBriefingDifficulty").textContent =
      `Difficulty: ${level.difficulty.toUpperCase()} · Target score: ${formatRpm(level.targetScore)} points`;
    document.getElementById("levelBriefingCalloutNumber").textContent =
      String(level.number).padStart(2, "0");
    document.querySelector("#launchLevelButton .instruction-action-label").textContent =
      getLevelProgressLabel(level.number) === "COMPLETED"
        ? "REPLAY LEVEL"
        : "START LEVEL";
    document.getElementById("levelBriefingCalloutTitle").textContent =
      level.number === 5
        ? "Orbital Synchronization mission briefing"
        : level.number === 4
          ? "Tidal Reversal mission briefing"
          : `${level.name} mission briefing`;
    document.getElementById("levelBriefingIntro").textContent =
      level.number === 5
        ? "Three orbital flywheels must be manually tuned into a shared synchronization envelope. Monitor every tachometer, keep the network stable, and verify the orbital alignment without automated assistance."
        : level.number === 4
        ? "The observatory's tidal energy network is entering an unstable cycle. Ocean currents are reversing between ebb and flood, changing the pressure around the coupled flywheel system. Monitor the current direction, adjust both tachometers manually, and keep the network below its redline limits."
        : level.number === 3
          ? "The solar eclipse is advancing across the observatory dome. Moving penumbral shadows are changing the environmental conditions around the flywheel network. Carefully adjust both tachometers and maintain a stable operating range."
          : level.number === 2
            ? "Welcome to Dual Orbit Challenge. The observatory now requires two flywheels to operate together. Manage their speeds independently, monitor both tachometers, and maintain a safe and stable network."
            : "Welcome to Solar Calibration. Your first mission is to operate the observatory's primary flywheel. Learn to control its speed, monitor the tachometer, and maintain a stable operating condition.";
    document.getElementById("levelBriefingDetails").textContent =
      level.number === 5
        ? `LEVEL 05 / 06 · DIFFICULTY: HARD · TARGET: ${formatRpm(level.targetScore)} POINTS · ACTIVE FLYWHEELS: A + B + C · ENVIRONMENT: ORBITAL SYNCHRONIZATION DECK. Initial speeds: A 40 clockwise, B 50 counterclockwise, C 35 clockwise. Targets: A 50 clockwise, B 55 counterclockwise, C 45 clockwise. Safe: 20–70 · Caution: 70–85 · Redline: 100.`
        : level.number === 4
        ? `LEVEL 04 / 06 · DIFFICULTY: HARD · TARGET: ${formatRpm(level.targetScore)} POINTS · ACTIVE FLYWHEELS: A + B · ENVIRONMENT: OBSERVATORY DOME WITH TIDAL ENERGY CURRENTS. A starts at 45 units clockwise; B starts at 55 units counterclockwise. Safe range: 20–70 · Caution: 70–85 · Redline: 100.`
        : level.number === 3
          ? `Difficulty: MEDIUM · Target: ${formatRpm(level.targetScore)} points · Environment: Observatory Dome During a Solar Eclipse. Flywheel A starts at 40 units clockwise and Flywheel B at 50 units counterclockwise. Keep both in the 20–70 safe range; pressure changes the stability reading, never the wheel speeds.`
          : level.number === 2
            ? `Flywheel A starts at 35 units clockwise; Flywheel B starts at 45 units counterclockwise. Keep both in the safe range of 20–70 units and reach ${formatRpm(level.targetScore)} points. Each control action affects only the selected wheel.`
            : `Flywheel A starts at 30 units. Keep it within the safe range of 20–70 units, complete each objective manually, and earn ${formatRpm(level.targetScore)} points. A speed at or above 100 units for 4 seconds fails the mission.`;
    document.getElementById("levelBriefingStartNote").textContent =
      getLevelProgressLabel(level.number) === "COMPLETED"
        ? "Begin a fresh attempt; the saved best result will be preserved"
        : level.number === 5
        ? "All three flywheels remain idle until you press START LEVEL"
        : level.number > 1
        ? "Flywheels A and B activate only after you confirm"
        : "Flywheel A starts only after you confirm";
    const levelFiveMessage = level.number === 5 && levelIsLocked;
    const briefingMessage = document.getElementById("levelBriefingLockedMessage");
    briefingMessage.hidden = !levelIsLocked && !levelFiveMessage;
    document.getElementById("levelBriefingLockedTitle").textContent =
      "LEVEL LOCKED";
    document.getElementById("levelBriefingLockedCopy").textContent =
      level.number === 5
        ? "Complete Tidal Reversal successfully to unlock Orbital Synchronization. Saved Level 4 progression is validated before Level 5 can start."
        : level.number === 4
          ? "Complete Penumbra Shift successfully to unlock Tidal Reversal. Saved Level 3 progression is validated before Level 4 can start."
          : "Complete Dual Orbit Challenge successfully to unlock Penumbra Shift. Your saved progression is checked before Level 3 can start.";
    document.getElementById("launchLevelButton").hidden = levelIsLocked;
    updateScoreDisplay();
    return true;
  }

  function navigateTo(screenId, sourceButton) {
    if (screenId === currentScreenId) {
      return;
    }
    if (!document.getElementById(screenId)) {
      throw new Error(`Unknown Eclipse Tachometer screen: ${screenId}`);
    }
    if (currentScreenId === VIDEO_SCREEN_ID) {
      stopDemoPlayback();
    }
    const activeGameplayScreen = currentScreenId === ENVIRONMENT_SCREEN_ID
      || currentScreenId === "hudPreviewScreen";
    const destinationIsGameplayScreen = screenId === ENVIRONMENT_SCREEN_ID
      || screenId === "hudPreviewScreen";
    if (
      gameplayMode === "gameplay"
      && gameplayState === "PLAYING"
      && activeGameplayScreen
      && !destinationIsGameplayScreen
    ) {
      gameplayPausedByNavigation = true;
      pauseReturnFocus = sourceButton;
      transitionGameplay("PAUSED");
      renderSelectedFlywheel();
    }

    screenHistory.push({
      screenId: currentScreenId,
      focusId: sourceButton ? sourceButton.id : ""
    });

    if (screenId === "levelSelectionScreen") {
      renderLevelSelection();
    }
    if (screenId === HOME_SCREEN_ID) {
      renderHomePage(true);
    } else {
      showScreen(screenId, true);
    }
    if (screenId === VIDEO_SCREEN_ID) {
      prepareDemoVideo();
    }
  }

  function goHome() {
    if (currentScreenId === VIDEO_SCREEN_ID) {
      stopDemoPlayback();
    }
    closePauseDialog(false, false);
    clearScoreAwardToast();
    if (visualEffects) {
      visualEffects.clear();
    }
    if (gameplayMode === "gameplay") {
      if (gameplayState !== "READY") {
        transitionGameplay("READY");
      }
      restorePreviewFlywheelStates();
      gameplayMode = "preview";
      gameplayFailureReason = "";
      gameplayFailureDetails = null;
      gameplayPausedByNavigation = false;
      gameplaySession = createGameplaySession();
      renderHudFlywheelCards();
      renderEnvironmentFlywheelCards();
      updateScoreDisplay();
      renderSelectedFlywheel();
    }
    screenHistory.length = 0;
    renderHomePage(true);
  }

  function closePauseDialog(restoreFocus, resumeGameplay = true) {
    if (pauseOverlay.hidden) {
      return;
    }

    pauseOverlay.hidden = true;
    if (
      resumeGameplay
      && gameplayMode === "gameplay"
      && gameplayState === "PAUSED"
    ) {
      transitionGameplay("PLAYING");
    }
    const focusTarget = pauseReturnFocus;
    pauseReturnFocus = null;
    for (const button of appShell.querySelectorAll('[data-hud-action="pause"]')) {
      button.setAttribute("aria-expanded", "false");
    }
    renderSelectedFlywheel();
    if (restoreFocus && focusTarget && focusTarget.isConnected) {
      focusTarget.focus({ preventScroll: true });
    }
  }

  function openPauseDialog(sourceButton) {
    if (!pauseOverlay.hidden) {
      return;
    }
    if (gameplayMode === "gameplay" && gameplayState !== "PLAYING") {
      return;
    }

    pauseReturnFocus = sourceButton;
    if (gameplayMode === "gameplay") {
      transitionGameplay("PAUSED");
    }
    pauseOverlay.hidden = false;
    sourceButton.setAttribute("aria-expanded", "true");
    pauseActionStatus.textContent =
      "Controls paused. Current flywheel speeds and directions are preserved.";
    renderSelectedFlywheel();
    resumePreviewButton.focus({ preventScroll: true });
  }

  function handleHudAction(action, sourceButton) {
    if (action === "pause") {
      openPauseDialog(sourceButton);
      return;
    }
    if (action === "resume") {
      closePauseDialog(true);
      return;
    }
    if (action === "restart-level") {
      if (gameplayMode === "gameplay") {
        closePauseDialog(false, false);
        resetCurrentLevel(gameplayLevelNumber);
        manualControlFeedback.textContent =
          `${getCurrentLevelName()} reset. Choose START LEVEL when you are ready.`;
        return;
      }
      pauseActionStatus.textContent =
        "Restart is a UI-only action. Current flywheel states remain unchanged.";
      return;
    }
    throw new Error(`Unknown HUD action: ${action}`);
  }

  function goBack() {
    if (currentScreenId === VIDEO_SCREEN_ID) {
      stopDemoPlayback();
    }
    const previous = screenHistory.pop();
    if (!previous) {
      renderHomePage(true);
      return;
    }

    if (previous.screenId === HOME_SCREEN_ID) {
      renderHomePage(false);
    } else {
      showScreen(previous.screenId, false);
    }

    const returnFocus = previous.focusId && document.getElementById(previous.focusId);
    const heading = document.querySelector(`#${previous.screenId} .game-title, #${previous.screenId} .screen-title`);
    if (returnFocus && !returnFocus.disabled) {
      returnFocus.focus({ preventScroll: true });
    } else if (heading) {
      heading.focus({ preventScroll: true });
    }
    if (!pauseOverlay.hidden) {
      resumePreviewButton.focus({ preventScroll: true });
    }
  }

  function selectLevel(levelNumber, sourceButton) {
    const level = LEVELS.find((item) => item.number === levelNumber);
    if (!level) {
      throw new Error(`Unknown Eclipse Tachometer level: ${levelNumber}`);
    }
    if (!isLevelUnlocked(level.number) && ![3, 4, 5].includes(level.number)) {
      document.getElementById("levelSelectionStatus").textContent =
        "That level is locked. Complete the preceding level manually to unlock it.";
      return;
    }
    if (level.number > 5) {
      document.getElementById("levelSelectionStatus").textContent =
        `${level.name} remains locked. Complete Orbital Synchronization when it becomes available.`;
      return;
    }
    if (renderLevelBriefing(levelNumber)) {
      navigateTo("levelBriefingScreen", sourceButton);
    }
  }

  function handleAppClick(event) {
    if (!(event.target instanceof Element)) {
      return;
    }

    const button = event.target.closest("button");
    if (!button || button.disabled) {
      return;
    }

    if (audioManager) {
      audioManager.activateFromGesture();
    }
    if (button.hasAttribute("data-audio-test")) {
      if (!settings.effectsEnabled || settings.effectsVolume === 0) {
        setSettingsStatus("Enable sound effects and raise their volume to test audio.", false);
      } else {
        const played = audioManager.playSfx("scoreEarned", true);
        setSettingsStatus(
          played
            ? "Test sound played. Optional audio files are listed above."
            : "The browser could not play the test sound. Check audio support and permissions.",
          !played
        );
      }
      return;
    }
    if (audioManager) {
      audioManager.playSfx("uiClick", true);
    }

    if (button.hasAttribute("data-reset-settings")) {
      settings = { ...DEFAULT_SETTINGS };
      syncSettingsInterface();
      const saved = saveSettings();
      setSettingsStatus(
        saved
          ? "Default settings restored. Saved level progress is unchanged."
          : "Default settings are active for this visit but could not be saved. Saved level progress is unchanged.",
        !saved
      );
      return;
    }

    if (button.hasAttribute("data-back")) {
      goBack();
      return;
    }

    if (button.hasAttribute("data-home")) {
      goHome();
      return;
    }

    if (button.dataset.hudAction) {
      handleHudAction(button.dataset.hudAction, button);
      return;
    }

    if (button.dataset.gameAction) {
      handleGameplayAction(button.dataset.gameAction, button);
      return;
    }

    if (button.dataset.controlAction) {
      handleManualControlAction(button.dataset.controlAction, button);
      return;
    }

    if (button.dataset.videoAction) {
      handleVideoAction(button.dataset.videoAction);
      return;
    }

    if (button.dataset.flywheel) {
      selectPreviewFlywheel(button.dataset.flywheel, button);
      return;
    }

    if (button.dataset.chapter !== undefined) {
      selectTutorialChapter(Number(button.dataset.chapter));
      return;
    }

    if (button.dataset.screen) {
      navigateTo(button.dataset.screen, button);
      return;
    }

    if (button.dataset.level) {
      selectLevel(Number(button.dataset.level), button);
    }
  }

  function setVideoStatus(message, visible) {
    videoStatus.textContent = message;
    videoStatus.hidden = !visible;
  }

  function showDemoFallback(message) {
    videoLoadState = "unavailable";
    videoFrame.dataset.videoState = "placeholder";
    video.pause();
    videoControls.hidden = true;
    videoPlaceholder.querySelector(".video-placeholder-title").textContent = "DEMO VIDEO COMING SOON";
    videoPlaceholder.querySelector(".video-placeholder-copy").textContent = "Your mission briefing is ready.";
    setVideoStatus(message || "", Boolean(message));
  }

  function prepareDemoVideo() {
    if (videoLoadState !== "unchecked") {
      return;
    }

    if (!VIDEO_AVAILABLE) {
      showDemoFallback();
      return;
    }

    videoLoadState = "loading";
    videoFrame.dataset.videoState = "loading";
    if (VIDEO_POSTER_AVAILABLE) {
      video.poster = VIDEO_POSTER;
    }
    video.src = VIDEO_SOURCE;
    video.load();
    setVideoStatus("Tutorial ready to load. Press Play when you are ready.", true);
  }

  function updateVideoControls() {
    const ready = videoLoadState === "ready";
    const playButton = document.getElementById("videoPlayButton");
    const muteButton = document.getElementById("videoMuteButton");
    const fullscreenButton = document.getElementById("videoFullscreenButton");
    const seek = document.getElementById("videoSeek");
    const volume = document.getElementById("videoVolume");
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const currentTime = Number.isFinite(video.currentTime) ? video.currentTime : 0;

    videoControls.hidden = !ready;
    playButton.disabled = !ready;
    muteButton.disabled = !ready;
    fullscreenButton.disabled = !ready;
    seek.disabled = !ready || duration <= 0;
    volume.disabled = !ready;
    seek.value = duration > 0 ? String(Math.round((currentTime / duration) * 1000)) : "0";
    volume.value = String(Math.round(video.volume * 100));
    document.getElementById("videoCurrentTime").textContent = formatVideoTime(currentTime);
    document.getElementById("videoDuration").textContent = formatVideoTime(duration);
    playButton.dataset.playing = String(!video.paused);
    playButton.setAttribute("aria-label", video.paused ? "Play video" : "Pause video");
    muteButton.setAttribute("aria-pressed", String(video.muted));
    muteButton.setAttribute("aria-label", video.muted ? "Unmute video" : "Mute video");
    fullscreenButton.setAttribute(
      "aria-label",
      document.fullscreenElement === videoFrame ? "Exit fullscreen" : "Enter fullscreen"
    );
  }

  function formatVideoTime(time) {
    const safeTime = Number.isFinite(time) ? Math.max(0, Math.floor(time)) : 0;
    const minutes = Math.floor(safeTime / 60);
    const seconds = String(safeTime % 60).padStart(2, "0");
    return `${minutes}:${seconds}`;
  }

  function updateVideoProgress() {
    if (videoLoadState === "ready") {
      updateVideoControls();
    }
  }

  function stopDemoPlayback() {
    video.pause();
    if (Number.isFinite(video.duration) && video.duration > 0 && video.currentTime > 0) {
      video.currentTime = 0;
    }
    updateVideoControls();

    if (document.fullscreenElement === videoFrame && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {
        setVideoStatus("Fullscreen could not be closed automatically.", true);
      });
    }
  }

  function handleVideoAction(action) {
    if (videoLoadState !== "ready") {
      return;
    }

    if (action === "toggle") {
      if (video.paused) {
        const playRequest = video.play();
        if (playRequest && typeof playRequest.catch === "function") {
          playRequest.catch(() => {
            setVideoStatus("The tutorial could not be played. Try again or use the written guide.", true);
          });
        }
      } else {
        video.pause();
      }
      return;
    }

    if (action === "mute") {
      video.muted = !video.muted;
      updateVideoControls();
      return;
    }

    if (action === "fullscreen") {
      if (document.fullscreenElement === videoFrame && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {
          setVideoStatus("Fullscreen could not be closed.", true);
        });
      } else if (videoFrame.requestFullscreen) {
        videoFrame.requestFullscreen().catch(() => {
          setVideoStatus("Fullscreen is unavailable in this browser.", true);
        });
      } else {
        setVideoStatus("Fullscreen is unavailable in this browser.", true);
      }
      return;
    }

    throw new Error(`Unknown tutorial video action: ${action}`);
  }

  function handleVideoInput(event) {
    const control = event.target;
    if (!(control instanceof HTMLInputElement) || videoLoadState !== "ready") {
      return;
    }

    if (control.id === "videoSeek" && Number.isFinite(video.duration) && video.duration > 0) {
      video.currentTime = (Number(control.value) / 1000) * video.duration;
    } else if (control.id === "videoVolume") {
      video.volume = Number(control.value) / 100;
      video.muted = video.volume === 0;
      updateVideoControls();
    }
  }

  function selectTutorialChapter(index) {
    if (!Number.isInteger(index) || index < 0 || index >= TUTORIAL_CHAPTERS.length) {
      throw new Error(`Unknown tutorial chapter: ${index}`);
    }

    const chapter = TUTORIAL_CHAPTERS[index];
    for (const button of document.querySelectorAll(".chapter-button")) {
      button.setAttribute("aria-pressed", String(Number(button.dataset.chapter) === index));
    }
    chapterDetailLabel.textContent = `CHAPTER ${index + 1} — ${chapter.title}`;
    chapterDetailCopy.textContent = chapter.description;
  }

  function handleVideoLoaded() {
    videoLoadState = "ready";
    videoFrame.dataset.videoState = "ready";
    setVideoStatus("", false);
    updateVideoControls();
  }

  function handleVideoError() {
    if (videoLoadState === "loading" || videoLoadState === "ready") {
      showDemoFallback("The demo video is unavailable or could not be played. Use the written guide below.");
    }
  }

  function handleSettingEvent(event) {
    const control = event.target;
    if (!(control instanceof HTMLInputElement) || !control.dataset.setting) {
      return;
    }
    if ((control.type === "range") !== (event.type === "input")) {
      return;
    }
    if (audioManager) {
      audioManager.activateFromGesture();
    }
    updateSettingFromControl(control);
  }

  function handleGlobalKeydown(event) {
    if (event.key === "Escape") {
      if (!pauseOverlay.hidden) {
        closePauseDialog(true);
        return;
      }

      if (
        gameplayMode === "gameplay"
        && currentScreenId === ENVIRONMENT_SCREEN_ID
        && gameplayState === "PLAYING"
      ) {
        openPauseDialog(document.getElementById("pauseEnvironmentButton"));
        return;
      }
      if (
        gameplayMode === "gameplay"
        && (gameplayState === "FAILED" || gameplayState === "COMPLETED")
      ) {
        return;
      }
      if (currentScreenId !== HOME_SCREEN_ID) {
        goBack();
      }
      return;
    }

    handleManualControlKeydown(event);
  }

  function handlePointerMove(event) {
    const bounds = canvas.getBoundingClientRect();
    pointerTargetX = Math.max(-1, Math.min(1, ((event.clientX - bounds.left) / bounds.width - 0.5) * 2));
    pointerTargetY = Math.max(-1, Math.min(1, ((event.clientY - bounds.top) / bounds.height - 0.5) * 2));
  }

  function resetPointerParallax() {
    pointerTargetX = 0;
    pointerTargetY = 0;
  }

  settings = readSavedSettings();
  audioManager = new window.EclipseAudioManager(
    settings,
    document.getElementById("audioAssetStatus")
  );
  visualEffects = new window.EclipseVisualEffects(isMotionReduced());
  video.volume = 0.8;
  syncSettingsInterface();
  renderLevelSelection();
  renderInstructionLevels();
  renderHudPreview();
  selectTutorialChapter(0);
  updateVideoControls();
  renderHomePage(false);
  createBackgroundObjects();
  resizeCanvas();

  appShell.addEventListener("click", handleAppClick);
  appShell.addEventListener("input", handleSettingEvent);
  appShell.addEventListener("input", handleVideoInput);
  appShell.addEventListener("change", handleSettingEvent);
  appShell.addEventListener("pointermove", handlePointerMove, { passive: true });
  appShell.addEventListener("pointerleave", resetPointerParallax);
  appShell.addEventListener("scroll", updateObservatoryLayout, { passive: true });
  window.addEventListener("keydown", handleGlobalKeydown);

  video.addEventListener("loadedmetadata", handleVideoLoaded);
  video.addEventListener("loadeddata", handleVideoLoaded);
  video.addEventListener("timeupdate", updateVideoProgress);
  video.addEventListener("durationchange", updateVideoProgress);
  video.addEventListener("play", () => {
    updateVideoControls();
    setVideoStatus("", false);
  });
  video.addEventListener("pause", updateVideoControls);
  video.addEventListener("volumechange", updateVideoControls);
  video.addEventListener("error", handleVideoError);
  document.addEventListener("fullscreenchange", updateVideoControls);

  if ("ResizeObserver" in window) {
    const resizeObserver = new ResizeObserver(resizeCanvas);
    resizeObserver.observe(canvas);
    resizeObserver.observe(environmentStage);
  } else {
    window.addEventListener("resize", resizeCanvas);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      audioManager.setPageVisible(false);
      if (animationFrameId !== 0) {
        window.cancelAnimationFrame(animationFrameId);
      }
      animationFrameId = 0;
      previousTime = 0;
      return;
    }
    audioManager.setPageVisible(true);
    previousTime = 0;
    startBackgroundAnimation();
  });

  reducedMotionQuery.addEventListener?.("change", () => {
    previousTime = 0;
    visualEffects.setReducedMotion(isMotionReduced());
  });

  startBackgroundAnimation();
})();
