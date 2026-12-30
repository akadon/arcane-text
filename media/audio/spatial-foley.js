/**
 * 4-Bus Web Audio HRTF Spatial Foley & Adaptive Intensity Stems
 * (Volume 2, Frontier 5.3).
 * Computes deterministic 3D panner coordinates for spatial zones, adaptive stem
 * gain mixes from Intensity Director phase, and -9 dB speech ducking curves.
 */

export const AUDIO_BUSES = Object.freeze(['master', 'speech', 'foley_hrtf', 'music_stems']);

export const SPEECH_DUCKING_DB = -9;

export function dbToGain(db) {
  return Number(Math.pow(10, Number(db) / 20).toFixed(4));
}

/**
 * Map a tactical zone (engaged, near, far, distant) and azimuth angle (degrees)
 * to 3D HRTF PannerNode Cartesian coordinates.
 */
export function computeHrtfCoordinates(zone = 'near', azimuthDeg = 0, elevationDeg = 0) {
  const distances = { engaged: 1.0, near: 3.5, far: 8.0, distant: 15.0 };
  const r = distances[String(zone).toLowerCase()] ?? 3.5;
  const az = (Number(azimuthDeg) * Math.PI) / 180;
  const el = (Number(elevationDeg) * Math.PI) / 180;

  return {
    x: Number((r * Math.cos(el) * Math.sin(az)).toFixed(3)),
    y: Number((r * Math.sin(el)).toFixed(3)),
    z: Number((-r * Math.cos(el) * Math.cos(az)).toFixed(3)),
    distance: r,
  };
}

/**
 * Compute adaptive music stem gains (ambient, tension, percussion) from
 * Intensity Director phase & intensity scalar, applying -9 dB ducking during speech.
 */
export function computeAdaptiveAudioMix({
  phase = 'build_up',
  intensity = 0.25,
  speechActive = false,
} = {}) {
  const duckGain = speechActive ? dbToGain(SPEECH_DUCKING_DB) : 1.0;
  const clamp = (v) => Number(Math.max(0, Math.min(1, v)).toFixed(3));

  let ambient = 0.7;
  let tension = clamp(intensity * 0.85);
  let percussion = 0.0;

  if (phase === 'sustain_peak') {
    ambient = 0.35;
    tension = 0.9;
    percussion = clamp(0.65 + intensity * 0.35);
  } else if (phase === 'peak_fade') {
    ambient = 0.55;
    tension = 0.5;
    percussion = 0.25;
  } else if (phase === 'relax') {
    ambient = 0.85;
    tension = 0.1;
    percussion = 0.0;
  }

  return {
    speechActive,
    duckGain,
    buses: {
      speech: 1.0,
      foley_hrtf: clamp(0.85 * duckGain),
      music_stems: {
        ambient: clamp(ambient * duckGain),
        tension: clamp(tension * duckGain),
        percussion: clamp(percussion * duckGain),
      },
    },
  };
}
