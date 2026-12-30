import { requestStory } from '../narrator/ai-narrate.js';
import { stripNarrativeArtifacts } from '../narrator/ai-parser.js';
import { heroIsFeral } from '../../engine/world/hero-continuity.js';
import { SKILLS } from '../../engine/rules/character-systems.js';
import { summarizeSeasonalArcForPrompt } from '../../engine/core/seasonal-arcs';
import { buildGmControlPanel } from './gm-control-panel.js';

export const PLAYER_META_DELIMITER = '<<<PLAYER_META>>>';

export const STORY_WRITER_MODES = [
  { id: 'opening', label: 'Opening', desc: 'Draft an opening scene to hook the AI player.' },
  { id: 'draft', label: 'Draft scene', desc: 'Continue the scene after the player’s last action.' },
  { id: 'twist', label: 'Twist', desc: 'Suggest one grounded twist or revelation.' },
  { id: 'npc', label: 'NPC line', desc: 'Write a memorable in-character NPC reaction.' },
  { id: 'complication', label: 'Complication', desc: 'Add a tangible cost, hazard, or obstacle.' },
  { id: 'polish', label: 'Polish draft', desc: 'Sharpen your current draft into vivid GM prose.' },
];

const VALID_SKILLS = new Set(Object.keys(SKILLS || {}).map(k => k.toLowerCase()));

function cleanText(raw = '') {
  return stripNarrativeArtifacts(String(raw || ''))
    .replace(/<think>[\s\S]*$/i, '')
    .trim();
}

export function parseAiPlayerReply(rawText = '') {
  let source = String(rawText || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/i, '')
    .trim();

  let metaRaw = '';
  const delimIdx = source.indexOf(PLAYER_META_DELIMITER);
  if (delimIdx >= 0) {
    metaRaw = source.slice(delimIdx + PLAYER_META_DELIMITER.length).trim();
    source = source.slice(0, delimIdx).trim();
  } else {
    const partialDelim = source.search(/<<<PLAYER_META/i);
    if (partialDelim >= 0) source = source.slice(0, partialDelim).trim();
    const fenced = source.match(/```json\s*([\s\S]*?)\s*```\s*$/i);
    if (fenced) {
      metaRaw = fenced[1].trim();
      source = source.slice(0, fenced.index).trim();
    }
  }

  let intent = '';
  let check = null;
  if (metaRaw) {
    const jsonMatch = metaRaw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        if (typeof parsed.intent === 'string') {
          intent = parsed.intent.trim().slice(0, 80);
        }
        if (typeof parsed.check === 'string') {
          const normalized = parsed.check.trim().toLowerCase().replace(/\s+/g, '_');
          if (VALID_SKILLS.has(normalized)) check = normalized;
        }
      } catch { /* ignore malformed optional metadata */ }
    }
  }

  return {
    text: cleanText(source),
    intent,
    check,
  };
}

function buildPlayerCharacterSummary(state = {}) {
  const c = state.character || {};
  const stats = c.stats || {};
  const inv = (state.inventory || [])
    .filter(item => item?.identified !== false && item?.name)
    .slice(0, 8)
    .map(item => item.name);
  const quests = (state.quests?.active || []).map(q => q.title).filter(Boolean).slice(0, 4);
  const feral = heroIsFeral(c);
  const statLine = ['str', 'dex', 'con', 'int', 'wis', 'cha']
    .map(k => `${k.toUpperCase()} ${stats[k] ?? 10}`)
    .join(', ');

  return [
    `Hero: ${c.name || 'Mira'} (${c.sex || 'Female'} ${c.race || 'Kitsune'} ${c.class || 'Mage'}, ${c.background || 'Adventurer'})`,
    c.form ? `Current form: ${c.form}` : '',
    feral ? 'Body: four-legged feral animal (use paws, muzzle, ears, tail, and quadruped movement; no hands or upright human gestures).' : '',
    `HP: ${c.hp ?? 10}/${c.maxHp ?? 10} · Gold: ${state.resources?.gold ?? 0} gp · Location: ${state.currentLocation || 'Aurelia Crossing'} · Day ${state.day || 1} (${state.timeOfDay || 'morning'}, ${state.weather || 'clear'})`,
    `Stats: ${statLine}`,
    inv.length ? `Gear: ${inv.join(', ')}` : '',
    quests.length ? `Active goals: ${quests.join('; ')}` : '',
  ].filter(Boolean).join('\n');
}

function buildPlayerHistoryMessages(history = [], gmNarration = '', maxChars = 5200) {
  const turns = [];
  let used = 0;

  for (let i = history.length - 1; i >= 0; i--) {
    const entry = history[i];
    if (!entry || entry.type === 'day_break') continue;
    const text = cleanText(entry.text || '');
    if (!text) continue;
    const role = entry.type === 'action' ? 'assistant' : 'user';
    const content = entry.type === 'system' ? `[Table note] ${text}` : text;
    if (used + content.length > maxChars && turns.length > 0) break;
    const clipped = content.length > maxChars ? content.slice(-maxChars) : content;
    turns.unshift({ role, content: clipped });
    used += clipped.length;
    if (used >= maxChars) break;
  }

  const merged = [];
  for (const msg of turns) {
    const prev = merged[merged.length - 1];
    if (prev && prev.role === msg.role) {
      prev.content = `${prev.content}\n\n${msg.content}`;
    } else {
      merged.push({ ...msg });
    }
  }

  const trimmedGm = cleanText(gmNarration);
  if (trimmedGm) {
    const last = merged[merged.length - 1];
    const alreadyPresent = last?.role === 'user' && last.content.includes(trimmedGm);
    if (!alreadyPresent) {
      if (last?.role === 'user') {
        last.content = `${last.content}\n\n${trimmedGm}`;
      } else {
        merged.push({ role: 'user', content: trimmedGm });
      }
    }
  }

  if (merged.length > 0 && merged[0].role === 'assistant') {
    merged.unshift({ role: 'user', content: 'The Game Master opens the scene. What do you do?' });
  }
  if (merged.length === 0) {
    merged.push({ role: 'user', content: trimmedGm || 'You arrive in Aurelia Crossing. What do you do?' });
  }

  return merged;
}

export function buildAiPlayerPrompt(state = {}, gmNarration = '') {
  const heroName = state.character?.name || 'Mira';
  const feral = heroIsFeral(state.character || {});
  const system = [
    `You are the AI PLAYER in a tabletop solo RPG, roleplaying strictly in first person as ${heroName}.`,
    'The human user is your Game Master (GM). Every user message is a scene narrated by the GM.',
    buildPlayerCharacterSummary(state),
    'Rules:',
    '- Speak and act strictly in character as the hero ("I..."). React to what the GM just described with authentic personality, curiosity, caution, or wit.',
    '- Write spoken dialogue in quotation marks when addressing NPCs.',
    '- Declare ONE clear, concrete action or question at the end so the GM can adjudicate it.',
    '- NEVER control NPCs, invent hidden GM facts, change your HP/gold/items, or narrate whether your attempted action succeeds or fails. Leave all outcomes and dice rolls to the GM.',
    feral ? '- Keep all physical cues quadruped and feral (paws, muzzle, ears, tails).' : '',
    '- Keep your reply tight and engaging: 1–3 short paragraphs (under ~150 words).',
    `- Optionally end on a new line with:\n${PLAYER_META_DELIMITER}\n{"intent":"short 2-5 word summary","check":"skill_name_or_null"}\n(Use null if no roll is needed, or a D&D skill key like perception, investigation, persuasion, arcana, stealth, insight, athletics, acrobatics, deception, intimidation, survival, medicine.)`,
  ].filter(Boolean).join('\n');

  const historyMsgs = buildPlayerHistoryMessages(state.history || [], gmNarration, 5200);
  return {
    messages: [{ role: 'system', content: system }, ...historyMsgs],
    temperature: 0.85,
    top_p: 0.93,
    frequency_penalty: 0.2,
    presence_penalty: 0.14,
    max_tokens: 700,
  };
}

export function requestAiPlayerStream(state, gmNarration, { onChunk, onDone, onError } = {}) {
  const controller = new AbortController();
  const body = { ...buildAiPlayerPrompt(state, gmNarration), stream: true };
  const promise = requestStory(body, controller.signal, (_chunk, fullText) => {
    if (controller.signal.aborted) return;
    onChunk?.(parseAiPlayerReply(fullText).text, fullText);
  }).then(
    (fullText) => {
      if (!controller.signal.aborted) onDone?.(fullText);
    },
    (err) => {
      onError?.(controller.signal.aborted ? new Error('AI Player stopped by the GM.') : err);
    },
  );
  return { abort: () => controller.abort(), promise };
}

function buildChronicleTranscript(state = {}, maxChars = 4800) {
  const heroName = state.character?.name || 'Mira';
  const lines = [];
  let used = 0;
  const history = state.history || [];

  for (let i = history.length - 1; i >= 0; i--) {
    const entry = history[i];
    if (!entry || entry.type === 'day_break') continue;
    const text = cleanText(entry.text || '');
    if (!text) continue;
    const label = entry.type === 'narration' ? 'GM' : entry.type === 'action' ? `Player (${heroName})` : 'Note';
    const line = `${label}: ${text}`;
    if (used + line.length > maxChars && lines.length > 0) break;
    lines.unshift(line.length > maxChars ? line.slice(-maxChars) : line);
    used += line.length;
    if (used >= maxChars) break;
  }

  return lines.join('\n\n');
}

const WRITER_MODE_SPECS = {
  opening: {
    temp: 0.82,
    maxTokens: 520,
    instruction: (heroName, loc) =>
      `Draft a crisp opening GM scene (2 short paragraphs) introducing ${heroName} to ${loc}. Ground it in tangible sensory details, one ordinary local cost or pressure, and one intriguing hook or NPC line. End on an observable detail that invites ${heroName} to act.`,
  },
  draft: {
    temp: 0.8,
    maxTokens: 550,
    instruction: (heroName) =>
      `Draft the next GM narration (1–3 short paragraphs) resolving the world's and NPCs' immediate reaction to ${heroName}'s latest action. Honor any table dice roll noted below. Move the scene forward by changing one concrete fact, and end on an observable detail or spoken NPC line that invites ${heroName} to respond.`,
  },
  twist: {
    temp: 0.88,
    maxTokens: 320,
    instruction: () =>
      'Propose ONE grounded, surprising twist or hidden detail that fits the current scene (1 short paragraph, 2–4 sentences). Make it playable and concrete, not melodramatic.',
  },
  npc: {
    temp: 0.86,
    maxTokens: 280,
    instruction: () =>
      'Write ONE memorable in-character NPC reaction and spoken line of dialogue that fits the current scene (1 short paragraph, 2–3 sentences). Give the NPC a practical motive.',
  },
  complication: {
    temp: 0.84,
    maxTokens: 300,
    instruction: () =>
      'Introduce ONE tangible complication, cost, timer, or hazard (1 short paragraph, 2–4 sentences) that creates a meaningful choice without instantly harming or trapping the hero.',
  },
  polish: {
    temp: 0.72,
    maxTokens: 550,
    instruction: () =>
      'Polish and sharpen the GM’s draft below into vivid, readable fantasy prose (1–3 short paragraphs). Keep EVERY fact, outcome, NPC, and number intact. Do not invent new plot twists or write the player’s reaction.',
  },
};

export function buildStoryWriterPrompt(state = {}, { mode = 'draft', currentDraft = '', lastPlayerAction = '', lastRoll = null } = {}) {
  const safeMode = WRITER_MODE_SPECS[mode] ? mode : 'draft';
  const spec = WRITER_MODE_SPECS[safeMode];
  const heroName = state.character?.name || 'Mira';
  const loc = state.currentLocation || 'Aurelia Crossing';
  const transcript = buildChronicleTranscript(state, 4800);
  const arcNote = summarizeSeasonalArcForPrompt(state.seasonalArc);
  const gmPanel = buildGmControlPanel(state);
  const gmPanelSummary = [
    gmPanel?.activeClocks?.length ? `Active clocks: ${gmPanel.activeClocks.slice(0, 3).map(c => `${c.name}(${c.progress}/${c.max})`).join(', ')}` : '',
    gmPanel?.pressures?.length ? `Pressures: ${gmPanel.pressures.slice(0, 2).join('; ')}` : '',
  ].filter(Boolean).join(' | ');

  const system = [
    `You are the Story Writer AI — a co-GM assistant helping a human Game Master run a solo fantasy RPG for an AI-controlled player named ${heroName}.`,
    buildPlayerCharacterSummary(state),
    arcNote,
    gmPanelSummary ? `[GM CONTROL PANEL] ${gmPanelSummary}` : '',
    'Output rules:',
    '- Output ONLY ready-to-use GM prose (no preamble, no "Here is a draft", no bullet lists, no markdown headings, no JSON blocks).',
    '- Write in second person ("you") or crisp third-person scene narration suitable for reading to the player.',
    `- NEVER write ${heroName}’s dialogue, feelings, or chosen next action.`,
    '- Keep paragraphs short, sensory, and grounded. Skip moralizing or rhetorical questions.',
    '- Match the table’s pace: let quiet scenes (waking up, resting, eating, chatting) stay calm and unhurried. Never force an unprovoked attack, ambush, or sudden crisis unless the GM asks for a Complication/Twist or the scene is already in danger.',
  ].join('\n');

  const parts = [];
  if (transcript) parts.push(`[RECENT CHRONICLE]\n${transcript}`);
  if (lastPlayerAction && safeMode !== 'opening') {
    parts.push(`[LATEST ACTION BY ${heroName.toUpperCase()}]\n${cleanText(lastPlayerAction)}`);
  }
  if (lastRoll?.detail && safeMode === 'draft') {
    parts.push(`[GM DICE ROLL — HONOR THIS RESULT]\n${lastRoll.detail}`);
  }
  if (safeMode === 'polish' && String(currentDraft || '').trim()) {
    parts.push(`[GM DRAFT TO POLISH]\n${String(currentDraft).trim()}`);
  }
  parts.push(`[TASK: ${safeMode.toUpperCase()}]\n${spec.instruction(heroName, loc)}`);

  return {
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: parts.join('\n\n') },
    ],
    temperature: spec.temp,
    top_p: 0.92,
    frequency_penalty: 0.18,
    presence_penalty: 0.12,
    max_tokens: spec.maxTokens,
  };
}

export function requestStoryWriterStream(state, options = {}) {
  const { onChunk, onDone, onError, ...promptOpts } = options;
  const controller = new AbortController();
  const body = { ...buildStoryWriterPrompt(state, promptOpts), stream: true };
  const promise = requestStory(body, controller.signal, (_chunk, fullText) => {
    if (controller.signal.aborted) return;
    onChunk?.(cleanText(fullText), fullText);
  }).then(
    (fullText) => {
      if (!controller.signal.aborted) onDone?.(cleanText(fullText));
    },
    (err) => {
      onError?.(controller.signal.aborted ? new Error('Story Writer stopped.') : err);
    },
  );
  return { abort: () => controller.abort(), promise };
}

export function buildOfflineAiPlayerReply(state = {}, gmNarration = '') {
  const c = state.character || {};
  const feral = heroIsFeral(c);
  const loc = state.currentLocation || 'Aurelia Crossing';
  const snippet = cleanText(gmNarration);
  const hasQuote = /["“][^"”]+["”]/.test(snippet);

  if (hasQuote) {
    const move = feral
      ? 'I lower myself onto my forepaws, ears angled forward, and let out a low, attentive sound as I study the speaker carefully.'
      : 'I tilt my head and meet their gaze evenly, weighing what they just said before speaking.';
    return {
      text: `${move}\n\n"That sounds like more than routine work. Who else knows about this, and what happens if I look closer?"`,
      intent: 'Question the speaker',
      check: 'insight',
    };
  }

  return {
    text: feral
      ? `I pace slowly across the ground at ${loc}, nose lifting to catch every stray scent of oil, rain, and magic before stepping toward the nearest point of interest.\n\nI inspect the closest clue carefully without touching anything openly hostile.`
      : `I pause to take stock of ${loc}, keeping a hand ready near my gear as I scan the crowd and notice what seems out of place.\n\nI step closer to examine the most unusual detail in the scene.`,
    intent: 'Inspect the scene',
    check: 'perception',
  };
}

export function buildOfflineStoryWriterDraft(state = {}, { mode = 'draft', currentDraft = '', lastPlayerAction = '', lastRoll = null } = {}) {
  const loc = state.currentLocation || 'Aurelia Crossing';
  const hero = state.character?.name || 'Mira';
  if (mode === 'opening') {
    return `Late-morning light slants across the damp cobbles of ${loc}. Merchants rattle shutters open while a dock clerk pins a fresh parchment notice beside the Bronze Guild Board—thirty-five gold for a missing ledger near Berth 4, far more than the two gold a day the wharves normally pay.\n\nA warm smell of cedar smoke drifts from the tavern doorway. Across the lane, a tired harbor guard glances at the notice and shakes his head once before moving on.`;
  }
  if (mode === 'twist') {
    return 'Tucked behind the wax seal is a faint stamped glyph matching an old Helios-9 freight clearance—someone here has been moving contraband through the closed east berth.';
  }
  if (mode === 'npc') {
    return 'A soot-smudged courier pauses beside the post and lowers her voice. "You did not hear it from me, but the clerk left his lantern burning and his boots by the door. People do not flee with nothing unless they expect to come right back."';
  }
  if (mode === 'complication') {
    return 'A heavy rain squall rolls in from the bay, soaking loose ink and pushing the dock crew indoors. The harbor bell rings once—the watch changes in ten minutes, and whoever stayed at Berth 4 will notice the lantern soon.';
  }
  if (mode === 'polish' && String(currentDraft || '').trim()) {
    return String(currentDraft).trim().replace(/\s+/g, ' ');
  }
  const rollNote = lastRoll?.detail
    ? `${lastRoll.success ? 'The effort pays off cleanly.' : 'The attempt hits an unexpected snag.'} `
    : '';
  const cue = lastPlayerAction ? 'Responding to that move, ' : '';
  return `${rollNote}${cue}the bustle of ${loc} shifts around ${hero}. The nearest witness hesitates, glancing once toward the corner alley before setting a heavy iron key onto the edge of the wooden rail. "Keep your voice down," they murmur, "and decide whether you want the truth or just the coin."`;
}
