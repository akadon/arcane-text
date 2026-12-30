// Aurelia <-> Helios-9 Dual-Realm Context & Atmosphere Lens (pure engine, zero LLM).

import { heroPosture } from './society/witness-identity.js';

const SCIFI_RE = /\b(helios|arcology|synth|cyber|neon|conduit|orbital|clinic|chrome|nanite)\b/i;

export function translateRealmContext(state = {}) {
  const loc = String(state?.currentLocation || 'Aurelia Crossing');
  const node = state?.worldGraph?.nodes?.[loc] || null;
  const env = String(state?.locationEnvironment || node?.environment || '').toLowerCase();
  const isScifi = env === 'scifi'
    || node?.regionStyle === 'scifi_arcology'
    || SCIFI_RE.test(loc);

  if (!isScifi) {
    return {
      realmId: 'fantasy',
      label: 'Aurelia Realm',
      currencyCode: 'gp',
      currencyName: 'Gold',
      rumorSpeed: 'caravan & guild runner pace',
      institutionTone: 'guild charters, tavern gossip & city watch',
      scannerReaction: '',
    };
  }

  const posture = heroPosture(state?.character || {});
  const scannerReaction = posture === 'quadruped'
    ? 'bio-scanners flag an unregistered quadruped anomaly with anomalous neural telemetry'
    : posture === 'ethereal'
      ? 'optical sensors fail to lock onto ethereal mass, logging faint thermal/EM ghosting'
      : posture === 'anthro' || posture === 'kemonomimi'
        ? 'gate scanners log non-baseline bio-signatures and offer splice-clinic verification'
        : 'standard citizen transit telemetry';

  return {
    realmId: 'scifi',
    label: 'Helios-9 Arcology',
    currencyCode: 'cr',
    currencyName: 'Credits',
    rumorSpeed: 'instant holo-feed',
    institutionTone: 'corporate-magitek security & biometric clinics',
    scannerReaction,
  };
}
