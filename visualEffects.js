"use strict";

(() => {
  const MAX_PARTICLES = 64;
  const MAX_SCORE_POPUPS = 8;

  class VisualEffects {
    constructor(reducedMotion) {
      this.reducedMotion = Boolean(reducedMotion);
      this.paused = false;
      this.particles = [];
      this.scorePopups = [];
      this.flywheelFeedback = new Map();
      this.flashEffects = new Map();
      this.overlay = document.createElement("div");
      this.overlay.className = "visual-effects-overlay";
      this.overlay.setAttribute("aria-hidden", "true");

      for (let index = 0; index < MAX_PARTICLES; index += 1) {
        const element = document.createElement("span");
        element.className = "visual-effect-particle";
        element.hidden = true;
        this.overlay.append(element);
        this.particles.push({
          element,
          active: false,
          x: 0,
          y: 0,
          velocityX: 0,
          velocityY: 0,
          life: 0,
          duration: 0
        });
      }

      for (let index = 0; index < MAX_SCORE_POPUPS; index += 1) {
        const element = document.createElement("span");
        element.className = "visual-score-popup";
        element.hidden = true;
        this.overlay.append(element);
        this.scorePopups.push({
          element,
          active: false,
          x: 0,
          y: 0,
          life: 0,
          duration: 0
        });
      }

      document.body.append(this.overlay);
    }

    setReducedMotion(reducedMotion) {
      this.reducedMotion = Boolean(reducedMotion);
      if (this.reducedMotion) {
        for (const particle of this.particles) {
          particle.active = false;
          particle.element.hidden = true;
        }
        for (const [element, effects] of this.flashEffects) {
          for (const className of effects.keys()) {
            element.classList.remove(className);
          }
        }
        this.flashEffects.clear();
        this.clearFlywheelFeedback();
      }
    }

    setPaused(paused) {
      this.paused = Boolean(paused);
      if (this.paused) {
        document.documentElement.dataset.gameplayPaused = "true";
      } else {
        delete document.documentElement.dataset.gameplayPaused;
      }
    }

    clear() {
      for (const particle of this.particles) {
        particle.active = false;
        particle.element.hidden = true;
      }
      for (const popup of this.scorePopups) {
        popup.active = false;
        popup.element.hidden = true;
      }
      this.clearFlywheelFeedback();
      this.flashEffects.clear();
      document.querySelectorAll(".is-objective-completing, .is-critical-feedback, .is-environment-transition, .is-victory-feedback, .is-failure-feedback")
        .forEach((element) => {
          element.classList.remove(
            "is-objective-completing",
            "is-critical-feedback",
            "is-environment-transition",
            "is-victory-feedback",
            "is-failure-feedback"
          );
        });
    }

    clearFlywheelFeedback() {
      this.flywheelFeedback.clear();
      document.querySelectorAll("[data-feedback]").forEach((element) => {
        delete element.dataset.feedback;
      });
    }

    showScore(points) {
      const element = document.getElementById("environmentCurrentScore");
      const alternate = document.getElementById("hudCurrentScore");
      const anchor = element && element.getClientRects().length > 0
        ? element
        : alternate;
      if (!anchor || anchor.getClientRects().length === 0) {
        return;
      }

      const bounds = anchor.getBoundingClientRect();
      const popup = this.scorePopups.find((item) => !item.active);
      if (!popup) {
        return;
      }
      popup.active = true;
      popup.life = popup.duration = this.reducedMotion ? 0.4 : 0.85;
      popup.x = bounds.left + bounds.width / 2;
      popup.y = bounds.top + bounds.height / 2;
      popup.element.textContent = `+${points}`;
      popup.element.hidden = false;
      this.updateScorePopup(popup, 0);
      this.emitBurst(popup.x, popup.y, this.reducedMotion ? 0 : 5, "#63f3d4");
    }

    completeObjective(element) {
      this.flash(element, "is-objective-completing");
      if (!element || this.reducedMotion) {
        return;
      }
      const bounds = element.getBoundingClientRect();
      this.emitBurst(bounds.left + Math.min(bounds.width * 0.86, 260), bounds.top + bounds.height / 2, 8, "#7af0c1");
    }

    triggerFlywheel(flywheelId, state) {
      this.flywheelFeedback.set(flywheelId, {
        state,
        remaining: this.reducedMotion ? 0.35 : 0.95
      });
      for (const card of document.querySelectorAll(
        `[data-flywheel="${flywheelId}"], [data-dual-tachometer="${flywheelId}"]`
      )) {
        card.dataset.feedback = state;
      }
      const card = document.querySelector(
        `#environmentStationGrid [data-flywheel="${flywheelId}"]`
      );
      const bounds = card ? card.getBoundingClientRect() : null;
      if (bounds && !this.reducedMotion) {
        const color = state === "critical" ? "#ff6868"
          : state === "caution" ? "#ffd366" : "#6cf2d5";
        this.emitBurst(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2, 7, color);
      }
    }

    getFlywheelFeedback(flywheelId) {
      const feedback = this.flywheelFeedback.get(flywheelId);
      return feedback && feedback.remaining > 0 ? feedback.state : "";
    }

    triggerCritical(element) {
      this.flash(element, "is-critical-feedback");
      if (!this.reducedMotion && element) {
        const bounds = element.getBoundingClientRect();
        this.emitBurst(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2, 10, "#ff6868");
      }
    }

    triggerEnvironmentChange(element, feedback) {
      if (element) {
        element.dataset.environmentFeedback = feedback;
        this.flash(element, "is-environment-transition");
      }
    }

    triggerTerminalState(state, element) {
      if (!element) {
        return;
      }
      const isVictory = state === "COMPLETED";
      this.flash(element, isVictory ? "is-victory-feedback" : "is-failure-feedback");
      const bounds = element.getBoundingClientRect();
      if (!this.reducedMotion) {
        this.emitBurst(
          bounds.left + bounds.width / 2,
          bounds.top + Math.min(bounds.height * 0.28, 180),
          isVictory ? 24 : 12,
          isVictory ? "#b29aff" : "#ff765e"
        );
      }
    }

    flash(element, className) {
      if (!element || this.reducedMotion) {
        return;
      }
      const duration = className === "is-victory-feedback" ? 1.1
        : className === "is-failure-feedback" ? 0.85
          : className === "is-environment-transition" ? 0.9 : 0.7;
      element.classList.remove(className);
      void element.offsetWidth;
      element.classList.add(className);
      let effects = this.flashEffects.get(element);
      if (!effects) {
        effects = new Map();
        this.flashEffects.set(element, effects);
      }
      effects.set(className, duration);
    }

    emitBurst(x, y, count, color) {
      if (this.reducedMotion || count <= 0) {
        return;
      }
      for (let index = 0; index < count; index += 1) {
        const particle = this.particles.find((item) => !item.active);
        if (!particle) {
          return;
        }
        const angle = (Math.PI * 2 * index) / count + Math.random() * 0.22;
        const speed = 26 + Math.random() * 58;
        particle.active = true;
        particle.x = x;
        particle.y = y;
        particle.velocityX = Math.cos(angle) * speed;
        particle.velocityY = Math.sin(angle) * speed - 14;
        particle.duration = 0.48 + Math.random() * 0.24;
        particle.life = particle.duration;
        particle.element.style.setProperty("--effect-color", color);
        particle.element.hidden = false;
        this.updateParticle(particle, 1);
      }
    }

    update(deltaTime) {
      if (this.paused || document.hidden) {
        return;
      }

      for (const particle of this.particles) {
        if (!particle.active) {
          continue;
        }
        particle.life -= deltaTime;
        if (particle.life <= 0) {
          particle.active = false;
          particle.element.hidden = true;
          continue;
        }
        particle.x += particle.velocityX * deltaTime;
        particle.y += particle.velocityY * deltaTime;
        particle.velocityY += 42 * deltaTime;
        this.updateParticle(particle, particle.life / particle.duration);
      }

      for (const popup of this.scorePopups) {
        if (!popup.active) {
          continue;
        }
        popup.life -= deltaTime;
        if (popup.life <= 0) {
          popup.active = false;
          popup.element.hidden = true;
          continue;
        }
        if (!this.reducedMotion) {
          popup.y -= 30 * deltaTime;
        }
        this.updateScorePopup(popup, popup.life / popup.duration);
      }

      for (const [flywheelId, feedback] of this.flywheelFeedback) {
        feedback.remaining -= deltaTime;
        if (feedback.remaining <= 0) {
          this.flywheelFeedback.delete(flywheelId);
          for (const card of document.querySelectorAll(
            `[data-flywheel="${flywheelId}"], [data-dual-tachometer="${flywheelId}"]`
          )) {
            if (card.dataset.feedback === feedback.state) {
              delete card.dataset.feedback;
            }
          }
        }
      }

      for (const [element, effects] of this.flashEffects) {
        for (const [className, remaining] of effects) {
          const nextRemaining = remaining - deltaTime;
          if (nextRemaining <= 0) {
            element.classList.remove(className);
            effects.delete(className);
          } else {
            effects.set(className, nextRemaining);
          }
        }
        if (effects.size === 0) {
          this.flashEffects.delete(element);
        }
      }
    }

    updateParticle(particle, opacity) {
      particle.element.style.transform =
        `translate3d(${particle.x}px, ${particle.y}px, 0)`;
      particle.element.style.opacity = String(Math.max(0, opacity));
    }

    updateScorePopup(popup, opacity) {
      popup.element.style.transform =
        `translate3d(${popup.x}px, ${popup.y}px, 0) translate(-50%, -50%)`;
      popup.element.style.opacity = String(Math.max(0, opacity));
    }
  }

  window.EclipseVisualEffects = VisualEffects;
})();
