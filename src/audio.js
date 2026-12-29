/* G1209 — Procedural Web Audio API Engine (Zero MP3 / External Assets)
 * Provides:
 *   - tick()            soft crisp tick on dial click
 *   - scoreChime()      warm harmonic chime on score gains
 *   - redlinePulse()    gentle pulsing warning when nearing redline
 *   - tideShimmer()     shimmering sweep on EBB/FLOOD tide flips
 *   - shadowShimmer()   soft celestial shimmer when an eclipse shadow passes
 *   - uiClick(), uiHover(), lockGood(), lockPerfect(), miss(), locked(), coolVent(), win(), lose()
 * Fully controlled by the HUD Mute button via enabled / isMuted() / toggleMute().
 */
(function (global) {
  "use strict";

  const AudioEngine = {
    ctx: null,
    enabled: true,
    _lastShadowTime: 0,
    _lastPulseTime: 0,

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

    isMuted() {
      return !this.enabled;
    },

    setMuted(muted) {
      this.enabled = !muted;
    },

    toggleMute() {
      this.enabled = !this.enabled;
      return !this.enabled;
    },

    tone({ freq = 440, endFreq = null, duration = 0.12, type = "sine", gain = 0.08, delay = 0 }) {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const vol = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(25, freq), now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + duration);
      }
      vol.gain.setValueAtTime(0.0001, now);
      vol.gain.linearRampToValueAtTime(gain, now + Math.min(0.012, duration * 0.25));
      vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(vol);
      vol.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration + 0.03);
    },

    /* Soft mechanical observatory tick on dial click / key press */
    tick(pitchScale = 1) {
      this.tone({ freq: 880 * pitchScale, endFreq: 420 * pitchScale, duration: 0.042, type: "triangle", gain: 0.075 });
      this.tone({ freq: 1320 * pitchScale, endFreq: 960 * pitchScale, duration: 0.024, type: "sine", gain: 0.03 });
    },

    /* Warm harmonic bell chime when scoring points (+10 safe zone / bonuses) */
    scoreChime(isBonus = false) {
      if (isBonus) {
        this.tone({ freq: 659.25, duration: 0.22, type: "sine", gain: 0.07 });
        this.tone({ freq: 987.77, duration: 0.28, type: "triangle", gain: 0.055, delay: 0.045 });
        this.tone({ freq: 1318.51, duration: 0.32, type: "sine", gain: 0.04, delay: 0.09 });
      } else {
        this.tone({ freq: 587.33, duration: 0.16, type: "sine", gain: 0.052 });
        this.tone({ freq: 880.0, duration: 0.22, type: "sine", gain: 0.032, delay: 0.035 });
      }
    },

    /* Gentle low warning pulse when a dial approaches redline (intensity 0..1) */
    redlinePulse(intensity = 0.5) {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const minGap = Math.max(0.24, 0.58 - intensity * 0.32);
      if (now - this._lastPulseTime < minGap) return;
      this._lastPulseTime = now;

      const freq = 190 + intensity * 95;
      const g = 0.032 + intensity * 0.038;
      this.tone({ freq, endFreq: freq * 0.82, duration: 0.14, type: "sine", gain: g });
      this.tone({ freq: freq * 1.5, duration: 0.09, type: "triangle", gain: g * 0.35, delay: 0.02 });
    },

    /* Airy harmonic shimmer on EBB / FLOOD tide flips */
    tideShimmer(isFlood = true) {
      const base = isFlood ? 392.0 : 493.88;
      const mid = isFlood ? 493.88 : 392.0;
      const top = isFlood ? 783.99 : 587.33;
      this.tone({ freq: base, endFreq: mid, duration: 0.34, type: "sine", gain: 0.055 });
      this.tone({ freq: mid, endFreq: top, duration: 0.36, type: "triangle", gain: 0.042, delay: 0.05 });
      this.tone({ freq: top, endFreq: top * 1.12, duration: 0.42, type: "sine", gain: 0.028, delay: 0.11 });
    },

    /* Alias for existing calls */
    tideFlip(isFlood) {
      this.tideShimmer(isFlood);
    },

    /* Delicate celestial shimmer when the sweeping eclipse shadow passes over a dial */
    shadowShimmer() {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      if (now - this._lastShadowTime < 0.9) return;
      this._lastShadowTime = now;

      this.tone({ freq: 523.25, endFreq: 783.99, duration: 0.38, type: "sine", gain: 0.038 });
      this.tone({ freq: 783.99, endFreq: 1046.5, duration: 0.44, type: "sine", gain: 0.026, delay: 0.06 });
      this.tone({ freq: 1174.66, duration: 0.34, type: "triangle", gain: 0.018, delay: 0.13 });
    },

    /* Soft cooling vent paired with dial tick */
    coolVent() {
      this.tick(1.04);
      this.tone({ freq: 500, endFreq: 250, duration: 0.11, type: "sine", gain: 0.048 });
    },

    uiClick() {
      this.tone({ freq: 620, endFreq: 840, duration: 0.055, type: "triangle", gain: 0.07 });
    },

    uiHover() {
      this.tone({ freq: 440, endFreq: 500, duration: 0.028, type: "sine", gain: 0.028 });
    },

    lockGood(combo = 1) {
      const pitch = 390 + Math.min(combo, 12) * 30;
      this.tone({ freq: pitch, endFreq: pitch * 1.1, duration: 0.13, type: "triangle", gain: 0.11 });
      this.scoreChime(false);
    },

    lockPerfect(combo = 1) {
      const root = 523.25 + Math.min(combo, 12) * 34;
      this.tone({ freq: root, duration: 0.22, type: "triangle", gain: 0.12 });
      this.scoreChime(true);
    },

    miss(redline = false) {
      this.tone({ freq: redline ? 190 : 148, endFreq: 58, duration: 0.22, type: "sawtooth", gain: 0.1 });
      this.tone({ freq: 112, endFreq: 48, duration: 0.25, type: "triangle", gain: 0.065, delay: 0.02 });
    },

    locked() {
      this.tone({ freq: 185, endFreq: 130, duration: 0.11, type: "triangle", gain: 0.085 });
      this.tone({ freq: 140, endFreq: 100, duration: 0.11, type: "triangle", gain: 0.075, delay: 0.07 });
    },

    win() {
      const notes = [392, 493.88, 587.33, 783.99, 987.77];
      notes.forEach((n, i) => {
        this.tone({ freq: n, duration: 0.42, type: i % 2 === 0 ? "triangle" : "sine", gain: 0.1, delay: i * 0.075 });
      });
    },

    lose() {
      const notes = [330, 277.18, 220, 146.83];
      notes.forEach((n, i) => {
        this.tone({ freq: n, endFreq: n * 0.88, duration: 0.3, type: "sawtooth", gain: 0.07, delay: i * 0.11 });
      });
    }
  };

  global.G1209_AUDIO = AudioEngine;
})(window);
