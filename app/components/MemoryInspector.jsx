import { useState } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { backfillMemoryFromHistory } from '../../ai/agents/memory-scribe.js';

export default function MemoryInspector() {
  const { state, dispatch } = useGame();
  const bank = state.memoryBank || { missionAnchor: '', kv: { hero: {}, npcs: {}, places: {}, quests: {} }, atoms: [], aliases: {} };
  const [anchorDraft, setAnchorDraft] = useState(bank.missionAnchor || '');
  const [editingAnchor, setEditingAnchor] = useState(false);
  const [query, setQuery] = useState('');
  const [backfilling, setBackfilling] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const atoms = (bank.atoms || []).filter(a => a && !a.superseded);
  const q = query.trim().toLowerCase();
  const filtered = q
    ? atoms.filter(a =>
      String(a.text || '').toLowerCase().includes(q)
      || String(a.subject || '').toLowerCase().includes(q)
      || (a.entities || []).some(e => String(e || '').toLowerCase().includes(q)))
    : atoms;

  const handleSaveAnchor = (e) => {
    e.preventDefault();
    dispatch('SET_MISSION_ANCHOR', anchorDraft.trim());
    setEditingAnchor(false);
    dispatch('SET_TOAST', 'Pinned mission updated.');
    setTimeout(() => dispatch('SET_TOAST', null), 2000);
  };

  const handleBackfill = async () => {
    if (backfilling || state.loading) return;
    setBackfilling(true);
    setStatusMsg('Scanning campaign history…');
    try {
      const res = await backfillMemoryFromHistory(state, dispatch, setStatusMsg);
      if (res.ok) {
        if (res.missionAnchor) setAnchorDraft(res.missionAnchor);
        setStatusMsg(`Indexed ${res.count} memories into Vector DB.`);
      } else {
        setStatusMsg('Could not index history right now.');
      }
    } finally {
      setBackfilling(false);
    }
  };

  return (
    <div className="memory-db-panel">
      <div className="sheet-sync-bar">
        <span className="sheet-sync-hint">KV + Vector DB · {atoms.length} memories</span>
        <button
          type="button"
          className="sheet-sync-btn"
          disabled={backfilling || state.loading}
          onClick={handleBackfill}
          title="Scan existing chronicle history with AI to populate Mission Anchor and Vector Memories"
        >
          {backfilling ? 'Indexing…' : '✨ Backfill Save'}
        </button>
      </div>
      {statusMsg && <div className="memory-db-status">{statusMsg}</div>}

      <div className="clock-card">
        <div className="clock-card-head">
          <strong>Pinned Mission (Why I&apos;m Here)</strong>
          <button
            type="button"
            className="btn-tiny"
            onClick={() => { setAnchorDraft(bank.missionAnchor || ''); setEditingAnchor(v => !v); }}
          >
            {editingAnchor ? 'Cancel' : '✎ Edit'}
          </button>
        </div>
        {editingAnchor ? (
          <form className="char-bio-form" onSubmit={handleSaveAnchor}>
            <textarea
              className="setup-input"
              rows={2}
              value={anchorDraft}
              onChange={e => setAnchorDraft(e.target.value)}
              placeholder="e.g. Escorting Ysolde (fox-kin client) to Market Plaza for 45 gp."
              maxLength={260}
            />
            <button type="submit" className="btn-tiny">Save Mission</button>
          </form>
        ) : (
          <p>{bank.missionAnchor || 'No pinned mission yet — click Edit or Backfill Save.'}</p>
        )}
      </div>

      <input
        type="search"
        className="chronicle-search-input"
        value={query}
        onChange={e => setQuery(e.target.value)}
        placeholder="Filter memories by person, place, or deal…"
        aria-label="Filter vector memories"
      />

      <div className="clock-list">
        {filtered.length === 0 ? (
          <small style={{ opacity: 0.75 }}>No stored memories match yet. They accumulate automatically every turn or via Backfill Save.</small>
        ) : [...filtered].reverse().slice(0, 40).map(atom => (
          <div key={atom.id} className="clock-card memory-atom-card">
            <div className="clock-card-head">
              <small>T{atom.turn || 0} · {atom.kind || 'event'}{atom.subject ? ` · ${atom.subject}` : ''}</small>
              <button
                type="button"
                className="btn-tiny"
                onClick={() => dispatch('DELETE_MEMORY_ATOM', atom.id)}
                title="Delete this memory"
                aria-label="Delete memory"
              >
                ✕
              </button>
            </div>
            <p>{atom.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
