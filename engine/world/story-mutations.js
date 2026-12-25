import { getStories } from '../catalog/gameData';

const PIVOT_TEXT = [
  'The chronicle folds into a different tale. Old loyalties no longer map cleanly onto the new shape of the world.',
  'A hidden hand turns the page. The goal you were chasing was only the first layer of a larger design.',
  'The story changes halfway through: a new power announces itself, and yesterday’s allies must choose sides again.',
  'The thread snaps. What follows is not the ending you were promised, but it is still yours to survive.',
  'A door that should not exist opens. Behind it, the same characters are living a different story.',
];

const TWIST_TEXT = [
  'A trusted ally has been lying about the stakes. Their true allegiance surfaces at the worst possible moment.',
  'The safe route was a trap. The real path is narrower, darker, and much more expensive.',
  'A faction you believed extinct sends an envoy. They know your name and they are not asking.',
  'The curse is not a curse. It is a contract, and someone has just called in the debt.',
  'A witness recants. The truth you staked everything on begins to come apart.',
];

const SETBACK_TEXT = [
  'The plan collapses. What you spent the last hours building is taken from you.',
  'You are driven back, wounded and poorer, while the enemy consolidates.',
  'The road gives out. Supplies are lost, and the weather turns hostile.',
  'A patrol finds you first. They take what they can carry and leave you the rest.',
  'The ritual fails. The backlash leaves a mark that will not heal quickly.',
];

export function rollStoryMutation(state, random = Math.random) {
  if (!state || state.sceneType === 'combat') return null;
  const roll = random();
  if (roll < 0.045) {
    const pool = getStories();
    const currentId = state.story?.id;
    const alternatives = pool.filter(story => story.id !== currentId);
    const story = alternatives.length > 0
      ? alternatives[Math.floor(random() * alternatives.length)]
      : state.story;
    return {
      kind: 'pivot',
      story,
      text: PIVOT_TEXT[Math.floor(random() * PIVOT_TEXT.length)],
      narrativeMood: ['grim', 'tense', 'mysterious', 'epic'][Math.floor(random() * 4)],
    };
  }
  if (roll < 0.16) {
    const active = state.quests?.active || [];
    const failedQuest = active.length > 0 ? active[Math.floor(random() * active.length)] : null;
    const goldLoss = Math.min(state.resources?.gold || 0, 2 + Math.floor(random() * 12));
    const hpLoss = Math.max(1, Math.floor((state.character?.maxHp || 10) * 0.08));
    return {
      kind: 'setback',
      text: SETBACK_TEXT[Math.floor(random() * SETBACK_TEXT.length)],
      failedQuest,
      goldLoss,
      hpLoss,
      condition: random() < 0.5 ? 'exhausted' : null,
    };
  }
  if (roll < 0.27) {
    return {
      kind: 'twist',
      text: TWIST_TEXT[Math.floor(random() * TWIST_TEXT.length)],
      narrativeMood: ['tense', 'mysterious', 'grim'][Math.floor(random() * 3)],
    };
  }
  return null;
}
