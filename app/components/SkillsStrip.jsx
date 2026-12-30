import { SKILLS } from '../../engine/rules/character-systems';
import { getSkillCostPreview } from '../../engine/rules/skill-costs.js';
import { SKILL_GUIDES } from '../presenters/composer/skillGuides.js';

export default function SkillsStrip({
  state,
  disabled,
  skillsEditMode,
  onToggleSkillsEdit,
  hiddenSkills,
  displayedSkills,
  resetAllSkills,
  focus,
  maxFocus,
  cooldowns,
  activeChannel,
  signatureAbilities,
  preparedSpells,
  picker,
  setPicker,
  stagedSkill,
  onSkillClick,
  onAbilityClick,
  setHoverInfo,
}) {
  const showSkillHover = (e, sk, isHidden) => {
    const guide = SKILL_GUIDES[sk.key] || {};
    const meta = SKILLS[sk.key] || {};
    const cost = getSkillCostPreview(state, sk.key, { focusCost: 1 });
    const isExp = (state.skillExpertise || []).includes(sk.key);
    const isProf = (state.skillProficiencies || []).includes(sk.key);
    const tier = isExp ? 'Expertise (2× Prof)' : isProf ? 'Proficient' : 'Untrained';
    const modStr = sk.mod >= 0 ? `+${sk.mod}` : String(sk.mod);
    setHoverInfo({
      rect: e.currentTarget.getBoundingClientRect(),
      title: sk.name,
      badge: `${guide.ability || String(meta.ability || '').toUpperCase()} · ${modStr}`,
      subtitle: `${tier} · ${cost.reason}${meta.armorPenalty ? ' · Armor penalty' : ''}`,
      body: guide.summary || `Roll a ${sk.name} check.`,
      example: guide.example || '',
      footer: skillsEditMode
        ? (isHidden ? 'Click to re-enable this skill on your bar.' : 'Click to hide this skill from your bar.')
        : cost.canUse
          ? 'Click to stage · combine with 1–3, type your own action, or press Enter to roll.'
          : cost.reason,
    });
  };

  const showAbilityHover = (e, ab) => {
    const cost = getSkillCostPreview(state, ab.id, { focusCost: ab.focusCost || 1, isAbility: true });
    setHoverInfo({
      rect: e.currentTarget.getBoundingClientRect(),
      title: `${ab.icon} ${ab.name}`,
      badge: `${ab.chargeTurns} turns · ${ab.focusCost} Focus`,
      subtitle: cost.reason,
      body: ab.summary,
      footer: cost.canUse
        ? 'Turn 1: begin channeling (locks other skills; chat stays open to talk, aim, or cancel). Turn 2: unleash!'
        : cost.reason,
    });
  };

  const showFocusHover = (e) => {
    setHoverInfo({
      rect: e.currentTarget.getBoundingClientRect(),
      title: `⚡ Skill Focus (${focus}/${maxFocus})`,
      badge: focus > 0 ? 'Ready' : 'Empty — Push Costs Strain',
      body: 'Manually invoking a skill chip or channeled ability spends Focus and puts that skill on a short cooldown. Regular 1–3 choices and normal typed actions stay free.',
      footer: 'Recovers +1 every 3 normal turns, +2 on Short Rest, and full 3/3 on Long Rest or Dawn.',
    });
  };

  return (
    <>
      {skillsEditMode && (
        <div className="skills-edit-banner" role="status">
          <span>✎ Edit skills — click to hide or re-enable</span>
          <div className="skills-edit-actions">
            {hiddenSkills.size > 0 && (
              <button type="button" className="composer-picker-btn" onClick={resetAllSkills}>
                Restore all ({hiddenSkills.size})
              </button>
            )}
            {onToggleSkillsEdit && (
              <button type="button" className="composer-picker-btn active" onClick={onToggleSkillsEdit}>
                ✓ Done
              </button>
            )}
          </div>
        </div>
      )}

      <div className={`composer-skills-strip${skillsEditMode ? ' editing' : ''}`} role="group" aria-label="Always-visible skills">
        {!skillsEditMode && (
          <span
            className={`focus-pill${focus === 0 ? ' empty' : ''}`}
            onMouseEnter={showFocusHover}
            onMouseLeave={() => setHoverInfo(null)}
          >
            ⚡ {focus}/{maxFocus}
          </span>
        )}
        {!skillsEditMode && signatureAbilities.map(ab => {
          const cd = Number(cooldowns[ab.id] || 0);
          const locked = Boolean(activeChannel);
          const isStaged = stagedSkill?.isAbility && stagedSkill.key === ab.id;
          return (
            <button
              key={ab.id}
              type="button"
              className={`composer-skill-chip composer-ability-chip${isStaged ? ' staged' : ''}${cd > 0 ? ' on-cooldown' : ''}${locked ? ' channel-locked' : ''}`}
              disabled={disabled || cd > 0 || locked}
              onMouseEnter={(e) => showAbilityHover(e, ab)}
              onMouseLeave={() => setHoverInfo(null)}
              onClick={() => { setHoverInfo(null); onAbilityClick(ab); }}
            >
              <span>{ab.icon} {ab.name}</span>
              <small>{cd > 0 ? `${cd}t` : `${ab.chargeTurns}t`}</small>
            </button>
          );
        })}
        {preparedSpells.length > 0 && !skillsEditMode && (
          <button
            type="button"
            className={`composer-picker-btn ${picker === 'spells' ? 'active' : ''}`}
            disabled={disabled || Boolean(activeChannel)}
            onClick={() => setPicker(p => (p === 'spells' ? null : 'spells'))}
            title="Quick-cast prepared spells directly in chat"
          >
            ✨ Spells ({preparedSpells.length})
          </button>
        )}
        {displayedSkills.map(sk => {
          const isHidden = hiddenSkills.has(sk.key);
          const cd = !skillsEditMode ? Number(cooldowns[sk.key] || 0) : 0;
          const locked = !skillsEditMode && Boolean(activeChannel);
          const isStaged = !skillsEditMode && !stagedSkill?.isAbility && stagedSkill?.key === sk.key;
          const editClass = skillsEditMode ? (isHidden ? ' editable-off' : ' editable-on') : '';
          return (
            <button
              key={sk.key}
              type="button"
              data-skill-key={sk.key}
              className={`composer-skill-chip${isStaged ? ' staged' : ''}${cd > 0 ? ' on-cooldown' : ''}${locked ? ' channel-locked' : ''}${editClass}`}
              aria-pressed={skillsEditMode ? (!isHidden ? 'true' : 'false') : (isStaged ? 'true' : undefined)}
              disabled={disabled || (!skillsEditMode && (cd > 0 || locked))}
              onMouseEnter={(e) => showSkillHover(e, sk, isHidden)}
              onMouseLeave={() => setHoverInfo(null)}
              onFocus={(e) => showSkillHover(e, sk, isHidden)}
              onBlur={() => setHoverInfo(null)}
              onClick={() => { setHoverInfo(null); onSkillClick(sk); }}
            >
              <span>{sk.name}</span>
              <small>{cd > 0 ? `${cd}t` : (sk.mod >= 0 ? `+${sk.mod}` : sk.mod)}</small>
              {skillsEditMode && (
                <em className="skill-edit-mark" aria-hidden="true">{isHidden ? '+' : '✕'}</em>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}
