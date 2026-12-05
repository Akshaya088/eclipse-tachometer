"use strict";

(() => {
  const results = document.getElementById("testResults");
  const summary = document.getElementById("testSummary");
  let passed = 0;
  let failed = 0;

  function runTest(name, test) {
    const item = document.createElement("li");
    try {
      test();
      item.textContent = `PASS - ${name}`;
      passed += 1;
    } catch (error) {
      item.textContent = `FAIL - ${name}: ${error.message}`;
      failed += 1;
    }
    results.append(item);
  }

  function assert(condition, message) {
    if (!condition) {
      throw new Error(message);
    }
  }

  function withEffects(test) {
    const hiddenDescriptor = Object.getOwnPropertyDescriptor(document, "hidden");
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    const effects = new window.EclipseVisualEffects(false);
    try {
      test(effects);
    } finally {
      effects.clear();
      effects.overlay.remove();
      if (hiddenDescriptor) {
        Object.defineProperty(document, "hidden", hiddenDescriptor);
      } else {
        delete document.hidden;
      }
    }
  }

  runTest("objective feedback expires without flywheel transitions", () => {
    withEffects((effects) => {
      const objective = document.createElement("li");
      document.body.append(objective);
      effects.completeObjective(objective);
      assert(
        objective.classList.contains("is-objective-completing"),
        "Objective feedback should start on completion."
      );
      for (let frame = 0; frame < 8; frame += 1) {
        effects.update(0.1);
      }
      assert(
        !objective.classList.contains("is-objective-completing"),
        "Objective feedback should expire after its animation."
      );
      objective.remove();
    });
  });

  runTest("clear removes transient flywheel and flash feedback", () => {
    withEffects((effects) => {
      const flywheel = document.createElement("div");
      flywheel.dataset.flywheel = "A";
      document.body.append(flywheel);
      effects.triggerFlywheel("A", "caution");
      effects.triggerCritical(flywheel);
      assert(flywheel.hasAttribute("data-feedback"), "Flywheel feedback should be active.");
      effects.clear();
      assert(!flywheel.hasAttribute("data-feedback"), "Flywheel feedback should be cleared.");
      assert(!flywheel.classList.contains("is-critical-feedback"), "Flash classes should be cleared.");
      flywheel.remove();
    });
  });

  runTest("reduced motion suppresses particles and flashes", () => {
    withEffects((effects) => {
      const target = document.createElement("div");
      target.dataset.flywheel = "A";
      document.body.append(target);
      effects.setReducedMotion(true);
      effects.triggerFlywheel("A", "safe");
      effects.triggerCritical(target);
      assert(!target.classList.contains("is-critical-feedback"), "Critical flash should be suppressed.");
      assert(
        document.querySelectorAll(".visual-effect-particle:not([hidden])").length === 0,
        "Particles should not appear with reduced motion enabled."
      );
      target.remove();
    });
  });

  summary.textContent = `${passed} passed, ${failed} failed.`;
  summary.dataset.result = failed === 0 ? "passed" : "failed";
})();
