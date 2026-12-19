import { safeStorage } from './storage';

const SOUND_VOLUME_KEY = 'bb_sound_volume';
const DEFAULT_VOLUME = 0.8;
const MIN_GAIN = 0.0001;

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
  const parsed = Number.parseFloat(raw);
  return clampVolume(parsed);
}

/**
 * Lightweight Web Audio synthesizer for Blokza sound effects.
 * Handles safe lazy initialization, smooth attack/release envelopes to prevent
 * clicks, master volume persistence, and tab visibility suspend/resume.
 */
class SoundSystem {
  context: AudioContext | null = null;
  enabled = true;
  private masterVolume: number = readInitialVolume();
  private visibilityListenerAttached = false;

  private readonly handleVisibilityChange = (): void => {
    if (!this.context) return;

    if (typeof document !== 'undefined' && document.hidden) {
      if (this.context.state === 'running') {
        void this.context.suspend().catch(() => {});
      }
      return;
    }

    if (this.enabled && this.context.state === 'suspended') {
      void this.context.resume().catch(() => {});
    }
  };

  /**
   * Current master gain multiplier in `[0, 1]`.
   */
  get volume(): number {
    return this.masterVolume;
  }

  /**
   * Updates the master gain multiplier (`[0, 1]`) and persists it in `safeStorage`.
   */
  set volume(nextVolume: number) {
    this.masterVolume = clampVolume(nextVolume);
    safeStorage.setItem(SOUND_VOLUME_KEY, this.masterVolume.toFixed(2));
  }

  /**
   * Lazily initializes the shared `AudioContext`, resumes it safely if suspended,
   * and attaches the document visibility suspend/resume listener.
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
   * Removes the `visibilitychange` listener and suspends any active context.
   */
  dispose(): void {
    if (this.visibilityListenerAttached && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      this.visibilityListenerAttached = false;
    }
    if (this.context && this.context.state === 'running') {
      void this.context.suspend().catch(() => {});
    }
  }

  private scheduleTone(options: {
    type: OscillatorType;
    startFreq: number;
    endFreq: number;
    peakGain: number;
    duration: number;
    delay?: number;
    ramp?: 'exponential' | 'linear';
  }): void {
    if (!this.enabled || !this.context || this.masterVolume <= 0) return;

    try {
      const ctx = this.context;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      const startAt = ctx.currentTime + (options.delay ?? 0);
      const attackEnd = startAt + Math.min(0.012, options.duration * 0.25);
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
          // Ignore disconnect errors on already-closed contexts.
        }
      };

      osc.start(startAt);
      osc.stop(endAt + 0.01);
    } catch {
      // Audio playback is best-effort and must never break gameplay.
    }
  }

  /**
   * Plays a crisp rising pop tone when placing a block or pressing UI actions.
   */
  playPop(): void {
    this.scheduleTone({
      type: 'sine',
      startFreq: 420,
      endFreq: 820,
      peakGain: 0.38,
      duration: 0.1,
    });
  }

  /**
   * Plays a punchy downward crush tone when one or more board lines clear.
   */
  playCrush(): void {
    this.scheduleTone({
      type: 'triangle',
      startFreq: 210,
      endFreq: 55,
      peakGain: 0.45,
      duration: 0.28,
    });
    this.scheduleTone({
      type: 'sine',
      startFreq: 520,
      endFreq: 240,
      peakGain: 0.2,
      duration: 0.18,
      delay: 0.02,
    });
  }

  /**
   * Plays a bright ascending chime scaled by the current combo streak.
   *
   * @param streak - Active combo streak count (clamped to `1..8` for pitch scaling).
   */
  playCombo(streak: number = 1): void {
    const safeStreak = Number.isFinite(streak) ? Math.min(8, Math.max(1, Math.floor(streak))) : 1;
    const baseFreq = 523.25 * Math.pow(1.06, safeStreak - 1);

    this.scheduleTone({
      type: 'triangle',
      startFreq: baseFreq,
      endFreq: baseFreq * 1.25,
      peakGain: 0.32,
      duration: 0.16,
      ramp: 'linear',
    });
    this.scheduleTone({
      type: 'sine',
      startFreq: baseFreq * 1.5,
      endFreq: baseFreq * 2,
      peakGain: 0.26,
      duration: 0.22,
      delay: 0.075,
      ramp: 'linear',
    });
  }
}

/** Shared singleton sound synthesizer used across the application. */
export const sounds = new SoundSystem();
