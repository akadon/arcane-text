import { requestStory } from '../narrator/ai-narrate.js';
import { logTelemetry } from '../routing/telemetry-client.js';

function getRecentTranscript(state, flagKey, limit = 16) {
  const lastScannedTurn = Number(state?.flags?.[flagKey] || 0);
  const currentTurn = Number(state?.turn || 0);
  const entries = (state?.history || [])
    .filter(e => e && (e.type === 'action' || e.type === 'narration' || e.type === 'system'))
    .filter(e => !e.turn || Number(e.turn) > lastScannedTurn)
    .slice(-limit);
  const transcript = entries
    .map(e => `[${e.type}${e.turn ? ` T${e.turn}` : ''}] ${String(e.text || '').slice(0, 360)}`)
    .join('\n');
  return { entries, transcript, currentTurn, lastScannedTurn };
}

function parseJsonObject(raw) {
  const match = String(raw || '').match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

/**
 * On-demand AI Quest Audit: catches accepted quests, completed/failed quests,
 * and concrete objective updates from recent chronicle turns.
 */
export async function scanChatForQuests(state, signal = null) {
  const { entries, transcript, currentTurn } = getRecentTranscript(state, 'quests_scanned_turn', 16);
  if (entries.length === 0) {
    return { ok: true, added: [], completed: [], failed: [], latestTurn: currentTurn, summary: 'No new turns since your last quest sync.' };
  }

  const activeTitles = (state?.quests?.active || []).map(q => q.title).filter(Boolean);
  const doneTitles = (state?.quests?.completed || []).map(q => q.title).filter(Boolean);

  const raw = await requestStory({
    stream: false,
    max_tokens: 1800,
    temperature: 0.1,
    messages: [
      {
        role: 'system',
        content: 'You are a strict RPG Quest Auditor. Scan the transcript and return ONLY valid JSON: {"added":[{"title":"short title","description":"1 concise sentence","objectives":[{"text":"concrete step","done":false}]}],"completed":["exact active title"],"failed":["exact active title"],"summary":"1 short sentence"}. Rules: ONLY include quests the player actually AGREED to, accepted, or actively committed to pursue. NEVER add unaccepted rumors, rejected offers, or idle small talk. Reuse existing active quest titles when updating objectives or marking them completed/failed.',
      },
      {
        role: 'user',
        content: `Active quests: ${activeTitles.join('; ') || 'none'}\nCompleted quests: ${doneTitles.join('; ') || 'none'}\nRecent log:\n${transcript}`,
      },
    ],
  }, signal, null, { logKind: 'audit' });

  const parsed = parseJsonObject(raw);
  if (!parsed) return { ok: false, added: [], completed: [], failed: [], latestTurn: currentTurn, summary: 'Could not parse AI quest sync.' };

  const added = Array.isArray(parsed.added)
    ? parsed.added
      .filter(q => q && String(q.title || '').trim().length >= 3)
      .slice(0, 6)
      .map(q => ({
        title: String(q.title).trim().slice(0, 80),
        description: String(q.description || '').trim().slice(0, 220),
        objectives: Array.isArray(q.objectives)
          ? q.objectives
            .filter(o => o && String(o.text || o).trim())
            .slice(0, 5)
            .map(o => (typeof o === 'string' ? { text: o.trim().slice(0, 140), done: false } : { text: String(o.text).trim().slice(0, 140), done: Boolean(o.done) }))
          : [],
      }))
    : [];
  const completed = Array.isArray(parsed.completed) ? parsed.completed.map(t => String(t || '').trim()).filter(Boolean) : [];
  const failed = Array.isArray(parsed.failed) ? parsed.failed.map(t => String(t || '').trim()).filter(Boolean) : [];

  const out = {
    ok: true,
    added,
    completed,
    failed,
    latestTurn: currentTurn,
    summary: String(parsed.summary || '').trim(),
  };
  logTelemetry('turns', { kind: 'quest_sync', turn: currentTurn, added, completed, failed, summary: out.summary });
  if (added.length || completed.length || failed.length) {
    logTelemetry('issues', { kind: 'auto_detect_miss', level: 'warn', domain: 'quests', turn: currentTurn, added, completed, failed, summary: out.summary });
  }
  return out;
}

/**
 * On-demand AI Inventory Audit: catches items gained, gifted, bought, consumed,
 * or handed away in recent chronicle turns without duplicating owned gear.
 */
export async function scanChatForInventory(state, signal = null) {
  const { entries, transcript, currentTurn } = getRecentTranscript(state, 'inventory_scanned_turn', 16);
  if (entries.length === 0) {
    return { ok: true, added: [], removed: [], latestTurn: currentTurn, summary: 'No new turns since your last pack sync.' };
  }

  const owned = [
    ...(state?.inventory || []).map(i => i?.name).filter(Boolean),
    ...Object.values(state?.equipment || {}).map(i => i?.name).filter(Boolean),
  ];

  const raw = await requestStory({
    stream: false,
    max_tokens: 1800,
    temperature: 0.1,
    messages: [
      {
        role: 'system',
        content: 'You are a strict RPG Inventory Auditor. Scan the transcript for physical items the player ACTUALLY received, picked up, bought, or was handed (not already in Owned Gear), OR owned items they clearly gave away, sold, lost, or consumed. Ignore coins/gold, scenery, gestures, or unaccepted offers. Return ONLY valid JSON: {"added":[{"name":"Concrete Item Name","type":"weapon|armor|consumable|quest|misc","description":"1 short sentence","rarity":"common|uncommon|rare"}],"removed":["exact owned item name"],"summary":"1 short sentence"}.',
      },
      {
        role: 'user',
        content: `Owned gear: ${owned.join(', ') || 'empty'}\nRecent log:\n${transcript}`,
      },
    ],
  }, signal, null, { logKind: 'audit' });

  const parsed = parseJsonObject(raw);
  if (!parsed) return { ok: false, added: [], removed: [], latestTurn: currentTurn, summary: 'Could not parse AI pack sync.' };

  const ownedLower = new Set(owned.map(n => n.toLowerCase()));
  const added = Array.isArray(parsed.added)
    ? parsed.added
      .filter(i => i && String(i.name || '').trim().length >= 2 && !ownedLower.has(String(i.name).trim().toLowerCase()))
      .slice(0, 8)
      .map(i => ({
        name: String(i.name).trim().slice(0, 64),
        type: ['weapon', 'armor', 'consumable', 'quest', 'misc'].includes(String(i.type || '').toLowerCase())
          ? String(i.type).toLowerCase()
          : 'misc',
        description: String(i.description || 'Acquired during your journey.').trim().slice(0, 180),
        rarity: ['common', 'uncommon', 'rare', 'very rare', 'legendary'].includes(String(i.rarity || '').toLowerCase())
          ? String(i.rarity).toLowerCase()
          : 'common',
      }))
    : [];
  const removed = Array.isArray(parsed.removed) ? parsed.removed.map(n => String(n || '').trim()).filter(Boolean) : [];

  const out = {
    ok: true,
    added,
    removed,
    latestTurn: currentTurn,
    summary: String(parsed.summary || '').trim(),
  };
  logTelemetry('turns', { kind: 'pack_sync', turn: currentTurn, added, removed, summary: out.summary });
  if (added.length || removed.length) {
    logTelemetry('issues', { kind: 'auto_detect_miss', level: 'warn', domain: 'inventory', turn: currentTurn, added, removed, summary: out.summary });
  }
  return out;
}

/**
 * On-demand AI Character Info Audit: syncs appearance/outfit changes, form details,
 * physical tags/scars, conditions, and notable NPC attitude/reputation shifts from recent chat.
 */
export async function scanChatForCharacterInfo(state, signal = null) {
  const { entries, transcript, currentTurn } = getRecentTranscript(state, 'character_scanned_turn', 16);
  if (entries.length === 0) {
    return {
      ok: true, description: '', form: '', formDescription: '',
      newTags: [], newScars: [], addConditions: [], removeConditions: [], repShifts: [],
      latestTurn: currentTurn, summary: 'No new turns since your last character sync.',
    };
  }

  const c = state?.character || {};
  const activeConds = (state?.conditions || []).map(cd => cd.name).filter(Boolean);

  const raw = await requestStory({
    stream: false,
    max_tokens: 1800,
    temperature: 0.1,
    messages: [
      {
        role: 'system',
        content: 'You are a strict RPG Character Sheet Auditor. Scan the transcript for confirmed updates to the player character: physical appearance/outfit changes, transformation form details, new traits/scars, gained/cleared conditions, or clear NPC attitude shifts (rude/kind interactions). Omit unchanged fields as empty strings/arrays. Return ONLY valid JSON: {"description":"updated concise appearance/bio if changed else empty","form":"form name if changed else empty","formDescription":"form details if changed else empty","newTags":["short trait"],"newScars":["short scar or mark"],"addConditions":["condition"],"removeConditions":["condition"],"repShifts":[{"npc":"NPC Name","delta":0,"reason":"short note"}],"summary":"1 short sentence"}.',
      },
      {
        role: 'user',
        content: `Hero: ${c.name || 'Wanderer'} (${c.race || 'Human'} ${c.class || 'Adventurer'}) | Form: ${c.form || 'Baseline'}\nCurrent bio/appearance: ${c.description || 'none'}\nActive conditions: ${activeConds.join(', ') || 'none'}\nRecent log:\n${transcript}`,
      },
    ],
  }, signal, null, { logKind: 'audit' });

  const parsed = parseJsonObject(raw);
  if (!parsed) {
    return {
      ok: false, description: '', form: '', formDescription: '',
      newTags: [], newScars: [], addConditions: [], removeConditions: [], repShifts: [],
      latestTurn: currentTurn, summary: 'Could not parse AI character sync.',
    };
  }

  const out = {
    ok: true,
    description: String(parsed.description || '').trim().slice(0, 320),
    form: String(parsed.form || '').trim().slice(0, 64),
    formDescription: String(parsed.formDescription || '').trim().slice(0, 220),
    newTags: Array.isArray(parsed.newTags) ? parsed.newTags.map(t => String(t || '').trim().slice(0, 40)).filter(Boolean).slice(0, 6) : [],
    newScars: Array.isArray(parsed.newScars) ? parsed.newScars.map(s => String(s || '').trim().slice(0, 60)).filter(Boolean).slice(0, 4) : [],
    addConditions: Array.isArray(parsed.addConditions) ? parsed.addConditions.map(s => String(s || '').trim().slice(0, 40)).filter(Boolean).slice(0, 4) : [],
    removeConditions: Array.isArray(parsed.removeConditions) ? parsed.removeConditions.map(s => String(s || '').trim().slice(0, 40)).filter(Boolean).slice(0, 4) : [],
    repShifts: Array.isArray(parsed.repShifts)
      ? parsed.repShifts
        .filter(r => r && String(r.npc || '').trim() && Number(r.delta))
        .slice(0, 5)
        .map(r => ({
          npc: String(r.npc).trim().slice(0, 50),
          delta: Math.max(-3, Math.min(3, Math.round(Number(r.delta) || 0))),
          reason: String(r.reason || '').trim().slice(0, 80),
        }))
      : [],
    latestTurn: currentTurn,
    summary: String(parsed.summary || '').trim(),
  };
  const foundChanges = Boolean(out.description || out.form || out.formDescription || out.newTags.length || out.newScars.length || out.addConditions.length || out.removeConditions.length || out.repShifts.length);
  logTelemetry('turns', { kind: 'character_sync', turn: currentTurn, ...out });
  if (foundChanges) {
    logTelemetry('issues', { kind: 'auto_detect_miss', level: 'warn', domain: 'character', turn: currentTurn, summary: out.summary, repShifts: out.repShifts, newTags: out.newTags });
  }
  return out;
}

export function applyCharacterAuditResult(state, res, dispatch) {
  const c = state?.character || {};
  dispatch('SET_FLAG', { key: 'character_scanned_turn', value: res.latestTurn });
  let changed = 0;
  const charPatch = {};
  if (res.description && res.description !== c.description) {
    charPatch.description = res.description;
    changed += 1;
  }
  if (res.newTags?.length) {
    const mergedTags = [...new Set([...(c.formTags || []), ...res.newTags])];
    if (mergedTags.length !== (c.formTags || []).length) {
      charPatch.formTags = mergedTags;
      changed += 1;
    }
  }
  if (Object.keys(charPatch).length) dispatch('UPDATE_CHARACTER', charPatch);
  if (res.form && res.form.toLowerCase() !== String(c.form || '').toLowerCase()) {
    dispatch('UPDATE_CHARACTER_FORM', { form: res.form, description: res.formDescription || c.formDescription || '' });
    changed += 1;
  } else if (res.formDescription && res.formDescription !== c.formDescription) {
    dispatch('UPDATE_CHARACTER', { formDescription: res.formDescription });
    changed += 1;
  }
  for (const cond of (res.addConditions || [])) {
    dispatch('ADD_CONDITION', { name: cond, source: 'story', duration: 3 });
    changed += 1;
  }
  for (const cond of (res.removeConditions || [])) {
    dispatch('REMOVE_CONDITION', cond);
    changed += 1;
  }
  for (const shift of (res.repShifts || [])) {
    dispatch('UPDATE_NPC_RELATIONSHIP', { name: shift.npc, delta: shift.delta });
    changed += 1;
  }
  return changed;
}
