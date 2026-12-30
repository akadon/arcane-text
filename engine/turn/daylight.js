import { applyEvent } from './events.js';

const NEXT_PHASE = {
  morning: 'afternoon',
  afternoon: 'evening',
  evening: 'night',
};

const TURNS_PER_PHASE = 4;

/**
 * Pure deterministic daylight & sleepless-night progression.
 * Advances morning -> afternoon -> evening -> night every ~4 active world turns
 * (travel counts as 2), emitting atmospheric cues and late-night rest warnings
 * so campaigns never stall in 100-turn endless days.
 */
export function advanceDaylightClock(ctx, { explicitTimeChanged = false, explicitDawnRan = false } = {}) {
  if (!ctx?.nextState || ctx.options?.isOpening || ctx.scriptedScene) return;
  const frameLower = String(ctx.nextState.sceneFrame || '').toLowerCase();
  if (frameLower.includes('time paused')) return;
  if (ctx.speechAct?.isPureGreeting && !ctx.locationChanged) return;

  const events = ctx.events;
  const setFlag = (key, value) => {
    ctx.nextState = applyEvent(ctx.nextState, events, 'SET_FLAG', { key, value });
  };

  if (explicitDawnRan) {
    setFlag('day_phase_turns', 0);
    setFlag('night_turns_awake', 0);
    return;
  }

  const curTime = ctx.nextState.timeOfDay || 'morning';
  if (explicitTimeChanged) {
    setFlag('day_phase_turns', 0);
    if (curTime !== 'night') setFlag('night_turns_awake', 0);
    return;
  }

  const step = ctx.locationChanged ? 2 : 1;
  const place = ctx.nextState.currentLocation || 'the realm';

  if (curTime !== 'night') {
    const prevTurns = Number(ctx.nextState.flags?.day_phase_turns || 0);
    const nextTurns = prevTurns + step;
    if (nextTurns >= TURNS_PER_PHASE) {
      const nextPhase = NEXT_PHASE[curTime] || 'night';
      ctx.nextState = applyEvent(ctx.nextState, events, 'SET_TIME', nextPhase);
      setFlag('day_phase_turns', 0);
      if (nextPhase === 'afternoon') {
        ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_SYSTEM', {
          text: `☀ Midday passes — afternoon light settles over ${place}.`,
        });
      } else if (nextPhase === 'evening') {
        ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_SYSTEM', {
          text: `🌆 Long shadows stretch across ${place} as evening approaches. Night will fall soon.`,
        });
      } else if (nextPhase === 'night') {
        setFlag('night_turns_awake', 0);
        ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_SYSTEM', {
          text: `🌙 Darkness falls over ${place}. Night has arrived — consider resting at camp or an inn soon.`,
        });
      }
    } else {
      setFlag('day_phase_turns', nextTurns);
      if (curTime === 'evening' && prevTurns < 3 && nextTurns === 3) {
        ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_SYSTEM', {
          text: `🌇 Dusk deepens over ${place} — nightfall is moments away.`,
        });
      }
    }
    return;
  }

  // Nighttime progression: warn about fatigue and eventually force dawn + exhaustion
  const prevNight = Number(ctx.nextState.flags?.night_turns_awake || 0);
  const nextNight = prevNight + step;

  if (nextNight >= 9) {
    if (typeof ctx.runDawnOnce === 'function') ctx.runDawnOnce();
    setFlag('day_phase_turns', 0);
    setFlag('night_turns_awake', 0);
    const nextExh = Math.min(5, (Number(ctx.nextState.exhaustion) || 0) + 1);
    ctx.nextState = applyEvent(ctx.nextState, events, 'SET_EXHAUSTION', nextExh);
    ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_SYSTEM', {
      text: `🌅 Dawn breaks on Day ${ctx.nextState.day || 1} — you stayed awake all night (+1 Exhaustion). Find shelter and take a Long Rest soon!`,
    });
    return;
  }

  setFlag('night_turns_awake', nextNight);
  if (prevNight < 3 && nextNight >= 3) {
    ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_SYSTEM', {
      text: `🌙 Late night — fatigue is creeping in. Rest at Camp or an inn before sunrise catches you awake.`,
    });
  } else if (prevNight < 6 && nextNight >= 6) {
    if (ctx.nextState.combatStyle !== 'story') {
      ctx.nextState = applyEvent(ctx.nextState, events, 'ADJUST_STRAIN', { track: 'body', delta: 1 });
    }
    ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_SYSTEM', {
      text: `⚠ Sleepless night warning: exhaustion is imminent. Take a Long Rest soon or dawn will catch you drained!`,
    });
  }
}
