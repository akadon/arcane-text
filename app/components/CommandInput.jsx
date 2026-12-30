import { useState, useMemo } from 'react';
import { useComposer } from '../presenters/composer/useComposer.js';
import { getSpell, canCastSpell } from '../../engine/rules/spellbook';
import { SKILLS } from '../../engine/rules/character-systems';
import { classifyThreeLaneIntent } from '../../engine/turn/intent-router.js';
import { SKILL_GUIDES, LANE_GUIDES } from '../presenters/composer/skillGuides.js';
import SlashCommandPalette from './SlashCommandPalette.jsx';
import HoverInfoCard from './HoverInfoCard.jsx';

const LANE_CYCLE = ['auto', 'act', 'chat', 'ooc'];
const LANE_LABELS = { auto: 'Auto', act: 'Act', chat: 'Chat', ooc: 'OOC' };
const HIDDEN_SKILLS_KEY = 'at_hidden_skills';

function readHiddenSkills() {
  try {
    const parsed = JSON.parse(localStorage.getItem(HIDDEN_SKILLS_KEY) || '[]');
    return new Set(Array.isArray(parsed) ? parsed.filter(Boolean) : []);
  } catch {
    return new Set();
  }
}

function saveHiddenSkills(setObj) {
  try {
    localStorage.setItem(HIDDEN_SKILLS_KEY, JSON.stringify([...setObj]));
  } catch { /* ignore private mode */ }
}

export default function CommandInput({
  onCommand, onUndo, canUndo, onEditRegenerate, editAction,
  restoreCommand, lastActionText, disabled, onStop, isLoading,
  stagedChoice = null, setStagedChoice = null,
  stagedSkill = null, setStagedSkill = null, clearStaged = null,
  skillsEditMode = false, onToggleSkillsEdit = null,
}) {
  const [laneOverride, setLaneOverride] = useState('auto');
  const [hiddenSkills, setHiddenSkills] = useState(() => readHiddenSkills());
  const [hoverInfo, setHoverInfo] = useState(null);
  const {
    state, input, slashMode, slashIdx, picker,
    setPicker, editingAction, inputRef, returnFocusRef, voiceSupported,
    isListening, voiceText, submit, startListening,
    stopListening, handleSlashSelect, handleKey, handleChange, preparedSpells,
    skillList,
  } = useComposer({
    onCommand, onUndo, canUndo, onEditRegenerate, editAction,
    restoreCommand, lastActionText, disabled, stagedChoice, stagedSkill, clearStaged,
  });

  const hasStaged = Boolean(stagedChoice || stagedSkill);
  const displayedSkills = useMemo(
    () => (skillsEditMode ? skillList : skillList.filter(sk => !hiddenSkills.has(sk.key))),
    [skillsEditMode, skillList, hiddenSkills],
  );

  const detectedLane = useMemo(() => {
    if (!input.trim()) return laneOverride === 'auto' ? 'auto' : laneOverride;
    const res = classifyThreeLaneIntent(input, state, { laneOverride });
    return res.lane === 'OOC' ? 'ooc' : res.lane === 'IC_DIALOGUE' ? 'chat' : 'act';
  }, [input, laneOverride, state]);

  const submitWithLane = (text) => {
    if (hasStaged) {
      submit(text);
      return;
    }
    const trimmed = String(text || '').trim();
    if (!trimmed) return;
    if (laneOverride === 'ooc' && !/^(?:\/|\(\s*ooc\s*:|\(\()/i.test(trimmed)) {
      submit(`(OOC: ${trimmed})`);
      return;
    }
    submit(trimmed);
  };

  const toggleSkillVisibility = (key) => {
    setHiddenSkills(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
        if (stagedSkill?.key === key) setStagedSkill?.(null);
      }
      saveHiddenSkills(next);
      return next;
    });
  };

  const resetAllSkills = () => {
    const empty = new Set();
    saveHiddenSkills(empty);
    setHiddenSkills(empty);
  };

  const handleSkillClick = (sk) => {
    if (disabled) return;
    if (skillsEditMode) {
      toggleSkillVisibility(sk.key);
      return;
    }
    if (stagedSkill?.key === sk.key) {
      if (stagedChoice) {
        setStagedSkill?.(null);
      } else {
        submit(input);
      }
      return;
    }
    if (setStagedSkill) {
      setStagedSkill({ key: sk.key, name: sk.name, mod: sk.mod });
      inputRef.current?.focus();
    } else {
      submit(`check ${sk.key}`);
    }
  };

  const placeholderText = disabled
    ? '...'
    : isListening
      ? 'Listening...'
      : editingAction
        ? 'Edit your action...'
        : slashMode
          ? 'Search commands...'
          : stagedChoice && stagedSkill
            ? `Press Enter to send with ${stagedSkill.name}, or add your own thought…`
            : stagedChoice
              ? 'Press Enter to send as-is, add a skill, or type your own thought…'
              : stagedSkill
                ? `Press Enter to roll ${stagedSkill.name}, pick 1–3, or describe what you do…`
                : 'What do you do?';

  const showSkillHover = (e, sk, isHidden) => {
    const guide = SKILL_GUIDES[sk.key] || {};
    const meta = SKILLS[sk.key] || {};
    const isExp = (state.skillExpertise || []).includes(sk.key);
    const isProf = (state.skillProficiencies || []).includes(sk.key);
    const tier = isExp ? 'Expertise (2× Prof)' : isProf ? 'Proficient' : 'Untrained';
    const modStr = sk.mod >= 0 ? `+${sk.mod}` : String(sk.mod);
    setHoverInfo({
      rect: e.currentTarget.getBoundingClientRect(),
      title: sk.name,
      badge: `${guide.ability || String(meta.ability || '').toUpperCase()} · ${modStr}`,
      subtitle: `${tier}${meta.armorPenalty ? ' · Armor penalty may apply' : ''}`,
      body: guide.summary || `Roll a ${sk.name} check.`,
      example: guide.example || '',
      footer: skillsEditMode
        ? (isHidden ? 'Click to re-enable this skill on your bar.' : 'Click to hide this skill from your bar.')
        : 'Click to stage · combine with 1–3, type your own action, or press Enter to roll.',
    });
  };

  const showLaneHover = (e) => {
    const currentGuide = LANE_GUIDES[laneOverride] || LANE_GUIDES.auto;
    setHoverInfo({
      rect: e.currentTarget.getBoundingClientRect(),
      title: currentGuide.title,
      badge: laneOverride === 'auto' ? `Detected: ${LANE_LABELS[detectedLane]}` : 'Locked',
      body: currentGuide.summary,
      items: [
        { label: 'Auto', text: 'Detects Act, Chat, or OOC automatically.', active: laneOverride === 'auto' },
        { label: 'Act', text: 'World action — explores, rolls dice, advances time.', active: laneOverride === 'act' },
        { label: 'Chat', text: 'In-character dialogue with nearby NPCs.', active: laneOverride === 'chat' },
        { label: 'OOC', text: 'Out of Character — ask the GM/system as the player (clock paused).', active: laneOverride === 'ooc' },
      ],
      footer: 'Click pill to cycle Auto → Act → Chat → OOC.',
    });
  };

  return (
    <div className="command-area">
      <HoverInfoCard info={hoverInfo} />
      <div className="composer-pickers">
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
          {preparedSpells.length > 0 && !skillsEditMode && (
            <button
              type="button"
              className={`composer-picker-btn ${picker === 'spells' ? 'active' : ''}`}
              disabled={disabled}
              onClick={() => setPicker(p => (p === 'spells' ? null : 'spells'))}
              title="Quick-cast prepared spells directly in chat"
            >
              ✨ Spells ({preparedSpells.length})
            </button>
          )}
          {displayedSkills.map(sk => {
            const isHidden = hiddenSkills.has(sk.key);
            const isStaged = !skillsEditMode && stagedSkill?.key === sk.key;
            const editClass = skillsEditMode ? (isHidden ? ' editable-off' : ' editable-on') : '';
            return (
              <button
                key={sk.key}
                type="button"
                data-skill-key={sk.key}
                className={`composer-skill-chip${isStaged ? ' staged' : ''}${editClass}`}
                aria-pressed={skillsEditMode ? (!isHidden ? 'true' : 'false') : (isStaged ? 'true' : undefined)}
                disabled={disabled}
                onMouseEnter={(e) => showSkillHover(e, sk, isHidden)}
                onMouseLeave={() => setHoverInfo(null)}
                onFocus={(e) => showSkillHover(e, sk, isHidden)}
                onBlur={() => setHoverInfo(null)}
                onClick={() => { setHoverInfo(null); handleSkillClick(sk); }}
              >
                <span>{sk.name}</span>
                <small>{sk.mod >= 0 ? `+${sk.mod}` : sk.mod}</small>
                {skillsEditMode && (
                  <em className="skill-edit-mark" aria-hidden="true">{isHidden ? '+' : '✕'}</em>
                )}
              </button>
            );
          })}
        </div>

        {picker === 'spells' && !skillsEditMode && (
          <div className="composer-picker-popover" role="dialog" aria-label="Quick spell picker">
            <div className="picker-head-note">Cast a prepared spell (spends slot &amp; advances scene)</div>
            <div className="composer-picker-grid">
              {preparedSpells.map(sp => {
                const info = getSpell(sp.name) || {};
                const castCheck = canCastSpell(state, sp.name);
                const slotObj = sp.level > 0 ? state.spellSlots?.[`level${sp.level}`] : null;
                const availText = sp.level === 0
                  ? `Cantrip${info.range ? ` · ${info.range}` : ''}`
                  : (slotObj ? `Lv${sp.level} (${Math.max(0, slotObj.max - slotObj.used)}/${slotObj.max})` : `Lv${sp.level}`);
                return (
                  <button
                    key={sp.name}
                    type="button"
                    className="composer-picker-chip"
                    disabled={!castCheck.ok}
                    title={castCheck.ok ? `${sp.name} (${info.range || 'self/target'}): ${info.description || ''}` : castCheck.reason}
                    onClick={() => {
                      setPicker(null);
                      submit(`cast ${sp.name}`);
                    }}
                  >
                    <span>{sp.name}</span>
                    <small>{castCheck.ok ? availText : 'No slot'}</small>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {hasStaged && (
        <div className="staged-action-bar" role="status" aria-live="polite">
          <div className="staged-action-info">
            {stagedChoice && (
              <span className="staged-pill staged-pill-choice">
                <kbd className="staged-action-key">{stagedChoice.index + 1}</kbd>
                <strong className="staged-action-label">{stagedChoice.label}</strong>
                {!stagedSkill && (stagedChoice.odds || stagedChoice.dc) && (
                  <span className="staged-action-meta">
                    {stagedChoice.odds}{stagedChoice.dc ? ` · DC ${stagedChoice.dc}` : ''}
                  </span>
                )}
                <button
                  type="button"
                  className="staged-pill-x"
                  onClick={() => setStagedChoice?.(null)}
                  aria-label="Remove staged choice"
                >
                  ×
                </button>
              </span>
            )}
            {stagedChoice && stagedSkill && <span className="staged-plus" aria-hidden="true">+</span>}
            {stagedSkill && (
              <span className="staged-pill staged-pill-skill">
                <span className="staged-action-key">🎲</span>
                <strong className="staged-action-label">
                  {stagedSkill.name} ({stagedSkill.mod >= 0 ? `+${stagedSkill.mod}` : stagedSkill.mod})
                </strong>
                <button
                  type="button"
                  className="staged-pill-x"
                  onClick={() => setStagedSkill?.(null)}
                  aria-label="Remove staged skill"
                >
                  ×
                </button>
              </span>
            )}
          </div>
          <div className="staged-action-controls">
            <button
              type="button"
              className="staged-send-btn"
              disabled={disabled}
              onClick={() => submitWithLane(input)}
            >
              {input.trim() ? 'Send with note ↵' : stagedChoice ? 'Send ↵' : 'Roll ↵'}
            </button>
            <button
              type="button"
              className="staged-cancel-btn"
              onClick={() => clearStaged?.()}
              title="Clear staged selection (Esc)"
              aria-label="Clear staged selection"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {slashMode && (
        <SlashCommandPalette
          filter={input}
          onSelect={handleSlashSelect}
          selectedIdx={slashIdx}
        />
      )}

      <div className="input-row">
        <button
          type="button"
          className={`composer-lane-pill lane-${detectedLane}`}
          disabled={disabled}
          onMouseEnter={showLaneHover}
          onMouseLeave={() => setHoverInfo(null)}
          onFocus={showLaneHover}
          onBlur={() => setHoverInfo(null)}
          onClick={() => {
            setHoverInfo(null);
            setLaneOverride(cur => LANE_CYCLE[(LANE_CYCLE.indexOf(cur) + 1) % LANE_CYCLE.length]);
          }}
        >
          {laneOverride === 'auto' ? (input.trim() ? `Auto·${LANE_LABELS[detectedLane]}` : 'Auto') : LANE_LABELS[laneOverride]}
        </button>
        {canUndo && (
          <button
            className="undo-mini-btn"
            onClick={onUndo}
            disabled={disabled}
            title="Undo last turn (Ctrl+Z)"
          >
            ↩
          </button>
        )}
        {voiceSupported && (
          <button
            className={`voice-input-btn ${isListening ? 'listening' : ''}`}
            onClick={isListening ? stopListening : startListening}
            disabled={disabled}
            title={isListening ? 'Stop listening' : 'Speak your command'}
            aria-label={isListening ? 'Stop listening' : 'Speak your command'}
          >
            {isListening ? '⏹' : '🎤'}
          </button>
        )}
        <input
          ref={inputRef}
          className="command-input"
          type="text"
          value={input}
          onChange={handleChange}
          onKeyDown={handleKey}
          onBlur={() => { if (!disabled) returnFocusRef.current = false; }}
          disabled={disabled}
          placeholder={placeholderText}
          aria-label="Command input"
        />
        {isLoading ? (
          <button
            className="btn-stop"
            onClick={onStop}
            title="Stop generating"
            aria-label="Stop generating"
          >
            ■
          </button>
        ) : (
          <button
            className="btn-submit"
            onClick={() => submitWithLane(input)}
            disabled={disabled || (!input.trim() && !hasStaged)}
            title={/^\/info(?:\s|$)/i.test(input.trim()) ? 'Time paused · Read-only' : 'Submit command'}
            aria-label={/^\/info(?:\s|$)/i.test(input.trim()) ? 'Ask info (time paused)' : 'Submit command'}
          >
            ↵
          </button>
        )}
      </div>
      {isListening && voiceText && (
        <div className="voice-interim">{voiceText}</div>
      )}
    </div>
  );
}
