import { isFullFeralForm } from '../../media/comfy/render-profiles.js';
import { maskNonNarration } from '../extraction/quote-masker.js';

const directName = /^(?:\/name|rename (?:me|myself|my character)(?: to)?|call me|my (?:new )?name is|i go by)\s+["“]?([\p{L}][\p{L}'’-]*(?: [\p{L}][\p{L}'’-]*){0,2})["”!.]*$/iu;
const selfNamingRequest = /\b(?:give me (?:a )?(?:new )?name(?!\s+for\b)|name me\b|rename me\b|new name for (?:me|myself|my character)\b|what (?:will|would) (?:you|he|she|they) call me\b)/i;
const feralPetNamingRequest = /\bnew name for the pet\b/i;
const NEGATED_RENAME_RE = /\b(?:do not|don't|never|stop|won't|refuse to)\s+(?:rename|call|name)\b/i;
const NON_NAME_WORDS = /^(?:a|an|the|when|if|back|tomorrow|boat|ship|foot|horse|carriage|cart|rail|road|night|day|dawn|dusk|myself|alone|here|there|stealth|magic|force)\b/i;
const quotedName = /["“]([\p{Lu}][\p{L}'’-]{1,28})[,.!]?["”]/gu;
const bodyCue = /\b(?:you (?:come up|wake|stand|land|pad|walk|run|move|trot|crawl|fall|drop|stumble|are)\b[^.!?\n]{0,48}\b(?:on|onto|to) (?:all )?four (?:paws|legs)|your four (?:paws|legs)|your quadrupedal body)\b/i;
const upright = /\b(?:you (?:are|become|stand) (?:human|bipedal|humanoid|upright on two legs) again|your paws (?:change|turn) back into hands)\b/i;

export function heroIsFeral(hero = {}) {
  if (hero.bodyPreference === 'upright') return false;
  if (hero.bodyPreference === 'feral') return true;
  if (hero.storyBody === 'upright') return false;
  return hero.storyBody === 'feral' || isFullFeralForm(hero.form) ||
    /\b(?:quadruped(?:al)?|four-legged|on all fours)\b/i.test(hero.formDescription || '');
}

export function namePatch(hero, name) {
  return { name, formerNames: [...new Set([...(hero.formerNames || []), hero.name])].filter(n => n && n !== name).slice(-5) };
}

// A name spoken by an NPC by itself is not a rename. Require an explicit player cue.
export function followIdentity(hero, command, prose, mode, formChanged = false) {
  const cmd = String(command || '').trim().replace(/^\(|\)$/g, '').trim();
  const next = { ...hero };
  let name = NEGATED_RENAME_RE.test(cmd) ? undefined : directName.exec(cmd)?.[1];
  if (name && NON_NAME_WORDS.test(name)) name = undefined;
  const asksForRename = selfNamingRequest.test(cmd) || (heroIsFeral(hero) && feralPetNamingRequest.test(cmd));
  if (!name && !NEGATED_RENAME_RE.test(cmd) && asksForRename) {
    const candidates = [...prose.matchAll(quotedName)].map(m => m[1])
      .filter(n => !/^(?:yes|no|wait|look|come|here|there|fine|good|stay|stop|please|enough|now|never|mine|right|run|listen)$/i.test(n));
    if (new Set(candidates).size === 1) name = candidates[0];
  }
  if (name && name !== hero.name && name.length <= 36) Object.assign(next, namePatch(hero, name));
  if (formChanged && (!hero.form || /^(human|original|normal|true|mortal)$/i.test(hero.form))) delete next.storyBody;
  const narrationOnly = maskNonNarration(prose);
  if (upright.test(narrationOnly)) next.storyBody = 'upright';
  else if (bodyCue.test(narrationOnly) || (mode === 'feral' && /\b(?:fox|wolf|kitsune|vixen|lynx|wyvern|animal|feral|beast|dragon|cat|hound)\b/i.test(hero.form || hero.race))) next.storyBody = 'feral';
  return next;
}

// Repair legacy saves once, using completed scenes only. Never edit historical text.
export function restoreIdentity(hero, history = []) {
  if (hero.identityVersion) return hero;
  let next = { ...hero, identityVersion: 1 };
  let command = '';
  for (const entry of history) {
    if (entry.type === 'action') command = entry.text || '';
    if (entry.type !== 'narration') continue;
    const updated = followIdentity(next, command, entry.text || '', entry.imageMode);
    if (updated.name !== next.name && !directName.test(command) && !history.some(other =>
      other.type === 'action' && String(other.text).toLowerCase().split(/[^\p{L}’-]+/u).includes(updated.name.toLowerCase()))) {
      updated.name = next.name;
      updated.formerNames = next.formerNames;
    }
    next = updated;
    command = '';
  }
  return next;
}
