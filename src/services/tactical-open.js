// Tactical Open Combat helpers: Position/Effect, Devil's Bargain, Escalation Die,
// Telegraphed Intents, Boss Villain Actions, and 4-Track Strain -> Fallout.

export function derivePositionAndEffect(command = '', state = {}) {
  const lower = String(command || '').toLowerCase();
  const inCombat = Boolean(state.combat?.active);
  const enemy = (state.combat?.enemies || []).find(e => !e.defeated && e.hp > 0);
  const hpPct = (state.character?.hp || 10) / Math.max(1, state.character?.maxHp || 10);

  let position = 'risky';
  let effect = 'standard';

  if (/\b(stealth|slip|careful|ambush|cover|flank|scout)\b/.test(lower)) {
    position = inCombat ? 'risky' : 'controlled';
  } else if (/\b(charge|confront|force|rush|dare|lean into|overclock)\b/.test(lower) || hpPct <= 0.35 || (enemy?.cr || 1) >= (state.level || 1) + 2) {
    position = 'desperate';
    effect = 'great';
  }

  if (/\b(improvis|exploit|shatter|surge|critical)\b/.test(lower)) {
    effect = 'great';
  } else if (/\b(disengage|retreat|stall)\b/.test(lower)) {
    position = 'controlled';
    effect = 'limited';
  }

  const bargains = [
    'Tick an active World Clock +1 segment for Roll Advantage',
    'Draw +1 Strain (Exposure) for Roll Advantage',
    'Burn 1 Torch or 1 Ration for Roll Advantage',
  ];
  const bargain = bargains[(state.turn || 0) % bargains.length];
  return { position, effect, bargain };
}

export function getEnemyNextIntent(enemy = {}, round = 1, trait = null) {
  if (trait && (round % 2 === 0)) {
    const icon = trait.id === 'chrome_nanite_bloom' ? '⚡'
      : trait.id === 'collar_of_binding' ? '⛓'
      : trait.id === 'feral_fox_hex' ? '🦊'
      : trait.id === 'feline_velvet_curse' ? '🐱'
      : trait.id === 'draconic_ember_scale' ? '🐉'
      : '⚠';
    return {
      icon,
      label: `${trait.name} (+1 Stage)`,
      dc: 12 + Math.min(4, Math.floor(round / 2)),
    };
  }
  const mod = round % 3;
  if (mod === 1) {
    return { icon: '⚔', label: `Strike ${4 + (enemy.cr || 1) * 3} dmg`, dc: null };
  }
  if (mod === 2) {
    return { icon: '🕸', label: 'Flank & Corner (-1 Position)', dc: 12 };
  }
  return { icon: '🛡', label: 'Guard (+2 AC until broken)', dc: null };
}

export function getBossVillainAction(round = 1, enemy = {}) {
  if ((enemy.cr || 1) < 3) return null;
  if (round === 1) return `${enemy.name} seals an exit and claims the high ground!`;
  if (round === 2) return `${enemy.name} unleashes a sweeping hazard across the chamber!`;
  if (round === 3) return `${enemy.name} rallies for an all-out finishing gambit!`;
  return null;
}

const FALLOUT_TABLES = {
  body: [
    { tier: 'Minor', name: 'Bruised Ribs', note: 'Minor ache (-1 Athletics/Acrobatics until healed)', duration: 2 },
    { tier: 'Moderate', name: 'Deep Gash', note: 'Bleeding (-1 CON/STR saves until rested)', duration: 4 },
    { tier: 'Severe', name: 'Crippled Stance', note: 'Severe injury (-2 AC until treated at Safe Haven)', duration: 8 },
  ],
  mind: [
    { tier: 'Minor', name: 'Rattled Nerves', note: '-1 Investigation until calmed', duration: 2 },
    { tier: 'Moderate', name: 'Paranoia', note: 'Disadvantage on Insight vs strangers until rested', duration: 4 },
    { tier: 'Severe', name: 'Shattered Focus', note: 'Drops Concentration and adds Dread +1', duration: 6 },
  ],
  hex: [
    { tier: 'Minor', name: 'Arcane Shiver', note: 'Skin tingles with latent magic (+1 Threat Stage risk)', duration: 2 },
    { tier: 'Moderate', name: 'Sympathetic Mark', note: 'Shrines and Rift-tech lock onto your aura', duration: 4 },
    { tier: 'Severe', name: 'Polymorph Surge', note: 'Immediate transformation step or volatile hex flare', duration: 6 },
  ],
  standing: [
    { tier: 'Minor', name: 'Whispered Gossip', note: 'Local shop prices bump +10%', duration: 2 },
    { tier: 'Moderate', name: 'Marked Outsider', note: 'Faction patrols challenge you on sight', duration: 4 },
    { tier: 'Severe', name: 'City Bounty', note: 'Guild/Directorate bounty posted (-2 regional Standing)', duration: 6 },
  ],
};

export function resolveStrainFallout(track = 'body', currentStrain = 0, random = Math.random) {
  if (currentStrain < 3) return null;
  const roll = Math.floor(random() * 10) + 1;
  if (roll > currentStrain + 2) return null;
  const idx = currentStrain >= 6 ? 2 : currentStrain >= 4 ? 1 : 0;
  const tpl = FALLOUT_TABLES[track]?.[idx] || FALLOUT_TABLES.body[0];
  return {
    id: `fallout_${track}_${idx}_${Date.now().toString(36)}`,
    track,
    roll,
    ...tpl,
     strainCleared: idx === 2 ? currentStrain : Math.min(currentStrain, 3),
  };
}
