import { apiCall } from './ai-config';

// Extract a complete JSON value even when it contains nested objects/arrays
// or braces inside strings. The old non-greedy regex stopped at the first
// inner `}`, which made every generated item with `stats:{…}` unparseable.
function extractJson(text, opener, closer) {
  const start = String(text || '').indexOf(opener);
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; continue; }
    if (ch === opener) depth++;
    else if (ch === closer) {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function freshItemId() {
  return `item_ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// --- Session summary cache ---
let _sessionSummaryCache = null;
let _sessionSummaryKey = null;

// --- generateSessionSummary ---
export async function generateSessionSummary(state) {
  try {
    const history = (state.history || []).slice(-20);
    if (history.length === 0) return null;

    const cacheKey = history.map(h => h.text.slice(0, 40)).join('|');
    if (_sessionSummaryCache && _sessionSummaryKey === cacheKey) {
      return _sessionSummaryCache;
    }

    const historyText = history.map(h =>
      `${h.type === 'action' ? '> ' : ''}${h.text}`
    ).join('\n');

    const charName = state.character?.name || 'the adventurer';
    const location = state.currentLocation || 'Unknown';

    const text = await apiCall([
      {
        role: 'system',
        content: `You are a session summarizer for a D&D 5e text adventure. Write a 3-5 sentence recap of recent events.

Cover: what the player did, key NPCs encountered, important discoveries, and the current situation.
Write in past tense. Be concise but vivid. Do not include stat blocks or mechanical details.

Respond with ONLY the paragraph — no JSON, no formatting, no preamble.`,
      },
      {
        role: 'user',
        content: `Character: ${charName}. Current location: ${location}.

Recent history:
${historyText.slice(0, 2000)}

Write a 3-5 sentence session summary.`,
      },
    ], { temperature: 0.6, max_tokens: 200 });

    _sessionSummaryCache = text.trim();
    _sessionSummaryKey = cacheKey;
    return _sessionSummaryCache;
  } catch {
    return null;
  }
}

// --- generateNpcDescription ---
export async function generateNpcDescription(npcName, context) {
  try {
    const text = await apiCall([
      {
        role: 'system',
        content: `You generate NPC descriptions for a D&D 5e text adventure. Given an NPC name and context, produce a brief 2-3 sentence personality sketch covering: appearance, mannerisms, and one notable quirk or trait. Do NOT include mechanical stats. Respond with ONLY the description paragraph.`,
      },
      {
        role: 'user',
        content: `NPC name: "${npcName}".\nContext: ${context || 'A fantasy world.'}\n\nWrite a brief NPC personality/description.`,
      },
    ], { temperature: 0.8, max_tokens: 150 });

    return text.trim();
  } catch {
    return `${npcName} is a figure you have encountered in this realm.`;
  }
}

// --- generateLocationDescription ---
export async function generateLocationDescription(locationName, context) {
  try {
    const text = await apiCall([
      {
        role: 'system',
        content: `You generate atmospheric location descriptions for a D&D 5e text adventure. Given a location name and context, produce a 2-3 sentence description covering: what the place looks like, the mood/atmosphere, and one sensory detail (sound, smell, temperature, light). Respond with ONLY the description paragraph.`,
      },
      {
        role: 'user',
        content: `Location: "${locationName}".\nContext: ${context || 'A fantasy world.'}\n\nWrite an atmospheric location description.`,
      },
    ], { temperature: 0.8, max_tokens: 150 });

    return text.trim();
  } catch {
    return `${locationName} — an area whose details are yet to be fully explored.`;
  }
}

// --- generateItem ---
export async function generateItem(state, narrative) {
  try {
    const text = await apiCall([
      { role: 'system', content: 'You are an item generator for a text adventure. Return ONE item as JSON: {"id":"unique-item-id","name":"Item Name","type":"weapon|armor|consumable|quest|misc","slot":"mainhand|offhand|head|chest|ring|none","stats":{"damage":0,"armor":0,"healing":0},"description":"short description","rarity":"common|uncommon|rare|very rare"}' },
      { role: 'user', content: `Generate an item based on this narrative: "${narrative.slice(0, 300)}". Character: ${state.character.name}, ${state.character.race}. Use a fresh unique id.` },
    ], { temperature: 0.9, max_tokens: 200 });
    const json = extractJson(text, '{', '}');
    if (!json) return null;
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      ...parsed,
      id: freshItemId(),
      name: parsed.name || 'Curious Item',
      stats: parsed.stats && typeof parsed.stats === 'object' ? { damage: 0, armor: 0, healing: 0, ...parsed.stats } : { damage: 0, armor: 0, healing: 0 },
    };
  } catch (err) {
    if (import.meta.env.DEV) console.warn('[item] generation failed:', err?.message || err);
  }
  return null;
}

// --- generateCodexEntries ---
export async function generateCodexEntries(state, narrative) {
  try {
    const text = await apiCall([
      { role: 'system', content: 'Extract any notable NPCs, locations, factions, or terms from this narrative. Return JSON array: [{"category":"npcs|locations|factions|terms","name":"...","description":"short desc"}]' },
      { role: 'user', content: narrative.slice(0, 500) },
    ], { temperature: 0.5, max_tokens: 300 });
    const json = extractJson(text, '[', ']');
    if (json) return JSON.parse(json);
  } catch { /* silent */ }
  return [];
}

// --- generateHint ---
export async function generateHint(state) {
  try {
    const text = await apiCall([
      { role: 'system', content: 'You are a hint generator for a text adventure RPG. The player is stuck. Give ONE hint that is contextually relevant and helpful but does not solve the problem outright. Be suggestive, not prescriptive. 1-2 sentences max.' },
      { role: 'user', content: `Scene: ${state.sceneType}. Location: ${state.currentLocation}. Active quests: ${(state.quests?.active || []).map(q => q.title).join(', ') || 'none'}. Inventory: ${state.inventory.map(i => i.name).join(', ') || 'nothing'}. Recent history: ${state.history.slice(-3).map(h => h.text).join(' ')}` },
    ], { temperature: 0.7, max_tokens: 100 });
    return text.trim();
  } catch { return null; }
}

// --- Background AI GM: reads narrative, identifies missed state changes ---
export async function backgroundGmCheck(narrativeText, state, playerAction) {
  try {
    const charName = state.character?.name || 'the adventurer';
    const charClass = state.character?.class || 'unknown';
    const charRace = state.character?.race || 'unknown';
    const location = state.currentLocation || 'Unknown';
    const timeOfDay = state.timeOfDay || 'morning';
    const weather = state.weather || 'clear';
    const turn = state.turn || 0;
    const hp = `${state.character?.hp || 0}/${state.character?.maxHp || 100}`;
    const inventory = (state.inventory || []).map(i => i.name).join(', ') || 'nothing';
    const conditions = (state.conditions || []).map(c => c.name).join(', ') || 'none';
    const activeQuests = (state.quests?.active || []).map(q => q.title).join(', ') || 'none';
    const knownNpcs = (state.codex?.npcs || []).map(n => n.name).join(', ') || 'none';
    const activeGoals = (state.playerGoals || []).filter(g => g.status === 'active').map(g => `${g.id}: "${g.title}" — ${g.description}`).join(' | ') || 'none';
    const resources = state.resources ? `rations:${state.resources.rations}, torches:${state.resources.torches}, ammo:${state.resources.ammo}, gold:${state.resources.gold}` : '';
    const recentHistory = (state.history || []).slice(-5).map(h => `${h.type === 'action' ? '> ' : ''}${h.text.slice(0, 200)}`).join('\n');

    const text = await apiCall([
      {
        role: 'system',
        content: `You are a background Game Master assistant. Your job is to read the narrative output from the main GM and identify anything that was missed — state changes that should have been tagged but weren't.

You operate SILENTLY. The player never sees your output. You produce ONLY a JSON block.

## Your tasks:
1. **Items**: Did the narrative describe the player finding, receiving, losing, or using an item? If so, list it.
2. **Conditions/Effects**: Did the player get poisoned, blessed, cursed, frightened, exhausted, or otherwise affected? Did a condition expire?
3. **Time/Weather**: Did time pass noticeably? Did weather change? Should the day advance?
4. **NPC Memory**: Did the player meet someone new, learn something about an NPC, or change a relationship? Record it.
5. **Quest Progress**: Did the player make progress on or complete any quest objective?
6. **Goal Progress**: The player has these active goals: [${activeGoals}]. Based on the narrative, did the player make progress toward any goal? Should any goal be marked completed, failed, or sidetracked? Goals can be sidetracked if the player went off on a tangent or a new more urgent matter arose.
7. **Resources**: Were rations, torches, ammo, or gold spent or found?
8. **Lore**: Was any world lore revealed?
9. **Rules**: Was a new house rule or precedent established?
10. **Missing Tags**: Anything else the main GM should have tagged but didn't.

## Rules:
- Be CONSERVATIVE. Only flag things that clearly happened in the narrative. Do not invent.
- If nothing was missed, return an empty updates array.
- For goals: "completed" means the goal was clearly achieved. "failed" means it became impossible. "sidetracked" means the player went off on a different path (not failure, just the story went elsewhere). Only update a goal if the narrative clearly supports it.

Respond ONLY with this JSON format:
\`\`\`json
{
  "updates": [
    {"type": "ITEM", "description": "Rusty Key found under the mat"},
    {"type": "CONDITION", "name": "poisoned", "add": true, "duration": 3, "source": "giant spider bite"},
    {"type": "CONDITION", "name": "blessed", "add": false},
    {"type": "RESOURCE", "name": "gold", "delta": -10},
    {"type": "RESOURCE", "name": "rations", "delta": -1},
    {"type": "TIME", "value": "afternoon"},
    {"type": "WEATHER", "value": "rain"},
    {"type": "DAY_BREAK"},
    {"type": "NPC_MEMORY", "name": "Elara", "relationship": 1, "knowledge": "player helped her find lost ring"},
    {"type": "QUEST_UPDATE", "title": "Find the Amulet", "status": "completed", "detail": "Found the amulet in the crypt"},
    {"type": "GOAL_UPDATE", "id": "goal_abc123", "status": "completed", "resolution": "Rescued the blacksmith's daughter from the goblins"},
    {"type": "GOAL_UPDATE", "id": "goal_def456", "status": "sidetracked", "resolution": "Chose to investigate the strange lights instead"},
    {"type": "LORE_PIECE", "id": "ancient_empire", "text": "The empire's fall began with a crop blight"},
    {"type": "RULE", "key": "climbing_rule", "rule": "Climbing a rough surface is DC 12 Athletics"},
    {"type": "MORALE", "name": "Goblin Scout", "morale": 3, "disposition": "fleeing"}
  ],
  "hiddenQuery": null
}
\`\`\`

If you notice something that needs clarification (e.g. "the narrative mentions a mysterious figure but doesn't name them — who is this?"), put it in "hiddenQuery" as a string. The system will ask the main GM for clarification in a background prompt. Leave null if nothing needs clarification.

Keep your response under 300 tokens. Be precise.`,
      },
      {
        role: 'user',
        content: `[BACKGROUND GM CHECK — Turn ${turn}]
Player: ${charName}, ${charRace} ${charClass}. HP: ${hp}. Location: ${location}. Time: ${timeOfDay}. Weather: ${weather}.
Inventory: ${inventory}
Conditions: ${conditions}
Resources: ${resources}
Active Quests: ${activeQuests}
Known NPCs: ${knownNpcs}
Active Goals: ${activeGoals || 'none'}

Player action: "${playerAction}"

Main GM narration:
${narrativeText.slice(0, 1500)}

Recent history:
${recentHistory}

Review the narration. What state changes were missed? Are any player goals progressing?`,
      },
    ], { temperature: 0.3, max_tokens: 350 });

    const jsonMatch = text.match(/```json\s*([\s\S]*?)```/i) || text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const json = JSON.parse(jsonMatch[1] || jsonMatch[0]);
      return {
        updates: (json.updates || []).map(u => ({ ...u, source: 'background_gm' })),
        hiddenQuery: json.hiddenQuery || null,
      };
    }
    return { updates: [], hiddenQuery: null };
  } catch {
    return { updates: [], hiddenQuery: null };
  }
}

// --- Resolve hidden query from background GM ---
export async function resolveHiddenQuery(query, narrativeText) {
  try {
    const text = await apiCall([
      {
        role: 'system',
        content: `You are a background Game Master assistant. The background GM checker noticed something ambiguous in the narrative and needs clarification. Answer the query concisely based on the narrative context. Respond with a single JSON object: {"resolution": "your answer here"}`,
      },
      {
        role: 'user',
        content: `Narrative context:\n${narrativeText.slice(0, 1000)}\n\nQuery needing clarification: ${query}\n\nProvide a concise resolution.`,
      },
    ], { temperature: 0.4, max_tokens: 150 });

    const jsonMatch = text.match(/\{[\s\S]*?\}/);
    if (jsonMatch) {
      const json = JSON.parse(jsonMatch[0]);
      return json.resolution || null;
    }
    return null;
  } catch {
    return null;
  }
}
