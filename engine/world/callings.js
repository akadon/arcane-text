// Story-Earned Narrative Callings (zero-token deed-derived lenses).
// Replaces spreadsheet multiclass bloat with lived identity earned through play.

export function evaluateNarrativeCallings(state = {}) {
  const callings = [];
  const char = state.character || {};
  const form = String(char.form || '').trim();
  const hasMorph = Boolean(form && !/^(human|original|normal|true|mortal|baseline)$/i.test(form));
  const stabilized = (state.epiphanies || []).some(e => /stabilized/i.test(String(e?.name || '')));
  const nodes = state.worldGraph?.nodes || {};
  const visitedHelios = Boolean(
    /helios|arcology/i.test(String(state.currentLocation || ''))
    || Object.values(nodes).some(n => n && n.status === 'charted' && (n.environment === 'scifi' || /helios|arcology/i.test(n.name || ''))),
  );
  const completedQuests = (state.quests?.completed || []).length;
  const cluesCount = (state.pinnedClues || []).length;
  const hasVows = (state.vows || []).length > 0;

  if (hasMorph || stabilized) {
    callings.push({
      id: 'ember_touched',
      title: stabilized ? 'Stabilized Shifter' : 'Hex-Touched',
      lens: 'Notices dormant wards, scent-trails, and subtle shifts in others.',
    });
  }
  if (visitedHelios) {
    callings.push({
      id: 'rift_walker',
      title: 'Rift-Walker',
      lens: 'Bridges Aurelia guildcraft and Helios-9 tech jargon effortlessly.',
    });
  }
  if (cluesCount >= 3 || state.flags?.dock_clerk_paid) {
    callings.push({
      id: 'quay_investigator',
      title: 'Quay Investigator',
      lens: 'Reads ledgers, harbor seals, and forged manifests at a glance.',
    });
  }
  if (hasVows) {
    callings.push({
      id: 'oathkeeper',
      title: 'Oathkeeper',
      lens: 'Sworn promises carry noticeable weight in tense negotiations.',
    });
  }
  if ((state.level || 1) >= 3 || completedQuests >= 2) {
    callings.push({
      id: 'guild_veteran',
      title: 'Guild Veteran',
      lens: 'Recognized by clerks and watchmen as a capable problem-solver.',
    });
  }
  return callings.slice(0, 2);
}
