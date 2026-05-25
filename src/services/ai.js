const DEFAULT_KEY = 'sk-60177e26f851484fbd60ff6a106a83a7';
const DEFAULT_BASE_URL = 'https://api.deepseek.com/v1/chat/completions';
const DEFAULT_MODEL = 'deepseek-chat';

function getConfig() {
  return {
    apiKey: localStorage.getItem('at_ai_key') || DEFAULT_KEY,
    baseUrl: localStorage.getItem('at_ai_baseUrl') || DEFAULT_BASE_URL,
    model: localStorage.getItem('at_ai_model') || DEFAULT_MODEL,
  };
}

export function getApiKey() {
  return getConfig().apiKey;
}

export function setApiKey(key) {
  localStorage.setItem('at_ai_key', key);
}

export function setModelConfig({ apiKey, baseUrl, model }) {
  if (apiKey) localStorage.setItem('at_ai_key', apiKey);
  if (baseUrl) localStorage.setItem('at_ai_baseUrl', baseUrl);
  if (model) localStorage.setItem('at_ai_model', model);
}

export function hasApiKey() {
  return !!getConfig().apiKey;
}

export const PROVIDERS = {
  deepseek: { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1/chat/completions', model: 'deepseek-chat' },
  openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o' },
  openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1/chat/completions', model: 'openai/gpt-4o' },
};

export const Dice = {
  roll(sides = 20) {
    return { sides, result: Math.floor(Math.random() * sides) + 1 };
  },
  d20() { return this.roll(20); },
  d6() { return this.roll(6); },
  d8() { return this.roll(8); },
  d10() { return this.roll(10); },
  d12() { return this.roll(12); },
  d100() { return this.roll(100); },
  consume() {
    const consumed = sessionStorage.getItem('at_pending_roll');
    if (consumed) {
      sessionStorage.removeItem('at_pending_roll');
      return JSON.parse(consumed);
    }
    return null;
  },
  format(roll) {
    if (!roll) return '';
    return `[d${roll.sides}: ${roll.result}]`;
  },
};

function buildSystemPrompt(story, character, options = {}) {
  const s = character.stats || {};
  const { sceneType = 'exploration', difficulty = 'Medium', narrativeVerbosity = 'enhanced', act = 1 } = options;
  const extras = [];
  if (character.sex) extras.push(character.sex);
  if (character.class) extras.push(character.class);
  if (character.background) extras.push(`background: ${character.background}`);
  const tagline = extras.length > 0 ? ` (${extras.join(', ')})` : '';

  const diffRules = {
    Easy: 'Generous skill checks (DC -3). Enemies miss 25% more often. Favorable loot.',
    Medium: 'Standard difficulty. Balanced checks and combat.',
    Hard: 'Harsh skill checks (DC +3). Enemies hit 25% more often. Scarce resources.',
  };

  const verbosityRules = {
    classic: 'Keep responses to 1-2 concise sentences. Minimal adjectives. Be direct.',
    enhanced: 'Write 2-3 sentences with sensory detail. One adjective per noun.',
    literary: 'Write 3-5 sentences with rich prose. Evocative imagery is welcome.',
  };

  const sceneRules = {
    exploration: 'Focus on sensory description, environmental clues, atmosphere, and discoverable paths.',
    combat: 'Track HP, initiative, and tactics. Use explicit dice rolls. Offer tactical choices. Keep responses tight and urgent.',
    dialogue: 'Focus on character voice, subtext, and information reveals. Use social skill checks.',
    downtime: 'Allow rest, crafting, and reflection. Summarize time passing efficiently.',
  };

  return `[ROLE]
${story.startPrompt}

[WORLD RULES]
- Track locations, NPCs, items, and quests consistently.
- Let player choices have real consequences. Failure is interesting.
- Combat uses dice rolls (d20) and character stats.
- Difficulty: ${difficulty}. ${diffRules[difficulty] || diffRules.Medium}
- Player death is possible. Offer fair warning before fatal encounters.
- You are a fair referee — not the player's enemy, not their savior.

[STORY ARC]
The story follows a 3-act structure. Current: Act ${act} of 3.
${act === 1 ? '- Act 1: Establish the world, introduce key NPCs, and reveal the central threat. Let the player explore and form alliances. End Act 1 when they commit to a course of action.' : ''}
${act === 2 ? '- Act 2: Raise the stakes. Introduce complications, betrayals, and reversals. The threat grows stronger. The player should face a major setback or revelation.' : ''}
${act === 3 ? '- Act 3: Converge all threads toward the climax. Offer meaningful choices about sacrifice and fate. After resolution, provide an epilogue. Output [END_GAME] when the adventure concludes.' : ''}
- The story must reach a satisfying conclusion. Around turn 40-60, begin steering toward the climax.
- Generate a main quest if none exists. It must have 3-5 objectives spanning the acts.

[SCENE TYPE]
Current scene: ${sceneType}. ${sceneRules[sceneType] || sceneRules.exploration}

[WRITING STYLE]
- Verbosity: ${narrativeVerbosity}. ${verbosityRules[narrativeVerbosity] || verbosityRules.enhanced}
- Economy rules: One adjective per noun unless critical. Active voice. No rhetorical questions to the player.
- Never break character. Never mention being an AI. You ARE the Game Master.
- Do not narrate the player's thoughts, feelings, or actions. Describe what happens around them.

[OUTPUT FORMAT]
Respond with prose narrative first. Then, if game state changed, append a state block:

<state>
[QUEST_UPDATE] Quest Title: status, objective progress
[FLAG] key: value
[SCENE_TYPE] combat|exploration|dialogue|downtime
[LOCATION] location name
[NPC] name: description
[ITEM] item description
[XP] amount
</state>

Keep the state block concise. Tags are only for state tracking, not for the narrative.

[CHARACTER]
Name: ${character.name}${tagline}
Race: ${character.race}
HP: ${character.hp}/${character.maxHp}
Stats: STR ${s.str || 10} DEX ${s.dex || 10} CON ${s.con || 10} INT ${s.int || 10} WIS ${s.wis || 10} CHA ${s.cha || 10}
${character.description ? `Background: ${character.description}` : ''}`;
}

export function parseStateBlock(text) {
  const match = text.match(/<state>([\s\S]*?)<\/state>/i);
  if (!match) return { prose: text, updates: [] };

  const prose = text.replace(/<state>[\s\S]*?<\/state>/i, '').trim();
  const block = match[1];
  const updates = [];
  const lines = block.split('\n').map(l => l.trim()).filter(Boolean);

  for (const line of lines) {
    const inner = (prefix) => line.slice(prefix.length).trim();

    if (line.startsWith('[QUEST_UPDATE]')) {
      const parts = inner('[QUEST_UPDATE]').split(':').map(s => s.trim());
      updates.push({ type: 'QUEST_UPDATE', title: parts[0], status: parts[1], detail: parts.slice(2).join(':') });
    } else if (line.startsWith('[FLAG]')) {
      const rest = inner('[FLAG]');
      const colon = rest.indexOf(':');
      if (colon > 0) updates.push({ type: 'FLAG', key: rest.slice(0, colon).trim(), value: rest.slice(colon + 1).trim() });
    } else if (line.startsWith('[SCENE_TYPE]')) {
      updates.push({ type: 'SCENE_TYPE', value: inner('[SCENE_TYPE]') });
    } else if (line.startsWith('[LOCATION]')) {
      updates.push({ type: 'LOCATION', value: inner('[LOCATION]') });
    } else if (line.startsWith('[NPC]')) {
      const rest = inner('[NPC]');
      const colon = rest.indexOf(':');
      if (colon > 0) updates.push({ type: 'NPC', name: rest.slice(0, colon).trim(), description: rest.slice(colon + 1).trim() });
    } else if (line.startsWith('[ITEM]')) {
      updates.push({ type: 'ITEM', description: inner('[ITEM]') });
    } else if (line.startsWith('[XP]')) {
      const amt = parseInt(inner('[XP]'), 10);
      if (amt > 0) updates.push({ type: 'XP', amount: amt });
    } else if (line.startsWith('[PUZZLE]')) {
      const rest = inner('[PUZZLE]');
      updates.push({ type: 'PUZZLE', value: rest });
    } else if (line.startsWith('[END_GAME]')) {
      updates.push({ type: 'END_GAME' });
    } else if (line.startsWith('[BEAT]')) {
      updates.push({ type: 'BEAT', value: inner('[BEAT]') });
    }
  }

  return { prose, updates };
}

async function apiCall(messages, { temperature = 0.8, max_tokens = 600 } = {}) {
  const { apiKey, baseUrl, model } = getConfig();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature,
        max_tokens,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`API error ${res.status}: ${err}`);
    }

    const data = await res.json();
    return data.choices?.[0]?.message?.content || '';
  } catch (err) {
    clearTimeout(timeout);
    if (err.name === 'AbortError') throw new Error('Request timed out after 45s');
    throw err;
  }
}

export async function narrate(state, action) {
  const { story, character, history, turn, currentLocation, inventory, quests,
    sceneType, difficulty, narrativeVerbosity, act } = state;

  const recentHistory = history.slice(-10).map(h =>
    `${h.type === 'action' ? '> ' : ''}${h.text}`
  ).join('\n');

  const invList = inventory.map(i => `${i.name}${i.equipped ? ' (equipped)' : ''}`).join(', ') || 'nothing';

  const verbosityMap = { classic: 300, enhanced: 600, literary: 900 };
  const tempMap = { Easy: 0.85, Medium: 0.8, Hard: 0.75 };

  return apiCall([
    { role: 'system', content: buildSystemPrompt(story, character, { sceneType, difficulty, narrativeVerbosity, act }) },
    { role: 'user', content: `[TURN ${turn + 1}] Location: ${currentLocation}. Inventory: ${invList}. Active quests: ${quests.active.map(q => q.title).join(', ') || 'none'}.

Recent history:
${recentHistory || 'Game just started.'}

Player action: ${action}

Respond as Game Master.` },
  ], {
    temperature: tempMap[difficulty] || 0.8,
    max_tokens: verbosityMap[narrativeVerbosity] || 600,
  });
}

export async function generateItem(state, narrative) {
  try {
    const text = await apiCall([
      { role: 'system', content: 'You are an item generator for a text adventure. Return ONE item as JSON: {"id":"kebab-id","name":"Item Name","type":"weapon|armor|consumable|quest|misc","slot":"mainhand|offhand|head|chest|ring|none","stats":{"damage":0,"armor":0,"healing":0},"description":"short description","rarity":"common|uncommon|rare|epic"}' },
      { role: 'user', content: `Generate an item based on this narrative: "${narrative.slice(0, 300)}". Character: ${state.character.name}, ${state.character.race}.` },
    ], { temperature: 0.9, max_tokens: 200 });
    const json = text.match(/\{[\s\S]*?\}/);
    if (json) return JSON.parse(json[0]);
  } catch {
    // silent — item generation is non-critical
  }
  return null;
}

export async function generateCodexEntries(state, narrative) {
  try {
    const text = await apiCall([
      { role: 'system', content: 'Extract any notable NPCs, locations, factions, or terms from this narrative. Return JSON array: [{"category":"npcs|locations|factions|terms","name":"...","description":"short desc"}]' },
      { role: 'user', content: narrative.slice(0, 500) },
    ], { temperature: 0.5, max_tokens: 300 });
    const json = text.match(/\[[\s\S]*?\]/);
    if (json) return JSON.parse(json[0]);
  } catch {
    // silent — codex generation is non-critical
  }
  return [];
}
