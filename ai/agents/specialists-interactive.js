import { filterVisibleSecrets } from '../../engine/memory/chronicle-memory.js';
import { runSpecialistAgent } from './client.js';

function scrubSecrets(text, state) {
  let out = String(text || '');
  const blocked = filterVisibleSecrets(state);
  if (!Array.isArray(blocked) || !blocked.length) return out;
  for (const secret of blocked) {
    if (!secret || String(secret).length < 3) continue;
    const escaped = String(secret).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escaped, 'gi'), '[hidden]');
  }
  return out;
}

export async function runLoreOracleAgent(state, { question = '', subject = {}, mode = 'info', oracleRoll = null } = {}, opts = {}) {
  const passages = (state.history || [])
    .filter(e => e?.type === 'narration' && e.text)
    .slice(-4)
    .map(e => scrubSecrets(String(e.text).slice(0, 420), state));

  const fallback = () => ({
    answer: mode === 'oracle_interpret'
      ? `The oracle verdict (${oracleRoll?.answer || 'uncertain'}) hints that your question carries immediate, grounded weight here in ${state.currentLocation || 'this place'}.`
      : 'No live narrator response is available right now. Check the visible scene notes above.',
    confidence: 'low',
    unknowns: '',
  });

  const systemPrompt = mode === 'oracle_interpret'
    ? 'You are a tabletop RPG Oracle Interpreter. Turn the yes/no oracle verdict into a crisp 1-2 sentence in-world reading grounded ONLY in the current scene. Time is paused; do NOT advance the story or reveal hidden curses. Return ONLY JSON: {"answer":"1-2 sentences","confidence":"high|medium|low","unknowns":""}.'
    : 'You are a turn-free RPG Lore & Scene Assistant. Answer strictly from visible evidence only. Time is paused; no new events, rolls, secrets, or state changes. Identify unknowns honestly. Return ONLY JSON: {"answer":"clear concise answer","confidence":"high|medium|low","unknowns":""}.';

  const payload = mode === 'oracle_interpret'
    ? { location: state.currentLocation, day: state.day, time: state.timeOfDay, question, oracleRoll, recent: passages }
    : { location: state.currentLocation, day: state.day, time: state.timeOfDay, subject, question, recent: passages };

  const res = await runSpecialistAgent('lore_oracle', [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: JSON.stringify(payload) },
  ], { ...opts, turn: state.turn || 0, phase: 'interactive', fallback });
  if (res.ok && res.data?.answer) {
    res.data = { ...res.data, answer: scrubSecrets(String(res.data.answer).trim().slice(0, 900), state) };
  }
  return res;
}

export async function runShopkeeperAgent(state, { shop, playerMessage = '', selectedItem = null, repLabel = 'Neutral', repScore = 0 } = {}, opts = {}) {
  const keeper = shop?.shopkeeper || { name: 'Merchant', personality: 'practical' };
  const fallback = () => ({
    reply: `${keeper.name} considers your words. "Fair coin gets fair trade."`,
    haggleBonusMod: 0,
    repDelta: 0,
    rumorHint: '',
  });

  const messages = [
    {
      role: 'system',
      content: `You are ${keeper.name}, a ${keeper.personality} shopkeeper running ${shop?.typeName || 'a shop'} in ${state.currentLocation || 'town'}. Speak plainly and directly in character (1-2 short sentences, no riddles). React to the customer's tone and local standing (${repLabel}, ${repScore}). Return ONLY JSON: {"reply":"","haggleBonusMod":0,"repDelta":0,"rumorHint":""}. haggleBonusMod is -3..3; repDelta is -2..2 (-1/-2 if rude or insulting, +1/+2 if genuinely polite or generous).`,
    },
    {
      role: 'user',
      content: `Hero: ${state.character?.name || 'Customer'} (${state.character?.race || 'Human'}, ${state.character?.form || 'baseline'}) | Standing: ${repLabel} (${repScore})\nItem discussed: ${selectedItem?.name || 'general wares'}\nCustomer says: ${playerMessage}`,
    },
  ];
  const res = await runSpecialistAgent('shopkeeper_agent', messages, {
    ...opts, turn: state.turn || 0, phase: 'interactive', entity: keeper.name, fallback,
  });
  if (res.ok && res.data) {
    res.data = {
      reply: String(res.data.reply || '').slice(0, 260),
      haggleBonusMod: Math.max(-3, Math.min(3, Math.round(Number(res.data.haggleBonusMod) || 0))),
      repDelta: Math.max(-2, Math.min(2, Math.round(Number(res.data.repDelta) || 0))),
      rumorHint: String(res.data.rumorHint || '').slice(0, 140),
    };
  }
  return res;
}

export async function runHintStrategistAgent(state, opts = {}) {
  const fallback = () => ({ gentle: '', clearer: '', bold: '', peacefulAlternative: '' });
  const recent = (state.history || [])
    .filter(e => e?.type === 'narration' && e.text)
    .slice(-3)
    .map(e => scrubSecrets(String(e.text).slice(0, 260), state))
    .join('\n---\n');

  const messages = [
    {
      role: 'system',
      content: 'You are a spoiler-free RPG Hint Strategist. Give 3 escalating hints plus one peaceful alternative grounded strictly in visible scene facts. Never reveal hidden curses. Return ONLY JSON: {"gentle":"","clearer":"","bold":"","peacefulAlternative":""}.',
    },
    {
      role: 'user',
      content: `Place: ${state.currentLocation || 'Aurelia Crossing'} | Active quests: ${(state.quests?.active || []).map(q => q.title).join(', ') || 'none'}\nRecent scenes:\n${recent}`,
    },
  ];
  const res = await runSpecialistAgent('hint_strategist', messages, {
    ...opts, turn: state.turn || 0, phase: 'interactive', fallback,
  });
  if (res.ok && res.data) {
    res.data = {
      gentle: scrubSecrets(String(res.data.gentle || '').slice(0, 200), state),
      clearer: scrubSecrets(String(res.data.clearer || '').slice(0, 200), state),
      bold: scrubSecrets(String(res.data.bold || '').slice(0, 200), state),
      peacefulAlternative: scrubSecrets(String(res.data.peacefulAlternative || '').slice(0, 200), state),
    };
  }
  return res;
}

export async function runGmCoachAgent(state, { aiPlayerAction = '', aiPlayerIntent = '' } = {}, opts = {}) {
  const fallback = () => ({
    suggestedCheck: '',
    suggestedDc: 12,
    npcReactionHook: '',
    continuityReminder: '',
    brief: `Consider a grounded NPC response to ${state.character?.name || 'the hero'}'s move.`,
  });

  const messages = [
    {
      role: 'system',
      content: 'You are a Gamemaster Mode Coach. After the AI Player moves, suggest one fair check/DC (or empty if free), one grounded NPC reaction hook, and one continuity reminder. Return ONLY JSON: {"suggestedCheck":"","suggestedDc":12,"npcReactionHook":"","continuityReminder":"","brief":"one crisp coaching tip"}.',
    },
    {
      role: 'user',
      content: `Location: ${state.currentLocation || 'Aurelia Crossing'} | Hero: ${state.character?.name || 'Hero'} (${state.character?.class || 'Adventurer'})\nAI Player action: ${aiPlayerAction}\nIntent: ${aiPlayerIntent}`,
    },
  ];
  return runSpecialistAgent('gm_coach', messages, { ...opts, turn: state.turn || 0, phase: 'interactive', fallback });
}

export async function runCharacterArchitectAgent(heroProfile = {}, opts = {}) {
  const fallback = () => ({
    appearance: heroProfile.appearance || '',
    tale: heroProfile.tale || '',
    portraitIdentity: '',
  });
  const speciesName = heroProfile.species?.name || heroProfile.race || 'Human';
  const roleName = heroProfile.role?.name || heroProfile.class || 'Adventurer';
  const pastName = heroProfile.past?.name || heroProfile.background || 'Wanderer';

  const messages = [
    {
      role: 'system',
      content: 'You are a Character Architect for a fantasy & furry RPG. Refine the hero appearance (2 crisp sentences), backstory (2 grounded sentences, no clichés), and concise Danbooru visual tags for portraitIdentity. Return ONLY JSON: {"appearance":"","tale":"","portraitIdentity":""}.',
    },
    {
      role: 'user',
      content: `Name: ${heroProfile.name || 'Wanderer'} | Species: ${speciesName} | Class: ${roleName} | Past: ${pastName} | Sex: ${heroProfile.sex || 'unspecified'}\nSeed look: ${heroProfile.appearance || ''}\nSeed tale: ${heroProfile.tale || ''}`,
    },
  ];
  const res = await runSpecialistAgent('character_architect', messages, { ...opts, phase: 'interactive', fallback });
  if (res.ok && res.data) {
    res.data = {
      appearance: String(res.data.appearance || heroProfile.appearance || '').slice(0, 260),
      tale: String(res.data.tale || heroProfile.tale || '').slice(0, 500),
      portraitIdentity: String(res.data.portraitIdentity || '').slice(0, 220),
    };
  }
  return res;
}

export async function runDuelOpponentAgent(state, { moveLabel = '', outcomeSummary = '' } = {}, opts = {}) {
  const duel = state?.socialDuel || {};
  const fallback = () => ({
    spokenCounter: `${duel.opponent || 'Your rival'} studies your stance and holds their ground.`,
    tell: 'watchful posture',
    nextWeakness: '',
  });
  if (!duel.active) return { ok: false, source: 'skipped', agentId: 'duel_opponent', data: fallback() };

  const messages = [
    {
      role: 'system',
      content: `You are ${duel.opponent || 'Rival Envoy'} in a tabletop Social Duel (${duel.practice || 'GuildHearing'}). Reply in 1 sharp in-character sentence and reveal a subtle tell. Return ONLY JSON: {"spokenCounter":"","tell":"","nextWeakness":""}.`,
    },
    {
      role: 'user',
      content: `Exchange ${duel.exchange || 1}/${duel.maxExchanges || 5} | Rival stance: ${duel.opponentStatement || ''}\nHero move: ${moveLabel} (${outcomeSummary})`,
    },
  ];
  return runSpecialistAgent('duel_opponent', messages, {
    ...opts, turn: state.turn || 0, phase: 'interactive', entity: duel.opponent || '', fallback,
  });
}
