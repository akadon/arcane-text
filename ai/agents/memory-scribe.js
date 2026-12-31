// Post-Turn AI Memory Scribe: extracts canonical KV state (Gold, HP, XP, Level, Map, Form,
// Inventory, Quests, NPCs/Aliases), vectorized episodic memories, 100% AI choices, and clean imageTags.

import { requestStory } from '../narrator/ai-narrate.js';
import { logTelemetry } from '../routing/telemetry-client.js';
import { upsertMemoryBank, createEmptyMemoryBank, buildCompactStateSheet } from '../../engine/memory/vector-store.js';
import { buildActionChoices } from '../../engine/world/action-choices.js';
import { isMysteryItemName } from '../../engine/extraction/narrative-parser.js';
import { heroIsFeral } from '../../engine/world/hero-continuity.js';

function parseJsonBlock(raw) {
  const cleaned = String(raw || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

export async function generateSceneChoicesOnly(state, prose = '', signal = null) {
  const feral = heroIsFeral(state?.character);
  const raw = await requestStory({
    stream: false,
    max_tokens: 1200,
    temperature: 0.45,
    messages: [
      {
        role: 'system',
        content: `You are a tabletop RPG Choice Designer. Given the latest scene prose, write EXACTLY 3 concrete, distinct, scene-grounded player moves tied directly to the actual people, dialogue, objects, or exits in this moment. Never write generic filler like "push forward on the quest" or "confront the threat".${feral ? ' The player is currently a four-legged feral animal (no hands, weapons, or upright human actions).' : ''} Return ONLY valid JSON: {"choices":[{"label":"short action label (3-7 words)","command":"first-person natural action","check":"free|persuasion|perception|stealth|athletics|investigation|survival|insight|intimidation|deception"}]}`,
      },
      {
        role: 'user',
        content: `Location: ${state?.currentLocation || 'Aurelia Crossing'} | Form: ${state?.character?.form || 'Baseline'}\nLatest scene:\n${String(prose || '').slice(0, 1400)}`,
      },
    ],
  }, signal, null, { logKind: 'choices' }).catch(() => null);

  const parsed = parseJsonBlock(raw);
  const list = Array.isArray(parsed?.choices) ? parsed.choices : [];
  const valid = list
    .filter(c => c && String(c.label || c.command || '').trim().length >= 3)
    .slice(0, 3)
    .map(c => ({
      label: String(c.label || c.command).trim().slice(0, 72),
      command: String(c.command || c.label).trim().slice(0, 140),
      check: String(c.check || 'free').trim().toLowerCase(),
    }));
  return valid;
}

export async function runMemoryScribe(state, {
  command = '',
  prose = '',
  needChoices = true,
  needImageTags = true,
  isEdit = false,
} = {}, signal = null) {
  const cleanProse = String(prose || '').trim();
  if (!cleanProse) return null;

  const { text: sheet } = buildCompactStateSheet(state, command);
  const feral = heroIsFeral(state?.character);

  const raw = await requestStory({
    stream: false,
    max_tokens: 2000,
    temperature: 0.15,
    messages: [
      {
        role: 'system',
        content: `You are an RPG State & Memory Scribe. Read the latest player action and narrator prose, compare against the current STATE SHEET, and return ONLY valid JSON:
{
  "missionAnchor": "1 short sentence summarizing WHY the hero is here / current main goal if newly established, changed, or corrected by player OOC; otherwise empty string",
  "kv": {
    "goldDelta": 0,
    "hpDelta": 0,
    "xpGain": 0,
    "location": "",
    "form": "",
    "formDescription": "",
    "appearance": "",
    "itemsAdded": [{"name":"","type":"weapon|armor|consumable|quest|misc","description":""}],
    "itemsRemoved": [""],
    "quests": [{"title":"","status":"active|completed|failed","detail":""}],
    "npcs": [{"name":"","aliasOf":"","role":"","species":"","voice":"3-6 word speech/personality vibe","bondNote":"short relational dynamic","relationshipDelta":0}],
    "reputationDelta": 0
  },
  "memories": [{"kind":"mission_anchor|promise|emotional_milestone|npc_fact|place_fact|event|item_fact","subject":"","entities":[""],"importance":6,"text":"1 concise factual sentence"}],
  "choices": ${needChoices ? '[{"label":"3-7 word move","command":"natural command","check":"free|skill"}] (EXACTLY 3 distinct moves grounded ONLY in this exact scene prose)' : '[]'},
  "imageTags": ${needImageTags ? `"comma-separated Danbooru tags depicting THIS exact moment (species, exact coat color, pose, interacting characters, setting, lighting — ${feral ? 'STRICTLY four-legged feral animal, NO humans, NO clothes, NO hand gestures' : 'no generic idle town boilerplate'})"` : '""'}
}
Rules:
- Omit unchanged fields as 0 or empty string/array. NEVER invent gold/loot/damage that did not actually happen in the prose.
- Award modest xpGain (10-45) ONLY when the hero defeats a foe, overcomes a real hazard, solves a clue, or finishes a milestone.
- Update "form" whenever the hero's body/transformation progresses (e.g. "feral grey vixen" when fully quadruped!).
- Use "aliasOf" to merge split NPC names (e.g. "Ysolde Vane" -> aliasOf "Ysolde").
- Extract 1-3 crisp, neutral, factual memories worth remembering 30 turns later (especially deals, promises, who hired whom, names, and OOC corrections).`,
      },
      {
        role: 'user',
        content: `${sheet}\n\n${isEdit ? '[PLAYER EDITED THIS SCENE — TREAT AS AUTHORITATIVE CANON]\n' : ''}Player action: ${String(command || '').slice(0, 420)}\n\nNarrator prose:\n${cleanProse.slice(0, 2200)}`,
      },
    ],
  }, signal, null, { logKind: 'scribe' }).catch(() => null);

  const parsed = parseJsonBlock(raw) || {};
  let choices = Array.isArray(parsed.choices)
    ? parsed.choices
      .filter(c => c && String(c.label || c.command || '').trim().length >= 3)
      .slice(0, 3)
      .map(c => ({
        label: String(c.label || c.command).trim().slice(0, 72),
        command: String(c.command || c.label).trim().slice(0, 140),
        check: String(c.check || 'free').trim().toLowerCase(),
      }))
    : [];

  if (needChoices && choices.length < 3) {
    const retryChoices = await generateSceneChoicesOnly(state, cleanProse, signal);
    if (retryChoices.length >= 3) choices = retryChoices;
  }

  const out = {
    ok: Boolean(parsed && typeof parsed === 'object'),
    missionAnchor: String(parsed.missionAnchor || '').trim().slice(0, 260),
    kv: parsed.kv && typeof parsed.kv === 'object' ? parsed.kv : {},
    memories: Array.isArray(parsed.memories) ? parsed.memories.slice(0, 4) : [],
    choices,
    imageTags: String(parsed.imageTags || '').trim().slice(0, 280),
  };

  logTelemetry('turns', {
    kind: 'memory_scribe',
    turn: state?.turn || 0,
    missionAnchor: out.missionAnchor,
    kv: out.kv,
    memoryCount: out.memories.length,
    choicesCount: out.choices.length,
    hasImageTags: Boolean(out.imageTags),
  });

  return out;
}

export function applyScribeOutput(state, scribeRes, dispatch, { applyChoices = true, recalled = [] } = {}) {
  if (!scribeRes || !dispatch) return { changed: false, deltas: [] };
  const kv = scribeRes.kv || {};
  const deltas = [];
  const turn = state?.turn || 0;

  // Gold
  const goldDelta = Math.trunc(Number(kv.goldDelta) || 0);
  if (goldDelta !== 0 && Math.abs(goldDelta) <= 2000) {
    dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: goldDelta });
    deltas.push(`${goldDelta > 0 ? '+' : ''}${goldDelta} gp`);
  }

  // HP
  const hpDelta = Math.trunc(Number(kv.hpDelta) || 0);
  if (hpDelta !== 0 && Math.abs(hpDelta) <= 50) {
    const curHp = Number(state.character?.hp ?? 10);
    const maxHp = Number(state.character?.maxHp ?? 10);
    const nextHp = Math.max(0, Math.min(maxHp, curHp + hpDelta));
    if (nextHp !== curHp) {
      dispatch('UPDATE_CHARACTER', { hp: nextHp });
      deltas.push(`${hpDelta > 0 ? '+' : ''}${hpDelta} HP`);
    }
  }

  // XP (+ auto level-up notification)
  const xpGain = Math.max(0, Math.min(200, Math.trunc(Number(kv.xpGain) || 0)));
  if (xpGain > 0) {
    const prevLvl = state.level || 1;
    const prevXp = state.xp || 0;
    dispatch('ADD_XP', xpGain);
    deltas.push(`+${xpGain} XP`);
    if (prevXp + xpGain >= prevLvl * 100) {
      const nextLvl = prevLvl + 1;
      dispatch('ADD_SYSTEM', { text: `🎉 Level Up! You reached Level ${nextLvl}!` });
      dispatch('SET_TOAST', `🎉 Level Up! Level ${nextLvl}`);
      setTimeout(() => dispatch('SET_TOAST', null), 3400);
    }
  }

  // Location / Map move
  const nextLoc = String(kv.location || '').trim();
  if (nextLoc && nextLoc.length >= 3 && nextLoc.length <= 60 && nextLoc.toLowerCase() !== String(state.currentLocation || '').toLowerCase()) {
    dispatch('SET_LOCATION', { name: nextLoc, summary: `Visited on Turn ${turn}.` });
    deltas.push(`📍 ${nextLoc}`);
  }

  // Form / Appearance
  const nextForm = String(kv.form || '').trim();
  const nextFormDesc = String(kv.formDescription || '').trim();
  const nextApp = String(kv.appearance || '').trim();
  if (nextForm && nextForm.toLowerCase() !== String(state.character?.form || '').toLowerCase()) {
    dispatch('UPDATE_CHARACTER_FORM', { form: nextForm, description: nextFormDesc || state.character?.formDescription || '' });
    deltas.push(`Form: ${nextForm}`);
  } else if (nextFormDesc && nextFormDesc !== state.character?.formDescription) {
    dispatch('UPDATE_CHARACTER', { formDescription: nextFormDesc });
  }
  if (nextApp && nextApp !== state.character?.description) {
    dispatch('UPDATE_CHARACTER', { description: nextApp.slice(0, 340) });
  }

  // Inventory items added / removed
  const ownedLower = new Set([
    ...(state.inventory || []).map(i => String(i?.name || '').toLowerCase()),
    ...Object.values(state.equipment || {}).map(i => String(i?.name || '').toLowerCase()),
  ]);
  for (const item of (Array.isArray(kv.itemsAdded) ? kv.itemsAdded.slice(0, 4) : [])) {
    const name = String(item?.name || '').trim();
    if (!name || name.length < 2 || ownedLower.has(name.toLowerCase())) continue;
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    dispatch('ADD_ITEM', {
      id: `scribe_${slug}_t${turn}`,
      name,
      type: ['weapon', 'armor', 'consumable', 'quest', 'misc'].includes(String(item?.type || '').toLowerCase()) ? String(item.type).toLowerCase() : 'misc',
      rarity: 'common',
      description: String(item?.description || 'Acquired in story.').slice(0, 180),
      identified: !isMysteryItemName(name),
    });
    ownedLower.add(name.toLowerCase());
    deltas.push(`+${name}`);
  }
  for (const remName of (Array.isArray(kv.itemsRemoved) ? kv.itemsRemoved.slice(0, 4) : [])) {
    const target = (state.inventory || []).find(i => i?.name && i.name.toLowerCase() === String(remName || '').trim().toLowerCase());
    if (target?.id) {
      dispatch('REMOVE_ITEM', target.id);
      deltas.push(`-${target.name}`);
    }
  }

  // Quests
  for (const q of (Array.isArray(kv.quests) ? kv.quests.slice(0, 3) : [])) {
    const title = String(q?.title || '').trim();
    if (!title || title.length < 3) continue;
    const status = ['active', 'completed', 'failed'].includes(q.status) ? q.status : 'active';
    dispatch('ADD_QUEST', {
      title,
      status,
      ...(q.detail ? { description: String(q.detail).slice(0, 200), objectives: [{ text: String(q.detail).slice(0, 140), done: status === 'completed' }] } : {}),
    });
    deltas.push(`Quest ${status}: ${title}`);
  }

  // NPCs, aliases, and reputation
  const aliases = {};
  const npcKv = {};
  for (const n of (Array.isArray(kv.npcs) ? kv.npcs.slice(0, 5) : [])) {
    const name = String(n?.name || '').trim();
    if (!name) continue;
    const aliasOf = String(n?.aliasOf || '').trim();
    const canon = aliasOf || name;
    if (aliasOf && aliasOf.toLowerCase() !== name.toLowerCase()) {
      aliases[name.toLowerCase()] = aliasOf;
    }
    npcKv[canon] = {
      ...(n.role ? { role: String(n.role).slice(0, 80) } : {}),
      ...(n.species ? { species: String(n.species).slice(0, 60) } : {}),
      ...(n.voice ? { voice: String(n.voice).slice(0, 72) } : {}),
      ...(n.bondNote ? { bondNote: String(n.bondNote).slice(0, 80) } : {}),
    };
    const relDelta = Math.max(-3, Math.min(3, Math.trunc(Number(n.relationshipDelta) || 0)));
    if (relDelta !== 0) {
      dispatch('UPDATE_NPC_RELATIONSHIP', { name: canon, delta: relDelta });
    }
    if (n.role || n.species) {
      dispatch('ADD_CODEX', {
        category: 'npcs',
        entry: { name: canon, ...(n.species ? { species: n.species } : {}), ...(n.role ? { role: n.role } : {}) },
      });
    }
  }
  const repDelta = Math.max(-2, Math.min(2, Math.trunc(Number(kv.reputationDelta) || 0)));
  if (repDelta !== 0) {
    dispatch('SET_REPUTATION', { faction: nextLoc || state.currentLocation || 'Aurelia Crossing', delta: repDelta });
  }

  // Update KV + Vector Memory Bank
  const nextBank = upsertMemoryBank(state.memoryBank || createEmptyMemoryBank(), {
    turn,
    missionAnchor: scribeRes.missionAnchor || '',
    aliases,
    kvPatch: {
      hero: {
        gold: (state.resources?.gold || 0) + goldDelta,
        hp: Math.max(0, Math.min(state.character?.maxHp ?? 10, (state.character?.hp ?? 10) + hpDelta)),
        xp: (state.xp || 0) + xpGain,
        level: state.level || 1,
        location: nextLoc || state.currentLocation || '',
        form: nextForm || state.character?.form || '',
      },
      npcs: npcKv,
    },
    atoms: (scribeRes.memories || []).map(m => ({
      ...m,
      day: state.day || 1,
      location: nextLoc || state.currentLocation || '',
    })),
  });
  dispatch('APPLY_MEMORY_BANK', nextBank);

  // 100% AI Choices
  if (applyChoices && Array.isArray(scribeRes.choices) && scribeRes.choices.length >= 3) {
    dispatch('SET_ACTION_CHOICES', buildActionChoices(scribeRes.choices, state, ''));
  }

  // Attach enriched + Info Sheet metadata to latest narration
  dispatch('UPDATE_LAST_NARRATION_INFO_SHEET', {
    missionAnchor: nextBank.missionAnchor || '',
    deltas,
    recalled: (recalled || []).slice(0, 5).map(a => ({ id: a.id, turn: a.turn, text: a.text })),
    newMemories: (scribeRes.memories || []).slice(0, 3).map(m => m.text).filter(Boolean),
  });

  return { changed: deltas.length > 0 || (scribeRes.memories || []).length > 0, deltas, nextBank };
}

export async function backfillMemoryFromHistory(state, dispatch, onStatus = null) {
  const narrations = (state.history || []).filter(e => e?.type === 'narration' && e.text);
  if (narrations.length === 0) return { ok: true, count: 0 };
  onStatus?.('Scanning campaign history with AI…');
  const sample = narrations.slice(-24).map((e, i) => `[T${e.turn || i + 1} @ ${e.sceneMeta?.location || state.currentLocation}] ${String(e.text).slice(0, 240)}`).join('\n');

  const raw = await requestStory({
    stream: false,
    max_tokens: 2200,
    temperature: 0.15,
    messages: [
      {
        role: 'system',
        content: 'You are an RPG Memory Archivist. Distill this campaign log into ONLY valid JSON: {"missionAnchor":"1 crisp sentence stating why the hero is here / current goal","aliases":{"Full Name":"Short Name"},"memories":[{"turn":1,"kind":"mission_anchor|promise|npc_fact|place_fact|event","subject":"","entities":[""],"importance":8,"text":"concise factual memory"}]}. Return 6-14 high-value factual memories covering who hired whom, key NPCs, promises, form changes, and major events.',
      },
      {
        role: 'user',
        content: `Hero: ${state.character?.name || 'Wanderer'} (${state.character?.form || state.character?.race || 'Human'})\nQuests: ${(state.quests?.active || []).map(q => q.title).join('; ') || 'none'}\nLog:\n${sample}`,
      },
    ],
  }, null, null, { logKind: 'backfill' }).catch(() => null);

  const parsed = parseJsonBlock(raw);
  if (!parsed) return { ok: false, count: 0 };
  const atoms = Array.isArray(parsed.memories) ? parsed.memories.slice(0, 16) : [];
  const nextBank = upsertMemoryBank(state.memoryBank || createEmptyMemoryBank(), {
    turn: state.turn || 0,
    missionAnchor: String(parsed.missionAnchor || '').trim(),
    aliases: parsed.aliases || {},
    atoms,
  });
  dispatch('APPLY_MEMORY_BANK', nextBank);
  return { ok: true, count: atoms.length, missionAnchor: nextBank.missionAnchor };
}
