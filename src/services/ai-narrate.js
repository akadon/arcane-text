import { getConfig, getNarratorPrefs, SAMPLING_PRESETS, apiCall, requestChat, checkCompletion, recordReply } from './ai-config';
import { getProviderCapabilities } from './ai-adapters';
import { buildFrozenSystemPrefix, buildVolatileTurnState } from './ai-prompt';
import { analyzeStoryMomentum } from './action-choices';
import { stripNarrativeArtifacts } from './ai-parser';

// A retry is always a player decision. Never resubmit a billable request in the background.
export const narrateWithRetry = narrate;
export const narrateStreamWithRetry = narrateStream;

function checkPrompt(check) {
  if (!check) return '';
  return `\n[DICE CHECK - FINAL, DO NOT REROLL]\n${check.label || check.skill || check.ability}: d20(${check.natural}) ${(check.modifier ?? 0) >= 0 ? '+' : ''}${check.modifier ?? 0} = ${check.total} vs DC ${check.dc} - ${check.success ? 'SUCCESS' : 'FAILURE'}${check.criticalSuccess ? ' (natural 20: critical success)' : ''}${check.criticalFailure ? ' (natural 1: critical failure)' : ''}. Narrate this exact outcome.\n`;
}

function spellPrompt(spellCast) {
  if (!spellCast?.summary) return '';
  return `\n[SPELL CAST - FINAL]\n${spellCast.summary}\n`;
}

function buildHistoryMessages(history, maxChars = 6000) {
  const rawTurns = [];
  let used = 0;
  let omitted = false;
  for (let i = (history || []).length - 1; i >= 0; i--) {
    const entry = history[i];
    if (!entry || entry.type === 'day_break') continue;
    const role = entry.type === 'narration' ? 'assistant' : 'user';
    const rawText = role === 'assistant'
      ? stripNarrativeArtifacts(entry.text || '')
      : `${entry.type === 'system' ? '[Note] ' : ''}${String(entry.text || '').trim()}`;
    if (!rawText) continue;
    if (used + rawText.length > maxChars && rawTurns.length > 0) {
      omitted = true;
      break;
    }
    const clipped = rawText.length > maxChars ? rawText.slice(-maxChars) : rawText;
    rawTurns.unshift({ role, content: clipped });
    used += clipped.length;
    if (used >= maxChars) {
      omitted = i > 0;
      break;
    }
  }
  // Merge adjacent same-role entries so local chat templates see clean alternating user/assistant turns.
  const merged = [];
  for (const msg of rawTurns) {
    const prev = merged[merged.length - 1];
    if (prev && prev.role === msg.role) {
      prev.content = `${prev.content}\n${msg.content}`;
    } else {
      merged.push({ ...msg });
    }
  }
  // Drop any trailing user message that duplicates the current turn or leaves consecutive users before final prompt.
  if (merged.length > 0 && merged[merged.length - 1].role === 'user') {
    const last = merged[merged.length - 1];
    if (last.content.length < 220) merged.pop();
  }
  // Ensure chat templates requiring user-first after system always start cleanly.
  if (merged.length > 0 && merged[0].role === 'assistant') {
    merged.unshift({ role: 'user', content: 'Begin the chronicle in Aurelia Crossing.' });
  }
  return { messages: merged, omitted };
}

const VERBOSITY_MAX_TOKENS = { classic: 900, enhanced: 1300, literary: 1900 };
const SCENE_BASE_TEMPS = { combat: 0.72, social_duel: 0.76, exploration: 0.8, dialogue: 0.85, downtime: 0.86 };
const DIFFICULTY_TEMP_SHIFT = { Easy: 0.04, Medium: 0, Hard: -0.04 };

export function resolveTurnSampling({ difficulty = 'Medium', sceneType = 'exploration', inCombat = false, inSocialDuel = false, samplingPreset = null } = {}) {
  const presetKey = samplingPreset || getNarratorPrefs().samplingPreset || 'balanced';
  const preset = SAMPLING_PRESETS[presetKey] || SAMPLING_PRESETS.balanced;
  const modeKey = inCombat ? 'combat' : inSocialDuel ? 'social_duel' : (SCENE_BASE_TEMPS[sceneType] ? sceneType : 'exploration');
  const baseTemp = SCENE_BASE_TEMPS[modeKey] ?? 0.8;
  const diffShift = DIFFICULTY_TEMP_SHIFT[difficulty] ?? 0;
  const temperature = Math.max(0.55, Math.min(1.05, Number((baseTemp + diffShift + preset.tempOffset).toFixed(2))));
  return {
    temperature,
    top_p: preset.top_p,
    frequency_penalty: preset.frequency_penalty,
    presence_penalty: preset.presence_penalty,
  };
}

export function buildTurnPrompt(state, action, { check, spellCast, directorEvent, actionSpec, preResolvedPlayerHit, resolvedEnemyTurn } = {}) {
  const {
    story, character, history, turn, day = 1, currentLocation,
    sceneType, difficulty, narrativeVerbosity, act, quests,
    companions, reputation, timeOfDay, weather,
    resources, conditions, progressTracks, factions, calendar,
    flags, npcMemory, spellSlots, knownSpells,
    readyAction, downtimeActivities, moraleState,
    loreFragments, activeTraps,
    campaignArc, playerChoices,
    establishedRules, npcVoices,
    socialCombat, combat, combatState, playerGoals, sessionRecap,
  } = state;

  const caps = getProviderCapabilities(getConfig().provider);
  const historyBudget = Math.max(2400, Math.min(7200, Math.round((caps.maxContextBudget || 5200) * 1.1)));
  const { messages: historyMessages, omitted } = buildHistoryMessages(history, historyBudget);
  const momentum = analyzeStoryMomentum(state);

  const activeCombat = combat?.active ? combat : combatState;
  const goalsLine = (playerGoals || []).filter(g => g.status === 'active').map(g => g.title).join('; ');

  // Tier 1 + Tier 2 byte-stable system prefix — NEVER embeds volatile HP/turn/location so KV cache hits stay hot!
  const frozenSystem = buildFrozenSystemPrefix(story, character, {
    difficulty,
    narrativeVerbosity,
    narrativeMood: state.narrativeMood,
  });

  // Tier 3 + Tier 4 volatile ledger placed at the tail (inside the final user message)
  const volatileLedger = buildVolatileTurnState(character, {
    ...state,
    _actionQuery: action,
    sceneType, difficulty, narrativeVerbosity, act, turn, day,
    currentLocation, companions: companions || [], reputation: reputation || {},
    timeOfDay: timeOfDay || 'morning', weather: weather || 'clear',
    resources, conditions, progressTracks,
    factions: factions || [], calendar: calendar || {},
    quests, flags,
    npcMemory, spellSlots, knownSpells,
    readyAction, downtimeActivities, moraleState,
    loreFragments, activeTraps,
    campaignArc, playerChoices,
    establishedRules, npcVoices,
    socialCombat,
  });

  const sceneFrame = flags?.scene_frame ? `\nScene frame requested by player: "${flags.scene_frame}". Honor this tone.` : '';
  const leadLine = momentum.activeLead ? `Active story lead: ${momentum.activeLead}.` : '';
  const combatLastLine = activeCombat?.lastEnemyAction
    ? `\nLast enemy turn (already applied): ${activeCombat.lastEnemyAction}.`
    : '';

  const directorLine = directorEvent?.brief
    ? `\n[DIRECTOR EVENT — WEAVE NATURALLY INTO THIS SCENE]\n${directorEvent.brief}\n`
    : '';
  const hitLine = preResolvedPlayerHit
    ? `\n[COMBAT STRIKE - FINAL, ALREADY APPLIED]\nYour strike hit ${preResolvedPlayerHit.target} for ${preResolvedPlayerHit.damage} damage (${preResolvedPlayerHit.defeated ? 'DEFEATED' : `${preResolvedPlayerHit.remainingHp} HP remaining`}).\n`
    : '';
  const enemyTurnLine = resolvedEnemyTurn?.summary
    ? `\n[ENEMY TURN - FINAL, ALREADY APPLIED]\n${resolvedEnemyTurn.summary}. Narrate this exact retaliation without altering HP.\n`
    : '';
  const followUpLine = (actionSpec?.followUpIntents?.length || 0) > 0
    ? `\n[DEFERRED FOLLOW-UP STEPS]\nResolve ONLY the primary step this turn; carry these remaining steps forward as suggested next choices: ${actionSpec.followUpIntents.join('; ')}.\n`
    : '';

  const userContent = `${volatileLedger}

[TURN ${turn + 1} · DAY ${day}]${goalsLine ? `\nPlayer goals: ${goalsLine}` : ''}${omitted && sessionRecap ? `\nEarlier chronicle recap: ${sessionRecap}` : ''}${combatLastLine}${readyAction ? `\nReady: ${readyAction.action} when ${readyAction.trigger}.` : ''}${socialCombat ? `\nIn social combat vs ${socialCombat.opponent}: ${socialCombat.progress}/${socialCombat.target} [${socialCombat.phase}].` : ''}${sceneFrame}${checkPrompt(check)}${spellPrompt(spellCast)}${hitLine}${enemyTurnLine}${followUpLine}${directorLine}
${leadLine ? `${leadLine}\n` : ''}Player action: ${action}

Respond as Game Master following all rules. Advance the story with a concrete consequence and provide 3 new forward-moving choices with distinct checks in the JSON block.`;

  const sampling = resolveTurnSampling({
    difficulty,
    sceneType,
    inCombat: Boolean(activeCombat?.active),
    inSocialDuel: Boolean(state.socialDuel?.active || socialCombat),
  });

  return {
    messages: [
      { role: 'system', content: frozenSystem },
      ...historyMessages,
      { role: 'user', content: userContent },
    ],
    ...sampling,
    max_tokens: VERBOSITY_MAX_TOKENS[narrativeVerbosity] || 1300,
  };
}

// Keep reasoning, transport errors and unfinished streams outside the chronicle.
export async function readNarration(response, onChunk) {
  let text = '';
  let complete = false;
  let usage;
  function consume(data) {
    if (data.error) throw new Error('The provider interrupted this turn.');
    usage = data.usage || usage;
    const choice = data.choices?.[0];
    checkCompletion(choice);
    const chunk = choice?.delta?.content ?? choice?.message?.content;
    if (typeof chunk === 'string' && chunk.length) {
      text += chunk;
      onChunk?.(chunk, text);
    }
    if (choice?.finish_reason === 'stop') complete = true;
  }
  if (response.headers.get('content-type')?.includes('application/json')) {
    consume(await response.json());
    complete = true;
  } else {
    function consumeLine(line) {
      if (!line.startsWith('data:')) return;
      const data = line.slice(5).trim();
      if (data === '[DONE]') complete = true;
      else if (data) consume(JSON.parse(data));
    }
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const lines = (buffer + value).split('\n');
        buffer = lines.pop();
        for (const line of lines) consumeLine(line);
      }
      if (buffer) consumeLine(buffer);
    } finally { reader.releaseLock(); }
  }
  if (!complete) throw new Error('Connection interrupted before the reply finished.');
  if (!stripNarrativeArtifacts(text)) throw new Error('The reply contained no narration.');
  return { text, usage };
}

export function narrateStream(state, action, options = {}) {
  const { onChunk, onDone, onError } = options;
  const config = getConfig();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120000);
  let stopped = false;
  const promise = (async () => {
    try {
      const response = await requestChat(config, {
        ...buildTurnPrompt(state, action, options), stream: true,
      }, controller.signal);
      const { text, usage } = await readNarration(response, onChunk);
      controller.signal.throwIfAborted();
      recordReply(config.provider, usage);
      onDone?.(text);
    } catch (error) {
      if (stopped) onError?.(new Error('Generation was stopped by the player.'));
      else if (controller.signal.aborted) onError?.(new Error('Narration timed out.'));
      else onError?.(error instanceof SyntaxError ? new Error('Invalid response from the narrator.') : error);
      controller.abort();
    } finally { clearTimeout(timeout); }
  })();
  return { abort: () => { stopped = true; controller.abort(); }, promise };
}

export async function narrate(state, action, options = {}) {
  const { messages, temperature, max_tokens, top_p, frequency_penalty, presence_penalty } = buildTurnPrompt(state, action, options);
  const text = await apiCall(messages, {
    temperature, max_tokens, top_p, frequency_penalty, presence_penalty, signal: options.signal,
  });
  if (!stripNarrativeArtifacts(text)) throw new Error('The reply contained no narration.');
  return text;
}
