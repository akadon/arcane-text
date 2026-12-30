import { useGame } from '../../state/GameContext.jsx';
import { useState, useRef, useEffect, useCallback } from 'react';
import { isVoiceInputSupported, createSpeechRecognizer } from '../../../media/prompts/media';
import { selectMoonshineProfile, createVadGate, stepVadGate, estimateVoiceTurnaroundMs } from '../../../media/audio/moonshine-stt.js';
import { SKILLS, getSkillModifier } from '../../../engine/rules/character-systems';
import { getTransformationSkillBonus } from '../../../engine/world/transformations';
import { buildSkillSpendPreEvents, buildStartChannelPreEvents } from '../../../engine/rules/skill-costs.js';

function useComposer({
  onCommand, onEditRegenerate, editAction,
  restoreCommand, lastActionText, disabled,
  stagedChoice = null, stagedSkill = null, clearStaged = null,
}) {
  const { state, dispatch } = useGame();
  const [input, setInput] = useState('');
  const [slashMode, setSlashMode] = useState(false);
  const [slashIdx, setSlashIdx] = useState(0);
  const [picker, setPicker] = useState(null); // 'spells' | 'skills' | null
  const [editingAction, setEditingAction] = useState(false);
  const inputRef = useRef(null);
  const recognitionRef = useRef(null);
  const returnFocusRef = useRef(false);

  const [voiceSupported] = useState(() => isVoiceInputSupported());
  const [isListening, setIsListening] = useState(false);
  const [voiceText, setVoiceText] = useState('');
  const vadGateRef = useRef(createVadGate());
  const moonshineProfile = selectMoonshineProfile({ lowMemory: false });
  const voiceEstimateMs = estimateVoiceTurnaroundMs({ sttMs: moonshineProfile.expectedLatencyMs }).totalMs;

  useEffect(() => {
    if (!disabled && returnFocusRef.current) {
      returnFocusRef.current = false;
      inputRef.current?.focus();
    }
  }, [disabled]);

  useEffect(() => {
    if (!editAction?.text) return;
    Promise.resolve().then(() => {
      setInput(editAction.text);
      setEditingAction(true);
      setSlashMode(false);
      inputRef.current?.focus();
    });
  }, [editAction]);

  useEffect(() => {
    if (!restoreCommand?.text) return;
    Promise.resolve().then(() => {
      setInput(restoreCommand.text);
      setEditingAction(false);
      setSlashMode(false);
      inputRef.current?.focus();
    });
  }, [restoreCommand]);

  useEffect(() => {
    const onFocusComposer = () => {
      inputRef.current?.focus();
    };
    window.addEventListener('arcane-focus-composer', onFocusComposer);
    return () => window.removeEventListener('arcane-focus-composer', onFocusComposer);
  }, []);

  const submit = useCallback((cmd) => {
    const trimmed = String(cmd || '').trim();
    if ((stagedChoice || stagedSkill) && !editingAction) {
      const choice = stagedChoice;
      const skill = stagedSkill;
      clearStaged?.();
      setInput('');
      setSlashMode(false);
      setSlashIdx(0);
      setEditingAction(false);
      returnFocusRef.current = true;
      if (skill?.isAbility && skill.ability) {
        const ab = skill.ability;
        const baseCmd = choice ? `${choice.command} while I ${ab.chargePrompt}` : ab.chargePrompt;
        const finalCmd = trimmed ? `${baseCmd} — ${trimmed}` : baseCmd;
        onCommand(finalCmd, {
          fromChoice: true,
          preEvents: buildStartChannelPreEvents(state, ab, trimmed || (choice?.label || '')),
          actionSpec: {
            skill: ab.skill || 'arcana',
            checkKind: 'free',
            label: `Channel ${ab.name}`,
          },
        });
        return;
      }
      if (choice && skill) {
        const finalCmd = trimmed ? `${choice.command} — ${trimmed}` : choice.command;
        const baseSpec = choice.options?.actionSpec || {};
        onCommand(finalCmd, {
          ...(choice.options || {}),
          fromChoice: true,
          preEvents: [...(choice.options?.preEvents || []), ...buildSkillSpendPreEvents(state, skill.key)],
          actionSpec: {
            ...baseSpec,
            skill: skill.key,
            check: skill.key,
            checkKind: 'skill',
            skillOverride: true,
            label: choice.label || baseSpec.label,
          },
        });
        return;
      }
      if (choice) {
        const finalCmd = trimmed ? `${choice.command} — ${trimmed}` : choice.command;
        onCommand(finalCmd, choice.options || { fromChoice: true });
        return;
      }
      if (skill) {
        if (trimmed) {
          onCommand(trimmed, {
            preEvents: buildSkillSpendPreEvents(state, skill.key),
            actionSpec: { skill: skill.key, check: skill.key, checkKind: 'skill', skillOverride: true, label: skill.name, kind: 'skill_check' },
          });
        } else {
          onCommand(`check ${skill.key}`);
        }
        return;
      }
    }
    if (!trimmed) return;
    setInput('');
    setSlashMode(false);
    setSlashIdx(0);
    setEditingAction(false);
    returnFocusRef.current = true;

    if (editingAction && onEditRegenerate) {
      onEditRegenerate(trimmed);
    } else {
      onCommand(trimmed);
    }
  }, [onCommand, onEditRegenerate, editingAction, stagedChoice, stagedSkill, clearStaged, state]);

  const startEditAction = useCallback(() => {
    if (lastActionText) {
      setInput(lastActionText);
      setEditingAction(true);
      setSlashMode(false);
      inputRef.current?.focus();
    }
  }, [lastActionText]);

  const startListening = useCallback(() => {
    const recognition = createSpeechRecognizer();
    if (!recognition) return;
    recognitionRef.current = recognition;

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map(r => r[0].transcript)
        .join('');
      vadGateRef.current = stepVadGate(vadGateRef.current, { speechProb: transcript ? 0.85 : 0.1, rms: transcript ? 0.04 : 0.002 }).state;
      setVoiceText(transcript);
      if (event.results[0].isFinal) {
        setInput(prev => prev + transcript);
        setVoiceText('');
        setIsListening(false);
        inputRef.current?.focus();
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
      setVoiceText('');
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    setIsListening(true);
    recognition.start();
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setIsListening(false);
    setVoiceText('');
  }, []);

  const handleSlashSelect = useCallback((cmd) => {
    if (cmd === '/name') {
      setInput('/name ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/use item' || cmd === '/talk to' || cmd === '/ask about' || cmd === '/go to') {
      setInput(cmd.replace('/', '') + ' ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }

    if (cmd === '/oracle') {
      setInput('oracle ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }

    if (cmd === '/frame') {
      setInput('frame ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }

    if (cmd === '/craft') {
      setInput('craft ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }

    if (cmd === '/hint') {
      setInput('hint');
      setSlashMode(false);
      submit('hint');
      return;
    }

    if (cmd === '/achievements') {
      dispatch('SET_MODAL', 'achievements');
      setInput('');
      setSlashMode(false);
      return;
    }

    if (cmd === '/map') {
      dispatch('SET_MODAL', 'map');
      setInput('');
      setSlashMode(false);
      return;
    }
    if (cmd === '/journal') {
      window.dispatchEvent(new CustomEvent('arcane-panel', { detail: { tab: 'chronicle' } }));
      setInput('');
      setSlashMode(false);
      return;
    }
    if (cmd === '/save') {
      dispatch('SET_MODAL', 'save');
      setInput('');
      setSlashMode(false);
      return;
    }
    if (cmd === '/help') {
      dispatch('SET_MODAL', 'help');
      setInput('');
      setSlashMode(false);
      return;
    }
    if (cmd === '/duel') {
      setInput('duel ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/goal') {
      setInput('goal ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/goals') {
      submit('goals');
      return;
    }
    if (cmd === '/inspect') {
      window.dispatchEvent(new CustomEvent('arcane-panel', { detail: { tab: 'hero' } }));
      setInput('');
      setSlashMode(false);
      return;
    }

    // New slash commands
    if (cmd === '/downtime') {
      setInput('downtime ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/search for traps') {
      submit('search for traps');
      return;
    }
    if (cmd === '/disarm') {
      setInput('disarm ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/ready') {
      setInput('ready ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/cast') {
      setInput('cast ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/persuade') {
      setInput('persuade ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/bargain') {
      setInput('bargain ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/prepare') {
      setInput('prepare ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/spells') {
      setPicker('spells');
      setInput('');
      setSlashMode(false);
      return;
    }
    if (cmd === '/lore') {
      submit('lore');
      return;
    }

    const argCommands = ['/encounter [env]', '/harvest [monster]', '/mood [type]', '/currency [name]', '/explore [dir]', '/buy [item]', '/sell [item]', '/content [places|items|curses|stories]', '/place [environment]'];
    if (argCommands.includes(cmd)) {
      setInput(cmd.split(' ')[0].replace('/', '') + ' ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }

    submit(cmd.replace('/', ''));
  }, [submit, dispatch]);

  const handleKey = (e) => {
    if (slashMode) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIdx(i => i + 1);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIdx(i => Math.max(0, i - 1));
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashMode(false);
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const palette = document.querySelector('.slash-palette');
        const items = palette ? palette.querySelectorAll('.slash-item') : [];
        if (items.length > 0) {
          const idx = Math.max(0, Math.min(slashIdx, items.length - 1));
          const cmd = items[idx]?.querySelector('.slash-cmd')?.textContent;
          if (cmd) {
            handleSlashSelect(cmd);
            return;
          }
        }
        return submit(input);
      }
    }

    if (e.key === 'Escape' && (stagedChoice || stagedSkill)) {
      e.preventDefault();
      clearStaged?.();
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      return submit(input);
    }
  };

  const handleChange = (e) => {
    const val = e.target.value;
    setInput(val);

    if (val.startsWith('/') && !val.includes(' ')) {
      setSlashMode(true);
      setSlashIdx(0);
    } else if (slashMode) {
      setSlashMode(false);
    }
  };

  const preparedSpells = (state.knownSpells || []).filter(sp => sp?.prepared !== false);
  const skillList = Object.entries(SKILLS).map(([key, sk]) => {
    const mod = getSkillModifier(key, state.character?.stats, state.proficiencyBonus, state.skillProficiencies, state.skillExpertise)
      + getTransformationSkillBonus(state.character, key);
    return { key, name: sk.name, mod };
  });


  return {
  state, dispatch, input, slashMode, slashIdx, picker,
  setPicker, editingAction, inputRef, returnFocusRef, voiceSupported,
  isListening, voiceText, voiceEstimateMs, submit, startEditAction, startListening,
  stopListening, handleSlashSelect, handleKey, handleChange, preparedSpells,
  skillList,
};
}

export { useComposer };
