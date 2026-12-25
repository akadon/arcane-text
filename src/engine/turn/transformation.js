import { rollSavingThrow } from '../../services/dice-engine';
import { effectiveCharacter, saveBonus } from '../../services/equipment';
import { findTransformationStage } from '../../services/transformations';
import { applyEvent } from './events.js';
import { createAnatomyGraph, applyAnatomyMutation } from '../../services/anatomy-graph';

const SPELL_VERBS = ['cast', 'spell', 'fireball', 'bolt', 'hex', 'curse', 'bless', 'heal', 'summon', 'enchant', 'teleport', 'arcane', 'divine', 'channel', 'invoke', 'conjure'];
const REFUSE_TRANSFORM_RE = /\b(?:do not|don't|never|refuse|resist|reject|decline|fight off|ward off|push back)\b/i;
const EMBRACE_RE = /\b(?:embrace|lean into|welcome|surrender to|invite|let the transformation|submit to (?:the )?(?:hex|curse|change|shift|magic)|accept (?:the |this )?(?:\w+\s+){0,2}(?:hex|curse|change|shift|transformation|fox-?fire|form|magic)|drink (?:the |this )?(?:\w+\s+){0,2}(?:potion|elixir|vial|serum|draught|brew))\b/i;

/**
 * Unified Transformation & Identity Defense Policy.
 * Routes combat threat stages and defensive form challenges through one CON/WIS save check.
 * Resisted changes NEVER mutate form, bodyAnatomy, or portrait signature.
 */
export function evaluateTransformationDefense(state, {
  nextForm = '',
  description = '',
  tags = null,
  traitId = '',
  stage = 0,
  command = '',
  requireSave = false,
  random = Math.random,
} = {}) {
  const trimmedForm = String(nextForm || '').trim();
  const isRestore = !trimmedForm || /^(human|baseline|original)$/i.test(trimmedForm);
  const cmdText = String(command || '');
  const embraced = !REFUSE_TRANSFORM_RE.test(cmdText) && EMBRACE_RE.test(cmdText);

  if (!isRestore && requireSave && !embraced) {
    const dc = 11 + Math.min(5, Number(stage) || 0);
    const ability = /nanite|fox|feline|draconic|scale|hex/i.test(`${traitId} ${trimmedForm}`) ? 'con' : 'wis';
    const save = rollSavingThrow({
      character: effectiveCharacter(state),
      ability,
      dc,
      bonus: saveBonus(state),
      proficiencyBonus: state.proficiencyBonus,
      saveProficiencies: state.saveProficiencies,
      random,
    });
    if (save.success) {
      return { applied: false, resisted: true, save, ability, events: [] };
    }
    return { applied: true, resisted: false, save, ability, isRestore: false, nextForm: trimmedForm, description, tags };
  }

  return { applied: true, resisted: false, save: null, ability: null, isRestore, nextForm: isRestore ? '' : trimmedForm, description, tags };
}

function applyFormAndAnatomyEvents(state, events, { nextForm, description, tags, traitName, witnessed }) {
  let next = state;
  const stageMatch = nextForm ? findTransformationStage(nextForm) : null;
  const finalTags = !nextForm
    ? []
    : (tags || stageMatch?.tree?.tags || next.character?.formTags || []);

  next = applyEvent(next, events, 'UPDATE_CHARACTER_FORM', {
    form: nextForm,
    description: description || '',
    tags: finalTags,
  });

  // Sync top-level bodyAnatomy from the same authoritative transformation source
  const baseAnatomy = next.bodyAnatomy || createAnatomyGraph(next.character);
  const nextAnatomy = !nextForm
    ? createAnatomyGraph({ ...next.character, form: '' })
    : applyAnatomyMutation(baseAnatomy, {
      id: `form_${nextForm.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      label: nextForm,
      tags: finalTags,
      coat: description || undefined,
    });
  next = applyEvent(next, events, 'SET_BODY_ANATOMY', nextAnatomy);

  if (nextForm) {
    // Private changes raise personal Corruption only; Church Notoriety rises ONLY when witnessed in populated towns.
    next = applyEvent(next, events, 'ADJUST_CORRUPTION', {
      delta: 1,
      churchNotorietyDelta: witnessed ? 1 : 0,
    });
    if (traitName) {
      next = applyEvent(next, events, 'ADD_SYSTEM', {
        text: witnessed
          ? `👁 Witnessed shift (${nextForm}): Corruption +1, Church Watch +1.`
          : `✦ Unwitnessed shift (${nextForm}): Corruption +1 (distant guards remain unaware).`,
      });
    }
  }
  return next;
}

export { SPELL_VERBS, applyFormAndAnatomyEvents };
