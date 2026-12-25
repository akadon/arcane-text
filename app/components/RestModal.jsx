import { useState } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { getHitDie } from '../../engine/rules/character-systems';
import { effectiveCharacter, saveBonus } from '../../engine/rules/equipment';
import { describeCheck } from '../../engine/rules/dice-engine';
import { resolveRestCurses } from '../../engine/rules/curses';
import { pickCampfireVignette } from '../../engine/world/companions';
import { runCompanionCampfireAgent, runDreamCampfireWeaver } from '../../ai/agents/index';
import { getRestOptions } from '../../engine/rules/rest-rules';
import { createSeededRng } from '../../engine/rules/prng';
import { buildDawnEvents } from '../../engine/core/dawn';
import {
  POTION_BREWING_RECIPES,
  canBrewPotion,
  brewPotion,
  getScrollScribingCost,
  canScribeScroll,
  scribeSpellScroll,
} from '../../engine/rules/srd52';

export default function RestModal({ onClose }) {
  const { state, dispatch } = useGame();
  const [dreamNote, setDreamNote] = useState('');
  const [dreamBusy, setDreamBusy] = useState(false);
  const character = state.character || {};
  const conMod = Math.floor(((character.stats?.con || 10) - 10) / 2);
  const hitDie = getHitDie(character.class);
  const hitDice = state.hitDiceCurrent || 0;
  const slots = Object.entries(state.spellSlots || {}).filter(([, slot]) => slot.max > 0);
  const curses = (state.curses || []).filter(curse => !curse.removed);
  const restOptions = getRestOptions(state);
  const restsUsed = restOptions.shortRestsUsed;
  const isSafeHaven = restOptions.safeHaven;
  const gold = Number(state.resources?.gold) || 0;
  const scribableSpells = (state.knownSpells || []).slice(0, 4);

  const handleBrew = (recipeId) => {
    const check = canBrewPotion(state, recipeId);
    if (!check.ok) {
      dispatch('ADD_SYSTEM', { text: check.reason });
      return;
    }
    const result = brewPotion(recipeId);
    dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: -result.goldCost });
    dispatch('ADD_ITEM', result.item);
    dispatch('ADD_SYSTEM', { text: `Brewed ${result.item.name} (-${result.goldCost} gp, SRD 5.2.1).` });
    dispatch('SET_TOAST', `Brewed ${result.item.name}`);
    setTimeout(() => dispatch('SET_TOAST', null), 2000);
  };

  const handleScribe = (spell) => {
    const check = canScribeScroll(state, spell);
    if (!check.ok) {
      dispatch('ADD_SYSTEM', { text: check.reason });
      return;
    }
    const result = scribeSpellScroll(spell);
    dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: -result.goldCost });
    dispatch('ADD_ITEM', result.item);
    dispatch('ADD_SYSTEM', { text: `Scribed ${result.item.name} (-${result.goldCost} gp, SRD 5.2.1).` });
    dispatch('SET_TOAST', `Scribed ${result.item.name}`);
    setTimeout(() => dispatch('SET_TOAST', null), 2000);
  };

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

    const restRand = createSeededRng((state.rngSeed || 1337) + (state.turn || 0) * 17 + (state.day || 1) * 31);
    const { events: dawnEvents, dawn } = buildDawnEvents(state, { random: restRand, includeWorldTick: true });
    for (const evt of dawnEvents) {
      // Apply dawn HP loss after recovery below so it never silently disappears under full-HP heal
      if (evt.type === 'DAMAGE_CHARACTER' && evt.payload?.source === 'dawn_curse') continue;
      dispatch(evt.type, evt.payload);
    }
    dispatch('CLEAR_BUFFS');
    dispatch('SET_CONCENTRATING', null);
    dispatch('SET_RESTS_SINCE_LONG', 0);
    for (const tr of ['body', 'mind', 'hex', 'standing']) {
      dispatch('ADJUST_STRAIN', { track: tr, delta: -2 });
    }
    (state.fallout || []).filter(f => isSafeHaven || f.tier !== 'Severe').forEach(f => dispatch('CLEAR_FALLOUT', f.id));

    const vignette = pickCampfireVignette(state.companions || [], state, restRand);
    if (vignette) {
      const ally = (state.companions || []).find(c => c.name === vignette.companionName);
      dispatch('UPDATE_COMPANION', { name: vignette.companionName, bond: Math.min(10, (ally?.bond ?? 0) + (vignette.bondDelta || 1)) });
      dispatch('ADD_SYSTEM', { text: `Campfire Vignette: ${vignette.text}` });
    } else if (!state.guidedMode && (state.companions || []).length > 0) {
      runCompanionCampfireAgent(state, state.companions[0])
        .then(res => {
          if (res?.ok && res.data?.vignette) {
            dispatch('ADD_SYSTEM', { text: `Campfire: ${res.data.vignette}` });
          }
        })
        .catch(() => {});
    } else if (!state.guidedMode) {
      runDreamCampfireWeaver(state, { kind: 'long_rest' })
        .then(res => {
          if (res?.ok && res.data?.vignette) {
            dispatch('ADD_SYSTEM', { text: `Rest Reflection: ${res.data.vignette}` });
          }
        })
        .catch(() => {});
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

    if (dawn.hpLoss) {
      const baseHp = cursed ? character.hp : character.maxHp;
      dispatch('UPDATE_CHARACTER', { hp: Math.max(0, baseHp - dawn.hpLoss) });
    }
    dispatch('SET_TOAST', cursed ? 'Long rest disturbed' : 'Long rest complete');
    setTimeout(() => dispatch('SET_TOAST', null), 2200);
    onClose();
  };

  return (
    <>
      <div className="modal-overlay" onClick={onClose} />
      <div className="modal-content rest-modal" role="dialog" aria-modal="true" aria-label="Rest and Recovery" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Rest &amp; Recovery</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close rest modal">&times;</button>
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
          {!state.guidedMode && (
            <div style={{ marginTop: 6 }}>
              <button
                type="button"
                className="btn-tiny"
                disabled={dreamBusy}
                onClick={async () => {
                  setDreamBusy(true);
                  const res = await runDreamCampfireWeaver(state, { kind: 'campfire_reflection' });
                  setDreamNote(res?.data?.vignette || '');
                  setDreamBusy(false);
                }}
              >
                {dreamBusy ? 'Weaving reflection…' : 'Reflect / Campfire Moment'}
              </button>
              {dreamNote && <p style={{ fontSize: 12, marginTop: 6, opacity: 0.9 }}>{dreamNote}</p>}
            </div>
          )}
          <details className="preference-fold rest-downtime">
            <summary>Downtime: Brew Potion &amp; Scribe Scroll (SRD 5.2.1)</summary>
            <div className="rest-downtime-list">
              <div className="rest-label">Gold available: {gold} gp</div>
              <div className="rest-actions">
                {POTION_BREWING_RECIPES.map(r => (
                  <button
                    key={r.id}
                    type="button"
                    className="btn-ghost"
                    disabled={!isSafeHaven || gold < r.goldCost}
                    onClick={() => handleBrew(r.id)}
                  >
                    Brew {r.name} <small>{r.goldCost} gp</small>
                  </button>
                ))}
                {scribableSpells.map(sp => {
                  const cost = getScrollScribingCost(sp.level ?? 1);
                  return (
                    <button
                      key={sp.name}
                      type="button"
                      className="btn-ghost"
                      disabled={!isSafeHaven || gold < cost.goldCost}
                      onClick={() => handleScribe(sp)}
                    >
                      Scribe {sp.name} <small>{cost.goldCost} gp</small>
                    </button>
                  );
                })}
              </div>
            </div>
          </details>
        </div>
      </div>
    </>
  );
}
