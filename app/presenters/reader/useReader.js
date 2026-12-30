import { useGame } from '../../state/GameContext.jsx';
import {
  useRef, useState, useMemo, useLayoutEffect,
  useEffect, useCallback,
} from 'react';
import { useMediaSrc } from '../../hooks/useMediaSrc';
import { isDayBreak, LOADING_MESSAGES } from './sections.js';
import { stopAllTts, speakWithLocalOrBrowserTts } from '../../../media/audio/tts-local';

function useReader({ onViewingHistoricalChange, jumpToLatestSignal }) {
  const { state, dispatch } = useGame();
  const displayRef = useRef(null);
  const bottomRef = useRef(null);
  const dayRefs = useRef({});
  const bindDay = el => { dayRefs.current[activeDayIdx] = el; };
  const [msgIdx, setMsgIdx] = useState(0);
  const [viewDay, setViewDay] = useState(-1);
  const [speakingKey, setSpeakingKey] = useState(null);
  const speakingKeyRef = useRef(null);
  const [scrolledUp, setScrolledUp] = useState(false);
  const [showAllEntries, setShowAllEntries] = useState(false);
  // §3 Reading: Default to finished, paged turns while retaining continuous scroll as a saved preference.
  const [readerMode, setReaderMode] = useState(() => {
    try {
      const saved = localStorage.getItem('at_reader_mode');
      return saved === 'scroll' ? 'scroll' : 'paged';
    } catch {
      return 'paged';
    }
  });
  const [pageIdx, setPageIdx] = useState(-1);
  const [seenNarrationCount, setSeenNarrationCount] = useState(0);

  const days = useMemo(() => {
    const groups = [];
    let current = [];
    let num = 1;

    for (const entry of state.history) {
      if (isDayBreak(entry) && current.length > 0) {
        groups.push({ day: num, entries: current });
        current = [];
        num = Number(entry.day) > num ? Number(entry.day) : num + 1;
      }
      current.push(entry);
    }
    if (current.length > 0 || groups.length === 0) {
      groups.push({ day: num, entries: current });
    }
    return groups;
  }, [state.history]);

  const lastDay = days.length - 1;
  const activeDayIdx = viewDay >= 0 && viewDay < days.length ? viewDay : lastDay;
  const activeDay = days[activeDayIdx];
  const isFollowing = viewDay < 0 || viewDay === lastDay;
  const activeEntries = isFollowing ? state.history : activeDay.entries;
  const lastActionIndex = activeEntries.reduce((acc, entry, index) => (entry.type === 'action' ? index : acc), -1);

  const isGmMode = state.roleMode === 'gm';
  const heroName = state.character?.name || 'Mira';
  const turnBuckets = useMemo(() => {
    const splitType = isGmMode ? 'narration' : 'action';
    const buckets = [];
    let bucket = [];
    for (let idx = 0; idx < activeEntries.length; idx++) {
      const item = activeEntries[idx];
      if (item.type === splitType && bucket.length > 0) {
        buckets.push(bucket);
        bucket = [];
      }
      bucket.push({ entry: item, origIndex: idx });
    }
    if (bucket.length > 0) buckets.push(bucket);
    return buckets;
  }, [activeEntries, isGmMode]);

  const activePage = pageIdx >= 0 && pageIdx < turnBuckets.length ? pageIdx : Math.max(0, turnBuckets.length - 1);
  const viewingHistoricalPage = !isFollowing || (readerMode === 'paged' && pageIdx >= 0 && activePage < turnBuckets.length - 1);
  const totalNarrations = useMemo(() => (state.history || []).filter(e => e?.type === 'narration').length, [state.history]);
  const pinnedSet = useMemo(() => new Set((state.pinnedClues || []).map(c => c.text)), [state.pinnedClues]);
  const unseenNewReply = viewingHistoricalPage && totalNarrations > seenNarrationCount;
  const activeBranchId = state.activeBranchId || 'main';
  const currentBucketTurn = useMemo(() => {
    const bucket = turnBuckets[activePage] || [];
    const narr = bucket.find(it => it.entry?.type === 'narration')?.entry;
    return narr?.turn;
  }, [turnBuckets, activePage]);
  const latestScene = useMemo(() => {
    const all = state.sceneIllustrations || [];
    if (!all.length) return null;
    if (viewingHistoricalPage && currentBucketTurn !== undefined) {
      return [...all].reverse().find(img => img?.turn === currentBucketTurn && (!img.branchId || img.branchId === activeBranchId)) || null;
    }
    return [...all].reverse().find(img => !img.branchId || img.branchId === activeBranchId) || all[all.length - 1] || null;
  }, [state.sceneIllustrations, viewingHistoricalPage, currentBucketTurn, activeBranchId]);
  const latestSceneSrc = useMediaSrc(latestScene);

  useLayoutEffect(() => {
    onViewingHistoricalChange?.(viewingHistoricalPage);
  }, [viewingHistoricalPage, onViewingHistoricalChange]);

  useEffect(() => {
    if (jumpToLatestSignal <= 0) return;
    Promise.resolve().then(() => {
      setViewDay(-1);
      setPageIdx(-1);
      setSeenNarrationCount(totalNarrations);
    });
  }, [jumpToLatestSignal, totalNarrations]);

  const toggleReaderMode = () => {
    setReaderMode(prev => {
      const next = prev === 'paged' ? 'scroll' : 'paged';
      try { localStorage.setItem('at_reader_mode', next); } catch { /* ignore */ }
      return next;
    });
    setPageIdx(-1);
    setSeenNarrationCount(totalNarrations);
  };

  const handleScroll = () => {
    const el = displayRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    setScrolledUp(distance > 180);
  };

  const jumpToBottom = () => {
    setScrolledUp(false);
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (readerMode === 'paged') return;
    if (isFollowing && !scrolledUp) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [state.history, isFollowing, scrolledUp, readerMode]);

  useEffect(() => {
    if (readerMode === 'paged' && !state.loading) {
      // Only move the reader. scrollIntoView also moves the mobile layout.
      if (displayRef.current) {
        const last = state.history.at(-1);
        const fate = last?.type === 'system' && last.text?.startsWith('d20 ·');
        displayRef.current.scrollTop = fate && !viewingHistoricalPage ? displayRef.current.scrollHeight : 0;
      }
    }
  }, [readerMode, activePage, activeDayIdx, state.loading, totalNarrations, state.history, viewingHistoricalPage]);

  useEffect(() => {
    if (!isFollowing && dayRefs.current[activeDayIdx]) {
      dayRefs.current[activeDayIdx].scrollIntoView({ behavior: 'smooth' });
    }
  }, [viewDay, activeDayIdx, isFollowing]);

  useEffect(() => {
    if (!state.loading) return;
    const msgs = LOADING_MESSAGES[state.sceneType] || LOADING_MESSAGES.default;
    const timer = setInterval(() => setMsgIdx(i => (i + 1) % msgs.length), 1800);
    return () => clearInterval(timer);
  }, [state.loading, state.sceneType]);

  const loadingMsg = state.loading
    ? (isGmMode ? `${heroName} is deciding what to do…` : (LOADING_MESSAGES[state.sceneType] || LOADING_MESSAGES.default)[msgIdx])
    : '';

  const goToDay = (idx) => {
    if (idx >= 0 && idx < days.length) setViewDay(idx);
  };

  const followCurrent = () => setViewDay(-1);

  useEffect(() => () => stopAllTts(), []);

  useEffect(() => {
    if (speakingKeyRef.current) {
      speakingKeyRef.current = null;
      stopAllTts();
      setSpeakingKey(null);
    }
  }, [activePage, activeDayIdx, state.campaignId]);

  const handleSpeak = (entryKey, text, speechPlan = null) => {
    const wasSame = speakingKeyRef.current === entryKey;
    speakingKeyRef.current = null;
    stopAllTts();
    if (wasSame) {
      setSpeakingKey(null);
      return;
    }
    speakingKeyRef.current = entryKey;
    setSpeakingKey(entryKey);
    speakWithLocalOrBrowserTts(text, {
      speechPlan,
      onEnd: () => {
        if (speakingKeyRef.current === entryKey) {
          speakingKeyRef.current = null;
        }
        setSpeakingKey(cur => (cur === entryKey ? null : cur));
      },
    });
  };

  useEffect(() => {
    const onPageNav = (e) => {
      if (readerMode !== 'paged' || turnBuckets.length <= 1) return;
      const delta = Number(e.detail?.delta) || 0;
      if (!delta) return;
      setPageIdx(prev => {
        const cur = prev >= 0 && prev < turnBuckets.length ? prev : turnBuckets.length - 1;
        const next = Math.max(0, Math.min(turnBuckets.length - 1, cur + delta));
        return next >= turnBuckets.length - 1 ? -1 : next;
      });
    };
    window.addEventListener('arcane-page-nav', onPageNav);
    return () => window.removeEventListener('arcane-page-nav', onPageNav);
  }, [readerMode, turnBuckets.length]);

  const handleTogglePin = useCallback((entry) => {
    const text = String(entry?.text || '').trim().slice(0, 220);
    if (!text) return;
    const existing = (state.pinnedClues || []).find(c => c.text === text);
    if (existing) {
      dispatch('UNPIN_CLUE', existing.id);
      dispatch('SET_TOAST', 'Unpinned clue');
    } else {
      const turn = entry?.turn ?? state.turn ?? 0;
      dispatch('PIN_CLUE', {
        ...(entry?.id ? { id: `pin_${entry.id}` } : {}),
        text,
        location: entry?.sceneMeta?.location || state.currentLocation || 'Aurelia Crossing',
        day: entry?.sceneMeta?.day || state.day || 1,
        turn,
      });
      dispatch('SET_TOAST', 'Pinned clue to Chronicle');
    }
    setTimeout(() => dispatch('SET_TOAST', null), 1800);
  }, [dispatch, state.currentLocation, state.day, state.pinnedClues, state.turn]);

  const handleFork = useCallback((turn) => {
    dispatch('FORK_TIMELINE', { turn, label: `What-If @ T${turn}` });
    setTimeout(() => dispatch('SET_TOAST', null), 2400);
  }, [dispatch]);


  return {
  state, dispatch, latestScene, latestSceneSrc,
  displayRef, bottomRef, bindDay, setViewDay, speakingKey,
  scrolledUp, showAllEntries, setShowAllEntries, readerMode, setPageIdx,
  setSeenNarrationCount, days, lastDay, activeDayIdx, activeDay,
  isFollowing, activeEntries, lastActionIndex, isGmMode, heroName,
  turnBuckets, activePage, viewingHistoricalPage, totalNarrations, unseenNewReply, pinnedSet,
  toggleReaderMode, handleScroll, jumpToBottom, loadingMsg, goToDay,
  followCurrent, handleSpeak, handleFork, handleTogglePin,
};
}

export { useReader };
