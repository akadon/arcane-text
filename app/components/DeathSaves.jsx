import { useGame } from '../state/GameContext.jsx';
import { rollD20, rollSkillCheck } from '../../engine/rules/dice-engine';
import { effectiveCharacter, skillBonus } from '../../engine/rules/equipment';

export default function DeathSaves() {
  const { state, dispatch } = useGame();
  const ds = state.deathSaves || { successes: 0, failures: 0, stable: false };
  const active = state.character?.hp <= 0 && !ds.stable;
  if (!active || state.activeModal === 'save') return null;

  const dead = ds.failures >= 3;
  const potion = (state.inventory || []).find(item =>
    item.effects?.some(effect => effect.kind === 'healing') || item.stats?.healing > 0
  );

  const rollDeathSave = () => {
    const roll = rollD20();
    const success = roll.total >= 10;
    const losses = roll.natural === 1 ? 2 : 1;
    const recovered = roll.natural === 20 || (success && ds.successes >= 2);
    const died = !success && ds.failures + losses >= 3;
    const place = state.currentLocation || 'the road';
    const ally = state.companions?.[0]?.name || '';
    const foe = (state.combat?.enemies || []).find(e => !e.defeated)?.name || '';
    const beat = died
      ? `Your hand goes slack${foe ? ` as ${foe} steps back` : ''}. For a moment you still hear your own heartbeat, then silence. Here at ${place}, ${state.character.name} dies.`
      : recovered
        ? `A ragged breath catches${ally ? ` beside ${ally}` : ''}, then another. Slowly, painfully, you open your eyes.`
        : success
          ? [
            `You find a shallow rhythm to breathe in${ally ? ` as ${ally} calls your name` : ''}. The world steadies for a moment.`,
            `Your fingers curl against the ground at ${place}. A distant sound sharpens.`,
          ][ds.successes]
          : [
            `Your knees give way at ${place}. You feel cold ground against your cheek.`,
            `You try to call out${ally ? ` to ${ally}` : ''}. Only a thin whistle of air escapes.`,
          ][ds.failures];
    if (recovered) {
      dispatch('UPDATE_CHARACTER', { hp: 1 });
      dispatch('REMOVE_CONDITION', 'unconscious');
    } else {
      dispatch('ADD_DEATH_SAVE', { success, losses });
      if (died) dispatch('END_COMBAT');
    }
    dispatch('ADD_NARRATION', { text: beat });
    dispatch('ADD_SYSTEM', { text: `d20 · ${roll.natural} · ${died ? 'Death recorded' : recovered ? 'Awake at 1 HP' : success ? 'Breath regained' : losses === 2 ? 'Two failures' : 'Fading'}` });
  };

  const stabilize = () => {
    const roll = rollSkillCheck({
      character: effectiveCharacter(state),
      skill: 'medicine',
      dc: 10,
      bonus: skillBonus(state, 'medicine'),
      proficiencyBonus: state.proficiencyBonus,
      skillProficiencies: state.skillProficiencies,
      skillExpertise: state.skillExpertise,
    });
    if (roll.success) {
      dispatch('STABILIZE_CHARACTER');
      dispatch('ADD_SYSTEM', { text: `Medicine ${roll.total} vs DC 10: you stabilize the wounded body at 1 HP.` });
    } else {
      dispatch('ADD_SYSTEM', { text: `Medicine ${roll.total} vs DC 10: you cannot stop the bleeding.` });
    }
  };

  const usePotion = () => {
    if (!potion) return;
    window.dispatchEvent(new CustomEvent('arcane-use-item', { detail: { itemId: potion.id } }));
  };

  return (
    <section className="story-fate" aria-label="Fate" aria-live="polite">
      {dead ? <>
        <strong>{state.character.name} has died.</strong>
        <span>The story can end here. Write what follows to continue.</span>
        <button className="btn-tiny" disabled={state.loading} onClick={() => window.dispatchEvent(new CustomEvent('arcane-command', { detail: { command: 'linger as a disembodied spirit watching what happens next' } }))}>Continue as spirit</button>
        <button className="btn-tiny" disabled={state.loading} onClick={() => window.dispatchEvent(new CustomEvent('arcane-command', { detail: { command: 'shift perspective to a nearby witness in the aftermath' } }))}>Follow a witness</button>
        <button className="btn-tiny" disabled={state.loading} onClick={() => window.dispatchEvent(new CustomEvent('arcane-command', { detail: { command: 'reflect on the aftermath and close this chapter with an epilogue' } }))}>Write epilogue</button>
        <button className="btn-tiny" onClick={() => dispatch('SET_MODAL', 'save')}>Load save</button>
      </> : <>
        <strong>Clinging to life</strong>
        <span>Breath {ds.successes}/3 · Fading {ds.failures}/3</span>
        <button className="btn-tiny" disabled={state.loading} onClick={rollDeathSave}>Hold on · d20</button>
        <button className="btn-tiny" disabled={state.loading} onClick={stabilize}>Medicine</button>
        {potion && <button className="btn-tiny" disabled={state.loading} onClick={usePotion}>Use {potion.name}</button>}
      </>}
    </section>
  );
}
