import { useState } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { CONDITIONS_REF } from '../../engine/world/systems';
import { itemDisplayName } from '../../engine/world/item-generator';
import { SKILLS, getSkillModifier } from '../../engine/rules/character-systems';
import { getTransformationSkillBonus, getActiveTransformationBuild } from '../../engine/world/transformations';
import { getSignatureTraits } from '../../engine/rules/social-duel';
import { getReputationProfile } from '../../engine/world/reputation.js';
import { getRelationshipLabel } from '../../engine/world/relationships.js';
import { scanChatForCharacterInfo, applyCharacterAuditResult } from '../../ai/agents/sheet-audit.js';

export default function CharacterSheet() {
  const { state, dispatch } = useGame();
  const [syncingHero, setSyncingHero] = useState(false);
  const [editingBio, setEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState(state.character?.description || '');
  const c = state.character;
  const rep = getReputationProfile(state, state.currentLocation);
  const xpForNext = state.level * 100;
  const xpPct = Math.min(100, (state.xp / xpForNext) * 100);
  const hpPct = Math.max(0, (c.hp / c.maxHp) * 100);
  const stats = c.stats || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
  const res = state.resources || {};
  const conditions = state.conditions || [];
  const ds = state.deathSaves || {};
  const achievements = state.achievements || [];
  const strain = state.strain || { body: 0, mind: 0, hex: 0, standing: 0 };
  const fallouts = state.fallout || [];
  const corruption = state.corruption || { level: 0, churchNotoriety: 0, scars: [] };
  const shards = state.shards || { iron: 0, arcane: 0, hex: 0, nanite: 0 };
  const sigTraits = getSignatureTraits(state.dramaticTraits);
  const anatomyTags = [...new Set([...(state.bodyAnatomy?.tags || []), ...(c.formTags || [])])];
  const anatomyScars = [...new Set([...(state.bodyAnatomy?.scars || []), ...(corruption.scars || [])])];
  const activeRefusals = Object.values(state.npcRefusals || {});
  const morphBuild = getActiveTransformationBuild(c);
  const initVal = state.initiative !== undefined
    ? state.initiative
    : Math.floor(((c.stats?.dex || 10) - 10) / 2);
  const formatSigned = (n) => (n >= 0 ? `+${n}` : `${n}`);

  const statMod = (val) => {
    const mod = Math.floor((val - 10) / 2);
    return mod >= 0 ? `+${mod}` : `${mod}`;
  };

  const handleSyncCharacter = async () => {
    if (syncingHero || state.loading) return;
    setSyncingHero(true);
    try {
      const res = await scanChatForCharacterInfo(state);
      const changed = applyCharacterAuditResult(state, res, dispatch);
      if (res.description && res.description !== c.description) setBioDraft(res.description);
      const msg = changed > 0
        ? `👤 Character Sync: ${res.summary || `Updated ${changed} detail(s).`}`
        : (res.summary || '👤 Character info matches recent story.');
      if (changed > 0) dispatch('ADD_SYSTEM', { text: msg });
      dispatch('SET_TOAST', msg);
      setTimeout(() => dispatch('SET_TOAST', null), 3400);
    } catch {
      dispatch('SET_TOAST', '👤 Could not sync character info right now.');
      setTimeout(() => dispatch('SET_TOAST', null), 2600);
    } finally {
      setSyncingHero(false);
    }
  };

  const handleSaveBio = (e) => {
    e.preventDefault();
    dispatch('UPDATE_CHARACTER', { description: bioDraft.trim() });
    setEditingBio(false);
  };

  return (
    <div className="char-sheet">
      <div className="sheet-sync-bar">
        <button
          type="button"
          className="sheet-sync-btn"
          disabled={syncingHero || state.loading}
          onClick={handleSyncCharacter}
          title="Scan recent chronicle turns with AI for appearance, form, condition, or reputation updates"
        >
          {syncingHero ? 'Scanning…' : '✨ Sync Character'}
        </button>
        <button
          type="button"
          className="btn-tiny"
          onClick={() => { setBioDraft(c.description || ''); setEditingBio(v => !v); }}
        >
          {editingBio ? 'Cancel' : '✎ Edit Bio'}
        </button>
      </div>

      <div className="char-header">
        <div className="char-name">{c.name}</div>
        <div className="char-subtitle">
          {[c.sex, c.race, c.class].filter(Boolean).join(' · ')} · Level {state.level}
          {c.form ? ` · Form: ${c.form}` : ''}
        </div>
        {c.background && (
          <div className="char-background">{c.background}</div>
        )}
        {editingBio ? (
          <form className="char-bio-form" onSubmit={handleSaveBio}>
            <textarea
              className="setup-input"
              rows={3}
              value={bioDraft}
              onChange={e => setBioDraft(e.target.value)}
              placeholder="Appearance, outfit, notable traits, backstory..."
              maxLength={400}
            />
            <button type="submit" className="btn-tiny">Save Bio</button>
          </form>
        ) : (c.description || c.formDescription) ? (
          <div className="char-bio-card">
            {c.description && <p>{c.description}</p>}
            {c.formDescription && <small>Form: {c.formDescription}</small>}
          </div>
        ) : null}
      </div>

      <div className="char-stat-block">
        <div className="char-stat-label"><span>HP</span><span>{c.hp}/{c.maxHp}</span></div>
        <div className="char-stat-bar">
          <div className="char-stat-fill hp" style={{ width: `${hpPct}%` }} />
        </div>
        <div className="char-stat-label"><span>XP</span><span>{state.xp}/{xpForNext}</span></div>
        <div className="char-stat-bar">
          <div className="char-stat-fill xp" style={{ width: `${xpPct}%` }} />
        </div>
      </div>

      <div className="char-stat-block">
        <div className="char-stat-label"><span>AC</span><span>{state.armorClass || 10}</span></div>
        <div className="char-stat-label"><span>Initiative</span><span>{formatSigned(initVal)}</span></div>
        <div className="char-stat-label"><span>Proficiency</span><span>+{state.proficiencyBonus || 2}</span></div>
        <div className="char-stat-label"><span>Speed</span><span>{state.exhaustion >= 5 ? '0' : state.exhaustion >= 2 ? Math.floor(30 * 0.5) : '30'} ft</span></div>
      </div>

      {/* Resources (#2) */}
      <div className="resources-mini">
        <div className="resource-item" title="Gold"><span>🪙</span><span>{res.gold || 0} gp</span></div>
        {(state.credits || 0) > 0 && <div className="resource-item" title="Helios Credits"><span>💠</span><span>{state.credits} cr</span></div>}
        {(res.components || 0) > 0 && <div className="resource-item" title="Components"><span>🧪</span><span>{res.components}</span></div>}
      </div>

      <div className="char-status-chips" title="4-Track Strain, Corruption & Forge Shards">
        <span className="char-chip">Body {strain.body || 0}/6</span>
        <span className="char-chip">Mind {strain.mind || 0}/6</span>
        <span className="char-chip">Hex {strain.hex || 0}/6</span>
        <span className="char-chip">Standing {strain.standing || 0}/6</span>
        <span className={`char-chip ${(corruption.level || 0) >= 3 ? 'warn' : ''}`}>Corruption {corruption.level || 0}/10</span>
        {(corruption.churchNotoriety || 0) > 0 && (
          <span className="char-chip danger">Church Watch {corruption.churchNotoriety}/10</span>
        )}
        <span className="char-chip">⚒ {shards.iron || 0} · ✨ {shards.arcane || 0} · 🦊 {shards.hex || 0} · ⚡ {shards.nanite || 0}</span>
        <span className="char-chip" title="Hillfolk Drama Tokens: spend 2 in a Social Duel for +5 Inspired">🎭 Drama {state.dramaTokens ?? 1}/5</span>
        {sigTraits.map(t => (
          <span key={t.id} className="char-chip warn" title="Signature Pendragon Trait (>=16)">★ {t.label} ({t.value})</span>
        ))}
      </div>

      {(anatomyTags.length > 0 || anatomyScars.length > 0) && (
        <div className="char-fallouts">
          <span className="char-section-label">Body &amp; Marks</span>
          <div className="char-status-chips">
            {anatomyTags.map(tag => <span key={tag} className="char-chip">🐾 {tag}</span>)}
            {anatomyScars.map(scar => <span key={scar} className="char-chip warn">✦ {scar}</span>)}
          </div>
        </div>
      )}

      {activeRefusals.length > 0 && (
        <div className="char-fallouts">
          <span className="char-section-label">Standing Refusals</span>
          <div className="char-status-chips">
            {activeRefusals.map(r => (
              <span key={`${r.npc}_${r.topic}`} className="char-chip danger" title={r.requiredLeverage ? `Needs: ${r.requiredLeverage}` : r.reason}>
                ⛔ {r.npc} ({r.topic})
              </span>
            ))}
          </div>
        </div>
      )}

      {morphBuild && (
        <div className="char-morph-summary">
          <div className="char-morph-head">
            <strong>{morphBuild.lineName} · Stage {morphBuild.stage}/{morphBuild.maxStage}</strong>
            <span>{morphBuild.stabilized ? 'Stabilized' : 'Mutating'}</span>
          </div>
          <div className="morph-boon">▲ {morphBuild.boon}</div>
          <div className="morph-flaw">▼ {morphBuild.flaw}</div>
        </div>
      )}

      {fallouts.length > 0 && (
        <div className="char-fallouts">
          <span className="char-section-label">Active Fallouts</span>
          <div className="char-status-chips">
            {fallouts.map((f, idx) => (
              <span key={`${f.id || f.name || idx}`} className="combat-fallout-tag" title={f.note || ''}>
                {f.label || f.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Death Saves (#6) */}
      {(ds.failures > 0 || ds.successes > 0 || ds.stable) && (
        <div className="death-saves-mini">
          <span className="ds-label">Death Saves</span>
          <div className="ds-pips">
            <span className="ds-pip-label">Successes:</span>
            {[1, 2, 3].map(i => (
              <span key={i} className={`ds-pip ${i <= ds.successes ? 'pip-success' : 'pip-empty'}`} />
            ))}
            <span className="ds-pip-label">Failures:</span>
            {[1, 2, 3].map(i => (
              <span key={i} className={`ds-pip ${i <= ds.failures ? 'pip-fail' : 'pip-empty'}`} />
            ))}
          </div>
          {ds.stable && <span className="ds-stable">Stable</span>}
        </div>
      )}

      <details className="char-skills-details">
        <summary className="char-section-label">Attributes, Saves &amp; Skills (18)</summary>
        <div className="attr-grid">
          <div className="attr-item"><span className="attr-name">STR</span><span className="attr-val">{stats.str}</span><span className="attr-mod">{statMod(stats.str)}</span></div>
          <div className="attr-item"><span className="attr-name">DEX</span><span className="attr-val">{stats.dex}</span><span className="attr-mod">{statMod(stats.dex)}</span></div>
          <div className="attr-item"><span className="attr-name">CON</span><span className="attr-val">{stats.con}</span><span className="attr-mod">{statMod(stats.con)}</span></div>
          <div className="attr-item"><span className="attr-name">INT</span><span className="attr-val">{stats.int}</span><span className="attr-mod">{statMod(stats.int)}</span></div>
          <div className="attr-item"><span className="attr-name">WIS</span><span className="attr-val">{stats.wis}</span><span className="attr-mod">{statMod(stats.wis)}</span></div>
          <div className="attr-item"><span className="attr-name">CHA</span><span className="attr-val">{stats.cha}</span><span className="attr-mod">{statMod(stats.cha)}</span></div>
          <div className="attr-item"><span className="attr-name">Turn</span><span className="attr-val">{state.turn}</span></div>
        </div>

        <div className="saves-row">
          {['str','dex','con','int','wis','cha'].map(ab => {
            const mod = Math.floor(((c.stats?.[ab] || 10) - 10) / 2);
            const prof = (state.saveProficiencies || []).includes(ab) ? (state.proficiencyBonus || 2) : 0;
            const total = mod + prof;
            return (
              <div key={ab} className={`save-chip ${prof > 0 ? 'proficient' : ''}`}>
                <span className="save-ab">{ab.toUpperCase()}</span>
                <span className="save-val">{total >= 0 ? '+' : ''}{total}</span>
              </div>
            );
          })}
        </div>

        <div className="skills-grid">
          {Object.entries(SKILLS).map(([key, skill]) => {
            const mod = getSkillModifier(key, c.stats, state.proficiencyBonus, state.skillProficiencies, state.skillExpertise) + getTransformationSkillBonus(c, key);
            const isProf = (state.skillProficiencies || []).includes(key);
            const isExpert = (state.skillExpertise || []).includes(key);
            return (
              <div key={key} className={`skill-row ${isExpert ? 'expertise' : isProf ? 'proficient' : ''}`}>
                <span className="skill-name">{skill.name}</span>
                <span className="skill-ab">{skill.ability.toUpperCase()}</span>
                <span className="skill-mod">{mod >= 0 ? '+' : ''}{mod}</span>
              </div>
            );
          })}
        </div>
      </details>

      <div className="char-location-row">
        <span className="char-loc-icon">📍</span>
        <span className="char-loc-name">{state.currentLocation}</span>
      </div>

      {/* Conditions (#4) */}
      <div className="char-conditions">
        <span className="char-section-label">Conditions</span>
        {conditions.length === 0 && <span className="status-none">No conditions</span>}
        {conditions.map((cond, i) => (
          <div key={i} className="condition-tag" title={CONDITIONS_REF[cond.name] || cond.name}>
            <span className="condition-name">{cond.name}</span>
            <span className="condition-dur">{cond.duration}t</span>
            <span className="condition-src">{cond.source}</span>
          </div>
        ))}
      </div>

      {(state.curses || []).filter(c => !c.removed).length > 0 && (
        <div className="char-curses-section">
          <span className="char-section-label">Curses</span>
          {(state.curses || []).filter(c => !c.removed).map(curse => (
            <div key={curse.id} className="curse-card">
              <div className="curse-card-head">
                <span className="curse-name">{curse.name}{!curse.revealed ? ' (hidden)' : ''}</span>
                <span className="curse-source">{curse.source}</span>
              </div>
              <span className="curse-desc">{curse.revealed ? curse.description : (curse.warning || 'A lingering dread...')}</span>
              <button
                className="btn-tiny"
                onClick={() => window.dispatchEvent(new CustomEvent('arcane-command', { detail: { command: 'remove curse' } }))}
              >
                Remove Curse
              </button>
            </div>
          ))}
        </div>
      )}

      {(state.buffs || []).length > 0 && (
        <div className="char-buffs-section">
          <span className="char-section-label">Active Effects</span>
          {(state.buffs || []).map(buff => (
            <div key={buff.id} className="buff-row">
              <span className="buff-name">{buff.name}</span>
              <span className="buff-note">{buff.ac ? `+${buff.ac} AC` : ''}{buff.note ? ` ${buff.note}` : ''}{buff.rounds ? ` · ${buff.rounds}t` : ''}</span>
            </div>
          ))}
        </div>
      )}

      <div className="char-hd-section">
        <span className="char-section-label">Hit Dice & Status</span>
        <div className="hd-info">
          <span>Hit Dice: {state.hitDiceCurrent || 0}/{state.hitDiceMax || 0}</span>
          {state.exhaustion > 0 && <span className="exhaustion-warn">Exhaustion: Lv{state.exhaustion}/6</span>}
        </div>
      </div>

      {/* Spell Slots (#6) */}
      {(state.knownSpells || []).length > 0 && (
        <div className="char-spells-section">
          <span className="char-section-label">Spellbook</span>
          <div className="spell-slots-mini">
            {Object.entries(state.spellSlots || {}).filter(([, s]) => s.max > 0).map(([key, slot]) => (
              <span key={key} className={`spell-slot-chip ${slot.used >= slot.max ? 'depleted' : ''}`} title={`${key}: ${slot.max - slot.used}/${slot.max}`}>
                {key.replace('level', 'L')} {slot.max - slot.used}/{slot.max}
              </span>
            ))}
          </div>
          <div className="known-spells-list">
            {(state.knownSpells || []).map(spell => (
              <div key={spell.name} className={`known-spell-item ${spell.prepared ? 'prepared' : ''}`}>
                <span className="spell-name">{spell.name}</span>
                <span className="spell-level">Lv{spell.level}</span>
                <span className={`spell-prep-indicator ${spell.prepared ? 'prep-on' : 'prep-off'}`}>
                  {spell.prepared ? '●' : '○'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lore Fragments (#11) */}
      {(state.loreFragments || []).filter(l => l.found > 0).length > 0 && (
        <div className="char-lore-section">
          <span className="char-section-label">Lore</span>
          {(state.loreFragments || []).filter(l => l.found > 0).map(lore => (
            <div key={lore.id} className={`lore-fragment ${lore.discovered ? 'discovered' : ''}`}>
              <span className="lore-theme">{lore.theme}</span>
              <span className="lore-progress">{lore.found}/{lore.pieces}</span>
            </div>
          ))}
        </div>
      )}

      {/* Campaign Arc (#2) */}
      {state.campaignArc && state.campaignArc.antagonistName && (
        <div className="char-arc-section">
          <span className="char-section-label">Campaign</span>
          <div className="arc-info">
            <span className="arc-tension">Tension: {state.campaignArc.tension}/10</span>
            <span className="arc-antagonist">{state.campaignArc.antagonistName}</span>
          </div>
        </div>
      )}

      {/* Player Goals */}
      {(state.playerGoals || []).length > 0 && (
        <div className="char-goals-section">
          <span className="char-section-label">Goals</span>
          {(state.playerGoals || []).map(goal => (
            <div key={goal.id} className={`goal-item goal-${goal.status}`}>
              <span className={`goal-status-icon ${goal.status}`}>
                {goal.status === 'completed' ? '✓' : goal.status === 'failed' ? '✗' : goal.status === 'sidetracked' ? '↪' : '○'}
              </span>
              <span className="goal-title">{goal.title}</span>
              {goal.resolution && <span className="goal-resolution">{goal.resolution}</span>}
            </div>
          ))}
        </div>
      )}

      {(state.featList || []).length > 0 && (
        <div className="char-feats-section">
          <span className="char-section-label">Feats</span>
          {(state.featList || []).map(f => (
            <div key={f} className="feat-item">
              <span>★</span><span>{f.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}</span>
            </div>
          ))}
        </div>
      )}

      {/* Reputation & NPC Standings */}
      <div className="char-npcs-section rep-summary-card">
        <span className="char-section-label">Reputation · {rep.location}</span>
        <div className="npc-rel-item">
          <span className="npc-rel-name">{rep.icon} {rep.label}</span>
          <span className={`npc-rel-val ${rep.score > 0 ? 'positive' : rep.score < 0 ? 'negative' : ''}`}>
            {rep.score >= 0 ? '+' : ''}{rep.score}/10 · Prices {rep.priceDeltaPct > 0 ? `+${rep.priceDeltaPct}%` : `${rep.priceDeltaPct}%`}
          </span>
        </div>
        {Object.entries(state.npcMemory || {}).slice(0, 8).map(([name, mem]) => {
          const relMeta = getRelationshipLabel(mem.relationship || 0);
          return (
            <div key={name} className="npc-rel-item">
              <span className="npc-rel-name">{name}</span>
              <span className={`npc-rel-val ${mem.relationship > 0 ? 'positive' : mem.relationship < 0 ? 'negative' : ''}`}>
                {relMeta.label} ({mem.relationship > 0 ? '+' : ''}{mem.relationship || 0})
              </span>
            </div>
          );
        })}
      </div>

      {/* Achievements (#26) */}
      {achievements.length > 0 && (
        <div className="char-achievements">
          <span className="char-section-label">Recent Achievements</span>
          {achievements.slice(-3).reverse().map((ach, i) => (
            <div key={i} className="ach-mini">
              <span>★</span>
              <span>{ach.name}</span>
            </div>
          ))}
        </div>
      )}

      {state.equipment && Object.keys(state.equipment).length > 0 && (
        <div className="equip-mini">
          <div className="equip-mini-title">Equipment</div>
          {Object.entries(state.equipment).map(([slot, item]) => (
            <div key={slot} className="equip-mini-row">
              <span className="equip-mini-slot">{slot}</span>
              <span className="equip-mini-item">
                {itemDisplayName(item)}
                {item.identified !== false && (
                  <>
                    <span className={`rarity rarity-${(item.rarity || 'common').replace(/\s+/g, '-')}`}>{item.rarity}</span>
                    {(state.attunedItems || []).includes(item.id) && <span className="attuned-badge">Attuned</span>}
                    {(state.curses || []).some(c => c.itemId === item.id && !c.removed) && <span className="curse-badge">Cursed</span>}
                  </>
                )}
              </span>
            </div>
          ))}
        </div>
      )}

      {(state.languages || []).length > 1 && (
        <div className="char-lang-section">
          <span className="char-section-label">Languages</span>
          <div className="lang-tags">{(state.languages || []).map(l => <span key={l} className="lang-tag">{l}</span>)}</div>
        </div>
      )}
      {state.senses?.darkvision > 0 && (
        <div className="char-senses-section">
          <span className="char-section-label">Senses</span>
          <span>Darkvision {state.senses.darkvision}ft</span>
          {state.senses.special && <span className="senses-special">{state.senses.special}</span>}
        </div>
      )}
    </div>
  );
}
