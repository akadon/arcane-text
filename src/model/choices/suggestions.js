import {
  textOf, normalize, pushCandidate, forbiddenTextPool, keyFor,
  isStallingChoice, matchesForbidden, normalizeCheck, iconFor,
} from './comparison.js';
import { isPlaceFragment, mentionsName } from '../../services/narrative-parser.js';
import { getConnectedLocations } from '../../services/world-graph';
import { KEYWORD_CHOICES, FORWARD_CHOICES } from './catalog.js';
import { buildActionSpec } from '../../services/action-spec';
import { heroIsFeral } from '../../services/hero-continuity.js';

function contextCandidates(state, narrative) {
  const text = textOf(state, narrative);
  const lower = text.toLowerCase();
  const location = isPlaceFragment(state.currentLocation) ? '' : normalize(state.currentLocation, 80);
  const candidates = [];
  const checks = new Set();
  const add = (candidate) => pushCandidate(candidates, candidate, checks);

  const hpPct = (state.character?.hp || 0) / Math.max(1, state.character?.maxHp || 1);
  if (hpPct <= 0.3) {
    add({ icon: '🧪', label: 'Find a healing draught', command: 'search urgently for a healing draught or aid', check: 'medicine' });
    add({ icon: '🏕', label: 'Break off and reach cover', command: 'pull back to defensible cover to tend your wounds', check: 'survival' });
    add({ icon: '🚪', label: 'Slip away before this worsens', command: 'slip out of danger before the threat closes in', check: 'stealth' });
  }

  if (state.sceneType === 'combat' || state.combat?.active) {
    const enemy = (state.combat?.enemies || []).find(e => !e.defeated && e.hp > 0);
    const enemyName = enemy?.name || 'the foe';
    const trait = state.combat?.threatTrait;
    if (trait?.formTarget && (state.combat?.threatStage || 0) > 0) {
      add({ icon: '🐾', label: `Lean into the ${trait.formTarget} instincts`, command: `embrace the shifting ${trait.formTarget} instincts to outmaneuver ${enemyName}`, check: 'acrobatics' });
      add({ icon: '🎭', label: `Turn ${enemyName}’s hex into a gamble`, command: `play along with ${enemyName}’s ${trait.name} to catch them off guard or force a deal`, check: 'deception' });
      add({ icon: '⚔', label: `Strike ${enemyName}’s focus directly`, command: `strike hard at ${enemyName} to disrupt their ${trait.name}`, check: 'athletics' });
    } else if (trait) {
      add({ icon: '⚔', label: `Disrupt ${enemyName}’s ${trait.name}`, command: `charge in and disrupt ${enemyName} before their ${trait.name} locks in`, check: 'athletics' });
      add({ icon: '💬', label: `Parley or bluff ${enemyName}`, command: `talk fast and strike a risky bargain or bluff with ${enemyName}`, check: 'persuasion' });
      add({ icon: '✨', label: `Turn the terrain or hex against them`, command: `exploit the environment or twist ${enemyName}’s own trick back on them`, check: 'arcana' });
    } else {
      add({ icon: '⚔', label: `Strike ${enemyName} decisively`, command: `strike ${enemyName} with everything you have`, check: 'attack' });
      add({ icon: '🎭', label: `Outwit or bargain with ${enemyName}`, command: `feint, bluff, or turn the tables on ${enemyName}`, check: 'deception' });
      add({ icon: '🤸', label: `Use the terrain to break free`, command: `leap over cover and flip the positioning against ${enemyName}`, check: 'acrobatics' });
    }
  }

  // Put the last exchange before travel, the world seed and unrelated quests.
  const ending = text.slice(-850);
  const speaker = (state.codex?.npcs || [])
    .filter(npc => npc?.name !== state.character?.name && mentionsName(ending, npc?.name))
    .sort((a, b) => ending.lastIndexOf(b.name) - ending.lastIndexOf(a.name))[0];
  const detail = [...ending.matchAll(/\b(rope|tracks|footprints|letter|ledger|crate|box|seal|key|jar|dish|collar|lock|note|map|cart|package|wound|ribbon|bottle|wire|token|stain|prints|chest|lantern|pouch|coin|amulet|ring|scroll|blade|sword|book|flask|contract|necklace|parcel|mark|cylinder)\b/gi)].at(-1)?.[0].toLowerCase();
  const path = [...ending.matchAll(/\b(staircase|stairs?|trail|road|path|passage|bridge|gate|tunnel|corridor|doorway|ladder|alley)\b/gi)].at(-1)?.[0].toLowerCase();
  if (speaker) {
    const topic = detail ? `the ${detail}` : 'what just happened';
    add({ label: `Ask ${speaker.name} about ${topic}`, command: `ask ${speaker.name} about ${topic}`, check: 'free' });
  }
  if (detail) add({ label: `Examine the ${detail}`, command: `inspect the ${detail} closely for signs of recent use or damage`, check: 'investigation' });
  if (path) add({ label: `Check the ${path} ahead`, command: `check where the ${path} leads from here`, check: 'perception' });
  if (speaker && !detail) add({ label: `Read ${speaker.name}'s reaction`, command: `study ${speaker.name}'s expression and tone`, check: 'insight' });

  const nearbyNodes = getConnectedLocations(state.worldGraph, location)
    .map(name => state.worldGraph?.nodes?.[name])
    .filter(n => n && n.status !== 'unseen' && !isPlaceFragment(n.name));
  if (nearbyNodes.length > 0 && state.sceneType !== 'combat' && !state.combat?.active) {
    const dest = nearbyNodes[0];
    add({
      icon: dest.environment === 'scifi' ? '⚡' : dest.environment === 'cave' ? '🕳' : '🧭',
      label: `Set out for ${dest.name}`,
      command: `travel to ${dest.name}`,
      check: 'survival',
    });
  }

  if (state.storyShift?.text) {
    add({ icon: '🧵', label: 'Follow the new chronicle lead', command: 'follow the new thread and act on what just changed', check: 'investigation' });
    add({ icon: '🛡', label: 'Secure your position now', command: 'rally and defend what matters before the fallout hits', check: 'defense' });
    add({ icon: '🧭', label: 'Cut losses and push elsewhere', command: 'cut your losses and move toward safer or higher ground', check: 'survival' });
  }

  const quest = (state.quests?.active || [])[0];
  if (quest?.title) {
    add({ icon: '🎯', label: `Advance “${quest.title}”`, command: `push forward on the quest ${quest.title}`, check: 'investigation' });
  }

  const seed = state.story?.seed || {};
  if (seed.artifact && lower.includes(seed.artifact.toLowerCase())) {
    add({ icon: '✨', label: `Seek ${seed.artifact}`, command: `follow any sign pointing toward ${seed.artifact}`, check: 'arcana' });
  }
  if (seed.faction && lower.includes(seed.faction.toLowerCase())) {
    add({ icon: '🏴', label: `Seek out ${seed.faction}`, command: `track down a contact from ${seed.faction}`, check: 'persuasion' });
  }

  for (const group of KEYWORD_CHOICES) {
    if (!group.pattern.test(text)) continue;
    for (const choice of group.choices) add(choice);
  }

  const items = (state.inventory || [])
    .filter(item => item?.identified !== false && item?.name && lower.includes(String(item.name).toLowerCase()))
    .slice(0, 2);
  for (const item of items) {
    add({ icon: '🎒', label: `Use ${item.name} here`, command: `put ${item.name} to direct use on the scene`, check: 'investigation' });
  }

  if (/cave|dungeon|crypt|tomb|mine|underworld/i.test(location)) {
    add({ icon: '🔥', label: 'Push deeper into the next chamber', command: 'carry your light forward into the next chamber', check: 'survival' });
    add({ icon: '🧱', label: 'Open a hidden seam or shortcut', command: 'find and trigger a hidden seam or side tunnel', check: 'investigation' });
    add({ icon: '👣', label: 'Slip past into the deeper dark', command: 'move silently ahead into the deeper passage', check: 'stealth' });
  } else if (/town|city|market|tavern|temple|shop|square|port/i.test(location)) {
    add({ icon: '👂', label: 'Track down a fresh rumor lead', command: 'seek out an informant or rumor that opens a new lead', check: 'social' });
    add({ icon: '🪙', label: 'Head to the market or tavern', command: 'move to the nearest market stall or tavern for supplies and news', check: 'exploration' });
    add({ icon: '🚪', label: 'Leave the district for the road', command: 'head out toward the gates or the next district', check: 'survival' });
  }

  if (location && location !== 'Unknown') {
    add({ icon: '🧭', label: `Leave ${location} and push on`, command: `depart ${location} and press forward along the next route`, check: 'survival' });
    add({ icon: '👣', label: `Infiltrate past ${location}`, command: `slip past the main route around ${location} to advance`, check: 'stealth' });
  }

  if (/\b(choose|decide|hesitate|offer|bargain|deal)\b/i.test(lower)) {
    add({ icon: '💬', label: 'Seal the deal on your terms', command: 'set your terms and commit to the bargain', check: 'persuasion' });
    add({ icon: '👁', label: 'Call their bluff right now', command: 'expose what they really want and force their hand', check: 'insight' });
  }

  // Corruption intrusive shortcuts & disciplined counter-options when corruption >= 3
  const corruptionLevel = Number(state.corruption?.level) || 0;
  if (corruptionLevel >= 3) {
    add({ icon: '🩸', label: 'Give in to the feral pulse', command: 'let the corruption surge through your instincts to seize an immediate reckless edge', check: 'intimidation' });
    add({ icon: '🛡', label: 'Master the creeping hex', command: 'steady your breath and force the corruption back under calm discipline', check: 'insight' });
  }

  // Class Discovery Lens tailored fallback
  const cls = String(state.character?.class || '').toLowerCase();
  if (heroIsFeral(state.character) && state.sceneType !== 'combat' && !state.combat?.active) {
    add({ icon: '🐾', label: 'Follow the freshest scent trail', command: 'drop low and follow the sharpest scent trail nearby', check: 'survival' });
    add({ icon: '🌿', label: 'Slip through a narrow gap', command: 'squeeze silently through a low gap or under cover on all fours', check: 'stealth' });
  } else if (/spirit|disembodied|ghost/i.test(state.character?.form || '') && state.sceneType !== 'combat' && !state.combat?.active) {
    add({ icon: '✨', label: 'Drift unseen to eavesdrop', command: 'drift silently as a spirit to watch and listen without touching anything', check: 'stealth' });
  }
  if (cls === 'mage' || cls === 'warlock') {
    add({ icon: '✨', label: 'Trace the hidden ley-seam', command: 'probe the scene for lingering arcane residue or pact wards', check: 'arcana' });
  } else if (cls === 'rogue') {
    add({ icon: '🪄', label: 'Spot the hidden dead-drop', command: 'check blind spots, loose latches, and smuggling marks nearby', check: 'sleight_of_hand' });
  } else if (cls === 'ranger') {
    add({ icon: '🐾', label: 'Read fresh scent & tracks', command: 'read the freshest footprints, broken twigs, and lingering scents', check: 'survival' });
  } else if (cls === 'cleric') {
    add({ icon: '⛪', label: 'Sense hexes or broken oaths', command: 'test the aura here for concealed curses, shrines, or false vows', check: 'religion' });
  }

  for (const choice of FORWARD_CHOICES) add(choice);
  return candidates;
}

export function fallbackActionChoices(state = {}, narrative = '', previous = state.actionChoices || []) {
  const pool = forbiddenTextPool(state, previous);
  const checks = new Set();
  const commands = new Set();
  const result = [];

  for (const candidate of contextCandidates(state, narrative)) {
    const commandKey = keyFor(candidate.command);
    if (!commandKey || commands.has(commandKey)) continue;
    if (isStallingChoice(candidate.command) || isStallingChoice(candidate.label)) continue;
    if (matchesForbidden(candidate, pool)) continue;
    if (candidate.check && checks.has(candidate.check)) continue;
    result.push(candidate);
    commands.add(commandKey);
    if (candidate.check) checks.add(candidate.check);
    if (result.length === 3) return result.map((c, idx) => buildActionSpec(c, state, idx));
  }

  for (const candidate of FORWARD_CHOICES) {
    const commandKey = keyFor(candidate.command);
    if (!commandKey || commands.has(commandKey)) continue;
    if (matchesForbidden(candidate, pool)) continue;
    const check = normalizeCheck(candidate.check, candidate.command);
    if (check && checks.has(check)) continue;
    result.push({ ...candidate, check });
    commands.add(commandKey);
    if (check) checks.add(check);
    if (result.length === 3) return result.map((c, idx) => buildActionSpec(c, state, idx));
  }

  const location = normalize(state.currentLocation, 50) || 'here';
  const emergency = [
    { icon: '🧭', label: `Move on from ${location}`, command: `leave ${location} and push into new territory`, check: 'survival_advance' },
    { icon: '⚔', label: 'Force the scene to a head', command: 'act decisively to force the current standoff into the open', check: 'intimidation_advance' },
    { icon: '🔎', label: 'Follow the strongest lead', command: 'commit to the strongest unanswered clue in front of you', check: 'investigation_advance' },
  ];
  for (const candidate of emergency) {
    if (result.length === 3) break;
    const check = candidate.check;
    if (checks.has(check)) continue;
    result.push(candidate);
    checks.add(check);
  }
  return result.slice(0, 3).map((c, idx) => buildActionSpec(c, state, idx));
}

export function buildActionChoices(raw, state = {}, narrative = '') {
  const pool = forbiddenTextPool(state);
  const seenCommands = new Set();
  const seenLabels = new Set();
  const seenChecks = new Set();
  const acceptedTexts = [];
  const choices = [];

  const items = Array.isArray(raw) ? raw : [];
  // A scripted exit can be the only way out of a scene. Repeated options
  // and two different uses of the same skill are intentional in guided play.
  if (state.guidedMode && items.length >= 3 && items.every(item => item?.label && item?.command)) {
    return items.slice(0, 3).map((item, index) => buildActionSpec(item, state, index));
  }
  for (const item of items) {
    const value = typeof item === 'string' ? { label: item, command: item } : item;
    const label = normalize(value?.label || value?.command, 72);
    const command = normalize(value?.command || value?.label, 160);
    if (!label || !command) continue;
    if (isPlaceFragment(command.replace(/^(?:travel to|go to|enter|visit)\s+/i, ''))) continue;
    if (/^(?:confront|press|ask|shadow|follow)\s+(?:grass|fog|ground|air|wind|water|silence|darkness)\b/.test(command)) continue;
    if (isStallingChoice(label) || isStallingChoice(command)) continue;
    const labelKey = keyFor(label);
    const commandKey = keyFor(command);
    if (seenCommands.has(commandKey) || seenLabels.has(labelKey)) continue;
    if (matchesForbidden({ label, command }, [...pool, ...acceptedTexts])) continue;
    const check = normalizeCheck(value?.check, command);
    if (check && seenChecks.has(check)) continue;
    choices.push(buildActionSpec({
      dc: value.dc,
      position: value.position,
      effect: value.effect,
      advantage: value.advantage,
      icon: normalize(value?.icon, 4) || iconFor(check),
      label,
      command,
      check,
    }, state, choices.length));
    seenCommands.add(commandKey);
    seenLabels.add(labelKey);
    acceptedTexts.push(command, label);
    if (check) seenChecks.add(check);
    if (choices.length === 3) return choices;
  }

  const fallback = fallbackActionChoices(state, narrative, [...(state.actionChoices || []), ...choices]);
  for (const choice of fallback) {
    const commandKey = keyFor(choice.command);
    const labelKey = keyFor(choice.label);
    if (seenCommands.has(commandKey) || seenLabels.has(labelKey)) continue;
    const check = choice.check || '';
    if (check && seenChecks.has(check)) continue;
    choices.push(buildActionSpec(choice, state, choices.length));
    seenCommands.add(commandKey);
    seenLabels.add(labelKey);
    if (check) seenChecks.add(check);
    if (choices.length === 3) break;
  }

  return choices.slice(0, 3);
}
