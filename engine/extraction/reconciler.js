// Stage 4: Reconciles structured delta updates with confidence-scored prose extraction.

import { parseHealedJson } from './json-healer.js';
import { extractProseEntities } from './entity-extractor.js';

export function reconcileTurnExtraction({ rawReply = '', state = {}, declaredUpdates = [] } = {}) {
  const parsed = parseHealedJson(rawReply);
  const prose = String(rawReply || '').replace(/```(?:json)?[\s\S]*?```/gi, '').replace(/<<<ARCANE_STATE_DELTA>>>[\s\S]*/i, '').trim();
  const entities = extractProseEntities(prose, state);

  const sources = [];
  if (declaredUpdates.length) sources.push('delta_json');
  if (parsed.ok) sources.push(parsed.healed ? 'json_healed' : 'json_strict');
  if (entities.npcs.length || entities.locations.length || entities.gold.length) sources.push('prose_masked');

  const deltaHasGold = declaredUpdates.some(u => (u.type === 'RESOURCE' && u.name === 'gold') || (u.type === 'LOOT' && Number(u.gold) > 0));
  const rejected = [];
  if (deltaHasGold && entities.gold.length) {
    rejected.push({ kind: 'gold_deduped', count: entities.gold.length });
  }
  if (entities.form?.rejected === 'metaphor') {
    rejected.push({ kind: 'form_metaphor' });
  }

  return {
    prose,
    updates: declaredUpdates,
    entities,
    report: {
      sources,
      rejected,
      lowConfidenceSpans: entities.lowConfidenceSpans,
      healed: parsed.healed,
      truncated: parsed.truncated,
    },
  };
}
