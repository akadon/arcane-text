import { useMemo, useRef, useState } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { GUILD_RANKS } from '../../engine/world/companions';
import { creditsToGold, quoteRiftExchange } from '../../engine/world/salvage-forge';
import { runContractBoardCurator } from '../../ai/agents/index';
import { readCharacterCardPng, cardToSimAdventurer } from '../../media/saves/card-interop.js';

export default function HubBoardModal({ onClose, onSelectContract }) {
  const { state, dispatch } = useGame();
  const [aiContracts, setAiContracts] = useState([]);
  const [refreshingBoard, setRefreshingBoard] = useState(false);
  const [importedSims, setImportedSims] = useState(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('at_card_sims') || '[]');
      return Array.isArray(stored) ? stored : [];
    } catch { return []; }
  });
  const cardInputRef = useRef(null);
  const loc = state.currentLocation || 'Aurelia Crossing';
  const env = state.locationEnvironment || state.worldGraph?.nodes?.[loc]?.environment || 'town';
  const isScifi = env === 'scifi' || /helios/i.test(loc);
  const isPort = /vespera|port|harbor/i.test(loc);

  const contracts = useMemo(() => {
    if (isScifi) {
      return [
        { id: 'c_rift_probe', title: 'Stabilize Crystal Rift Conduit', rank: 'Silver', reward: '65 gp + Nanite Shards', cmd: 'accept the Directorate contract to stabilize the Crystal Rift Conduit' },
        { id: 'c_courier', title: 'Recover Lost Helios Data-Cylinder', rank: 'Copper', reward: '40 gp + 20 cr', cmd: 'take the bounty to track the stolen Helios-9 courier cylinder' },
        { id: 'c_synth_rogue', title: 'Parley with Rogue Synth-Warden', rank: 'Iron', reward: '+2 Directorate Standing', cmd: 'investigate the rogue synth warden operating near Sector 4' },
      ];
    }
    if (isPort) {
      return [
        { id: 'c_smuggler', title: 'Lift Syndicate Pier Blockade', rank: 'Iron', reward: '55 gp + Unmarked Relic', cmd: 'infiltrate the Tide Gate night auction for the Harbor Guild' },
        { id: 'c_siren', title: 'Investigate Drowned Bellmire Singing', rank: 'Silver', reward: '70 gp + Arcane Shards', cmd: 'take the harbor bounty investigating lights over Drowned Bellmire' },
      ];
    }
    return [
      { id: 'c_timberline', title: 'Track Fox-Hex Outbreak in Timberline', rank: 'Copper', reward: '45 gp + +5 Guild Rep', cmd: 'accept the Guild Board contract to investigate Whispering Timberline' },
      { id: 'c_crypts', title: 'Reclaim Seal from Hollowbone Crypts', rank: 'Iron', reward: '75 gp + Rare Relic', cmd: 'take the Guild bounty into Hollowbone Crypts' },
      { id: 'c_rift_link', title: 'Escort Caravan to Helios-9 Rift Gate', rank: 'Silver', reward: '90 gp + Helios Transit Pass', cmd: 'sign onto the courier escort heading toward Helios-9 Arcology' },
    ];
  }, [isScifi, isPort]);

  const title = isScifi ? 'Helios-9 Directorate Terminal' : isPort ? 'Vespera Night Ledger' : 'Aurelia Bronze Guild Board';
  const currentRank = GUILD_RANKS.find(r => r.rank === (state.guildRank || 'Copper')) || GUILD_RANKS[0];
  const takenContracts = useMemo(() => {
    const names = [
      ...(state.quests?.active || []).map(q => q.title),
      ...(state.quests?.completed || []).map(q => q.title),
    ];
    return new Set(names.filter(Boolean).map(t => String(t).toLowerCase()));
  }, [state.quests]);

  const simRoster = useMemo(() => {
    const base = state.simAdventurers || [];
    const companionNames = new Set((state.companions || []).map(c => String(c.name || '').toLowerCase()));
    const seen = new Set(base.map(s => String(s.name || '').toLowerCase()));
    const combined = [...base, ...importedSims.filter(s => s?.name && !seen.has(s.name.toLowerCase()))];
    return combined.filter(s => !s.recruited && !companionNames.has(String(s.name || '').toLowerCase()));
  }, [state.simAdventurers, state.companions, importedSims]);

  const handleImportCompanionCard = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const parsed = readCharacterCardPng(bytes);
      const sim = parsed ? cardToSimAdventurer(parsed, loc) : null;
      if (!sim?.name) throw new Error();
      const next = [...importedSims.filter(x => x?.name !== sim.name), { ...sim, fromCard: true }].slice(-12);
      try { localStorage.setItem('at_card_sims', JSON.stringify(next)); } catch { /* ignore */ }
      setImportedSims(next);
      dispatch('SET_TOAST', `Imported companion card: ${sim.name}`);
      setTimeout(() => dispatch('SET_TOAST', null), 2400);
    } catch {
      dispatch('SET_TOAST', 'Could not read CCv3/CCv2 PNG card.');
      setTimeout(() => dispatch('SET_TOAST', null), 2400);
    }
  };
  const quote = quoteRiftExchange(state);
  const pocketCredits = state.credits || 0;
  const creditsFor10Gp = quote.creditsFor10Gp;
  const reverseCrCost = (pocketCredits > 0 && pocketCredits < creditsFor10Gp && creditsToGold(pocketCredits, quote.sellRate) >= 1)
    ? pocketCredits
    : creditsFor10Gp;
  const reverseGoldOut = creditsToGold(reverseCrCost, quote.sellRate);
  const canReverse = pocketCredits >= reverseCrCost && reverseGoldOut >= 1;

  const recruitSim = (sim) => {
    if ((state.companions || []).length >= 2) {
      dispatch('SET_TOAST', 'Max 2 active companions (dismiss one first)');
      setTimeout(() => dispatch('SET_TOAST', null), 2400);
      return;
    }
    if ((state.companions || []).some(c => c.name?.toLowerCase() === sim.name?.toLowerCase())) {
      return;
    }
    dispatch('ADD_COMPANION', {
      name: sim.name,
      bond: 1,
      preset: sim.preset,
      species: sim.species || '',
      coat: sim.coat || '',
      class: sim.class,
      description: sim.description || `${sim.rank}-rank ${sim.species ? `${sim.species} ` : ''}${sim.class}`,
    });
    dispatch('SET_SIM_ADVENTURERS', (state.simAdventurers || []).map(x => (x.id === sim.id ? { ...x, recruited: true } : x)));
    if (sim.fromCard) {
      try {
        const stored = JSON.parse(localStorage.getItem('at_card_sims') || '[]');
        if (Array.isArray(stored)) {
          localStorage.setItem('at_card_sims', JSON.stringify(stored.map(x => (x.id === sim.id || x.name === sim.name ? { ...x, recruited: true } : x))));
        }
      } catch { /* ignore storage restrictions */ }
    }
    dispatch('UNLOCK_SYSTEM', 'tactics');
    dispatch('ADD_SYSTEM', { text: `${sim.name} (${sim.rank} ${sim.class}) joins your party! Open Camp (R) to configure Gambit Tactics.` });
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content hub-board-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{title}</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="hub-board-body">
          <div className="hub-rank-banner">
            <strong>Plate Rank: {currentRank.rank}</strong>
            <span>{state.guildPoints || 0} pts · {currentRank.perk}</span>
          </div>

          {isScifi && (
            <div className="hub-exchange-box">
              <span>Live Rift Exchange: 1 gp = {quote.midRate.toFixed(2)} cr (buy {quote.buyRate.toFixed(2)} / sell {quote.sellRate.toFixed(2)}, 5% spread) · Pocket: {state.resources?.gold || 0} gp / {pocketCredits} cr</span>
              <div className="hub-exchange-actions">
                <button
                  type="button"
                  className="btn-tiny"
                  disabled={(state.resources?.gold || 0) < 10}
                  onClick={() => {
                    dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: -10 });
                    dispatch('ADJUST_CREDITS', creditsFor10Gp);
                  }}
                >
                  Convert 10 gp → {creditsFor10Gp} cr
                </button>
                <button
                  type="button"
                  className="btn-tiny"
                  disabled={!canReverse}
                  onClick={() => {
                    dispatch('ADJUST_CREDITS', -reverseCrCost);
                    dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: reverseGoldOut });
                  }}
                >
                  Convert {reverseCrCost} cr → {reverseGoldOut} gp
                </button>
              </div>
            </div>
          )}

          <div className="hub-section-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Posted Contracts &amp; Leads</span>
            {!state.guidedMode && (
              <button
                type="button"
                className="btn-tiny"
                disabled={refreshingBoard}
                onClick={async () => {
                  setRefreshingBoard(true);
                  const res = await runContractBoardCurator(state);
                  if (Array.isArray(res?.data?.contracts) && res.data.contracts.length) {
                    setAiContracts(res.data.contracts);
                  }
                  setRefreshingBoard(false);
                }}
              >
                {refreshingBoard ? 'Scanning board…' : 'Refresh Local Notices'}
              </button>
            )}
          </div>
          <div className="hub-contracts">
            {(aiContracts.length ? aiContracts : contracts).map(c => {
              const alreadyTaken = takenContracts.has(c.title.toLowerCase());
              return (
                <div key={c.id} className="hub-contract-card">
                  <div className="hub-contract-head">
                    <strong>{c.title}</strong>
                    <span>{c.rank} · {c.reward}</span>
                  </div>
                  <button
                    type="button"
                    className="btn-tiny"
                    disabled={alreadyTaken}
                    onClick={() => {
                      if (alreadyTaken) return;
                      dispatch('ADD_QUEST', {
                        title: c.title,
                        status: 'active',
                        location: loc,
                        description: `${c.rank} contract · Reward: ${c.reward}`,
                        objectives: [{ text: c.title, done: false }],
                      });
                      dispatch('ADD_GUILD_POINTS', 5);
                      dispatch('UNLOCK_SYSTEM', 'guild');
                      dispatch('SET_TOAST', `Contract accepted: ${c.title}`);
                      setTimeout(() => dispatch('SET_TOAST', null), 2400);
                    }}
                  >
                    {alreadyTaken ? 'Active / Claimed' : 'Take Contract'}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="hub-section-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Wanderers on the Board (Zero-LLM SimAdventurers)</span>
            <button type="button" className="btn-tiny" onClick={() => cardInputRef.current?.click()}>Import Companion (.png)</button>
            <input ref={cardInputRef} type="file" accept="image/png" hidden onChange={handleImportCompanionCard} />
          </div>
          {simRoster.length > 0 && (
            <div className="hub-sims">
              {simRoster.slice(0, 6).map(sim => (
                <div key={sim.id} className="hub-sim-row">
                  <div>
                    <strong>{sim.name}</strong> <small>Lv {sim.level} {sim.species ? `${sim.species} ` : ''}{sim.class} · {sim.rank}</small>
                    <div className="hub-sim-deed">{sim.coat ? `${sim.coat} · ` : ''}{sim.lastDeed}</div>
                  </div>
                  <button type="button" className="btn-tiny" onClick={() => recruitSim(sim)}>Recruit</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
