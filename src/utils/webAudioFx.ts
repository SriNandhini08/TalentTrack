let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.45);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Paul Kellet's refined pink-ish noise filter for warm paper/cardstock texture
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.14;
  }
  noiseBuffer = buffer;
  return buffer;
}

/**
 * Layered ASMR flashcard flip:
 * 1) Crisp cardstock brush/whoosh via swept bandpass noise
 * 2) Soft tactile paper thump when the card settles
 * 3) Subtle metallic binder-ring micro-tick
 */
export function playAsmrCardFlipSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const buffer = getPinkNoiseBuffer(ctx);

  // Layer 1: Crisp cardstock glide (bandpass-swept pink noise)
  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.setValueAtTime(1.4, now);
  filter.frequency.setValueAtTime(650, now);
  filter.frequency.exponentialRampToValueAtTime(2800, now + 0.085);
  filter.frequency.exponentialRampToValueAtTime(900, now + 0.21);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.001, now);
  noiseGain.gain.linearRampToValueAtTime(0.28, now + 0.035);
  noiseGain.gain.exponentialRampToValueAtTime(0.08, now + 0.14);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

  noiseSrc.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noiseSrc.start(now);
  noiseSrc.stop(now + 0.24);

  // Layer 2: Soft cardstock settle tap
  const tapOsc = ctx.createOscillator();
  const tapGain = ctx.createGain();
  tapOsc.type = 'triangle';
  tapOsc.frequency.setValueAtTime(190, now + 0.12);
  tapOsc.frequency.exponentialRampToValueAtTime(68, now + 0.185);

  tapGain.gain.setValueAtTime(0.001, now);
  tapGain.gain.setValueAtTime(0.075, now + 0.12);
  tapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

  tapOsc.connect(tapGain);
  tapGain.connect(ctx.destination);
  tapOsc.start(now + 0.115);
  tapOsc.stop(now + 0.2);

  // Layer 3: Subtle metallic binder-ring snap tick
  const ringOsc = ctx.createOscillator();
  const ringGain = ctx.createGain();
  ringOsc.type = 'sine';
  ringOsc.frequency.setValueAtTime(3100, now + 0.045);
  ringOsc.frequency.exponentialRampToValueAtTime(1950, now + 0.07);

  ringGain.gain.setValueAtTime(0.022, now + 0.045);
  ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

  ringOsc.connect(ringGain);
  ringGain.connect(ctx.destination);
  ringOsc.start(now + 0.045);
  ringOsc.stop(now + 0.08);
}

