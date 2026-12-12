import { useState } from 'react';
import { useGame } from '../context/GameContext';
import {
  ABILITIES, ABILITY_NAMES, SKILL_LABELS, describeCheck, rollD20, rollDie,
  rollExpression, rollSavingThrow, rollSkillCheck,
} from '../services/dice-engine';
import { generateCursedItem, generateItem, generateLoot, lootLabel } from '../services/item-generator';

const DICE = [4, 6, 8, 10, 12, 20, 100];

function summarizeExpression(expression) {
  const roll = rollExpression(expression);
  return {
    label: `Roll ${roll.expression}`,
    total: roll.total,
    detail: `${roll.expression} = ${roll.total}`,
    natural: roll.total,
    kind: 'expression',
  };
}

export default function DiceTray({ onClose }) {
  const { state, dispatch } = useGame();
  const [mode, setMode] = useState('normal');
  const [modifier, setModifier] = useState(0);
  const [skill, setSkill] = useState('perception');
  const [dc, setDc] = useState(15);
  const [saveAbility, setSaveAbility] = useState('dex');
  const [expression, setExpression] = useState('2d6+3');
  const [result, setResult] = useState(null);

  const history = (state.diceHistory || []).slice(-10).reverse();

  const record = (roll, extra = {}) => {
    const entry = {
      ...roll,
      ...extra,
      at: new Date().toISOString(),
      detail: roll.detail || describeCheck(roll),
    };
    dispatch('ADD_DICE_ROLL', entry);
    dispatch('ADD_SYSTEM', { text: `🎲 ${entry.detail}` });
    setResult(entry);
  };

  const rollSingle = (sides) => {
    if (sides === 20) {
      const roll = rollD20({ mode, modifier: Number(modifier) || 0 });
      record({ ...roll, label: 'd20', kind: 'die', detail: `d20(${roll.natural})${roll.mode !== 'normal' ? ` [${roll.mode}]` : ''} ${roll.modifier >= 0 ? '+' : ''}${roll.modifier} = ${roll.total}` });
    } else {
      const natural = rollDie(sides);
      const total = natural + (Number(modifier) || 0);
      record({ natural, total, modifier: Number(modifier) || 0, mode, label: `d${sides}`, kind: 'die', detail: `d${sides}: ${natural}${modifier ? ` ${modifier > 0 ? '+' : ''}${modifier} = ${total}` : ''}` });
    }
  };

  const rollCheck = () => {
    const roll = rollSkillCheck({
      character: state.character,
      skill,
      dc: Number(dc) || 15,
      mode,
      proficiencyBonus: state.proficiencyBonus,
      skillProficiencies: state.skillProficiencies,
      skillExpertise: state.skillExpertise,
    });
    record({ ...roll, label: `${roll.label} check` });
  };

  const rollSave = () => {
    const roll = rollSavingThrow({
      character: state.character,
      ability: saveAbility,
      dc: Number(dc) || 15,
      mode,
      proficiencyBonus: state.proficiencyBonus,
      saveProficiencies: state.saveProficiencies,
    });
    record({ ...roll, label: `${ABILITY_NAMES[saveAbility]} save` });
  };

  const rollCustom = () => {
    const roll = summarizeExpression(expression);
    record(roll);
  };

  const addItem = (item, note) => {
    dispatch('ADD_ITEM', item);
    const identified = item.identified !== false;
    const detail = `${identified ? `${item.name} (${item.rarity}${item.curse ? ', cursed' : ''})` : 'an unidentified item'}${note ? ` — ${note}` : ''}`;
    const entry = { label: 'Random item', kind: 'item', total: 0, detail, item };
    dispatch('ADD_DICE_ROLL', entry);
    dispatch('ADD_SYSTEM', { text: `🎲 ${detail}` });
    setResult(entry);
  };

  const rollItem = () => addItem(generateItem({ level: state.level }), 'added to inventory');

  const rollTrinket = () => addItem(generateItem({ type: 'trinket', level: state.level }), 'a curious item');

  const rollCursed = () => {
    const item = generateCursedItem({ level: state.level, identified: false });
    addItem(item, 'added to inventory');
  };

  const rollLoot = () => {
    const loot = generateLoot({ level: state.level });
    loot.items.forEach(item => dispatch('ADD_ITEM', item));
    if (loot.gold > 0) dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: loot.gold });
    const detail = `Loot: ${loot.items.map(i => lootLabel(i)).join(', ') || 'no items'} + ${loot.gold} gold`;
    const entry = { label: 'Treasure', kind: 'loot', total: loot.gold, detail, items: loot.items };
    dispatch('ADD_DICE_ROLL', entry);
    dispatch('ADD_SYSTEM', { text: `🎲 ${detail}` });
    setResult(entry);
  };

  return (
    <>
      <div className="modal-overlay" onClick={onClose} />
      <div className="modal-content dice-tray" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Dice Tray</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="dice-tray-body">
          <div className="dice-mode-row">
            {['normal', 'advantage', 'disadvantage'].map(m => (
              <button key={m} className={`settings-opt ${mode === m ? 'active' : ''}`} onClick={() => setMode(m)}>
                {m === 'normal' ? 'Normal' : m === 'advantage' ? 'Advantage' : 'Disadvantage'}
              </button>
            ))}
          </div>
          <label className="dice-field">
            <span>Modifier</span>
            <input className="setup-input" type="number" value={modifier} onChange={e => setModifier(e.target.value)} />
          </label>

          <div className="dice-grid">
            {DICE.map(sides => (
              <button key={sides} className="dice-die-btn" onClick={() => rollSingle(sides)}>d{sides}</button>
            ))}
          </div>

          <div className="dice-row">
            <input className="setup-input dice-expression" value={expression} onChange={e => setExpression(e.target.value)} placeholder="2d6+3" />
            <button className="btn-primary" onClick={rollCustom}>Roll</button>
          </div>

          <div className="dice-check-row">
            <select className="setup-input" value={skill} onChange={e => setSkill(e.target.value)}>
              {Object.entries(SKILL_LABELS).sort((a, b) => a[1].localeCompare(b[1])).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
            <input className="setup-input dice-dc" type="number" value={dc} onChange={e => setDc(e.target.value)} title="DC" />
            <button className="btn-ghost" onClick={rollCheck}>Check</button>
          </div>

          <div className="dice-check-row">
            <select className="setup-input" value={saveAbility} onChange={e => setSaveAbility(e.target.value)}>
              {ABILITIES.map(a => <option key={a} value={a}>{ABILITY_NAMES[a]}</option>)}
            </select>
            <button className="btn-ghost" onClick={rollSave}>Save</button>
          </div>

          <div className="dice-loot-row">
            <button className="btn-ghost" onClick={rollItem}>Random Item</button>
            <button className="btn-ghost" onClick={rollLoot}>Loot Drop</button>
            <button className="btn-ghost" onClick={rollCursed}>Cursed Item</button>
            <button className="btn-ghost" onClick={rollTrinket}>Trinket</button>
          </div>

          {result && (
            <div className={`dice-result ${result.success === false ? 'failure' : result.success ? 'success' : ''}`}>
              <span className="dice-result-label">{result.label}</span>
              <span className="dice-result-total">{result.total}</span>
              <p>{result.detail}</p>
              {result.item && (
                <div className="dice-result-item">
                  {result.item.identified === false ? (
                    <span>❔ Unidentified item</span>
                  ) : (
                    <>
                      <span>{result.item.icon} {result.item.name}</span>
                      <span className="rarity">{result.item.rarity}</span>
                      {result.item.curse && <span className="curse-badge">Cursed?</span>}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="dice-history">
            <div className="dice-history-head">
              <span>Recent Rolls</span>
              <button className="btn-tiny" onClick={() => dispatch('CLEAR_DICE_HISTORY')}>Clear</button>
            </div>
            {history.length === 0 && <div className="dice-history-empty">No rolls yet.</div>}
            {history.map((r, i) => (
              <div key={`${r.at || i}-${i}`} className="dice-history-row">
                <span>{r.label || r.kind}</span>
                <span className={r.success === false ? 'failure' : r.success ? 'success' : ''}>{r.total}</span>
                <span>{r.dc ? `DC ${r.dc}` : ''}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
