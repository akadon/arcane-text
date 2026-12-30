import {
  applyStatePatch, computeStatePatch, createPatchTimelineEntry, snapshotGameState,
  isPatchCompatibleWithState,
} from '../../../engine/rules/patch-undo';

export function timelineReducer(state, action) {
  switch (action.type) {
    // --- Multi-turn Undo (#11) ---

    case 'PUSH_UNDO_STATE': {
      const src = action.payload?.state || state;
      // Capture every campaign key (curses, buffs, clocks, sims, grudges, ...) instead of a
      // hand-picked list, so undo never leaves half of a turn's consequences behind.
      const snapshot = snapshotGameState(src);
      // Keep only the latest 3 full snapshots for synchronous guard/tests; deep turns live in patchTimeline!
      return { ...state, undoStack: [...state.undoStack.slice(-2), snapshot], redoStack: [] };
    }

    case 'POP_UNDO_STATE': {
      if (state.undoStack.length > 0) {
        const stack = [...state.undoStack];
        const snapshot = stack.pop();
        const { forward } = computeStatePatch(snapshot, snapshotGameState(state));
        // Timeline entries recorded after this snapshot describe turns we just rolled back.
        // Leaving them in place made the next patch-based undo re-apply an already-undone
        // turn's inverse (pushing values *forward* to the rolled-back turn).
        const snapTurn = snapshot.turn ?? 0;
        const timeline = state.patchTimeline || [];
        const keptTimeline = timeline.filter(p => (p.turn || 0) <= snapTurn);
        const undoneEntries = timeline.filter(p => (p.turn || 0) > snapTurn);
        return {
          ...state,
          ...snapshot,
          undoStack: stack,
          patchTimeline: keptTimeline,
          redoStack: [...(state.redoStack || []).slice(-19), { forward, timelineEntries: undoneEntries }],
        };
      }
      if ((state.patchTimeline || []).length > 0) {
        const timeline = [...state.patchTimeline];
        const last = timeline.pop();
        if (!isPatchCompatibleWithState(state, last.inverse)) {
          return { ...state, toast: 'Earlier turns require the full IndexedDB save — undo stopped safely.' };
        }
        const restored = applyStatePatch(state, last.inverse);
        return {
          ...restored,
          patchTimeline: timeline,
          redoStack: [...(state.redoStack || []).slice(-19), { forward: last.forward, timelineEntries: [last] }],
        };
      }
      return state;
    }

    case 'REDO_STATE': {
      if ((state.redoStack || []).length === 0) return state;
      const redoStack = [...state.redoStack];
      const next = redoStack.pop();
      if (!isPatchCompatibleWithState(state, next.forward)) {
        return { ...state, toast: 'Redo cannot apply cleanly to this compacted history window.' };
      }
      const restored = applyStatePatch(state, next.forward);
      const reapplied = Array.isArray(next.timelineEntries) ? next.timelineEntries : [];
      return {
        ...restored,
        redoStack,
        patchTimeline: [...(state.patchTimeline || []), ...reapplied].slice(-60),
      };
    }

    case 'COMMIT_TURN_PATCH': {
      const { beforeState, label } = action.payload || {};
      if (!beforeState) return state;
      const { forward, inverse } = computeStatePatch(beforeState, state);
      if (Object.keys(forward).length === 0 && Object.keys(inverse).length === 0) return state;
      const entry = createPatchTimelineEntry({
        turn: state.turn,
        label: label || `Turn ${state.turn}`,
        rngSeed: state.rngSeed,
        forward,
        inverse,
      });
      return {
        ...state,
        patchTimeline: [...(state.patchTimeline || []).slice(-59), entry],
      };
    }

    case 'FORK_TIMELINE': {
      const { turn, label } = action.payload || {};
      const timeline = state.patchTimeline || [];
      let working = state;
      for (let i = timeline.length - 1; i >= 0; i--) {
        if ((timeline[i].turn || 0) <= turn) break;
        if (!isPatchCompatibleWithState(working, timeline[i].inverse)) {
          return { ...state, toast: 'Fork requires the full save for that earlier turn.' };
        }
        working = applyStatePatch(working, timeline[i].inverse);
      }
      const currentId = state.activeBranchId || 'main';
      const branches0 = state.timelineBranches || [];
      const currentEntry = branches0.find(b => b.id === currentId);
      const savedCurrent = {
        id: currentId,
        label: currentEntry?.label || (currentId === 'main' ? 'Main Chronicle' : `Branch (${currentId})`),
        turn: state.turn,
        snapshot: { ...snapshotGameState(state), patchTimeline: state.patchTimeline },
      };
      const branchLabel = label || `What-If @ Turn ${turn}`;
      const branchId = `whatif_t${turn}_${Date.now().toString(36).slice(-4)}`;
      const forkedEntry = {
        id: branchId,
        label: branchLabel,
        turn: working.turn,
        snapshot: null,
      };
      // Never evict the original 'main' branch, the branch we are leaving, or the one we are creating.
      const others = branches0.filter(b => b.id !== savedCurrent.id && b.id !== branchId);
      const mainBranch = others.find(b => b.id === 'main');
      const nonMain = others.filter(b => b.id !== 'main');
      const keptOthers = mainBranch ? [mainBranch, ...nonMain.slice(-3)] : nonMain.slice(-4);
      const branches = [...keptOthers, savedCurrent, forkedEntry];
      return {
        ...working,
        timelineBranches: branches,
        activeBranchId: branchId,
        patchTimeline: timeline.filter(p => (p.turn || 0) <= turn),
        undoStack: [],
        redoStack: [],
        toast: `Forked "${branchLabel}"`,
      };
    }

    case 'SWITCH_TIMELINE': {
      const targetId = action.payload;
      const branches = state.timelineBranches || [];
      const target = branches.find(b => b.id === targetId);
      if (!target || targetId === (state.activeBranchId || 'main')) return state;
      if (!target.snapshot) {
        return { ...state, toast: `"${target.label}" needs the full IndexedDB save before switching.` };
      }
      const currentId = state.activeBranchId || 'main';
      const prevEntry = branches.find(b => b.id === currentId);
      const archiveCurrent = {
        id: currentId,
        label: prevEntry?.label || (currentId === 'main' ? 'Main Chronicle' : currentId),
        turn: state.turn,
        snapshot: { ...snapshotGameState(state), patchTimeline: state.patchTimeline },
      };
      const activeTarget = { ...target, snapshot: null };
      return {
        ...state,
        ...target.snapshot,
        patchTimeline: target.snapshot.patchTimeline || [],
        activeBranchId: target.id,
        undoStack: [],
        redoStack: [],
        timelineBranches: [
          ...branches.filter(b => b.id !== target.id && b.id !== archiveCurrent.id),
          archiveCurrent,
          activeTarget,
        ],
        toast: `Switched timeline: ${target.label}`,
      };
    }

    // --- Campaign Arc & Narrative Tension (#2) ---
    case 'SET_CAMPAIGN_ARC': {
      return { ...state, campaignArc: { ...state.campaignArc, ...action.payload } };
    }

    case 'ADVANCE_TENSION': {
      const t = Math.min(10, state.campaignArc.tension + (action.payload || 1));
      return { ...state, campaignArc: { ...state.campaignArc, tension: t } };
    }

    case 'ADD_MILESTONE': {
      return { ...state, campaignArc: { ...state.campaignArc, milestones: [...state.campaignArc.milestones, { turn: state.turn, description: action.payload }] } };
    }

    // --- Player Agency / Branch Tracking (#5) ---
    case 'RECORD_CHOICE': {
      return { ...state, playerChoices: [...state.playerChoices, { turn: state.turn, choice: action.payload.choice, consequence: action.payload.consequence || '', resolved: false }] };
    }

    case 'RESOLVE_CHOICE': {
      return { ...state, playerChoices: state.playerChoices.map(c => c.turn === action.payload ? { ...c, resolved: true } : c) };
    }

    // --- Rules Consistency (#4) ---
    case 'SET_RULE': {
      return { ...state, establishedRules: { ...state.establishedRules, [action.payload.key]: { rule: action.payload.rule, establishedTurn: state.turn } } };
    }

    // --- NPC Voices (#8) ---
    case 'SET_NPC_VOICE': {
      return { ...state, npcVoices: { ...state.npcVoices, [action.payload.name]: { tone: action.payload.tone || 'neutral', vocabulary: action.payload.vocabulary || '', mannerisms: action.payload.mannerisms || '', topics: action.payload.topics || [] } } };
    }

    case 'AMEND_LAST_TURN_PATCH': {
      const timeline = state.patchTimeline || [];
      if (!timeline.length) return state;
      const last = timeline[timeline.length - 1];
      if ((last.turn || 0) !== (state.turn || 0)) return state;
      const baseBefore = action.payload?.beforeState;
      if (!baseBefore) return state;
      const { forward, inverse } = computeStatePatch(baseBefore, state);
      const updated = { ...last, forward, inverse };
      return { ...state, patchTimeline: [...timeline.slice(0, -1), updated] };
    }

    case 'COMMIT_TURN_STATE': {
      const committed = action.payload?.state;
      if (!committed || typeof committed !== 'object') return state;
      // Preserve live UI/device preferences, newly arrived media, and clues pinned while loading.
      const existingPinned = state.pinnedClues || [];
      const committedPinned = committed.pinnedClues || [];
      const seenPinIds = new Set(committedPinned.map(p => p?.id || p?.text));
      const mergedPinned = [
        ...existingPinned.filter(p => p && !seenPinIds.has(p.id || p.text)),
        ...committedPinned,
      ].slice(0, 40);
      return {
        ...state,
        ...committed,
        theme: state.theme,
        fontSize: state.fontSize,
        activeModal: state.activeModal,
        pinnedClues: mergedPinned,
        characterPortrait: state.characterPortrait,
        portraitHistory: state.portraitHistory,
        sceneIllustrations: state.sceneIllustrations,
        worldMapArt: state.worldMapArt,
        loading: false,
      };
    }

    default:
      return undefined;
  }
}
