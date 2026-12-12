import { getConfig, apiCall, buildChatBody, buildHeaders, PROVIDERS } from './ai-config';
import { buildSystemPrompt } from './ai-prompt';
import { itemPromptLabel } from './item-generator';

// --- Sleep helper ---
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// --- Retry classification ---
function isRetryableError(err, retriesUsed, maxRetries) {
  if (retriesUsed >= maxRetries) return false;
  const msg = err.message || '';
  if (msg.includes('429')) return { retry: true, delay: 5000, reason: 'rate limit' };
  if (msg.includes('503') || msg.includes('502') || msg.includes('504') || msg.includes('500')) {
    return retriesUsed < 1 ? { retry: true, delay: 2000, reason: 'server error' } : false;
  }
  if (msg.includes('AbortError') || msg.includes('timed out') || msg.includes('fetch') || msg.includes('NetworkError') || msg.includes('Failed to fetch')) {
    return { retry: true, delay: [1000, 2000][retriesUsed] || 2000, reason: 'network error' };
  }
  // 4xx client errors (except 429) — do not retry
  const statusMatch = msg.match(/API error (\d{3})/);
  if (statusMatch) {
    const status = parseInt(statusMatch[1], 10);
    if (status >= 400 && status < 500 && status !== 429) {
      return false;
    }
  }
  return false;
}

// --- narrateWithRetry ---
export async function narrateWithRetry(state, action, options = {}, maxRetries = 2) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await narrate(state, action, options);
      return result;
    } catch (err) {
      lastError = err;
      const decision = isRetryableError(err, attempt, maxRetries);
      if (!decision || !decision.retry) throw err;
      console.warn(`[ai-narrate] Retry ${attempt + 1}/${maxRetries} (${decision.reason}) after ${decision.delay}ms`);
      await sleep(decision.delay);
    }
  }
  throw lastError;
}

function checkPrompt(check) {
  if (!check) return '';
  return `\n[DICE CHECK - FINAL, DO NOT REROLL]\n${check.label || check.skill || check.ability}: d20(${check.natural}) ${(check.modifier ?? 0) >= 0 ? '+' : ''}${check.modifier ?? 0} = ${check.total} vs DC ${check.dc} - ${check.success ? 'SUCCESS' : 'FAILURE'}${check.criticalSuccess ? ' (natural 20: critical success)' : ''}${check.criticalFailure ? ' (natural 1: critical failure)' : ''}. Narrate this exact outcome.\n`;
}

function spellPrompt(spellCast) {
  if (!spellCast?.summary) return '';
  return `\n[SPELL CAST - FINAL]\n${spellCast.summary}\n`;
}

// --- narrateStreamWithRetry ---
export function narrateStreamWithRetry(state, action, options = {}, maxRetries = 2) {
  const { onChunk, onDone, onError } = options;
  let currentController = null;
  let aborted = false;
  let completed = false;
  let lastFullText = '';

  const doAttempt = (attempt) => {
    if (aborted || completed) return;

    const stream = narrateStream(state, action, {
      check: options.check,
      spellCast: options.spellCast,
      onChunk: (chunk, fullText) => {
        if (aborted || completed) return;
        lastFullText = fullText;
        onChunk?.(chunk, fullText);
      },
      onDone: (fullText) => {
        if (completed) return;
        completed = true;
        onDone?.(fullText);
      },
      onError: async (err) => {
        if (completed) return;
        // A user abort must still reach the caller so the loading state is
        // cleared; it just must never be retried.
        if (aborted) {
          completed = true;
          onError?.(err);
          return;
        }
        const decision = isRetryableError(err, attempt, maxRetries);
        if (attempt < maxRetries && decision && decision.retry) {
          console.warn(`[ai-narrate] Stream retry ${attempt + 1}/${maxRetries} (${decision.reason}) after ${decision.delay}ms`);
          await sleep(decision.delay);
          doAttempt(attempt + 1);
        } else {
          completed = true;
          onError?.(err);
        }
      },
    });
    currentController = stream.abort;
  };

  doAttempt(0);

  return {
    abort: () => {
      if (completed) return;
      aborted = true;
      if (currentController) currentController();
      // Finalize here as well: an abort can land while a failed attempt is
      // sleeping before its retry, when no stream callback is left to fire.
      if (!completed) {
        completed = true;
        if (lastFullText) {
          onDone?.(lastFullText);
        } else {
          onError?.(new Error('Generation was stopped before any response arrived.'));
        }
      }
    },
    promise: Promise.resolve(''),
  };
}

// --- narrateStream ---
export function narrateStream(state, action, { onChunk, onDone, onError, check, spellCast } = {}) {
  const config = getConfig();
  const { baseUrl } = config;
  const { story, character, history, turn, currentLocation, inventory,
    sceneType, difficulty, narrativeVerbosity, act, quests,
    companions, reputation, timeOfDay, weather,
    resources, conditions, progressTracks, factions, calendar,
    flags, npcMemory, spellSlots, knownSpells,
    readyAction, downtimeActivities, moraleState,
    loreFragments, activeTraps,
    campaignArc, playerChoices,
    establishedRules, npcVoices,
    socialCombat } = state;

  const recentHistory = history.slice(-15).map(h =>
    `${h.type === 'action' ? '> ' : ''}${h.text}`
  ).join('\n');

  const invList = inventory.map(i => `${itemPromptLabel(i)}${i.equipped ? ' (equipped)' : ''}`).join(', ') || 'nothing';

  const verbosityMap = { classic: 350, enhanced: 800, literary: 1400 };
  const tempMap = { Easy: 0.85, Medium: 0.8, Hard: 0.75 };

  const systemPrompt = buildSystemPrompt(story, character, {
    ...state,
    sceneType, difficulty, narrativeVerbosity, act, turn,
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
  const playerBackground = character.description ? `\nThe player's backstory: ${character.description}. Weave elements of this into the world where natural.` : '';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90000);

  const promise = (async () => {
    let fullText = '';
    try {
      if (!config.apiKey) {
        throw new Error(`No API key configured for ${PROVIDERS[config.provider]?.label || config.provider}. Add one in Settings.`);
      }
      const res = await fetch(baseUrl, {
        method: 'POST',
        headers: { ...buildHeaders(config), Accept: 'text/event-stream' },
        body: JSON.stringify(buildChatBody(config, {
          stream: true,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: `[TURN ${turn + 1}]
Location: ${currentLocation}. Time: ${timeOfDay || 'morning'}. Weather: ${weather || 'clear'}.
Inventory: ${invList}.
Active quests: ${(quests?.active || []).map(q => q.title).join(', ') || 'none'}.
Resources: Rations ${resources?.rations || 0}, Torches ${resources?.torches || 0}, Gold ${resources?.gold || 0}, Ammo ${resources?.ammo || 0}.
Conditions: ${(conditions || []).map(c => c.name).join(', ') || 'none'}.
Spell slots: ${spellSlots ? Object.entries(spellSlots).filter(([,s]) => s.max > 0).map(([k,s]) => `${k}:${s.max - s.used}/${s.max}`).join(' ') : 'none'}.
Prepared spells: ${(knownSpells || []).filter(s => s.prepared).map(s => s.name).join(', ') || 'none'}.
${readyAction ? `Ready: ${readyAction.action} when ${readyAction.trigger}. ` : ''}${socialCombat ? `In social combat vs ${socialCombat.opponent}: ${socialCombat.progress}/${socialCombat.target} [${socialCombat.phase}]. ` : ''}
${playerBackground}${sceneFrame}${checkPrompt(check)}${spellPrompt(spellCast)}
Recent history:
${recentHistory || 'Game just started.'}

Player action: ${action}

Respond as Game Master following all rules.` },
          ],
          temperature: tempMap[difficulty] || 0.8,
          max_tokens: verbosityMap[narrativeVerbosity] || 700,
        })),
        signal: controller.signal,
      });

      clearTimeout(timeout);
      if (!res.ok) {
        const err = await res.text();
        throw new Error(`API error ${res.status}: ${err}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data: ')) continue;
          const data = trimmed.slice(6);
          if (data === '[DONE]') continue;

          try {
            const parsed = JSON.parse(data);
            const content = parsed.choices?.[0]?.delta?.content;
            if (content) {
              fullText += content;
              onChunk?.(content, fullText);
            }
          } catch { /* skip malformed chunks */ }
        }
      }

      onDone?.(fullText);
    } catch (err) {
      clearTimeout(timeout);
      if (err.name === 'AbortError') {
        if (fullText) {
          onDone?.(fullText);
        } else {
          onError?.(new Error('Generation was stopped before any response arrived.'));
        }
      } else {
        onError?.(err);
      }
    }
  })();

  return {
    abort: () => controller.abort(),
    promise,
  };
}

// --- narrate ---
export async function narrate(state, action, { check, spellCast } = {}) {
  const { story, character, history, turn, currentLocation, inventory,
    sceneType, difficulty, narrativeVerbosity, act, quests,
    companions, reputation, timeOfDay, weather,
    resources, conditions, progressTracks, factions, calendar,
    flags, npcMemory, spellSlots, knownSpells,
    readyAction, downtimeActivities, moraleState,
    loreFragments, activeTraps,
    campaignArc, playerChoices,
    establishedRules, npcVoices,
    socialCombat } = state;

  const recentHistory = history.slice(-15).map(h =>
    `${h.type === 'action' ? '> ' : ''}${h.text}`
  ).join('\n');

  const invList = inventory.map(i => `${itemPromptLabel(i)}${i.equipped ? ' (equipped)' : ''}`).join(', ') || 'nothing';

  const verbosityMap = { classic: 350, enhanced: 800, literary: 1400 };
  const tempMap = { Easy: 0.85, Medium: 0.8, Hard: 0.75 };

  const systemPrompt = buildSystemPrompt(story, character, {
    ...state,
    sceneType, difficulty, narrativeVerbosity, act, turn,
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
  const playerBackground = character.description ? `\nThe player's backstory: ${character.description}. Weave elements of this into the world where natural.` : '';

  return apiCall([
    { role: 'system', content: systemPrompt },
    { role: 'user', content: `[TURN ${turn + 1}]
Location: ${currentLocation}. Time: ${timeOfDay || 'morning'}. Weather: ${weather || 'clear'}.
Inventory: ${invList}.
Active quests: ${(quests?.active || []).map(q => q.title).join(', ') || 'none'}.
Resources: Rations ${resources?.rations || 0}, Torches ${resources?.torches || 0}, Gold ${resources?.gold || 0}, Ammo ${resources?.ammo || 0}.
Conditions: ${(conditions || []).map(c => c.name).join(', ') || 'none'}.
Spell slots: ${spellSlots ? Object.entries(spellSlots).filter(([,s]) => s.max > 0).map(([k,s]) => `${k}:${s.max - s.used}/${s.max}`).join(' ') : 'none'}.
Prepared spells: ${(knownSpells || []).filter(s => s.prepared).map(s => s.name).join(', ') || 'none'}.
${readyAction ? `Ready: ${readyAction.action} when ${readyAction.trigger}. ` : ''}${socialCombat ? `In social combat vs ${socialCombat.opponent}: ${socialCombat.progress}/${socialCombat.target} [${socialCombat.phase}]. ` : ''}
${playerBackground}${sceneFrame}${checkPrompt(check)}${spellPrompt(spellCast)}
Recent history:
${recentHistory || 'Game just started.'}

Player action: ${action}

Respond as Game Master following all rules.` },
  ], { temperature: tempMap[difficulty] || 0.8, max_tokens: verbosityMap[narrativeVerbosity] || 700 });
}
