// Pure authorization policies for state deltas derived from player intent.
// Keeps resolve-delta.js and commit.js grounded: questions, greetings, refusals,
// and quoted NPC speech never bind the player or authorize rewards/transformations.

import { analyzeScopedSrl } from '../extraction/scope-srl.js';
import { resolvePronounCoref } from '../extraction/coref-lite.js';

export function preprocessPlayerUtterance(command = '', sceneEntities = []) {
  const coref = sceneEntities.length > 0 ? resolvePronounCoref(command, sceneEntities) : { rewritten: command, resolutions: [] };
  const srl = analyzeScopedSrl(coref.rewritten);
  return { rewritten: coref.rewritten, resolutions: coref.resolutions, srl };
}

export function stripQuotedSpeech(text = '') {
  return String(text || '').replace(/[“"][^”"\n]*[”"]/g, ' ');
}

const NEGATION_RE = /\b(?:do not|don't|cannot|can't|won't|will not|refuse|decline|reject|pass on|turn down|no deal|not taking|not accepting|never accept|won't take|leave (?:the |it )?(?:shut|closed))\b/i;
const QUESTION_RE = /\?\s*$|^(?:what|how|why|who|where|when|which|is|are|can|could|would|do|does|did|will|tell me|ask|inquire|wonder)\b|\b(?:i ask|ask (?:about|if|whether|how|what|why|who))\b/i;
const GREETING_RE = /^(?:hello|hi|hey|greetings|good (?:morning|evening|afternoon|day)|morning|nod|smile|wave|shrug|bow)[!. ]*$/i;
const ACCEPT_WORK_RE = /\b(?:accept|sign(?:\s+me\s+up)?|agree(?:\s+to)?|take\s+on|enlist|commit\s+to|undertake|i(?:'ll|\s+will)\s+(?:take|do\s+it|help|look\s+into|check\s+it\s+out|find|track|handle|investigate|go\s+find)|count\s+me\s+in|sounds\s+good|let'?s\s+do\s+it|deal\b|sure,?\s+i(?:'ll|\s+will)|take\s+(?:the\s+|this\s+)?(?:job|contract|quest|delivery|offer))\b/i;
const TRANSFER_RE = /\b(?:collect|claim|take (?:the |this )?(?:purse|coins|gold|reward|bounty|payment|pouch|loot|bag)|pick up|buy|sell|trade|purchase|pay|hand over|receive|turn in|loot|open (?:the )?(?:chest|cache|crate|box|strongbox)|borrow)\b/i;
const SPEND_RE = /\b(?:pay|buy|purchase|bribe|tip|donate|wager|bet|spend|hire|rent|charter|toll|ferry|drop|give|hand)\b/i;
const TRAVEL_RE = /\b(?:travel|head|go|walk|ride|sail|cross|enter|leave|return|journey|follow|climb|descend|step into|move to|slip into|visit|approach|flee|retreat|run)\b/i;
const TIME_RE = /\b(?:wait|sleep|rest|camp|dawn|morning|night|evening|afternoon|hours|until|stay|spend the|work|unload|travel|journey|watch|keep watch)\b/i;
const SMALL_TALK_RE = /\b(?:ask|greet|say|hello|talk|chat|wave|look|question|approach|listen|speak)\b/i;
const EXPOSURE_ACTION_RE = /\b(?:transform|change my form|morph|shapeshift|shift (?:form|into)|embrace (?:the )?(?:\w+\s+){0,3}(?:hex|curse|change|shift|transformation|fox-?fire|magic)|curse|dispel|hex|revert|inject|potion|elixir|serum|vial|venom|ritual|ward|rune)\b/i;
const REFUSE_EXPOSURE_RE = /\b(?:leave (?:the |it )?(?:case |box |cylinder |latch )?(?:shut|closed)|not opening|do not open|don't open)\b/i;

export function classifyPlayerSpeechAct(command = '', { isOpening = false, guidedMode = false } = {}) {
  const unquoted = stripQuotedSpeech(command).trim();
  const srl = analyzeScopedSrl(unquoted);
  const srlNegatedOnly = srl.hasNegation && !srl.hasAssertedMutation;
  const srlHypotheticalOnly = srl.hasHypothetical && !srl.hasAssertedMutation;
  const isNegated = !guidedMode && (NEGATION_RE.test(unquoted) || srlNegatedOnly || srlHypotheticalOnly);
  const isQuestion = !guidedMode && QUESTION_RE.test(unquoted);
  const isPureGreeting = !guidedMode && GREETING_RE.test(unquoted);
  const acceptsWork = Boolean(guidedMode) || (!isNegated && !isQuestion && !isPureGreeting && ACCEPT_WORK_RE.test(unquoted));
  const hasTransferIntent = Boolean(guidedMode) || (!isNegated && !isQuestion && !isPureGreeting && TRANSFER_RE.test(unquoted));
  const hasPaymentSpendIntent = Boolean(guidedMode) || (!isNegated && !isQuestion && !isPureGreeting && SPEND_RE.test(unquoted));
  const hasTravelIntent = Boolean(guidedMode) || (!isPureGreeting && !isQuestion && TRAVEL_RE.test(unquoted));
  const hasTimeIntent = Boolean(guidedMode) || (!isPureGreeting && !isQuestion && TIME_RE.test(unquoted));
  const smallTalk = !guidedMode && (
    isOpening
    || isPureGreeting
    || isQuestion
    || isNegated
    || (SMALL_TALK_RE.test(unquoted) && !hasTransferIntent && !acceptsWork)
  );
  return {
    isNegated,
    isQuestion,
    isPureGreeting,
    acceptsWork,
    hasTransferIntent,
    hasPaymentSpendIntent,
    hasTravelIntent,
    hasTimeIntent,
    smallTalk,
  };
}

export function isTransformationExposureAllowed({ command = '', isOpening = false, guidedMode = false, committedState = {} } = {}) {
  if (guidedMode) return true;
  if (isOpening) return false;
  if (committedState.combat?.active && committedState.combat?.threatTrait) return true;
  if (committedState.flags?.cylinder_hex_exposed || (committedState.pendingDefenses || []).length > 0) return true;
  const unquoted = stripQuotedSpeech(command).trim();
  if (REFUSE_EXPOSURE_RE.test(unquoted)) return false;
  return EXPOSURE_ACTION_RE.test(unquoted);
}
