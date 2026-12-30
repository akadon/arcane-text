import { emptyWorldGraph } from '../../engine/world/world-graph';
import { restoreIdentity } from '../../engine/world/hero-continuity.js';
import {
  putSaveRecord, requestPersistentStorage, openArcaneDb, listSaveHeaders, listSaveRecords,
  getSaveRecord, deleteSaveRecord, hasIndexedDb,
} from './db';
import { migrate, defaults, SAVE_VERSION } from './schema.js';
import { restore } from './restore.js';
import { anchorHistoryPatchForCompaction } from '../../engine/rules/patch-undo.js';
import { pruneOffers } from '../../engine/world/society/offers.js';

const PREFIX = 'at_saves_';
const revisionBySlot = new Map();
const TAB_ID = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
let syncChannel = null;
function getSyncChannel() {
  if (syncChannel || typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return syncChannel;
  try { syncChannel = new BroadcastChannel('arcane_saves_sync'); syncChannel.unref?.(); } catch { syncChannel = null; }
  return syncChannel;
}
function broadcastSave(username, slot, saveRevision) {
  try { getSyncChannel()?.postMessage({ tabId: TAB_ID, username, slot, saveRevision }); } catch { /* ignore */ }
}
function recordTabRevision(username, slot, saveRevision) {
  const owner = username || 'default';
  revisionBySlot.set(`${owner}:${slot}`, saveRevision);
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    try { window.dispatchEvent(new CustomEvent('arcane-save-revision', { detail: { username: owner, slot, saveRevision } })); } catch { /* ignore */ }
  }
}
export function subscribeSaveSync(handler) {
  const ch = getSyncChannel();
  if (!ch || typeof handler !== 'function') return () => {};
  const listener = (e) => { if (e?.data && e.data.tabId !== TAB_ID) handler(e.data); };
  ch.addEventListener('message', listener);
  return () => ch.removeEventListener('message', listener);
}

function emitPersistStatus(state, detail = '') {
  const status = { state, detail, at: new Date().toISOString() };
  Store.lastPersistStatus = status;
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    try { window.dispatchEvent(new CustomEvent('arcane-persist-status', { detail: status })); } catch { /* ignore */ }
  }
}

function compactStateForLocal(packed, lean = false) {
  const isVolatile = (u) => Boolean(u && (u.startsWith('data:') || u.startsWith('blob:')));
  const stripImg = (img) => (img?.mediaHash && isVolatile(img?.url) ? { ...img, url: '' } : img);
  const stripSnap = (s) => (!s || typeof s !== 'object' ? s : {
    ...s,
    characterPortrait: stripImg(s.characterPortrait),
    worldMapArt: stripImg(s.worldMapArt),
    sceneIllustrations: (s.sceneIllustrations || []).map(stripImg),
    portraitHistory: (s.portraitHistory || []).map(stripImg),
  });
  const timelineBranches = (packed.timelineBranches || []).map(b => (
    b?.snapshot ? { ...b, snapshot: stripSnap(b.snapshot) } : b
  ));
  const oldArchived = Number(packed.archivedHistoryCount) || 0;
  const history = packed.history.slice(lean ? -80 : -300);
  const newArchived = oldArchived + packed.history.length - history.length;
  const patchTimeline = anchorHistoryPatchForCompaction(packed.patchTimeline || [], oldArchived, newArchived);
  const base = {
    ...stripSnap(packed), timelineBranches, history, patchTimeline,
    archivedHistoryCount: newArchived, compacted: newArchived > oldArchived || lean,
  };
  if (!lean) return base;
  return {
    ...base,
    patchTimeline: base.patchTimeline.slice(-10),
    timelineBranches: timelineBranches.map(b => ({ ...b, snapshot: null, needsFullSave: Boolean(b.snapshot || b.needsFullSave) })),
  };
}

export const Store = {
  lastPersistStatus: { state: 'idle', detail: '', at: null },
  key(username) {
    return `${PREFIX}${username || 'default'}`;
  },

  get(username) {
    try {
      return JSON.parse(localStorage.getItem(this.key(username)) || '{}');
    } catch {
      return {};
    }
  },

  set(username, data) {
    localStorage.setItem(this.key(username), JSON.stringify(data));
  },

  _pack(state) {
    return {
      version: SAVE_VERSION,
      storyId: state.story?.id,
      storyTitle: state.story?.title,
      character: state.character,
      history: state.history.slice(),
      archivedHistoryCount: Number(state.archivedHistoryCount) || 0,
      saveRevision: Math.max(Number(state.saveRevision) || 0, 0),
      turn: state.turn,
      flags: state.flags,
      currentLocation: state.currentLocation,
      locationEnvironment: state.locationEnvironment || null,
      worldGraph: state.worldGraph || emptyWorldGraph(state.currentLocation, state.locationEnvironment),
      worldClocks: state.worldClocks || [],
      combat: state.combat || null,
      storySnapshot: state.story?.id?.startsWith('open_world_') ? state.story : null,
      rngSeed: state.rngSeed ?? 1337,
      chaosFactor: state.chaosFactor ?? 5,
      adaptationFactor: state.adaptationFactor ?? 1.0,
      fate: state.fate || { spark: 1, dread: 0 },
      strain: state.strain || { body: 0, mind: 0, hex: 0, standing: 0 },
      fallout: state.fallout || [],
      restsSinceLong: state.restsSinceLong ?? 0,
      guildRank: state.guildRank || 'Copper',
      guildPoints: state.guildPoints || 0,
      shards: state.shards || { iron: 0, arcane: 0, hex: 0, nanite: 0 },
      safehouse: state.safehouse || { owned: false, level: 0, upgrades: [] },
      simAdventurers: state.simAdventurers || [],
      grudgeRegistry: state.grudgeRegistry || {},
      causalEvents: (state.causalEvents || []).slice(-120),
      patchTimeline: (state.patchTimeline || []).slice(-60),
      timelineBranches: state.timelineBranches || [],
      activeBranchId: state.activeBranchId || 'main',
      vows: state.vows || [],
      whiteChecks: state.whiteChecks || {},
      portraitHistory: (state.portraitHistory || []).slice(-12),
      zoneStates: state.zoneStates || {},
      worldExchangeRate: state.worldExchangeRate ?? 1.2,
      unlockedSystems: state.unlockedSystems || { guild: false, tactics: false, factions: false, safehouse: false },
      credits: state.credits ?? 0,
      epiphanies: state.epiphanies || [],
      visibilityTags: state.visibilityTags || { curses: {}, npcs: {}, rules: {} },
      slopStats: state.slopStats || { turnsScanned: 0, totalHits: 0, lastIssues: [] },
      corruption: state.corruption || { level: 0, churchNotoriety: 0, scars: [] },
      worldMapArt: state.worldMapArt || null,
      socialDuel: state.socialDuel || null,
      dramaTokens: state.dramaTokens ?? 1,
      dramaticTraits: state.dramaticTraits || {
        merciful_ruthless: 10,
        honest_cunning: 10,
        devoted_hedonistic: 10,
        prudent_reckless: 10,
        arcane_chrome: 10,
      },
      zoneChemistry: state.zoneChemistry || null,
      bodyAnatomy: state.bodyAnatomy || null,
      campaignId: state.campaignId || '',
      claimedRewards: state.claimedRewards || {},
      availableRewards: (state.availableRewards || []).slice(-24),
      npcRefusals: state.npcRefusals || {},
      pendingDefenses: state.pendingDefenses || [],
      worldOffers: pruneOffers(state.worldOffers || [], 24),
      pinnedClues: (state.pinnedClues || []).slice(0, 500),
      guidedMode: Boolean(state.guidedMode),
      roleMode: state.roleMode === 'gm' ? 'gm' : 'player',
      seasonalArc: state.seasonalArc || null,
      combatStyle: state.combatStyle || 'story',
      inventory: state.inventory,
      equipment: state.equipment,
      quests: state.quests,
      codex: state.codex,
      level: state.level,
      xp: state.xp,
      sceneType: state.sceneType || 'exploration',
      narrativeMood: state.narrativeMood || 'epic',
      currencyName: state.currencyName || 'gold',
      sessionRecap: state.sessionRecap || '',
      act: state.act || 1,
      difficulty: state.difficulty || 'Medium',
      narrativeVerbosity: state.narrativeVerbosity || 'enhanced',
      tutorialSeen: state.tutorialSeen || false,
      puzzleNodes: state.puzzleNodes || {},
      companions: state.companions || [],
      reputation: state.reputation || {},
      timeOfDay: state.timeOfDay || 'morning',
      day: state.day || 1,
      weather: state.weather || 'clear',
      craftingMaterials: state.craftingMaterials || [],
      ambientSound: state.ambientSound || 'none',
      // v3 new fields
      resources: state.resources || { rations: 10, torches: 5, ammo: 20, gold: 25, components: 0 },
      conditions: state.conditions || [],
      deathSaves: state.deathSaves || { successes: 0, failures: 0, stable: false },
      progressTracks: state.progressTracks || [],
      achievements: state.achievements || [],
      oracleHistory: state.oracleHistory || [],
      factions: state.factions || [],
      calendar: state.calendar || { day: 1, month: 1, year: 1, holiday: null },
      // v4 new fields
      npcMemory: state.npcMemory || {},
      spellSlots: state.spellSlots || {},
      knownSpells: state.knownSpells || [],
      readyAction: state.readyAction || null,
      downtimeActivities: state.downtimeActivities || [],
      moraleState: state.moraleState || {},
      loreFragments: state.loreFragments || [],
      activeTraps: state.activeTraps || [],
      legacyWorld: state.legacyWorld || {},
      campaignArc: state.campaignArc || { tension: 0, milestones: [], antagonistName: '', antagonistLevel: 0, actClimax: false },
      playerChoices: state.playerChoices || [],
      establishedRules: state.establishedRules || {},
      npcVoices: state.npcVoices || {},
      socialCombat: state.socialCombat || null,
      actionChoices: state.actionChoices || [],
      recentChoiceHistory: (state.recentChoiceHistory || []).slice(-12),
      sceneIllustrations: state.sceneIllustrations || [],
      characterPortrait: state.characterPortrait || null,
      storyShift: state.storyShift || null,
      storyShiftTurn: state.storyShiftTurn ?? null,
      storyShiftCount: state.storyShiftCount || 0,
      playerGoals: state.playerGoals || [],
      curses: state.curses || [],
      attunedItems: state.attunedItems || [],
      diceHistory: state.diceHistory || [],
      buffs: state.buffs || [],
      // v4 continued — D&D character sheet fields
      proficiencyBonus: state.proficiencyBonus ?? 2,
      skillProficiencies: state.skillProficiencies || [],
      saveProficiencies: state.saveProficiencies || [],
      skillExpertise: state.skillExpertise || [],
      featList: state.featList || [],
      classes: state.classes || {},
      hitDiceCurrent: state.hitDiceCurrent ?? 1,
      hitDiceMax: state.hitDiceMax ?? 1,
      exhaustion: state.exhaustion ?? 0,
      damageResistances: state.damageResistances || [],
      damageVulnerabilities: state.damageVulnerabilities || [],
      damageImmunities: state.damageImmunities || [],
      languages: state.languages || ['Common'],
      senses: state.senses || { darkvision: 0, special: null },
      armorClass: state.armorClass ?? 10,
      armorType: state.armorType || 'none',
      shield: state.shield ?? false,
      concentrating: state.concentrating ?? null,
      savedAt: new Date().toISOString(),
    };
  },

  list(username) {
    const data = this.get(username);
    return Object.entries(data)
      .filter(([k]) => k.startsWith('slot_'))
      .map(([, v]) => ({
        character: restoreIdentity(v.character || {}, v.history || []).name,
        story: v.storyTitle,
        turn: v.turn,
        level: v.level,
        difficulty: v.difficulty || 'Medium',
        act: v.act || 1,
        savedAt: v.savedAt,
      }));
  },

  _readLocalBucket(username) {
    const raw = localStorage.getItem(this.key(username));
    if (!raw) return {};
    let data;
    try { data = JSON.parse(raw); } catch {
      throw new Error('Save data is corrupt; refusing to overwrite it');
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Save data has an invalid shape');
    }
    return data;
  },

  _resolveExpectedRev(state, options = {}) {
    if (options?.force) return null;
    if (options?.expectedRevision !== undefined && options?.expectedRevision !== null && Number.isFinite(Number(options.expectedRevision))) {
      return Number(options.expectedRevision);
    }
    return Number(state?.saveRevision) > 0 ? Number(state.saveRevision) : null;
  },

  _checkLocalConflict(data, slot, expectedRev) {
    const existingRev = Number(data?.[`slot_${slot}`]?.saveRevision) || 0;
    if (expectedRev !== null && existingRev > expectedRev) {
      emitPersistStatus('conflict', 'Another tab saved a newer revision of this adventure.');
      const err = new Error(`Save conflict: stored revision ${existingRev} is newer than expected base ${expectedRev}`);
      err.code = 'SAVE_CONFLICT';
      err.existingRevision = existingRev;
      err.expectedRevision = expectedRev;
      throw err;
    }
    return existingRev;
  },

  _writeLocalCompact(username, slot, data, packed) {
    let localWritten = false;
    let localTruncated = packed.history.length > 300;
    data[`slot_${slot}`] = compactStateForLocal(packed);
    try {
      this.set(username, data);
      localWritten = true;
    } catch (err) {
      data[`slot_${slot}`] = compactStateForLocal(packed, true);
      localTruncated = true;
      try {
        this.set(username, data);
        localWritten = true;
      } catch {
        if (err?.name !== 'QuotaExceededError') throw err;
      }
    }
    return { localWritten, localTruncated };
  },

  _prepareWrite(username, slot, state, options = {}) {
    const data = this._readLocalBucket(username);
    const expectedRev = this._resolveExpectedRev(state, options);
    const existingRev = this._checkLocalConflict(data, slot, expectedRev);
    const packed = this._pack(state);
    const slotKey = `${username || 'default'}:${slot}`;
    const baseRev = expectedRev !== null
      ? Math.max(existingRev, expectedRev)
      : Math.max(revisionBySlot.get(slotKey) || 0, existingRev, Number(packed.saveRevision) || 0);
    packed.saveRevision = baseRev + 1;
    return { data, expectedRev, packed, slotKey };
  },

  _saveLocal(username, slot, state, options = {}) {
    const { data, expectedRev, packed } = this._prepareWrite(username, slot, state, options);
    recordTabRevision(username, slot, packed.saveRevision);
    const { localWritten, localTruncated } = this._writeLocalCompact(username, slot, data, packed);
    return Object.assign(packed, { _localWritten: localWritten, _localTruncated: localTruncated, _expectedRev: expectedRev });
  },

  save(username, slot, state, options = {}) {
    let saved;
    try {
      saved = this._saveLocal(username, slot, state, options);
    } catch (err) {
      if (err?.code === 'SAVE_CONFLICT') {
        emitPersistStatus('conflict', 'Another tab saved a newer revision of this adventure.');
        return null;
      }
      throw err;
    }
    const { _localWritten: localWritten, _localTruncated: localTruncated, _expectedRev: expectedRev, ...packed } = saved;
    const id = `${username || 'default'}:${slot}`;
    if (!hasIndexedDb()) {
      putSaveRecord(id, packed, { expectedRevision: expectedRev }).catch((err) => {
        if (err?.code === 'SAVE_CONFLICT') emitPersistStatus('conflict', 'Another tab saved a newer revision of this adventure.');
      });
      if (!localWritten) {
        emitPersistStatus('degraded', 'Neither IndexedDB nor local storage accepted the save; changes are in memory only.');
      } else if (localTruncated) {
        emitPersistStatus('compact_only', 'Recent pages saved locally; IndexedDB unavailable for full chronicle.');
      } else {
        emitPersistStatus('saved', 'Saved locally (IndexedDB unavailable).');
      }
      return packed;
    }
    if (localTruncated) emitPersistStatus('compact_only', 'Mirroring full chronicle to IndexedDB…');
    putSaveRecord(id, packed, { expectedRevision: expectedRev })
      .then(() => {
        broadcastSave(username, slot, packed.saveRevision);
        emitPersistStatus('saved', '');
      })
      .catch((err) => {
        if (err?.code === 'SAVE_CONFLICT') emitPersistStatus('conflict', 'Another tab saved a newer revision of this adventure.');
        else emitPersistStatus('degraded', localTruncated ? 'Recent pages saved locally; full history mirror failed.' : 'Local backup active; IndexedDB unavailable.');
      });
    if (slot === 'auto') requestPersistentStorage().catch(() => {});
    return packed;
  },

  async saveAsync(username, slot, state, options = {}) {
    const { data, expectedRev, packed } = this._prepareWrite(username, slot, state, options);
    try {
      await putSaveRecord(`${username || 'default'}:${slot}`, packed, { expectedRevision: expectedRev });
    } catch (err) {
      if (err?.code === 'SAVE_CONFLICT') emitPersistStatus('conflict', 'Another tab saved a newer revision of this adventure.');
      throw err;
    }
    recordTabRevision(username, slot, packed.saveRevision);
    const { localWritten } = this._writeLocalCompact(username, slot, data, packed);
    if (typeof window !== 'undefined' && !await openArcaneDb()) {
      const copy = this.load(username, slot);
      if (!localWritten || copy?.savedAt !== packed.savedAt || copy.history?.length !== packed.history.length) {
        emitPersistStatus('degraded', 'Persistent storage is unavailable.');
        throw new Error('Persistent storage is unavailable');
      }
    }
    broadcastSave(username, slot, packed.saveRevision);
    emitPersistStatus('saved', '');
    if (slot === 'auto') requestPersistentStorage().catch(() => {});
    return packed;
  },

  // Keep the home screen independent of the compact copy used when storage is tight.
  async adventures() {
    const slots = new Map();
    function add(owner, slot, record) {
      if (!owner || !slot || typeof record?.character?.name !== 'string') return;
      const key = `${owner}:${slot}`;
      const time = Date.parse(record.savedAt) || 0;
      if ((slots.get(key)?.time ?? -1) > time) return;
      slots.set(key, {
        key, owner, slot, time, name: restoreIdentity(record.character || {}, record.history || []).name,
        heroClass: record.character.class, place: record.currentLocation,
        day: record.day || 1, turn: record.turn || 0, guided: record.guidedMode,
        roleMode: record.roleMode === 'gm' ? 'gm' : 'player',
      });
    }
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith(PREFIX)) continue;
        const owner = key.slice(PREFIX.length);
        for (const [k, save] of Object.entries(this.get(owner) || {})) {
          if (k.startsWith('slot_')) add(owner, k.slice(5), save);
        }
      }
    } catch { /* IndexedDB may still be available in private browsing. */ }
    for (const save of await listSaveHeaders().catch(() => [])) {
      const split = save.id?.lastIndexOf(':');
      if (split > 0) add(save.id.slice(0, split), save.id.slice(split + 1), save);
    }
    return [...slots.values()].sort((a, b) => b.time - a.time);
  },

  async listAsync(username) {
    const prefix = `${username || 'default'}:`;
    const local = this.list(username);
    const idb = await listSaveRecords(prefix).catch(() => []);
    if (!idb.length) return local;
    const byKey = new Map();
    for (const entry of local) byKey.set(`${entry.character || ''}:${entry.savedAt || ''}`, entry);
    for (const rec of idb) {
      byKey.set(`${rec.character?.name || ''}:${rec.savedAt || ''}`, {
        character: restoreIdentity(rec.character || {}, rec.history || []).name,
        story: rec.storyTitle,
        turn: rec.turn,
        level: rec.level,
        difficulty: rec.difficulty || 'Medium',
        act: rec.act || 1,
        savedAt: rec.savedAt,
      });
    }
    return Array.from(byKey.values());
  },

  async loadAsync(username, slot) {
    const local = this.load(username, slot);
    const idb = await getSaveRecord(`${username || 'default'}:${slot}`).catch(() => null);
    if (!idb) return local;
    if (!local) return idb;
    if (!idb.character?.name) return local;
    if (!local.character?.name) return idb;
    const idbRev = Number(idb.saveRevision) || 0;
    const localRev = Number(local.saveRevision) || 0;
    if (idbRev > 0 && localRev > 0) {
      if (idbRev !== localRev) return idbRev > localRev ? idb : local;
      if (Boolean(idb.compacted) !== Boolean(local.compacted)) return idb.compacted ? local : idb;
      return (idb.history?.length || 0) >= (local.history?.length || 0) ? idb : local;
    }
    return (Date.parse(idb.savedAt) || 0) >= (Date.parse(local.savedAt) || 0) ? idb : local;
  },

  load(username, slot) {
    const data = this.get(username);
    return data?.[`slot_${slot}`] || null;
  },

  _deleteLocal(username, slot) {
    try {
      const raw = localStorage.getItem(this.key(username));
      const data = raw ? JSON.parse(raw) : null;
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        delete data[`slot_${slot}`];
        this.set(username, data);
      }
    } catch { /* Never wipe corrupt localStorage buckets on delete */ }
    revisionBySlot.delete(`${username || 'default'}:${slot}`);
  },

  delete(username, slot) {
    this._deleteLocal(username, slot);
    deleteSaveRecord(`${username || 'default'}:${slot}`).catch(() => {});
  },

  async deleteAsync(username, slot) {
    this._deleteLocal(username, slot);
    await deleteSaveRecord(`${username || 'default'}:${slot}`).catch(() => {});
  },

  migrate,
  defaults,
  restore,
};

export { SAVE_VERSION };
