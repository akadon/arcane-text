// RimWorld-inspired declarative JSON Def Patch Pack loader & validator.

const MOD_STORAGE_KEY = 'at_mod_packs_v1';
const VALID_OPS = new Set(['add', 'replace', 'remove']);
const VALID_TARGETS = new Set(['places', 'races', 'classes', 'storylets', 'threats', 'curses']);

export function validateModPack(rawPack) {
  const errors = [];
  if (!rawPack || typeof rawPack !== 'object') {
    return { ok: false, errors: ['Mod pack must be a JSON object.'], pack: null };
  }
  const id = String(rawPack.id || rawPack.name || '').trim();
  if (!id) errors.push('Missing pack "id" or "name".');
  if (!Array.isArray(rawPack.patches)) errors.push('"patches" must be an array.');

  const cleanPatches = [];
  for (const [idx, p] of (rawPack.patches || []).entries()) {
    if (!p || typeof p !== 'object') {
      errors.push(`Patch #${idx}: must be an object.`);
      continue;
    }
    const op = String(p.op || '').toLowerCase();
    const target = String(p.target || '').toLowerCase();
    if (!VALID_OPS.has(op)) errors.push(`Patch #${idx}: unsupported op "${p.op}".`);
    if (!VALID_TARGETS.has(target)) errors.push(`Patch #${idx}: unsupported target "${p.target}".`);
    if ((op === 'add' || op === 'replace') && (!p.patch || typeof p.patch !== 'object')) {
      errors.push(`Patch #${idx}: "${op}" requires a patch object.`);
    }
    cleanPatches.push({ op, target, id: p.id || p.patch?.id || p.patch?.name, patch: p.patch || {} });
  }

  return {
    ok: errors.length === 0,
    errors,
    pack: errors.length === 0 ? {
      id: id.slice(0, 64),
      name: String(rawPack.name || id).slice(0, 80),
      version: String(rawPack.version || '1.0'),
      author: String(rawPack.author || 'Community').slice(0, 60),
      enabled: rawPack.enabled !== false,
      patches: cleanPatches,
    } : null,
  };
}

export function applyJsonPatchPack(baseData = {}, pack = {}) {
  const next = {
    places: [...(baseData.places || [])],
    races: [...(baseData.races || [])],
    classes: [...(baseData.classes || [])],
    storylets: [...(baseData.storylets || [])],
    threats: [...(baseData.threats || [])],
    curses: [...(baseData.curses || [])],
  };
  if (pack.enabled === false) return next;

  for (const step of (pack.patches || [])) {
    const list = next[step.target];
    if (!Array.isArray(list)) continue;
    const key = String(step.id || step.patch?.id || step.patch?.name || '').toLowerCase();

    if (step.op === 'add') {
      const exists = key && list.some(item => String(item?.id || item?.name || '').toLowerCase() === key);
      if (!exists) list.push({ ...step.patch });
    } else if (step.op === 'replace') {
      next[step.target] = list.map(item =>
        String(item?.id || item?.name || '').toLowerCase() === key ? { ...item, ...step.patch } : item
      );
    } else if (step.op === 'remove') {
      next[step.target] = list.filter(item =>
        String(item?.id || item?.name || '').toLowerCase() !== key
      );
    }
  }
  return next;
}

export function loadModPacks() {
  try {
    const raw = localStorage.getItem(MOD_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveModPacks(packs = []) {
  try {
    localStorage.setItem(MOD_STORAGE_KEY, JSON.stringify((packs || []).slice(0, 24)));
    return true;
  } catch {
    return false;
  }
}

export function applyActiveModPacks(baseData = {}, packs = null) {
  const list = Array.isArray(packs) ? packs : loadModPacks();
  let current = {
    places: [...(baseData.places || [])],
    races: [...(baseData.races || [])],
    classes: [...(baseData.classes || [])],
    storylets: [...(baseData.storylets || [])],
    threats: [...(baseData.threats || [])],
    curses: [...(baseData.curses || [])],
  };
  for (const pack of list) {
    if (!pack || pack.enabled === false) continue;
    current = applyJsonPatchPack(current, pack);
  }
  return current;
}
