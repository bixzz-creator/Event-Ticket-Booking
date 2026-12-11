const SOUND_MUTE_STORAGE_KEY = 'eventhub_sound_muted';

type AudioContextConstructor = typeof AudioContext;

let sharedAudioContext: AudioContext | null = null;
const preferenceListeners = new Set<(muted: boolean) => void>();

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function isCelebrationSoundMuted(): boolean {
  try {
    return localStorage.getItem(SOUND_MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setCelebrationSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(SOUND_MUTE_STORAGE_KEY, muted ? 'true' : 'false');
  } catch {
    // Ignore storage unavailability
  }
  preferenceListeners.forEach((listener) => listener(muted));
}

export function subscribeSoundPreference(listener: (muted: boolean) => void): () => void {
  preferenceListeners.add(listener);
  return () => {
    preferenceListeners.delete(listener);
  };
}

function getOrCreateAudioContext(): AudioContext | null {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) {
    return null;
  }

  try {
    if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
      sharedAudioContext = new Ctor();
    }
    return sharedAudioContext;
  } catch {
    return null;
  }
}

/**
 * Unlocks or resumes the Web Audio API context strictly inside a user interaction
 * (e.g., clicking "Confirm Booking"), complying with browser autoplay policies.
 */
export function primeCelebrationAudio(): void {
  if (isCelebrationSoundMuted() || prefersReducedMotion()) {
    return;
  }

  try {
    const ctx = getOrCreateAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  } catch {
    // Audio errors must never block booking
  }
}

/**
 * Synthesizes an original, short (~400ms), tasteful party popper sound via Web Audio API:
 *   1. Crisp filtered burst transient ("pop")
 *   2. Gentle warm ascending sparkle triad
 *
 * Respects user mute preferences and reduced-motion settings, and never throws.
 */
export function playPartyPopperSound(): boolean {
  if (isCelebrationSoundMuted() || prefersReducedMotion()) {
    return false;
  }

  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) {
      return false;
    }

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;

    // 1. Crisp soft "pop" transient using short band-passed white noise
    const sampleRate = ctx.sampleRate || 44100;
    const noiseDuration = 0.085;
    const bufferLength = Math.max(1, Math.floor(sampleRate * noiseDuration));
    const noiseBuffer = ctx.createBuffer(1, bufferLength, sampleRate);
    const channelData = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferLength; i += 1) {
      const decay = Math.pow(1 - i / bufferLength, 2.4);
      channelData[i] = (Math.random() * 2 - 1) * decay;
    }

    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.Q.setValueAtTime(1.1, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.24, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + noiseDuration);

    noiseSource.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noiseSource.start(now);
    noiseSource.stop(now + noiseDuration);

    // 2. Warm low-volume ascending celebratory sparkle notes (C5 -> E5 -> G5 -> C6)
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, index) => {
      const startTime = now + 0.045 + index * 0.048;
      const noteDuration = 0.19;

      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);

      const noteGain = ctx.createGain();
      noteGain.gain.setValueAtTime(0.0001, startTime);
      noteGain.gain.linearRampToValueAtTime(0.075, startTime + 0.015);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + noteDuration);

      osc.connect(noteGain);
      noteGain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + noteDuration + 0.01);
    });

    return true;
  } catch {
    return false;
  }
}

/**
 * Resets cached AudioContext reference (useful in tests when mocking global AudioContext).
 */
export function resetCelebrationAudioForTests(): void {
  sharedAudioContext = null;
}
