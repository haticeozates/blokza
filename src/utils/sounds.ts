import { safeStorage } from './storage';

const SOUND_VOLUME_KEY = 'bb_sound_volume';
const MUSIC_ENABLED_KEY = 'bb_music_enabled';
const DEFAULT_VOLUME = 0.8;
const BGM_VOLUME_RATIO = 0.32;
const MIN_GAIN = 0.0001;

type SfxKey = 'pickup' | 'drop' | 'crush' | 'combo' | 'gameover' | 'allclear';

const SFX_URLS: Record<SfxKey, string> = {
  pickup: '/audio/pickup.mp3',
  drop: '/audio/drop.mp3',
  crush: '/audio/crush.mp3',
  combo: '/audio/combo.mp3',
  gameover: '/audio/gameover.mp3',
  allclear: '/audio/allclear.mp3',
};

const BGM_URL = '/audio/bgm.mp3';

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_VOLUME;
  return Math.min(1, Math.max(0, value));
}

function readInitialVolume(): number {
  const raw = safeStorage.getItem(SOUND_VOLUME_KEY);
  if (raw === null) return DEFAULT_VOLUME;
  return clampVolume(Number.parseFloat(raw));
}

function readInitialMusicEnabled(): boolean {
  return safeStorage.getItem(MUSIC_ENABLED_KEY) !== 'false';
}

/**
 * Hybrid Web Audio + HTMLAudio sound manager for Blokza.
 *
 * - Plays verified CC0 sample buffers (`/audio/{pickup,drop,crush,combo}.mp3`)
 *   loaded lazily on first user gesture, with smooth procedural synth fallback
 *   so SFX work immediately even before samples finish decoding.
 * - Plays looping CC0 background music (`/audio/bgm.mp3`) with `preload="none"`
 *   so cold initial load downloads 0 B of audio until the player interacts.
 * - Safely auto-initializes and resumes `AudioContext` before scheduling notes
 *   so short SFX are never swallowed on first interaction.
 */
class SoundSystem {
  context: AudioContext | null = null;
  private _enabled = true;
  private _musicEnabled: boolean = readInitialMusicEnabled();
  private masterVolume: number = readInitialVolume();
  private visibilityListenerAttached = false;
  private buffers = new Map<SfxKey, AudioBuffer>();
  private loadingBuffers = new Map<SfxKey, Promise<AudioBuffer | null>>();
  private samplesPreloadStarted = false;
  private bgmAudio: HTMLAudioElement | null = null;
  private bgmUnlocked = false;

  private readonly handleVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.hidden) {
      if (this.context && this.context.state === 'running') {
        void this.context.suspend().catch(() => {});
      }
      if (this.bgmAudio && !this.bgmAudio.paused) {
        this.bgmAudio.pause();
      }
      return;
    }

    if (this._enabled && this.context && this.context.state === 'suspended') {
      void this.context.resume().catch(() => {});
    }
    this.syncBgmPlayback();
  };

  /** Whether sound effects and audio output are enabled. */
  get enabled(): boolean {
    return this._enabled;
  }

  /** Enables or disables all audio output and immediately updates BGM playback. */
  set enabled(nextEnabled: boolean) {
    this._enabled = Boolean(nextEnabled);
    this.syncBgmPlayback();
  }

  /** Whether looping background music is enabled (when sound is enabled). */
  get musicEnabled(): boolean {
    return this._musicEnabled;
  }

  /** Updates background music preference, persists it, and syncs playback. */
  set musicEnabled(nextEnabled: boolean) {
    this._musicEnabled = Boolean(nextEnabled);
    safeStorage.setItem(MUSIC_ENABLED_KEY, String(this._musicEnabled));
    this.syncBgmPlayback();
  }

  /** Current master gain multiplier in `[0, 1]`. */
  get volume(): number {
    return this.masterVolume;
  }

  /** Updates master gain (`[0, 1]`), persists it, and scales active BGM volume. */
  set volume(nextVolume: number) {
    this.masterVolume = clampVolume(nextVolume);
    safeStorage.setItem(SOUND_VOLUME_KEY, this.masterVolume.toFixed(2));
    this.syncBgmVolume();
    this.syncBgmPlayback();
  }

  /** True once Web Audio is running and BGM unlock has been attempted successfully. */
  get isUnlocked(): boolean {
    const ctxReady = !this.context || this.context.state === 'running';
    return ctxReady && this.bgmUnlocked;
  }

  /**
   * Lazily initializes the shared `AudioContext`, resumes it if suspended,
   * attaches the document visibility suspend/resume listener, and starts
   * background preloading of the CC0 SFX sample buffers.
   */
  init(): void {
    if (typeof window === 'undefined') return;

    if (!this.context) {
      try {
        const AudioCtor =
          window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext;
        if (AudioCtor) {
          this.context = new AudioCtor();
        }
      } catch {
        console.warn('AudioContext not supported');
      }
    }

    this.attachVisibilityListener();

    if (this.context && this.context.state === 'suspended') {
      void this.context.resume().catch(() => {});
    }

    this.preloadSamples();
  }

  /**
   * Unlocks both Web Audio SFX and looping HTML5 background music in direct
   * response to a user gesture (`pointerdown`, `touchstart`, `click`, `keydown`).
   */
  unlock(): void {
    this.init();
    this.ensureBgmElement();
    if (this._enabled && this._musicEnabled && this.masterVolume > 0) {
      this.playBgmInternal(true);
    } else {
      this.bgmUnlocked = true;
    }
  }

  /**
   * Registers a single `visibilitychange` listener to suspend audio when the
   * tab/WebView moves to the background and resume it when active again.
   */
  attachVisibilityListener(): void {
    if (this.visibilityListenerAttached || typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.visibilityListenerAttached = true;
  }

  /**
   * Removes listeners, pauses BGM, and suspends any active `AudioContext`.
   */
  dispose(): void {
    if (this.visibilityListenerAttached && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      this.visibilityListenerAttached = false;
    }
    if (this.bgmAudio && !this.bgmAudio.paused) {
      this.bgmAudio.pause();
    }
    if (this.context && this.context.state === 'running') {
      void this.context.suspend().catch(() => {});
    }
  }

  private ensureBgmElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.bgmAudio) {
      const audio = new Audio(BGM_URL);
      audio.loop = true;
      audio.preload = 'none';
      audio.volume = this.masterVolume * BGM_VOLUME_RATIO;
      this.bgmAudio = audio;
    }
    return this.bgmAudio;
  }

  private syncBgmVolume(): void {
    if (!this.bgmAudio) return;
    this.bgmAudio.volume = Math.min(1, Math.max(0, this.masterVolume * BGM_VOLUME_RATIO));
  }

  private playBgmInternal(fromGesture: boolean): void {
    const audio = this.ensureBgmElement();
    if (!audio) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    this.syncBgmVolume();
    if (!audio.paused) {
      this.bgmUnlocked = true;
      return;
    }
    const result = audio.play();
    if (result && typeof result.then === 'function') {
      void result
        .then(() => {
          this.bgmUnlocked = true;
        })
        .catch(() => {
          if (fromGesture) {
            this.bgmUnlocked = false;
          }
        });
    } else {
      this.bgmUnlocked = true;
    }
  }

  private syncBgmPlayback(): void {
    if (!this._enabled || !this._musicEnabled || this.masterVolume <= 0) {
      if (this.bgmAudio && !this.bgmAudio.paused) {
        this.bgmAudio.pause();
      }
      return;
    }
    if (this.bgmUnlocked || this.context?.state === 'running') {
      this.playBgmInternal(false);
    }
  }

  private preloadSamples(): void {
    if (this.samplesPreloadStarted) return;
    if (!this.context || typeof fetch !== 'function') return;
    this.samplesPreloadStarted = true;
    (Object.keys(SFX_URLS) as SfxKey[]).forEach((key) => {
      void this.loadBuffer(key);
    });
  }

  private loadBuffer(key: SfxKey): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(key);
    if (cached) return Promise.resolve(cached);
    const pending = this.loadingBuffers.get(key);
    if (pending) return pending;
    const ctx = this.context;
    if (!ctx || typeof fetch !== 'function') return Promise.resolve(null);

    const promise = fetch(SFX_URLS[key])
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arrayBuffer) => {
        if (!arrayBuffer || !this.context) return null;
        return this.context.decodeAudioData(arrayBuffer.slice(0));
      })
      .then((decoded) => {
        if (decoded) {
          this.buffers.set(key, decoded);
        }
        return decoded;
      })
      .catch(() => null)
      .finally(() => {
        this.loadingBuffers.delete(key);
      });

    this.loadingBuffers.set(key, promise);
    return promise;
  }

  private withReadyContext(fn: (ctx: AudioContext) => void): void {
    if (!this._enabled || this.masterVolume <= 0) return;
    this.init();
    const ctx = this.context;
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          if (this._enabled && this.masterVolume > 0 && ctx.state === 'running') {
            fn(ctx);
          }
        })
        .catch(() => {});
      return;
    }

    fn(ctx);
  }

  private playBuffer(
    ctx: AudioContext,
    buffer: AudioBuffer,
    gainLevel: number,
    playbackRate: number = 1,
  ): void {
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.playbackRate.setValueAtTime(playbackRate, ctx.currentTime);
    gain.gain.setValueAtTime(Math.max(MIN_GAIN, gainLevel * this.masterVolume), ctx.currentTime);
    source.connect(gain);
    gain.connect(ctx.destination);
    source.onended = () => {
      try {
        source.disconnect();
        gain.disconnect();
      } catch {
        // Ignore disconnect errors on closed contexts.
      }
    };
    source.start(ctx.currentTime);
  }

  private scheduleTone(
    ctx: AudioContext,
    options: {
      type: OscillatorType;
      startFreq: number;
      endFreq: number;
      peakGain: number;
      duration: number;
      delay?: number;
      ramp?: 'exponential' | 'linear';
    },
  ): void {
    try {
      const startAt = ctx.currentTime + (options.delay ?? 0);
      const attackEnd = startAt + Math.min(0.01, options.duration * 0.25);
      const endAt = startAt + options.duration;
      const scaledPeak = Math.max(MIN_GAIN, options.peakGain * this.masterVolume);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = options.type;
      osc.frequency.setValueAtTime(options.startFreq, startAt);
      if (options.ramp === 'linear') {
        osc.frequency.linearRampToValueAtTime(options.endFreq, endAt);
      } else {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.endFreq), endAt);
      }

      gain.gain.setValueAtTime(MIN_GAIN, startAt);
      gain.gain.linearRampToValueAtTime(scaledPeak, attackEnd);
      gain.gain.exponentialRampToValueAtTime(MIN_GAIN, endAt);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Ignore disconnect errors on closed contexts.
        }
      };

      osc.start(startAt);
      osc.stop(endAt + 0.01);
    } catch {
      // Audio playback is best-effort and must never break gameplay.
    }
  }

  /** Plays a soft tactile click when picking up or selecting a block piece. */
  playPickup(): void {
    this.withReadyContext((ctx) => {
      const buffer = this.buffers.get('pickup');
      if (buffer) {
        this.playBuffer(ctx, buffer, 0.45, 1);
        return;
      }
      this.scheduleTone(ctx, {
        type: 'sine',
        startFreq: 520,
        endFreq: 680,
        peakGain: 0.16,
        duration: 0.06,
      });
    });
  }

  /** Plays a crisp tactile drop/pop sound when placing a block or pressing UI actions. */
  playPop(): void {
    this.withReadyContext((ctx) => {
      const buffer = this.buffers.get('drop');
      if (buffer) {
        this.playBuffer(ctx, buffer, 0.72, 1);
        return;
      }
      this.scheduleTone(ctx, {
        type: 'sine',
        startFreq: 380,
        endFreq: 760,
        peakGain: 0.34,
        duration: 0.09,
      });
    });
  }

  /** Plays a punchy line-clear shatter sound layered with a warm low thump. */
  playCrush(): void {
    this.withReadyContext((ctx) => {
      const buffer = this.buffers.get('crush');
      if (buffer) {
        this.playBuffer(ctx, buffer, 0.78, 1);
        this.scheduleTone(ctx, {
          type: 'triangle',
          startFreq: 180,
          endFreq: 55,
          peakGain: 0.28,
          duration: 0.22,
        });
        return;
      }
      this.scheduleTone(ctx, {
        type: 'triangle',
        startFreq: 220,
        endFreq: 55,
        peakGain: 0.44,
        duration: 0.28,
      });
      this.scheduleTone(ctx, {
        type: 'sine',
        startFreq: 540,
        endFreq: 260,
        peakGain: 0.22,
        duration: 0.18,
        delay: 0.02,
      });
    });
  }

  /**
   * Plays a bright ascending chime scaled by the current combo streak.
   *
   * @param streak - Active combo streak count (clamped to `1..8` for pitch scaling).
   */
  playCombo(streak: number = 1): void {
    const safeStreak = Number.isFinite(streak) ? Math.min(8, Math.max(1, Math.floor(streak))) : 1;
    const rate = 1 + (safeStreak - 1) * 0.055;

    this.withReadyContext((ctx) => {
      const buffer = this.buffers.get('combo');
      if (buffer) {
        this.playBuffer(ctx, buffer, 0.65, rate);
        return;
      }
      const baseFreq = 523.25 * Math.pow(1.06, safeStreak - 1);
      this.scheduleTone(ctx, {
        type: 'triangle',
        startFreq: baseFreq,
        endFreq: baseFreq * 1.25,
        peakGain: 0.3,
        duration: 0.16,
        ramp: 'linear',
      });
      this.scheduleTone(ctx, {
        type: 'sine',
        startFreq: baseFreq * 1.5,
        endFreq: baseFreq * 2,
        peakGain: 0.24,
        duration: 0.22,
        delay: 0.07,
        ramp: 'linear',
      });
    });
  }

  /** Plays a gentle descending cadence when no legal moves remain (Game Over). */
  playGameOver(): void {
    this.withReadyContext((ctx) => {
      const buffer = this.buffers.get('gameover');
      if (buffer) {
        this.playBuffer(ctx, buffer, 0.72, 1);
        return;
      }
      this.scheduleTone(ctx, {
        type: 'triangle',
        startFreq: 392,
        endFreq: 293.66,
        peakGain: 0.28,
        duration: 0.24,
        ramp: 'linear',
      });
      this.scheduleTone(ctx, {
        type: 'sine',
        startFreq: 261.63,
        endFreq: 196,
        peakGain: 0.26,
        duration: 0.34,
        delay: 0.16,
        ramp: 'linear',
      });
    });
  }

  /** Plays a bright celebratory fanfare when the player clears the entire 8×8 board. */
  playAllClear(): void {
    this.withReadyContext((ctx) => {
      const buffer = this.buffers.get('allclear');
      if (buffer) {
        this.playBuffer(ctx, buffer, 0.8, 1);
        return;
      }
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        this.scheduleTone(ctx, {
          type: 'triangle',
          startFreq: freq,
          endFreq: freq * 1.03,
          peakGain: 0.26,
          duration: 0.26,
          delay: idx * 0.065,
          ramp: 'linear',
        });
      });
    });
  }
}

/** Shared singleton sound and background music manager used across the application. */
export const sounds = new SoundSystem();
