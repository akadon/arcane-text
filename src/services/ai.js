const API_KEY = 'sk-60177e26f851484fbd60ff6a106a83a7';
const BASE_URL = 'https://api.deepseek.com/v1/chat/completions';
const MODEL = 'deepseek-chat';

export function getApiKey() {
  return API_KEY;
}

export function setApiKey(_key) {
  // key is hardcoded — no-op
}

export function hasApiKey() {
  return true;
}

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

function buildSystemPrompt(story, character) {
  const s = character.stats || {};
  const extras = [];
  if (character.sex) extras.push(character.sex);
  if (character.class) extras.push(character.class);
  if (character.background) extras.push(`background: ${character.background}`);
  const tagline = extras.length > 0 ? ` (${extras.join(', ')})` : '';

  return `${story.startPrompt}

Current character:
Name: ${character.name}${tagline}
Race: ${character.race}
HP: ${character.hp}/${character.maxHp}
Stats: STR ${s.str || 10}, DEX ${s.dex || 10}, CON ${s.con || 10}, INT ${s.int || 10}, WIS ${s.wis || 10}, CHA ${s.cha || 10}
Description: ${character.description || 'Unknown'}

Respond as the Game Master. Keep responses between 100-300 words unless more detail is needed.`;
}

async function apiCall(messages, { temperature = 0.8, max_tokens = 600 } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    const res = await fetch(BASE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: MODEL,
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
  const { story, character, history, turn, currentLocation, inventory, quests } = state;

  const recentHistory = history.slice(-10).map(h =>
    `${h.type === 'action' ? '> ' : ''}${h.text}`
  ).join('\n');

  const invList = inventory.map(i => `${i.name}${i.equipped ? ' (equipped)' : ''}`).join(', ') || 'nothing';

  return apiCall([
    { role: 'system', content: buildSystemPrompt(story, character) },
    { role: 'user', content: `[TURN ${turn + 1}] Location: ${currentLocation}. Inventory: ${invList}. Active quests: ${quests.active.map(q => q.title).join(', ') || 'none'}.

Recent history:
${recentHistory || 'Game just started.'}

Player action: ${action}

Respond as Game Master.` },
  ], { temperature: 0.8, max_tokens: 600 });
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
