import { useMemo, useState } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { canCastSpell, getSpell, spellAttackBonus, spellSaveDC, spellSchoolIcon, spellSlotSummary } from '../../engine/rules/spellbook';
import { effectiveCharacter } from '../../engine/rules/equipment';

const LEVEL_LABELS = ['Cantrips', '1st Level', '2nd Level', '3rd Level', '4th Level', '5th Level', '6th Level', '7th Level', '8th Level', '9th Level'];

export default function Spellbook() {
  const { state, dispatch } = useGame();
  const [selected, setSelected] = useState(null);
  const spells = useMemo(() => state.knownSpells || [], [state.knownSpells]);
  const grouped = useMemo(() => {
    const groups = {};
    for (const known of spells) {
      const data = getSpell(known.name);
      const level = data?.level ?? known.level ?? 0;
      groups[level] = groups[level] || [];
      groups[level].push({ known, data });
    }
    return groups;
  }, [spells]);

  const selectedEntry = selected
    ? spells.map(s => ({ known: s, data: getSpell(s.name) })).find(e => e.known.name === selected)
    : null;
  const caster = effectiveCharacter(state);
  const dc = spellSaveDC(caster, state.character?.class, state.proficiencyBonus);
  const attack = spellAttackBonus(caster, state.character?.class, state.proficiencyBonus);
  const slots = spellSlotSummary(state);

  if (spells.length === 0) {
    return (
      <div className="spellbook-empty">
        <p>No spells known.</p>
        <p className="spellbook-hint">
          {['Mage', 'Cleric', 'Warlock'].includes(state.character?.class)
            ? 'Your class has spellcasting. New spells are learned at level-up and from scrolls.'
            : 'Your class does not cast spells at this level. Magic items and scrolls can still be used from the Inventory.'}
        </p>
      </div>
    );
  }

  const cast = (name) => {
    window.dispatchEvent(new CustomEvent('arcane-command', { detail: { command: `cast ${name}` } }));
  };

  return (
    <div className="spellbook">
      <div className="spellbook-header">
        <div>
          <span className="spellbook-stat">Save DC <b>{dc}</b></span>
          <span className="spellbook-stat">Attack <b>+{attack}</b></span>
        </div>
        <span className="spellbook-slots">{slots || 'No slots'}</span>
      </div>

      <div className="spellbook-list">
        {Object.keys(grouped).map(Number).sort((a, b) => a - b).map(level => (
          <div key={level} className="spell-level-group">
            <div className="spell-level-heading">{LEVEL_LABELS[level] || `Level ${level}`}</div>
            {grouped[level].map(({ known, data }) => {
              const castable = canCastSpell(state, known.name);
              return (
                <div
                  key={known.name}
                  className={`spell-row ${selected === known.name ? 'selected' : ''} ${known.prepared ? 'prepared' : ''}`}
                  onClick={() => setSelected(known.name)}
                >
                  <span className="spell-row-icon">{spellSchoolIcon(data?.school || known.school)}</span>
                  <span className="spell-row-name">{known.name}</span>
                  <span className="spell-row-meta">{data?.school || known.school || ''}</span>
                  {level > 0 && (
                    <span className={`spell-prep-dot ${known.prepared ? 'on' : ''}`} title={known.prepared ? 'Prepared' : 'Not prepared'}>●</span>
                  )}
                  <span className="spell-row-actions" onClick={e => e.stopPropagation()}>
                    {level > 0 && (
                      <button className="btn-tiny" onClick={() => dispatch('PREPARE_SPELL', known.name)}>
                        {known.prepared ? 'Unprepare' : 'Prepare'}
                      </button>
                    )}
                    <button className="btn-tiny primary" disabled={!castable.ok && level > 0} onClick={() => cast(known.name)}>
                      Cast
                    </button>
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {selectedEntry && (
        <div className="spell-details">
          <div className="spell-details-title">
            {selectedEntry.known.name}
            {selectedEntry.data && <span className="rarity">{selectedEntry.data.school}</span>}
          </div>
          {selectedEntry.data ? (
            <>
              <div className="spell-details-meta">
                {selectedEntry.data.level === 0 ? 'Cantrip' : `Level ${selectedEntry.data.level}`} · {selectedEntry.data.castingTime} · {selectedEntry.data.range} · {selectedEntry.data.duration}{selectedEntry.data.concentration ? ' · Concentration' : ''}{selectedEntry.data.ritual ? ' · Ritual' : ''}
              </div>
              <p>{selectedEntry.data.description}</p>
              {selectedEntry.data.dice && <p className="spell-dice">Damage/healing: {selectedEntry.data.dice}{selectedEntry.data.damageType ? ` ${selectedEntry.data.damageType}` : ''}</p>}
              {selectedEntry.data.save && <p className="spell-dice">Save: {selectedEntry.data.save.toUpperCase()} DC {dc}{selectedEntry.data.half ? ' (half on success)' : ''}</p>}
            </>
          ) : (
            <p className="spell-details-meta">A spell learned from your travels. The Game Master will adjudicate its effects.</p>
          )}
        </div>
      )}
    </div>
  );
}
