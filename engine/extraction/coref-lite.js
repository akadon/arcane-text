/**
 * Lightweight Rule-Based Pronoun & Entity Coreference Resolver (Volume 2, Frontier 4.1).
 * Resolves he/him/his, she/her/hers, they/them/their, and it/its against
 * recently salient scene entities with gender/category agreement and recency decay.
 */

const PRONOUN_GROUPS = Object.freeze({
  he: 'masc',
  him: 'masc',
  his: 'masc',
  himself: 'masc',
  she: 'fem',
  her: 'fem',
  hers: 'fem',
  herself: 'fem',
  they: 'plural_or_neutral',
  them: 'plural_or_neutral',
  their: 'plural_or_neutral',
  it: 'object',
  its: 'object',
});

function matchesPronoun(entity, group) {
  const gender = String(entity.gender || 'neutral').toLowerCase();
  const kind = String(entity.kind || 'npc').toLowerCase();
  if (group === 'object') return kind === 'item' || kind === 'object' || kind === 'location';
  if (group === 'masc') return gender === 'masc' || gender === 'male' || gender === 'he';
  if (group === 'fem') return gender === 'fem' || gender === 'female' || gender === 'she';
  if (group === 'plural_or_neutral') return kind === 'npc' || kind === 'group';
  return false;
}

/**
 * Resolve pronouns in text against ordered scene entities (most salient / recent first).
 */
export function resolvePronounCoref(text = '', entities = []) {
  const resolved = [];
  const ordered = [...entities].sort((a, b) => Number(b.salience || 0) - Number(a.salience || 0));
  const regex = /\b(he|him|his|himself|she|her|hers|herself|they|them|their|it|its)\b/gi;

  const rewritten = String(text || '').replace(regex, (match) => {
    const lower = match.toLowerCase();
    const group = PRONOUN_GROUPS[lower];
    const antecedent = ordered.find((ent) => matchesPronoun(ent, group));
    if (!antecedent) return match;
    resolved.push({ pronoun: match, referent: antecedent.name, entityId: antecedent.id || antecedent.name });
    if (lower === 'his' || lower === 'her' || lower === 'their' || lower === 'its') {
      return `${antecedent.name}'s`;
    }
    return antecedent.name;
  });

  return {
    original: text,
    rewritten,
    resolutions: resolved,
  };
}
