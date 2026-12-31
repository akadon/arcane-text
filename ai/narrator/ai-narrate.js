import { heroIsFeral } from '../../engine/world/hero-continuity.js';
import { isCalmAction } from '../../engine/core/director';
import {
  getConfig, getNarratorPrefs, SAMPLING_PRESETS, requestChat, checkCompletion, recordReply,
  ProviderError, recordRouteAttempt,
} from '../routing/ai-config';
import { getProviderCapabilities } from '../routing/ai-adapters';
import { buildFrozenSystemPrefix, buildVolatileTurnState } from './ai-prompt';
import { isPlaceFragment } from '../../engine/extraction/narrative-parser.js';
import { stripNarrativeArtifacts } from './ai-parser';
import { detectBeatLoop, buildWitnessBoundaries } from '../../engine/extraction/legacy-narration/beats.js';

import { STORY_ROUTES } from '../routing/text-providers.js';
import { inspectModelOutput, recordModelOutcome, rankRoutesForTask } from '../harness/index.js';
import { stripTrailingAssistantMenus } from '../harness/output-guard.js';
import { healPromptBoundary } from '../routing/local-control.js';
import { logTelemetry } from '../routing/telemetry-client.js';
import { isProviderCoolingDown, markProviderCooldown } from '../agents/pool.js';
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

// Bring one relevant older exchange back into view without an extra model call.
function sceneFocus(state, action, messages) {
  const cmd = String(action || '').trim();
  const notes = [];
  if (/^(?:(?:ok(?:ay|i)?|yeah|sure|fine)[,!. ]+)?let['’]?s\s+go\b/i.test(cmd)) {
    notes.push('Intent: set off together along the route just discussed. Keep hold of carried objects. If the route is unclear, begin moving and pause at the fork.');
  } else if (/^(?:yes|sure|ok(?:ay|i)?|no|nah|go on|continue|do it|tell me)[.!, ]*$/i.test(cmd)) {
    notes.push('Resolve this short reply against the last direct question, offer or unfinished action. Do not invent an agreement if several things were offered.');
  }
  const last = messages.at(-1)?.content || '';
  if (/\?\s*["”]?\s*$/.test(last)) {
    const lastQ = last.match(/[^.!\n]*\?\s*["”]?$/)?.[0]?.trim();
    notes.push(lastQ
      ? `Respond to the answer given to "${lastQ.slice(0, 140)}". Do not ask the same question again.`
      : 'Respond to the answer given. Do not ask the same question again.');
  }
  const words = s => new Set((s.toLowerCase().match(/[\p{L}]{4,}/gu) || [])
    .filter(w => !/^(?:that|this|then|they|there|from|what|with|where|your|have|them|about|their|into|look|some|would|could|when|again|take|tell|want|back|just|does|know|were|more|before|other|after|said|which|shall|make|been|only|like|over|down|around|through|something|thing|really|follow|travel|forward|concrete|bargain)$/.test(w)));
  const terms = words(cmd);
  terms.delete(state.character?.name?.toLowerCase());
  const recent = messages.filter(m => m.role === 'assistant').length;
  const scenes = (state.history || []).slice(-400).filter(m => m.type === 'narration' && m.text);
  const repeated = new Map();
  for (const scene of scenes.slice(-3)) {
    for (const word of words(scene.text)) repeated.set(word, (repeated.get(word) || 0) + 1);
  }
  const motifs = [...repeated].filter(([w, count]) => count === 3 && !terms.has(w) && w !== state.character?.name?.toLowerCase())
    .map(([w]) => w).slice(0, 5);
  if (motifs.length) notes.push(`Already established: ${motifs.join(', ')}. Skip their reintroduction. Show a result, a changed relationship or a useful answer before another clue.`);
  // Subject-first retrieval: match mentioned NPC names before generic word overlap.
  const cmdLower = cmd.toLowerCase();
  const matchedNpc = (state.codex?.npcs || []).find(n => n?.name && n.name.length >= 3 && cmdLower.includes(n.name.toLowerCase()));
  let best = 0;
  let memory = '';
  let memoryLabel = 'Earlier recollection, possibly outdated. Preserve who knew what';
  if (matchedNpc) {
    for (let i = scenes.length - recent - 1; i >= 0; i--) {
      const idx = scenes[i].text.toLowerCase().indexOf(matchedNpc.name.toLowerCase());
      if (idx >= 0) {
        const sentence = scenes[i].text.match(/[^.!?\n]+[.!?]?/g)?.find(s => s.toLowerCase().includes(matchedNpc.name.toLowerCase()));
        if (sentence) {
          memory = sentence.trim().slice(0, 240);
          memoryLabel = `Earlier witnessed scene involving ${matchedNpc.name} (preserve who was present)`;
          break;
        }
      }
    }
  }
  for (let i = scenes.length - recent - 1; !memory && i >= 0 && terms.size; i--) {
    const scene = scenes[i];
    for (const sentence of scene.text.match(/[^.!?\n]+[.!?]?/g) || []) {
      const match = [...words(sentence)].filter(w => terms.has(w));
      const score = match.length;
      if (score <= best || (score === 1 && match[0].length < 5)) continue;
      best = score;
      memory = sentence.trim().slice(0, 240);
    }
  }
  if (memory) notes.push(`${memoryLabel}: ${healPromptBoundary(memory)}`);
  const beatLoop = detectBeatLoop(state.history);
  if (beatLoop) notes.push(beatLoop);
  const witnessNote = buildWitnessBoundaries(state, action);
  if (witnessNote) notes.push(witnessNote);
  if (isPlaceFragment(state.currentLocation)) notes.push('The current map label is a parsing error. Use the actual setting in the last scene and supply its place name in location.');
  return notes.join('\n');
}

function buildHistoryMessages(history, maxChars = 6000) {
  const rawTurns = [];
  let used = 0;
  let omitted = false;
  for (let i = (history || []).length - 1; i >= 0; i--) {
    const entry = history[i];
    // The draft already contains this action. Never spend the history budget on
    // pending input, roll notices or UI logs as if they were player dialogue.
    if (!entry || !['action', 'narration'].includes(entry.type)) continue;
    if (!rawTurns.length && entry.type === 'action') continue;
    const role = entry.type === 'narration' ? 'assistant' : 'user';
    const rawText = role === 'assistant'
      ? stripTrailingAssistantMenus(stripNarrativeArtifacts(entry.text || ''))
      : String(entry.text || '').replace(/\s*\[d20: \d+\]$/i, '').trim();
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
  // Ensure chat templates requiring user-first after system always start cleanly.
  if (merged.length > 0 && merged[0].role === 'assistant') {
    merged.unshift({ role: 'user', content: 'Earlier scene for continuity. Continue from its consequences.' });
  }
  return { messages: merged, omitted };
}

const VERBOSITY_MAX_TOKENS = { classic: 2200, enhanced: 3400, literary: 4000 };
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

export function buildTurnPrompt(state, action, { check, spellCast, directorEvent, actionSpec, preResolvedPlayerHit, resolvedEnemyTurn, agentBriefs } = {}) {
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
  const historyBudget = Math.max(8400, Math.min(12000, Math.round((caps.maxContextBudget || 5200) * 2.1)));
  const { messages: historyMessages, omitted } = buildHistoryMessages(history, historyBudget);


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
  const focus = sceneFocus(state, action, historyMessages);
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
  const agentBriefLine = agentBriefs?.briefsText
    ? `\n${agentBriefs.briefsText}\n`
    : '';
  const dialogueBriefLine = agentBriefs?.dialogueBrief
    ? `\n${agentBriefs.dialogueBrief}\n`
    : '';
  const infoQuestionLine = agentBriefs?.results?.intent?.pureInfoQuestion && agentBriefs?.results?.intent?.shouldAdvanceTime === false
    ? '\n[INFO QUESTION — Answer directly without advancing time, inventing threats, or spending resources.]\n'
    : '';

  const recent = (history || []).filter(entry => entry.type === 'narration').slice(-2);
  const openingEchoes = recent.map(e => e.text?.split(/\s+/).slice(0, 6).join(' ')).filter(Boolean);
  const continuity = [
    `Current name: ${character.name}.${character.formerNames?.length ? ` Formerly ${character.formerNames.join(', ')}. Use the current name in dialogue and memory.` : ''}`,
    heroIsFeral(character) ? 'Four-legged animal body. Use paws, muzzle, gait and scale consistently. No hands, upright pose or human gear. Use feral imageMode.' : '',
    /disembodied|spirit|ghost/i.test(character.form || '') ? 'Keep the spirit distinct from the physical body. Track who controls each, who can see or touch it, and what the spirit can actually affect.' : '',
    state.combatStyle === 'story' ? 'Story combat: no rounds, HP deductions, initiative or forced attacks. Let the player negotiate, withdraw or ignore a challenge. Resolve a fight in one decisive exchange where possible. Show a changed situation and an exit, never an endless trade of blows.' : '',
    state.combatStyle === 'story' ? 'Chill, player-led pacing: never force an unprovoked attack, ambush, or sudden crisis. Let waking up, resting, talking, and exploring stay calm unless the player actively chooses danger.' : '',
    isCalmAction(action) ? '[CALM BEAT] The player is taking a quiet, non-hostile moment (waking up, resting, chatting, or taking things easy). Keep the scene relaxed and grounded—NO sudden attacks, ambushes, burglars, threats, or forced crises.' : '',
    openingEchoes.length ? `Change the opening and image from these recent beats: ${openingEchoes.join(' / ')}.` : '',
    /\[[^\]\n]{3,220}\]|\([^)\n]{5,220}\)/.test(action) ? 'Any bracketed [...] or parenthetical (...) text in the player action is private out-of-character direction for the GM, NOT spoken dialogue. Obey it silently through the scene without quoting it back or letting NPCs hear it.' : '',
  ].filter(Boolean).join('\n');

  const userContent = `${volatileLedger}
${continuity}

[TURN ${turn + 1} · DAY ${day}]${goalsLine ? `\nPlayer goals: ${goalsLine}` : ''}${omitted && sessionRecap ? `\nEarlier chronicle recap: ${sessionRecap}` : ''}${combatLastLine}${readyAction ? `\nReady: ${readyAction.action} when ${readyAction.trigger}.` : ''}${socialCombat ? `\nIn social combat vs ${socialCombat.opponent}: ${socialCombat.progress}/${socialCombat.target} [${socialCombat.phase}].` : ''}${sceneFrame}${checkPrompt(check)}${spellPrompt(spellCast)}${hitLine}${enemyTurnLine}${followUpLine}${directorLine}
${focus}${agentBriefLine}${dialogueBriefLine}${infoQuestionLine}
Player action: ${action}

${state.deathSaves?.failures >= 3 ? 'The hero officially died earlier. Continue from their latest perspective. Do not replay the death, silently revive them or resume the old fight.' : character.hp <= 0 ? 'The hero has collapsed. Describe what they perceive and honor their action without assuming a recovery.' : ''}
Start with the immediate effect of the action. Keep the last scene's viewpoint, speaker, distances, possessions and injuries straight. Distinguish an invitation from acceptance and a thought from speech.
Answer questions in the speaker's own voice. If a fact is withheld, give a specific reason. Let small successes finish something. End on a concrete sensory detail, spoken line, or NPC action—never on an option menu or question asking what the player does next.
Give three distinct options tied to visible people, objects or routes in JSON. Include a peaceful option. Write commands from the player's perspective. Only name actual people as NPCs. Change location only on arrival, using a place name.`;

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
export async function readNarration(response, onChunk, { chunkStallMs = 25000 } = {}) {
  let text = '';
  let complete = false;
  let usage;
  function consume(data) {
    if (data.error) throw new Error('The provider interrupted this turn.');
    usage = data.usage || usage;
    const choice = data.choices?.[0];
    const substantive = text.trim().length >= 40;
    checkCompletion(choice, { allowLength: substantive });
    const chunk = choice?.delta?.content ?? choice?.message?.content;
    if (typeof chunk === 'string' && chunk.length) {
      text += chunk;
      onChunk?.(chunk, text);
    }
    if (choice?.finish_reason === 'stop' || (choice?.finish_reason === 'length' && text.trim().length >= 40)) complete = true;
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
    const readWithStallTimeout = () => new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reader.cancel().catch(() => {});
        reject(new Error('Stream stalled while waiting for the next chunk.'));
      }, chunkStallMs);
      reader.read().then(
        val => { clearTimeout(timer); resolve(val); },
        err => { clearTimeout(timer); reject(err); },
      );
    });
    try {
      while (true) {
        const { done, value } = await readWithStallTimeout();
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

export async function requestStory(body, signal, onChunk, options = {}) {
  const logKind = options.logKind || 'narrator';
  const perRouteTimeoutMs = Math.max(1000, Number(options.perRouteTimeoutMs) || 45000);
  const totalBudgetMs = Math.max(perRouteTimeoutMs, Number(options.totalBudgetMs) || 95000);
  const startedAt = Date.now();
  const skippedProviders = new Set();
  const ranked = rankRoutesForTask(STORY_ROUTES);
  const nonCooling = ranked.filter(r => !r.provider || !isProviderCoolingDown(r.provider, 'story'));
  const routes = nonCooling.length ? nonCooling : ranked;
  let failure;
  let attemptBody = { ...body };
  for (const route of routes) {
    signal?.throwIfAborted();
    if (route.provider && skippedProviders.has(route.provider)) continue;
    const remainingMs = totalBudgetMs - (Date.now() - startedAt);
    if (remainingMs <= 0) {
      failure = new ProviderError('Narration timed out.', { code: 'timeout', retryable: true });
      break;
    }
    const timeout = AbortSignal.timeout(Math.min(perRouteTimeoutMs, remainingMs));
    const attempt = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const attemptStart = Date.now();
    const routeBody = /\bglm[-_]?5/i.test(route.model || '')
      ? {
          ...attemptBody,
          frequency_penalty: 0,
          presence_penalty: 0,
          top_p: Math.max(Number(attemptBody.top_p) || 0.92, 0.95),
        }
      : attemptBody;
    try {
      const response = await requestChat(route, routeBody, attempt);
      const { text, usage } = await readNarration(response, onChunk);
      attempt.throwIfAborted();
      const guard = inspectModelOutput(text, { expectJson: false });
      if (guard.refusal) {
        throw new ProviderError('The narrator declined this scene.', { code: 'refusal', provider: route.provider, model: route.model, retryable: true });
      }
      const elapsed = Date.now() - attemptStart;
      recordRouteAttempt({ provider: route.provider, model: route.model, durationMs: elapsed, outcome: 'ok' });
      recordModelOutcome({ model: route.model, provider: route.provider, ok: true, jsonValid: true, durationMs: elapsed });
      if (logKind === 'narrator') recordReply('story', usage);
      logTelemetry('prompts', {
        kind: logKind,
        provider: route.provider,
        model: route.model,
        durationMs: elapsed,
        sampling: {
          temperature: routeBody.temperature,
          top_p: routeBody.top_p,
          max_tokens: routeBody.max_tokens,
          frequency_penalty: routeBody.frequency_penalty,
          presence_penalty: routeBody.presence_penalty,
        },
        messages: routeBody.messages,
        reply: text,
        usage: usage || null,
      });
      return text;
    } catch (error) {
      signal?.throwIfAborted();
      const timedOut = timeout.aborted;
      const elapsed = Date.now() - attemptStart;
      failure = timedOut
        ? new ProviderError('Narration timed out.', { code: 'timeout', provider: route.provider, model: route.model, retryable: true })
        : error;
      logTelemetry('issues', {
        kind: 'narrator_route_error',
        level: 'warn',
        provider: route.provider,
        model: route.model,
        durationMs: elapsed,
        code: failure?.code || 'provider_error',
        status: failure?.status || 0,
        message: String(failure?.message || '').slice(0, 300),
        max_tokens: routeBody.max_tokens,
      });
      recordRouteAttempt({
        provider: route.provider,
        model: route.model,
        durationMs: elapsed,
        outcome: 'error',
        code: failure?.code || 'provider_error',
      });
      recordModelOutcome({
        model: route.model,
        provider: route.provider,
        ok: false,
        refusal: failure?.code === 'refusal',
        durationMs: elapsed,
      });
      if (failure?.retryable === false) throw failure;
      if (/did not finish|no narration/i.test(String(failure?.message || ''))) {
        attemptBody = {
          ...attemptBody,
          max_tokens: Math.min(4096, Math.round((Number(attemptBody.max_tokens) || 1800) * 1.5)),
        };
      }
      if (failure?.skipProvider && route.provider) {
        skippedProviders.add(route.provider);
        if (failure?.status === 402 || failure?.status === 401 || ['insufficient_credits', 'invalid_api_key', 'upgrade_required'].includes(failure?.code)) {
          markProviderCooldown(route.provider, 86400000);
        }
      }
      onChunk?.('', '');
    }
  }
  const msg = `All ${STORY_ROUTES.length} narrators failed. ${failure?.message || 'Try again later.'}`;
  logTelemetry('issues', {
    kind: 'narrator_all_failed',
    level: 'error',
    message: msg,
    code: failure?.code || 'provider_error',
    routeCount: STORY_ROUTES.length,
  });
  throw new ProviderError(msg, { code: failure?.code || 'provider_error', retryable: failure?.retryable !== false });
}

export function narrateStream(state, action, options = {}) {
  const controller = new AbortController();
  const promise = requestStory({ ...buildTurnPrompt(state, action, options), stream: true }, controller.signal, options.onChunk)
    .then(text => { if (!controller.signal.aborted) options.onDone?.(text); },
      error => options.onError?.(controller.signal.aborted
        ? new ProviderError('Generation was stopped by the player.', { code: 'aborted', retryable: false })
        : error));
  return { abort: () => controller.abort(), promise };
}

export async function narrate(state, action, options = {}) {
  return requestStory({ ...buildTurnPrompt(state, action, options), stream: false }, options.signal);
}
