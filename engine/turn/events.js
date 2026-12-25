import { reducer } from '../../app/state/reducer';
import { resolveWorldClockClimax } from '../core/director';

function applyEvent(state, events, type, payload) {
  events.push({ type, payload });
  return reducer(state, { type, payload });
}

function applyClockTickDraft(state, events, clockId, delta = 1) {
  const clock = (state.worldClocks || []).find(c => c.id === clockId);
  if (!clock) return { state, climax: false };
  const nextProgress = Math.min(clock.max, (clock.progress || 0) + delta);
  let next = state;
  if (nextProgress >= clock.max) {
    const climax = resolveWorldClockClimax(clock);
    next = applyEvent(next, events, 'REPLACE_WORLD_CLOCK', { id: clock.id, nextClock: climax.nextClock });
    if (climax.revealNode) next = applyEvent(next, events, 'REVEAL_ATLAS_NODE', { name: climax.revealNode });
    if (climax.storyShift) next = applyEvent(next, events, 'STORY_SHIFT', climax.storyShift);
    next = applyEvent(next, events, 'ADD_SYSTEM', { text: `⏳ Clock Climax (${clock.name}): ${climax.climaxText}` });
    return { state: next, climax: true };
  }
  next = applyEvent(next, events, 'ADVANCE_WORLD_CLOCK', { id: clockId, delta });
  return { state: next, climax: false };
}

export { applyEvent, applyClockTickDraft };
