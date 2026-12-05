"use strict";

(() => {
  const AUDIO_ASSETS = Object.freeze({
    backgroundMusic: "assets/audio/background-music.mp3",
    uiClick: "assets/audio/ui-click.mp3",
    levelStart: "assets/audio/level-start.mp3",
    speedAdjust: "assets/audio/speed-adjust.mp3",
    safeZone: "assets/audio/safe-zone.mp3",
    warning: "assets/audio/warning.mp3",
    criticalAlert: "assets/audio/critical-alert.mp3",
    levelComplete: "assets/audio/level-complete.mp3",
    levelFailed: "assets/audio/level-failed.mp3",
    scoreEarned: "assets/audio/score-earned.mp3"
  });

  const SOUND_ALIASES = Object.freeze({
    objectiveCompleted: "scoreEarned"
  });

  const SYNTH_CUES = Object.freeze({
    uiClick: [760],
    levelStart: [440, 660],
    speedAdjust: [520],
    safeZone: [587, 784],
    warning: [392, 330],
    criticalAlert: [246, 196, 246],
    levelComplete: [523, 659, 784],
    levelFailed: [330, 247, 185],
    scoreEarned: [659, 880],
    environmentShift: [494, 622],
    synchronizationAchieved: [587, 740, 988],
    synchronizationLost: [392, 311]
  });

  const SYNTH_DURATIONS = Object.freeze({
    uiClick: 0.045,
    levelStart: 0.13,
    speedAdjust: 0.06,
    safeZone: 0.11,
    warning: 0.15,
    criticalAlert: 0.2,
    levelComplete: 0.16,
    levelFailed: 0.18,
    scoreEarned: 0.1,
    environmentShift: 0.12,
    synchronizationAchieved: 0.13,
    synchronizationLost: 0.12
  });

  class AudioManager {
    constructor(settings, statusElement) {
      this.settings = { ...settings };
      this.statusElement = statusElement;
      this.availability = new Map();
      this.warned = new Set();
      this.lastPlayedAt = new Map();
      this.activeEffects = new Set();
      this.activeSynthCount = 0;
      this.activeSynthGains = new Set();
      this.activeSynthOscillators = new Set();
      this.userActivated = false;
      this.scene = null;
      this.gameplayPaused = false;
      this.pageVisible = !document.hidden;
      this.context = null;
      this.music = null;
      this.assetCheck = this.checkAssets();
    }

    async checkAssets() {
      const entries = Object.entries(AUDIO_ASSETS);
      if (window.location.protocol === "file:") {
        for (const [key] of entries) {
          this.availability.set(key, false);
        }
        this.updateAssetStatus();
        this.warnMissingAssets(entries.map(([, path]) => path));
        return;
      }

      const results = await Promise.all(entries.map(async ([key, path]) => {
        try {
          const response = await fetch(path, { method: "HEAD" });
          return [key, path, response.ok];
        } catch (error) {
          return [key, path, false];
        }
      }));

      const missing = [];
      for (const [key, path, available] of results) {
        this.availability.set(key, available);
        if (!available) {
          missing.push(path);
        }
      }

      this.updateAssetStatus();
      if (missing.length > 0) {
        this.warnMissingAssets(missing);
      }
      this.syncMusic();
    }

    warnMissingAssets(paths) {
      if (paths.length === 0 || this.warned.has("missing-assets")) {
        return;
      }
      this.warned.add("missing-assets");
      console.warn(
        `[Eclipse Tachometer] Optional audio files are missing or unavailable: ${paths.join(", ")}. Sound effects will use synthesized cues; background music requires its audio file.`
      );
    }

    updateAssetStatus() {
      if (!this.statusElement) {
        return;
      }
      const availableCount = Array.from(this.availability.values())
        .filter(Boolean).length;
      const totalCount = Object.keys(AUDIO_ASSETS).length;
      if (availableCount === totalCount) {
        this.statusElement.textContent = "All optional audio files are ready.";
      } else if (availableCount > 0) {
        this.statusElement.textContent =
          `${availableCount} of ${totalCount} optional audio files are ready. Missing effects use synthesized cues; music needs its file.`;
      } else {
        this.statusElement.textContent =
          "Optional audio files are unavailable. Sound effects use synthesized cues; provide licensed files in assets/audio for custom sounds and music.";
      }
    }

    setPreferences(settings) {
      this.settings = {
        musicEnabled: Boolean(settings.musicEnabled),
        effectsEnabled: Boolean(settings.effectsEnabled),
        musicVolume: settings.musicVolume,
        effectsVolume: settings.effectsVolume
      };
      if (!this.settings.effectsEnabled || this.settings.effectsVolume === 0) {
        this.stopActiveEffects();
      } else {
        for (const audio of this.activeEffects) {
          audio.volume = this.settings.effectsVolume / 100;
        }
        if (this.context) {
          const gain = Math.max(
            0.0002,
            (this.settings.effectsVolume / 100) * 0.075
          );
          for (const activeGain of this.activeSynthGains) {
            activeGain.gain.setTargetAtTime(gain, this.context.currentTime, 0.02);
          }
        }
      }
      this.syncMusic();
    }

    stopActiveEffects() {
      for (const audio of this.activeEffects) {
        audio.pause();
      }
      this.activeEffects.clear();
      if (this.context) {
        const stopAt = this.context.currentTime + 0.02;
        for (const oscillator of this.activeSynthOscillators) {
          try {
            oscillator.stop(stopAt);
          } catch (error) {
            this.warnOnce(
              "synth-stop",
              "An active synthesized sound could not be stopped immediately.",
              error
            );
          }
        }
      }
    }

    activateFromGesture() {
      this.userActivated = true;
      if (!this.context) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (AudioContext) {
          try {
            this.context = new AudioContext();
          } catch (error) {
            this.warnOnce(
              "audio-context-create",
              "Web Audio could not be initialized. Audio files can still play when available.",
              error
            );
          }
        }
      }
      if (this.context && this.context.state === "suspended") {
        this.context.resume().catch((error) => {
          this.warnOnce("audio-context", "Web Audio could not resume after user interaction.", error);
        });
      }
      this.syncMusic();
    }

    setMusicScene(scene) {
      this.scene = scene;
      this.syncMusic();
    }

    setGameplayPaused(paused) {
      this.gameplayPaused = paused;
      if (paused) {
        this.stopActiveEffects();
      }
      this.syncMusic();
    }

    setPageVisible(visible) {
      this.pageVisible = visible;
      if (!visible) {
        this.stopActiveEffects();
      }
      this.syncMusic();
    }

    syncMusic() {
      if (
        !this.music
        && this.userActivated
        && this.availability.get("backgroundMusic") === true
      ) {
        this.music = new Audio(AUDIO_ASSETS.backgroundMusic);
        this.music.loop = true;
        this.music.preload = "none";
        this.music.addEventListener("error", () => {
          this.availability.set("backgroundMusic", false);
          this.updateAssetStatus();
          this.warnOnce(
            "background-music-load",
            `Background music could not be loaded: ${AUDIO_ASSETS.backgroundMusic}.`
          );
        }, { once: true });
      }

      if (!this.music || !this.shouldPlayMusic()) {
        if (this.music && !this.music.paused) {
          this.music.pause();
        }
        return;
      }

      this.music.volume = this.settings.musicVolume / 100;
      if (this.music.paused) {
        this.music.play().catch((error) => {
          this.warnOnce(
            "background-music-playback",
            "Background music could not be played. Check the audio file and browser playback permissions.",
            error
          );
        });
      }
    }

    shouldPlayMusic() {
      return this.userActivated
        && this.settings.musicEnabled
        && this.settings.musicVolume > 0
        && this.scene !== null
        && !this.gameplayPaused
        && this.pageVisible
        && this.availability.get("backgroundMusic") === true;
    }

    playSfx(sound, allowWhenPaused = false) {
      const soundName = SOUND_ALIASES[sound] || sound;
      const now = performance.now();
      const lastAt = this.lastPlayedAt.get(soundName) || 0;
      if (
        !this.settings.effectsEnabled
        || this.settings.effectsVolume <= 0
        || !this.userActivated
        || !this.pageVisible
        || (this.gameplayPaused && !allowWhenPaused)
        || now - lastAt < (soundName === "scoreEarned" ? 140 : 65)
      ) {
        return false;
      }

      this.lastPlayedAt.set(soundName, now);
      if (this.activeEffects.size + this.activeSynthCount >= 4) {
        return false;
      }

      const assetPath = AUDIO_ASSETS[soundName];
      if (assetPath && this.availability.get(soundName) === true) {
        return this.playAsset(soundName, assetPath, allowWhenPaused);
      }
      return this.playSynth(soundName, allowWhenPaused);
    }

    playAsset(soundName, path, allowWhenPaused) {
      const audio = new Audio(path);
      audio.volume = this.settings.effectsVolume / 100;
      this.activeEffects.add(audio);
      let failed = false;
      const release = () => this.activeEffects.delete(audio);
      const fallBack = (error) => {
        if (failed) {
          return;
        }
        failed = true;
        release();
        this.availability.set(soundName, false);
        this.updateAssetStatus();
        this.warnOnce(
          `asset-${soundName}`,
          `Audio file could not be loaded or played: ${path}. A synthesized cue will be used instead.`,
          error
        );
        this.playSynth(soundName, allowWhenPaused);
      };
      audio.addEventListener("ended", release, { once: true });
      audio.addEventListener("error", fallBack, { once: true });

      audio.play().catch(fallBack);
      return true;
    }

    playSynth(sound, allowWhenPaused = false) {
      const frequencies = SYNTH_CUES[sound];
      if (
        !frequencies
        || !this.settings.effectsEnabled
        || this.settings.effectsVolume <= 0
        || !this.userActivated
        || !this.pageVisible
        || (this.gameplayPaused && !allowWhenPaused)
        || !this.context
        || this.context.state !== "running"
      ) {
        return false;
      }

      const duration = SYNTH_DURATIONS[sound] || 0.1;
      const now = this.context.currentTime;
      this.activeSynthCount += 1;
      let remainingNotes = frequencies.length;
      frequencies.forEach((frequency, index) => {
        const oscillator = this.context.createOscillator();
        const gain = this.context.createGain();
        const startAt = now + index * 0.055;
        const noteDuration = duration;
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(frequency, startAt);
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(
          Math.max(0.0002, (this.settings.effectsVolume / 100) * 0.075),
          startAt + 0.012
        );
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + noteDuration);
        oscillator.connect(gain);
        gain.connect(this.context.destination);
        this.activeSynthGains.add(gain);
        this.activeSynthOscillators.add(oscillator);
        oscillator.onended = () => {
          oscillator.disconnect();
          gain.disconnect();
          this.activeSynthGains.delete(gain);
          this.activeSynthOscillators.delete(oscillator);
          remainingNotes -= 1;
          if (remainingNotes === 0) {
            this.activeSynthCount = Math.max(0, this.activeSynthCount - 1);
          }
        };
        oscillator.start(startAt);
        oscillator.stop(startAt + noteDuration + 0.01);
      });
      return true;
    }

    warnOnce(key, message, error) {
      if (this.warned.has(key)) {
        return;
      }
      this.warned.add(key);
      if (error) {
        console.warn(`[Eclipse Tachometer] ${message}`, error);
      } else {
        console.warn(`[Eclipse Tachometer] ${message}`);
      }
    }
  }

  window.EclipseAudioManager = AudioManager;
})();
