import { useGame } from '../context/GameContext';
import { getHitDie } from '../services/character-systems';
import { effectiveCharacter, saveBonus } from '../services/equipment';
import { describeCheck, rollDie } from '../services/dice-engine';
import { resolveDawnCurses, resolveRestCurses } from '../services/curses';

export default function RestModal({ onClose }) {
  const { state, dispatch } = useGame();
  const character = state.character || {};
  const conMod = Math.floor(((character.stats?.con || 10) - 10) / 2);
  const hitDie = getHitDie(character.class);
  const hitDice = state.hitDiceCurrent || 0;
  const slots = Object.entries(state.spellSlots || {}).filter(([, slot]) => slot.max > 0);
  const curses = (state.curses || []).filter(curse => !curse.removed);

  const shortRest = () => {
    if (hitDice <= 0) {
      dispatch('ADD_SYSTEM', { text: 'You have no hit dice left. Take a long rest first.' });
      return;
    }
    const roll = rollDie(hitDie);
    const heal = Math.max(1, roll + conMod);
    const hp = Math.min(character.maxHp, character.hp + heal);
    dispatch('SPEND_HIT_DICE', 1);
    dispatch('UPDATE_CHARACTER', { hp });
    dispatch('RESTORE_SPELL_SLOTS', 'short');
    dispatch('ADD_SYSTEM', { text: `Short rest: spent a d${hitDie} (${roll}${conMod >= 0 ? '+' : ''}${conMod}) and recovered ${heal} HP (${hp}/${character.maxHp}). Half your spell slots return.` });
    dispatch('SET_TOAST', 'Short rest complete');
    setTimeout(() => dispatch('SET_TOAST', null), 2000);
    onClose();
  };

  const longRest = () => {
    const restCurses = resolveRestCurses(state, {
      character: effectiveCharacter(state),
      proficiencyBonus: state.proficiencyBonus,
      saveProficiencies: state.saveProficiencies,
      bonus: saveBonus(state),
    });
    let cursed = false;
    for (const result of restCurses) {
      if (result.reveal) dispatch('REVEAL_CURSE', result.curse.id);
      dispatch('ADD_SYSTEM', { text: `${result.curse.name}: ${describeCheck(result.save)}` });
      if (!result.save.success) {
        cursed = true;
        dispatch('ADD_CONDITION', { name: 'exhausted', duration: 1, source: result.curse.name });
      }
    }

    const dawn = resolveDawnCurses(state);
    (dawn.revealIds || []).forEach(id => dispatch('REVEAL_CURSE', id));

    dispatch('INCREMENT_DAY');
    dispatch('SET_TIME', 'morning');
    dispatch('ADVANCE_CALENDAR', 1);
    dispatch('CONSUME_RESOURCES');
    dispatch('CLEAR_BUFFS');
    dispatch('SET_CONCENTRATING', null);

    if (cursed) {
      dispatch('ADD_SYSTEM', { text: 'Nightmares plague your long rest. You gain no hit points or spell slots.' });
    } else {
      dispatch('UPDATE_CHARACTER', { hp: character.maxHp });
      dispatch('RESTORE_SPELL_SLOTS', 'long');
      dispatch('RESTORE_HIT_DICE');
      dispatch('REMOVE_CONDITION', 'exhausted');
      dispatch('ADD_SYSTEM', { text: `Long rest complete. HP ${character.maxHp}/${character.maxHp}, spell slots restored, half your hit dice recovered.` });
    }

    // Dawn curses take their tithe after the rest's healing.
    if (dawn.goldLoss) dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: -dawn.goldLoss });
    if (dawn.hpLoss) {
      const baseHp = cursed ? character.hp : character.maxHp;
      dispatch('UPDATE_CHARACTER', { hp: Math.max(0, baseHp - dawn.hpLoss) });
    }
    dawn.messages.forEach(message => dispatch('ADD_SYSTEM', { text: `Curse: ${message}` }));
    dispatch('SET_TOAST', cursed ? 'Long rest disturbed' : 'Long rest complete');
    setTimeout(() => dispatch('SET_TOAST', null), 2200);
    onClose();
  };

  return (
    <>
      <div className="modal-overlay" onClick={onClose} />
      <div className="modal-content rest-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Rest & Recovery</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="rest-body">
          <div className="rest-summary">
            <div><span className="rest-label">Hit Points</span><span className="rest-value">{character.hp}/{character.maxHp}</span></div>
            <div><span className="rest-label">Hit Dice</span><span className="rest-value">{hitDice}/{state.hitDiceMax || 0} <small>d{hitDie}</small></span></div>
            <div><span className="rest-label">CON</span><span className="rest-value">{conMod >= 0 ? '+' : ''}{conMod}</span></div>
          </div>
          <div className="rest-slots">
            <span className="rest-label">Spell Slots</span>
            {slots.length === 0 ? <span className="rest-none">No spell slots</span> : slots.map(([key, slot]) => (
              <span key={key} className="rest-slot-chip">{key.replace('level', 'L')} {slot.max - slot.used}/{slot.max}</span>
            ))}
          </div>
          {curses.length > 0 && (
            <div className="rest-curse-warning">
              {curses.length} active curse{curses.length > 1 ? 's' : ''}: nightmares may disturb a long rest.
            </div>
          )}
          <div className="rest-actions">
            <button className="btn-ghost" onClick={shortRest} disabled={hitDice <= 0}>
              Short Rest <small>spend 1 hit die, recover half slots</small>
            </button>
            <button className="btn-primary" onClick={longRest}>
              Long Rest <small>full HP, all slots, advance the day</small>
            </button>
          </div>
          <p className="rest-hint">A short rest is quicker; a long rest heals fully but may trigger curse nightmares and dawn effects.</p>
        </div>
      </div>
    </>
  );
}
