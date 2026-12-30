// Stage 3: Confidence-scored entity extraction with scenery & metaphor filters.
// Scans ONLY narrator prose (via maskNonNarration) so dialogue quotes never mint gold/items/forms.

import { maskNonNarration } from './quote-masker.js';

function isPlaceFragment(name) {
  return /^(?:sits?|stands?|lies?|hangs?|rests?|was|were|is|are|waits?|holds?|contains?)\s+(?:a|an|the|your|his|her|their|its|my)\s+/i.test(String(name || '').trim());
}

const SCENERY_BLOCKLIST = new Set([
  'lantern', 'altar', 'gate', 'shadow', 'shadows', 'crate', 'crates', 'stair', 'stairs',
  'bell', 'wind', 'statue', 'door', 'wall', 'bridge', 'shrine', 'stone', 'stones',
  'flame', 'flames', 'table', 'chair', 'window', 'market', 'harbor', 'port', 'tavern',
  'moon', 'sun', 'rain', 'fog', 'night', 'dawn', 'dusk', 'morning', 'evening', 'silence',
  'road', 'street', 'square', 'north', 'south', 'east', 'west', 'you', 'she', 'he', 'they',
]);

const METAPHOR_RE = /\b(?:like|as|grin|smile|grace|eyes|reflexes|cunning|swift|quick|sly)\s+(?:a|an|some)?\s*(?:fox|wolf|cat|lynx|dragon|hawk|crow)\b|\b(?:fox|wolf|cat|lynx|dragon)-like\b|\bwolfish\b|\bcatlike\b/i;
const GOLD_EARN_RE = /\b(?:collect|receive|pocket|handed|pays?|paid|earn(?:s|ed)?|found)\b[^.!?\n]{0,40}\b(\d{1,4})\s*(?:gold(?:\s+(?:pieces?|coins?))?|gp)\b/gi;
const SPEAKER_RE = /\b([A-Z][a-z]{2,18}(?:\s+[A-Z][a-z]{2,18})?)\s+(?:says|said|asks|asked|replies|whispers|mutters|calls|nods|smiles|frowns)\b/g;

export function isSceneryNoun(name = '') {
  const words = String(name || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  if (words.every(w => SCENERY_BLOCKLIST.has(w))) return true;
  if (words.length === 1 && SCENERY_BLOCKLIST.has(words[0])) return true;
  return false;
}

export function extractProseEntities(prose = '', state = {}) {
  const masked = maskNonNarration(prose);
  const heroLower = String(state?.character?.name || '').trim().toLowerCase();
  const npcs = [];
  const locations = [];
  const gold = [];
  const lowConfidenceSpans = [];
  const seenNpc = new Set();

  for (const m of masked.matchAll(SPEAKER_RE)) {
    const candidate = m[1].trim();
    const key = candidate.toLowerCase();
    if (key === heroLower || seenNpc.has(key) || isSceneryNoun(candidate) || isPlaceFragment(candidate)) continue;
    seenNpc.add(key);
    npcs.push({ value: candidate, confidence: 0.85, provenance: 'prose_high', evidence: m[0].slice(0, 80) });
  }

  for (const m of masked.matchAll(GOLD_EARN_RE)) {
    const amount = Number(m[1]);
    if (amount > 0 && amount <= 5000) {
      gold.push({ value: amount, confidence: 0.72, provenance: 'prose_low', evidence: m[0].slice(0, 80) });
      lowConfidenceSpans.push({
        kind: 'gold',
        text: m[0].slice(0, 80),
        reason: 'prose_gold_transfer',
        value: amount,
        evidence: m[0].slice(0, 80),
        confidence: 0.72,
      });
    }
  }

  const locMatch = masked.match(/\byou\s+(?:arrive\s+at|reach|step\s+into|enter)\s+(?:the\s+)?([A-Z][A-Za-z0-9'-]+(?:\s+[A-Z][A-Za-z0-9'-]+){0,3})(?=\s+(?:under|amid|as|with|in|before|after|where|while)|[.,;!?\n]|$)/i);
  if (locMatch?.[1]) {
    const loc = locMatch[1].trim();
    if (!isPlaceFragment(loc) && !isSceneryNoun(loc)) {
      locations.push({ value: loc, confidence: 0.82, provenance: 'prose_high', evidence: locMatch[0].slice(0, 80) });
    }
  }

  const isMetaphorOnly = METAPHOR_RE.test(masked) && !/\b(?:your\s+(?:ears|tail|paws|muzzle|claws|wings|scales)|you\s+(?:shift|transform|become))\b/i.test(masked);
  const form = isMetaphorOnly
    ? { value: null, confidence: 0, rejected: 'metaphor' }
    : /\b(?:you\s+(?:shift|transform)\s+into\s+(?:a|an)\s+([a-z -]{3,32}))/i.test(masked)
      ? { value: masked.match(/\b(?:you\s+(?:shift|transform)\s+into\s+(?:a|an)\s+([a-z -]{3,32}))/i)[1].trim(), confidence: 0.65, provenance: 'prose_low' }
      : { value: null, confidence: 0 };

  if (form.value && form.confidence < 0.76) {
    lowConfidenceSpans.push({
      kind: 'form',
      text: form.value,
      reason: 'prose_form_shift',
      value: form.value,
      confidence: form.confidence,
    });
  }

  return { npcs, locations, gold, form, lowConfidenceSpans };
}
