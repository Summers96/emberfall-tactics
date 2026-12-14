// Tiny WebAudio synth for UI ticks, footsteps, steel and spellfire.
// No audio assets: every sound is a few oscillators and a noise burst.
// The context is created lazily on the first user gesture, as browsers
// require, and everything is mutable with the M key or the speaker button.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.1, filterFreq = 1200, delay = 0) {
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.06); },
  move() { noise(0.08, 0.04, 500); },
  confirm() { tone(523, 0.09, 'triangle', 0.08); tone(784, 0.12, 'triangle', 0.08, null, 0.07); },
  cancel() { tone(330, 0.1, 'triangle', 0.06, 220); },
  sword() { noise(0.16, 0.14, 2600); tone(1180, 0.12, 'square', 0.03, 640); },
  bow() { noise(0.12, 0.08, 1800); tone(880, 0.14, 'sine', 0.05, 440); },
  fire() { noise(0.35, 0.16, 700); tone(160, 0.35, 'sawtooth', 0.05, 60); },
  heal() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'sine', 0.07, null, i * 0.08)); },
  hurt() { tone(196, 0.16, 'square', 0.07, 130); },
  miss() { noise(0.14, 0.06, 3200); },
  crit() { noise(0.25, 0.18, 3000); tone(1568, 0.25, 'square', 0.05, 784); },
  death() { tone(392, 0.5, 'triangle', 0.1, 98); noise(0.4, 0.08, 400); },
  turn() { tone(440, 0.1, 'triangle', 0.06); tone(587, 0.14, 'triangle', 0.06, null, 0.09); },
  victory() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.4, 'triangle', 0.1, null, i * 0.14)); },
  defeat() { [392, 370, 349, 311].forEach((f, i) => tone(f, 0.45, 'triangle', 0.1, null, i * 0.18)); },
};
