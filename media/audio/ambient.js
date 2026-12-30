// Procedural ambient audio. No assets, no network: filtered noise beds plus
// sparse event sounds generated with the Web Audio API.
import { computeAdaptiveAudioMix, computeHrtfCoordinates } from './spatial-foley.js';
let ctx = null;
let master = null;
let targetVolume = 0.5;
let isDucked = false;
let current = null;
let currentId = 'none';
let eventTimer = null;
let unlockBound = false;

function getContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  if (!ctx) {
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = targetVolume;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') {
    if (!unlockBound) {
      unlockBound = true;
      const resume = () => {
        ctx?.resume?.().catch(() => {});
        window.removeEventListener('pointerdown', resume);
        window.removeEventListener('keydown', resume);
      };
      window.addEventListener('pointerdown', resume, { once: true });
      window.addEventListener('keydown', resume, { once: true });
    }
  }
  return ctx;
}

function noiseBuffer(context, seconds = 2, brown = false) {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    if (brown) {
      last = (last + white * 0.02) / 1.02;
      data[i] = last * 3.5;
    } else {
      data[i] = white;
    }
  }
  return buffer;
}

function loopNoise(context, { type = 'lowpass', frequency = 800, q = 0.7, gain = 0.12, brown = false }) {
  const source = context.createBufferSource();
  source.buffer = noiseBuffer(context, 2.5, brown);
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  const volume = context.createGain();
  volume.gain.value = gain;
  source.connect(filter).connect(volume).connect(master);
  source.start();
  return { source, filter, volume };
}

function ping(context, { frequency = 880, duration = 0.15, gain = 0.08, type = 'sine', slide = 0 }) {
  const osc = context.createOscillator();
  const volume = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, context.currentTime);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, frequency + slide), context.currentTime + duration);
  volume.gain.setValueAtTime(0.0001, context.currentTime);
  volume.gain.exponentialRampToValueAtTime(gain, context.currentTime + 0.01);
  volume.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
  osc.connect(volume).connect(master);
  osc.start();
  osc.stop(context.currentTime + duration + 0.02);
}

function build(id) {
  const context = getContext();
  if (!context) return null;
  const layers = [];
  if (id === 'rain') {
    layers.push(loopNoise(context, { type: 'highpass', frequency: 500, gain: 0.1 }));
    layers.push(loopNoise(context, { type: 'lowpass', frequency: 1800, gain: 0.06 }));
  } else if (id === 'forest') {
    layers.push(loopNoise(context, { type: 'lowpass', frequency: 900, gain: 0.05, brown: true }));
    layers.push(loopNoise(context, { type: 'bandpass', frequency: 2400, q: 0.6, gain: 0.015 }));
  } else if (id === 'campfire') {
    layers.push(loopNoise(context, { type: 'lowpass', frequency: 500, gain: 0.08, brown: true }));
  } else if (id === 'dungeon') {
    layers.push(loopNoise(context, { type: 'lowpass', frequency: 250, gain: 0.07, brown: true }));
    const drone = context.createOscillator();
    const droneGain = context.createGain();
    drone.type = 'sine';
    drone.frequency.value = 55;
    droneGain.gain.value = 0.02;
    drone.connect(droneGain).connect(master);
    drone.start();
    layers.push({ source: drone, volume: droneGain });
  } else if (id === 'tavern') {
    layers.push(loopNoise(context, { type: 'bandpass', frequency: 500, q: 0.8, gain: 0.06, brown: true }));
    layers.push(loopNoise(context, { type: 'bandpass', frequency: 1400, q: 0.6, gain: 0.012 }));
  } else if (id === 'scifi') {
    layers.push(loopNoise(context, { type: 'lowpass', frequency: 320, gain: 0.045, brown: true }));
    const synth = context.createOscillator();
    const synthGain = context.createGain();
    synth.type = 'triangle';
    synth.frequency.value = 68;
    synthGain.gain.value = 0.018;
    synth.connect(synthGain).connect(master);
    synth.start();
    layers.push({ source: synth, volume: synthGain });
  } else if (id === 'harbor' || id === 'coast') {
    layers.push(loopNoise(context, { type: 'lowpass', frequency: 420, gain: 0.075, brown: true }));
    layers.push(loopNoise(context, { type: 'bandpass', frequency: 980, q: 0.5, gain: 0.018 }));
  } else if (id === 'cave') {
    layers.push(loopNoise(context, { type: 'lowpass', frequency: 190, gain: 0.065, brown: true }));
  } else if (id === 'desert') {
    layers.push(loopNoise(context, { type: 'bandpass', frequency: 650, q: 0.4, gain: 0.055, brown: true }));
  } else if (id === 'swamp') {
    layers.push(loopNoise(context, { type: 'lowpass', frequency: 520, gain: 0.055, brown: true }));
    layers.push(loopNoise(context, { type: 'bandpass', frequency: 2100, q: 0.8, gain: 0.014 }));
  } else if (id === 'arctic') {
    layers.push(loopNoise(context, { type: 'bandpass', frequency: 1100, q: 0.5, gain: 0.06, brown: true }));
  } else if (id === 'city' || id === 'market') {
    layers.push(loopNoise(context, { type: 'bandpass', frequency: 620, q: 0.7, gain: 0.055, brown: true }));
  } else if (id === 'battlefield') {
    layers.push(loopNoise(context, { type: 'lowpass', frequency: 300, gain: 0.085, brown: true }));
  } else if (id === 'temple') {
    const hum = context.createOscillator();
    const humGain = context.createGain();
    hum.type = 'sine';
    hum.frequency.value = 110;
    humGain.gain.value = 0.016;
    hum.connect(humGain).connect(master);
    hum.start();
    layers.push({ source: hum, volume: humGain });
  }
  return layers;
}

export function resolveAutoAmbient(environment = 'town', weather = 'clear') {
  const w = String(weather || '').toLowerCase();
  if (/rain|storm|downpour/.test(w)) return 'rain';
  if (/snow|blizzard|frost/.test(w)) return 'arctic';
  const e = String(environment || '').toLowerCase();
  if (e === 'scifi') return 'scifi';
  if (e === 'port' || e === 'coastal' || e === 'coast') return 'harbor';
  if (e === 'cave') return 'cave';
  if (e === 'dungeon' || e === 'ruins') return 'dungeon';
  if (e === 'swamp' || e === 'marsh') return 'swamp';
  if (e === 'desert') return 'desert';
  if (e === 'wilderness' || e === 'forest') return 'forest';
  if (e === 'tavern') return 'tavern';
  if (e === 'temple' || e === 'shrine') return 'temple';
  if (e === 'market' || e === 'city') return 'market';
  if (e === 'battlefield') return 'battlefield';
  return 'campfire';
}

function scheduleEvents(id) {
  if (eventTimer) clearInterval(eventTimer);
  eventTimer = null;
  if (!ctx || id === 'none') return;
  eventTimer = setInterval(() => {
    if (!ctx || currentId !== id) return;
    if (id === 'campfire' && Math.random() < 0.7) {
      ping(ctx, { frequency: 120 + Math.random() * 180, duration: 0.05, gain: 0.025, type: 'square' });
    } else if (id === 'forest' && Math.random() < 0.35) {
      ping(ctx, { frequency: 1800 + Math.random() * 900, duration: 0.12, gain: 0.02, type: 'sine', slide: 700 });
    } else if (id === 'dungeon' && Math.random() < 0.25) {
      ping(ctx, { frequency: 700 + Math.random() * 300, duration: 0.35, gain: 0.035, type: 'sine', slide: -400 });
    } else if (id === 'tavern' && Math.random() < 0.4) {
      ping(ctx, { frequency: 900 + Math.random() * 500, duration: 0.08, gain: 0.02, type: 'triangle' });
    } else if (id === 'scifi' && Math.random() < 0.35) {
      ping(ctx, { frequency: 1320 + Math.random() * 440, duration: 0.06, gain: 0.015, type: 'sine' });
    } else if (id === 'harbor' && Math.random() < 0.22) {
      ping(ctx, { frequency: 340 + Math.random() * 40, duration: 0.55, gain: 0.025, type: 'sine', slide: -12 });
    }
  }, 2200);
}

export function setAmbient(id = 'none') {
  currentId = id;
  if (current) {
    for (const layer of current) {
      try { layer.source?.stop?.(); } catch { /* already stopped */ }
      try { layer.source?.disconnect?.(); } catch { /* disconnected */ }
      try { layer.volume?.disconnect?.(); } catch { /* disconnected */ }
    }
    current = null;
  }
  if (eventTimer) {
    clearInterval(eventTimer);
    eventTimer = null;
  }
  if (id === 'none') return;
  const context = getContext();
  if (!context) return;
  context.resume?.().catch(() => {});
  if (master) {
    const dest = isDucked ? targetVolume * 0.35 : targetVolume;
    master.gain.setValueAtTime(0.001, context.currentTime);
    master.gain.linearRampToValueAtTime(dest, context.currentTime + 0.25);
  }
  current = build(id);
  scheduleEvents(id);
}

export function setAmbientVolume(value = 0.5) {
  targetVolume = Math.max(0, Math.min(1, Number(value) || 0));
  const eff = isDucked ? targetVolume * 0.35 : targetVolume;
  if (master && ctx) master.gain.setTargetAtTime(eff, ctx.currentTime, 0.05);
}

export function duckAmbient(ducked = false, { phase = 'build_up', intensity = 0.25 } = {}) {
  isDucked = Boolean(ducked);
  const mix = computeAdaptiveAudioMix({ phase, intensity, speechActive: isDucked });
  const eff = targetVolume * mix.duckGain;
  if (master && ctx) master.gain.setTargetAtTime(eff, ctx.currentTime, 0.08);
  return mix;
}

export function playCharacterLeitmotif(name = 'NPC', { betrayed = false, zone = 'near' } = {}) {
  const context = getContext();
  if (!context || !master) return null;
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  const baseFreq = 260 + (Math.abs(hash) % 180);
  const notes = betrayed ? [baseFreq, baseFreq * 0.94, baseFreq * 0.75] : [baseFreq, baseFreq * 1.25, baseFreq * 1.5];
  const coords = computeHrtfCoordinates(zone, (Math.abs(hash) % 90) - 45, 0);
  notes.forEach((freq, idx) => {
    setTimeout(() => {
      if (ctx) ping(ctx, { frequency: freq, duration: 0.22, gain: 0.035, type: betrayed ? 'sawtooth' : 'triangle' });
    }, idx * 140);
  });
  return { name, betrayed, coords };
}

export function stopAmbient() {
  setAmbient('none');
}
