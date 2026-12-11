import type { SoundId, SoundTrigger } from './soundMap';

/** Reusable Web Audio buffers/curves allocated once per `AudioContext`. */
export interface SynthResources {
  readonly noiseBuffer: AudioBuffer;
  readonly smashDistortionCurve: Float32Array<ArrayBuffer>;
}

const NOISE_DURATION_S = 2.6;
const DISTORTION_SAMPLES = 256;

function buildDistortionCurve(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(DISTORTION_SAMPLES);
  const k = 18;
  for (let i = 0; i < DISTORTION_SAMPLES; i += 1) {
    const x = (i * 2) / DISTORTION_SAMPLES - 1;
    curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

/** Pre-allocate the shared white-noise buffer and soft-clipping curve for `ctx`. */
export function createSynthResources(ctx: AudioContext): SynthResources {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * NOISE_DURATION_S));
  const noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  // Deterministic LCG avoids Math.random and produces clean white noise in [-1, 1].
  let state = 0x12345678;
  for (let i = 0; i < sampleCount; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    data[i] = (state / 0xffffffff) * 2 - 1;
  }
  return {
    noiseBuffer,
    smashDistortionCurve: buildDistortionCurve(),
  };
}

function connectWithPan(
  ctx: AudioContext,
  destination: AudioNode,
  pan: number,
  gain: number,
): AudioNode {
  const levelGain = ctx.createGain();
  levelGain.gain.value = gain;

  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    levelGain.connect(panner);
    panner.connect(destination);
  } else {
    levelGain.connect(destination);
  }
  return levelGain;
}

function playNoiseBurst(
  ctx: AudioContext,
  resources: SynthResources,
  out: AudioNode,
  t0: number,
  durS: number,
  filterType: BiquadFilterType,
  freqStartHz: number,
  freqEndHz: number,
  q: number,
  peakGain: number,
): void {
  const src = ctx.createBufferSource();
  src.buffer = resources.noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(freqStartHz, t0);
  if (freqEndHz !== freqStartHz) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEndHz), t0 + durS);
  }

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.006, durS * 0.25));
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + durS);

  src.connect(filter);
  filter.connect(env);
  env.connect(out);
  src.start(t0);
  src.stop(t0 + durS + 0.01);
}

function playTone(
  ctx: AudioContext,
  out: AudioNode,
  t0: number,
  durS: number,
  type: OscillatorType,
  freqStartHz: number,
  freqEndHz: number,
  peakGain: number,
): void {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStartHz, t0);
  if (freqEndHz !== freqStartHz) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEndHz), t0 + durS);
  }

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.005, durS * 0.2));
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + durS);

  osc.connect(env);
  env.connect(out);
  osc.start(t0);
  osc.stop(t0 + durS + 0.01);
}

function playSmash(
  ctx: AudioContext,
  resources: SynthResources,
  out: AudioNode,
  t0: number,
): void {
  const shaper = ctx.createWaveShaper();
  shaper.curve = resources.smashDistortionCurve;
  shaper.oversample = '2x';
  shaper.connect(out);

  // Noise highpass 2 kHz, 25 ms + sine 1.8 kHz fast decay 40 ms + slight distortion
  playNoiseBurst(ctx, resources, shaper, t0, 0.03, 'highpass', 2000, 1400, 0.9, 0.85);
  playTone(ctx, shaper, t0, 0.045, 'sine', 1800, 420, 0.7);
}

function playSqueak(ctx: AudioContext, out: AudioNode, t0: number): void {
  const durS = 0.12;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(2600, t0);
  osc.frequency.linearRampToValueAtTime(3400, t0 + durS * 0.7);
  osc.frequency.linearRampToValueAtTime(2950, t0 + durS);

  const lfo = ctx.createOscillator();
  lfo.frequency.value = 25;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 110;
  lfo.connect(lfoGain);
  lfoGain.connect(osc.frequency);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(0.32, t0 + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + durS);

  osc.connect(env);
  env.connect(out);
  osc.start(t0);
  lfo.start(t0);
  osc.stop(t0 + durS + 0.01);
  lfo.stop(t0 + durS + 0.01);
}

function playWhistle(ctx: AudioContext, out: AudioNode, t0: number): void {
  const durS = 0.45;
  const oscA = ctx.createOscillator();
  const oscB = ctx.createOscillator();
  oscA.type = 'sine';
  oscB.type = 'sine';
  oscA.frequency.setValueAtTime(2800, t0);
  oscB.frequency.setValueAtTime(3100, t0);

  const trem = ctx.createOscillator();
  trem.frequency.value = 30;
  const tremDepth = ctx.createGain();
  tremDepth.gain.value = 0.12;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(0.28, t0 + 0.02);
  env.gain.setValueAtTime(0.25, t0 + durS - 0.07);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + durS);

  trem.connect(tremDepth);
  tremDepth.connect(env.gain);

  oscA.connect(env);
  oscB.connect(env);
  env.connect(out);

  oscA.start(t0);
  oscB.start(t0);
  trem.start(t0);
  oscA.stop(t0 + durS + 0.01);
  oscB.stop(t0 + durS + 0.01);
  trem.stop(t0 + durS + 0.01);
}

function playApplause(
  ctx: AudioContext,
  resources: SynthResources,
  out: AudioNode,
  t0: number,
): void {
  const durS = 2.5;
  const src = ctx.createBufferSource();
  src.buffer = resources.noiseBuffer;

  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.value = 2200;
  bandpass.Q.value = 0.7;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(0.45, t0 + 0.12);
  // Subtle clap pulse modulation across 2.5 s
  for (let i = 1; i <= 14; i += 1) {
    const pulseT = t0 + i * 0.15;
    if (pulseT < t0 + durS - 0.3) {
      const amp = (0.32 + ((i * 7) % 5) * 0.04) * (1 - i / 18);
      env.gain.linearRampToValueAtTime(amp, pulseT);
    }
  }
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + durS);

  src.connect(bandpass);
  bandpass.connect(env);
  env.connect(out);
  src.start(t0);
  src.stop(t0 + durS + 0.02);
}

const SOUND_DISPATCH: Record<
  SoundId,
  (ctx: AudioContext, resources: SynthResources, out: AudioNode, t0: number) => void
> = {
  swing: (ctx, res, out, t0) =>
    playNoiseBurst(ctx, res, out, t0, 0.12, 'bandpass', 400, 2500, 1.4, 0.35),
  hit_smash: playSmash,
  hit_normal: (ctx, res, out, t0) => {
    playNoiseBurst(ctx, res, out, t0, 0.035, 'bandpass', 1200, 900, 1.1, 0.6);
    playTone(ctx, out, t0, 0.05, 'sine', 900, 320, 0.5);
  },
  hit_soft: (ctx, res, out, t0) => {
    playNoiseBurst(ctx, res, out, t0, 0.04, 'lowpass', 600, 350, 0.9, 0.45);
    playTone(ctx, out, t0, 0.035, 'sine', 380, 200, 0.22);
  },
  squeak: (ctx, _res, out, t0) => playSqueak(ctx, out, t0),
  net: (ctx, res, out, t0) => {
    playNoiseBurst(ctx, res, out, t0, 0.08, 'lowpass', 300, 180, 1.0, 0.65);
    playTone(ctx, out, t0, 0.06, 'sawtooth', 140, 85, 0.18);
  },
  land: (ctx, res, out, t0) =>
    playNoiseBurst(ctx, res, out, t0, 0.022, 'lowpass', 800, 320, 0.8, 0.32),
  whistle: (ctx, _res, out, t0) => playWhistle(ctx, out, t0),
  applause: playApplause,
  ui_click: (ctx, _res, out, t0) => playTone(ctx, out, t0, 0.018, 'sine', 1000, 780, 0.24),
  item_spawn: (ctx, _res, out, t0) => {
    playTone(ctx, out, t0, 0.075, 'sine', 600, 600, 0.28);
    playTone(ctx, out, t0 + 0.075, 0.075, 'sine', 900, 900, 0.32);
  },
  item_pickup: (ctx, _res, out, t0) => {
    playTone(ctx, out, t0, 0.065, 'sine', 800, 800, 0.28);
    playTone(ctx, out, t0 + 0.065, 0.065, 'sine', 1000, 1000, 0.3);
    playTone(ctx, out, t0 + 0.13, 0.07, 'sine', 1300, 1300, 0.34);
  },
  item_use: (ctx, res, out, t0) => {
    playNoiseBurst(ctx, res, out, t0, 0.25, 'bandpass', 300, 1500, 1.8, 0.65);
    playTone(ctx, out, t0, 0.2, 'sine', 420, 1100, 0.22);
  },
};

/** Schedule one synthesized SFX onto `destination` at `ctx.currentTime + trigger.delayS`. */
export function playSynthSound(
  ctx: AudioContext,
  resources: SynthResources,
  destination: AudioNode,
  trigger: Readonly<SoundTrigger>,
): void {
  const out = connectWithPan(ctx, destination, trigger.pan, trigger.gain);
  const t0 = ctx.currentTime + Math.max(0, trigger.delayS);
  SOUND_DISPATCH[trigger.id](ctx, resources, out, t0);
}
