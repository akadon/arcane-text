import { useGame } from '../context/GameContext';
import { getHitDie } from '../services/character-systems';
import { effectiveCharacter, saveBonus } from '../services/equipment';
import { describeCheck } from '../services/dice-engine';
import { resolveDawnCurses, resolveRestCurses } from '../services/curses';
import { advanceSimAdventurers, pickCampfireVignette } from '../services/companions';
import { runFourInSixFactionTurns } from '../services/factions';
import { getRestOptions } from '../services/rest-rules';
import { createSeededRng } from '../services/prng';

export default function RestModal({ onClose }) {
  const { state, dispatch } = useGame();
  const character = state.character || {};
  const conMod = Math.floor(((character.stats?.con || 10) - 10) / 2);
  const hitDie = getHitDie(character.class);
  const hitDice = state.hitDiceCurrent || 0;
  const slots = Object.entries(state.spellSlots || {}).filter(([, slot]) => slot.max > 0);
  const curses = (state.curses || []).filter(curse => !curse.removed);
  const restOptions = getRestOptions(state);
  const restsUsed = restOptions.shortRestsUsed;
  const isSafeHaven = restOptions.safeHaven;

  const shortRest = () => {
    if (!restOptions.canShortRest) {
      dispatch('ADD_SYSTEM', { text: restOptions.shortRestBlockedReason });
      return;
    }
    const rand = createSeededRng((state.rngSeed || 1337) + (state.turn || 0) * 13 + restsUsed * 7);
    const roll = 1 + Math.floor(rand() * hitDie);
    const heal = Math.max(1, roll + conMod);
    const hp = Math.min(character.maxHp, character.hp + heal);
    dispatch('SPEND_HIT_DICE', 1);
    dispatch('SET_RESTS_SINCE_LONG', restsUsed + 1);
    dispatch('UPDATE_CHARACTER', { hp });
    dispatch('RESTORE_SPELL_SLOTS', 'short');
    dispatch('ADD_SYSTEM', { text: `Short rest (${restsUsed + 1}/2): spent d${hitDie} (${roll}${conMod >= 0 ? '+' : ''}${conMod}) and recovered ${heal} HP (${hp}/${character.maxHp}).` });
    dispatch('SET_TOAST', 'Short rest complete');
    setTimeout(() => dispatch('SET_TOAST', null), 2000);
    onClose();
  };

  const longRest = () => {
    if (!restOptions.canLongRest) {
      dispatch('ADD_SYSTEM', { text: restOptions.longRestBlockedReason });
      return;
    }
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

    dispatch('SET_FLAG', { key: 'factions_ticked_day', value: (state.day || 1) + 1 });
    dispatch('INCREMENT_DAY');
    dispatch('SET_TIME', 'morning');
    dispatch('ADVANCE_CALENDAR', 1);
    dispatch('CONSUME_RESOURCES');
    dispatch('CLEAR_BUFFS');
    dispatch('SET_CONCENTRATING', null);
    dispatch('SET_RESTS_SINCE_LONG', 0);
    const restRand = createSeededRng((state.rngSeed || 1337) + (state.turn || 0) * 17 + (state.day || 1) * 31);
    for (const tr of ['body', 'mind', 'hex', 'standing']) {
      dispatch('ADJUST_STRAIN', { track: tr, delta: -2 });
    }
    (state.fallout || []).filter(f => isSafeHaven || f.tier !== 'Severe').forEach(f => dispatch('CLEAR_FALLOUT', f.id));

    const factionStep = runFourInSixFactionTurns(state.factions || [], restRand);
    if (Array.isArray(factionStep.factions)) {
      dispatch('SET_FACTIONS', factionStep.factions);
    }
    for (const zc of factionStep.zoneChanges) {
      dispatch('SET_ZONE_STATE', { location: zc.location, zoneState: zc.zoneState });
    }
    if (factionStep.news.length > 0) {
      dispatch('ADD_SYSTEM', { text: `Faction Agenda: ${factionStep.news[0]}` });
    }
    if ((state.simAdventurers || []).length > 0) {
      dispatch('SET_SIM_ADVENTURERS', advanceSimAdventurers(state.simAdventurers, state.worldGraph, restRand));
    }
    const vignette = pickCampfireVignette(state.companions || [], state, restRand);
    if (vignette) {
      const ally = (state.companions || []).find(c => c.name === vignette.companionName);
      dispatch('UPDATE_COMPANION', { name: vignette.companionName, bond: Math.min(10, (ally?.bond ?? 0) + (vignette.bondDelta || 1)) });
      dispatch('ADD_SYSTEM', { text: `Campfire Vignette: ${vignette.text}` });
    }

    if (cursed) {
      dispatch('ADD_SYSTEM', { text: 'Nightmares plague your long rest. You gain no hit points or spell slots.' });
    } else {
      dispatch('UPDATE_CHARACTER', { hp: character.maxHp });
      dispatch('RESTORE_SPELL_SLOTS', 'long');
      dispatch('RESTORE_HIT_DICE');
      dispatch('REMOVE_CONDITION', 'exhausted');
      dispatch('ADD_SYSTEM', { text: `Long rest complete. HP ${character.maxHp}/${character.maxHp}, spell slots restored, Strain eased (-2), and factions ticked.` });
    }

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
          <h2>Rest &amp; Recovery</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="rest-body">
          <div className="rest-summary">
            <div><span className="rest-label">Hit Points</span><span className="rest-value">{character.hp}/{character.maxHp}</span></div>
            <div><span className="rest-label">Hit Dice</span><span className="rest-value">{hitDice}/{state.hitDiceMax || 0} <small>d{hitDie}</small></span></div>
            <div><span className="rest-label">Short Rests</span><span className="rest-value">{restsUsed}/2</span></div>
          </div>
          <div className="rest-slots">
            <span className="rest-label">Spell Slots</span>
            {slots.length === 0 ? <span className="rest-none">No spell slots</span> : slots.map(([key, slot]) => (
              <span key={key} className="rest-slot-chip">{key.replace('level', 'L')} {slot.max - slot.used}/{slot.max}</span>
            ))}
          </div>
          {!isSafeHaven && (
            <div className="rest-curse-warning">
              Wilderness hazard: Long Rest requires a Safe Haven (settlement, shrine, or Aurelia Safehouse). Short Rest is available.
            </div>
          )}
          {curses.length > 0 && (
            <div className="rest-curse-warning">
              {curses.length} active curse{curses.length > 1 ? 's' : ''}: nightmares may disturb a long rest.
            </div>
          )}
          <div className="rest-actions">
            <button className="btn-ghost" onClick={shortRest} disabled={!restOptions.canShortRest}>
              Short Rest <small>spend 1 hit die, recover half slots</small>
            </button>
            <button className="btn-primary" onClick={longRest} disabled={!restOptions.canLongRest}>
              Long Rest <small>{isSafeHaven ? 'full HP, slots, ease Strain, tick world' : 'Requires Safe Haven'}</small>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
