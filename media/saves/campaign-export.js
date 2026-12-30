// Obsidian-friendly Markdown Binder ZIP & Foundry VTT JSON exporters (pure JS, offline).
import { buildZipArchive } from './zip.js';
import { inferWeaponMastery } from '../../engine/rules/srd52.js';

const encoder = new TextEncoder();

function slugify(value, fallback = 'entry') {
  const s = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return s || fallback;
}

function uniqueSlug(value, used, fallback = 'entry') {
  const base = slugify(value, fallback);
  if (!used.has(base)) { used.add(base); return base; }
  let i = 2;
  while (used.has(`${base}-${i}`)) i += 1;
  const next = `${base}-${i}`;
  used.add(next);
  return next;
}

function formatNpcMemoryMd(mem) {
  if (!mem) return '';
  if (typeof mem === 'string') return `\n## Memory\n- ${mem}`;
  if (Array.isArray(mem)) {
    const items = mem.map(m => (typeof m === 'string' ? m : m?.text || '')).filter(Boolean);
    return items.length ? `\n## Memory\n- ${items.join('\n- ')}` : '';
  }
  const lines = [];
  if (Number.isFinite(mem.relationship)) lines.push(`- **Relationship:** ${mem.relationship}`);
  if (mem.location) lines.push(`- **Last Seen:** ${mem.location}`);
  const facts = Array.isArray(mem.knowledgeAbout)
    ? mem.knowledgeAbout.map(f => (typeof f === 'string' ? f : f?.text || '')).filter(t => t && !/^secret:/i.test(t))
    : [];
  for (const f of facts) lines.push(`- ${f}`);
  return lines.length ? `\n## Memory\n${lines.join('\n')}` : '';
}

function finiteOr(val, fallback) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function fileEntry(name, content) {
  return { name, data: encoder.encode(String(content || '')) };
}

function abilityMod(score) {
  const mod = Math.floor((finiteOr(score, 10) - 10) / 2);
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

export function buildMarkdownBinderFiles(state = {}) {
  const hero = state.character || {};
  const heroName = hero.name || 'Mira';
  const mode = state.roleMode === 'gm' ? 'Gamemaster' : state.guidedMode ? 'Guided' : 'Player';
  const arc = state.seasonalArc || null;

  const readme = [
    `# ${heroName} — Arcane Text Campaign`,
    '',
    `- **Mode:** ${mode}`,
    `- **Location:** [[${slugify(state.currentLocation || 'Aurelia Crossing')}]] (${state.currentLocation || 'Aurelia Crossing'})`,
    `- **Day / Turn:** Day ${state.day || 1} · Turn ${state.turn || 0}`,
    arc ? `- **Seasonal Arc:** ${arc.title} (${arc.theme}, Phase ${arc.phase || 1}/${arc.maxPhase || 3})` : '',
    '',
    '## Binder Index',
    '- [[Hero]]',
    '- [[Session-Log]]',
    '- [[Quests]]',
    '- [[Canvas/Realm-Map.canvas|Interactive Realm Map]]',
    '',
    'Exported offline from Arcane Text (SRD 5.2.1 CC-BY-4.0 compatible).',
  ].filter(Boolean).join('\n');

  const stats = hero.stats || {};
  const mastery = inferWeaponMastery(state.equipment?.mainhand);
  const heroMd = [
    '---',
    `name: "${heroName.replace(/"/g, '\\"')}"`,
    `race: "${hero.race || 'Kitsune'}"`,
    `class: "${hero.class || 'Mage'}"`,
    `level: ${state.level || 1}`,
    `hp: ${hero.hp ?? 10}`,
    `maxHp: ${hero.maxHp ?? 10}`,
    `ac: ${state.armorClass ?? 10}`,
    '---',
    '',
    `# ${heroName}`,
    '',
    `**${hero.sex || ''} ${hero.race || 'Kitsune'} ${hero.class || 'Mage'}** — ${hero.background || 'Adventurer'}`,
    hero.form ? `\n**Current Form:** ${hero.form}${hero.formDescription ? ` (${hero.formDescription})` : ''}` : '',
    '',
    '## Ability Scores',
    ['str', 'dex', 'con', 'int', 'wis', 'cha']
      .map(k => `- **${k.toUpperCase()}:** ${stats[k] ?? 10} (${abilityMod(stats[k])})`)
      .join('\n'),
    '',
    mastery ? `## Weapon Mastery (SRD 5.2.1)\n- **${state.equipment?.mainhand?.name}** — **${mastery.name}:** ${mastery.summary}\n` : '',
    '## Inventory',
    ...(state.inventory || []).map(it => `- ${it.name}${it.type ? ` (${it.type})` : ''}`),
    ...(state.inventory?.length ? [] : ['- *(empty)*']),
    '',
    '## Known Spells',
    ...(state.knownSpells || []).map(sp => `- ${sp.name} (Lv ${sp.level ?? 1}${sp.prepared ? ', prepared' : ''})`),
    ...(state.knownSpells?.length ? [] : ['- *(none)*']),
  ].filter(line => line !== null).join('\n');

  const logLines = [`# Session Log — ${heroName}`, ''];
  for (const entry of (state.history || [])) {
    if (!entry) continue;
    if (entry.type === 'day_break') {
      logLines.push('', `## Day ${entry.day || state.day || 1}`, '');
    } else if (entry.type === 'narration') {
      const heading = entry.speaker === 'gm' ? '### GM' : `### Turn ${entry.turn || 0}`;
      logLines.push(heading, '', entry.text || '', '');
    } else if (entry.type === 'action') {
      if (entry.speaker === 'ai_player') {
        logLines.push(`### ${heroName} (AI Player)`, '', entry.text || '', '');
      } else {
        logLines.push(`> ${entry.text || ''}`, '');
      }
    } else if (entry.type === 'system') {
      logLines.push(`*${entry.text || ''}*`, '');
    }
  }

  const questLines = [
    '# Quests, Clocks & Seasonal Arc',
    '',
    '## Active Quests',
    ...((state.quests?.active || []).length
      ? state.quests.active.map(q => `- **${q.title}**${q.detail ? ` — ${q.detail}` : ''}`)
      : ['- *(none)*']),
    '',
    '## Completed Quests',
    ...((state.quests?.completed || []).length
      ? state.quests.completed.map(q => `- ~~${q.title}~~`)
      : ['- *(none)*']),
    '',
    '## World Clocks',
    ...((state.worldClocks || []).length
      ? state.worldClocks.map(c => `- **${c.name}:** ${c.progress || 0}/${c.max || 6} (${c.location || ''})`)
      : ['- *(none)*']),
  ];
  if (arc?.title) {
    questLines.push(
      '',
      `## Seasonal Arc: ${arc.title}`,
      `*${arc.theme} · Phase ${arc.phase || 1}/${arc.maxPhase || 3} · ~${arc.targetSessions || 10} sessions*`,
      '',
      arc.summary || '',
      '',
      '### Clues',
      ...(arc.clues || []).map(c => `- [${c.discovered ? 'x' : ' '}] **${c.location}:** ${c.hint}`),
      '',
      '### Competing Factions',
      ...(arc.competingFactions || []).map(f => `- **${f.name}:** ${f.goal}`),
    );
  }

  const files = [
    fileEntry('README.md', readme),
    fileEntry('Hero.md', heroMd),
    fileEntry('Session-Log.md', logLines.join('\n')),
    fileEntry('Quests.md', questLines.join('\n')),
  ];

  const usedNpcSlugs = new Set();
  for (const npc of (state.codex?.npcs || [])) {
    if (!npc?.name) continue;
    const slug = uniqueSlug(npc.name, usedNpcSlugs, 'npc');
    const body = [
      `# ${npc.name}`,
      npc.role ? `\n**Role:** ${npc.role}` : '',
      npc.description ? `\n${npc.description}` : '',
      formatNpcMemoryMd(state.npcMemory?.[npc.name]),
    ].filter(Boolean).join('\n');
    files.push(fileEntry(`NPCs/${slug}.md`, body));
  }

  const usedLocSlugs = new Set();
  for (const node of Object.values(state.worldGraph?.nodes || {})) {
    if (!node?.name || node.status === 'unseen') continue;
    const slug = uniqueSlug(node.name, usedLocSlugs, 'location');
    const links = (state.worldGraph?.edges || [])
      .filter(e => e.from === node.name || e.to === node.name)
      .map(e => (e.from === node.name ? e.to : e.from));
    const body = [
      `# ${node.name}`,
      node.subtitle ? `*${node.subtitle}*` : '',
      '',
      node.summary || '',
      '',
      `- **Environment:** ${node.environment || 'world'}`,
      `- **Danger:** ${node.danger || 1}`,
      node.faction ? `- **Faction:** ${node.faction}` : '',
      (node.landmarks || []).length ? `\n## Landmarks\n${node.landmarks.map(l => `- ${l}`).join('\n')}` : '',
      links.length ? `\n## Connected Locations\n${links.map(l => `- [[${slugify(l)}|${l}]]`).join('\n')}` : '',
    ].filter(Boolean).join('\n');
    files.push(fileEntry(`Locations/${slug}.md`, body));
  }

  const canvas = buildObsidianCanvasJson(state.worldGraph, state.currentLocation);
  files.push(fileEntry('Canvas/Realm-Map.canvas', JSON.stringify(canvas, null, 2)));

  return files;
}

export function buildObsidianCanvasJson(worldGraph = {}, currentLocation = '') {
  const visible = Object.values(worldGraph?.nodes || {}).filter(n => n?.name && n.status !== 'unseen');
  const idByName = new Map();
  const usedSlugs = new Set();
  const nodes = visible.map((n, idx) => {
    const slug = uniqueSlug(n.name, usedSlugs, 'location');
    const id = `loc_${idx}_${slug.slice(0, 16)}`;
    idByName.set(n.name, id);
    const x = Math.round((Number.isFinite(Number(n.x)) ? Number(n.x) : (idx % 4) * 140) * 2.4);
    const y = Math.round((Number.isFinite(Number(n.y)) ? Number(n.y) : Math.floor(idx / 4) * 110) * 2.4);
    const color = n.name === currentLocation
      ? '3' // yellow/gold
      : n.environment === 'scifi'
        ? '5' // cyan
        : n.status === 'rumored'
          ? '6' // purple
          : '4'; // green
    return {
      id,
      type: 'file',
      file: `Locations/${slug}.md`,
      x,
      y,
      width: 240,
      height: 110,
      color,
    };
  });

  const seenEdges = new Set();
  const edges = [];
  for (const e of (worldGraph?.edges || [])) {
    const fromNode = idByName.get(e?.from);
    const toNode = idByName.get(e?.to);
    if (!fromNode || !toNode || fromNode === toNode) continue;
    const key = [fromNode, toNode].sort().join('::');
    if (seenEdges.has(key)) continue;
    seenEdges.add(key);
    edges.push({
      id: `edge_${edges.length}`,
      fromNode,
      toNode,
      label: e.label || '',
    });
  }
  return { nodes, edges };
}

export function exportMarkdownBinderZip(state = {}) {
  const files = buildMarkdownBinderFiles(state);
  const bytes = buildZipArchive(files);
  const heroSlug = slugify(state.character?.name || 'campaign', 'campaign');
  return {
    bytes,
    fileCount: files.length,
    filename: `${heroSlug}-obsidian-binder.zip`,
  };
}

export function buildFoundryExportPayload(state = {}) {
  const hero = state.character || {};
  const stats = hero.stats || {};
  const abilities = {};
  for (const k of ['str', 'dex', 'con', 'int', 'wis', 'cha']) {
    abilities[k] = { value: finiteOr(stats[k], 10) };
  }

  const items = [
    ...(state.inventory || []).map(it => {
      const m = inferWeaponMastery(it);
      return {
        name: it.name || 'Item',
        type: it.type === 'weapon' ? 'weapon' : it.type === 'armor' ? 'equipment' : it.type === 'consumable' ? 'consumable' : 'loot',
        system: {
          description: { value: it.description || '' },
          rarity: it.rarity || 'common',
          ...(m ? { mastery: m.id } : {}),
        },
      };
    }),
    ...(state.knownSpells || []).map(sp => ({
      name: sp.name || 'Spell',
      type: 'spell',
      system: {
        level: Number(sp.level) || 0,
        description: { value: sp.description || '' },
      },
    })),
  ];

  const heroActor = {
    name: hero.name || 'Mira',
    type: 'character',
    system: {
      abilities,
      attributes: {
        hp: { value: finiteOr(hero.hp, 10), max: finiteOr(hero.maxHp, 10) },
        ac: { value: finiteOr(state.armorClass, 10) },
      },
      details: {
        biography: { value: hero.description || '' },
        race: hero.race || 'Kitsune',
        background: hero.background || '',
      },
      currency: { gp: Number(state.resources?.gold) || 0 },
    },
    items,
  };

  const npcActors = (state.codex?.npcs || [])
    .filter(n => n?.name)
    .map(n => ({
      name: n.name,
      type: 'npc',
      system: {
        details: {
          biography: { value: n.description || '' },
          type: { value: 'humanoid' },
        },
      },
    }));

  const chroniclePages = (state.history || [])
    .filter(e => e?.type === 'narration' || e?.type === 'action')
    .slice(-60)
    .map((e, idx) => ({
      name: `${e.type === 'narration' ? 'Scene' : 'Action'} ${idx + 1} (T${e.turn || 0})`,
      type: 'text',
      text: { content: e.text || '', format: 1 },
    }));

  const locationPages = Object.values(state.worldGraph?.nodes || {})
    .filter(n => n?.name && n.status !== 'unseen')
    .map(n => ({
      name: n.name,
      type: 'text',
      text: { content: `${n.summary || ''}\nLandmarks: ${(n.landmarks || []).join(', ')}`, format: 1 },
    }));

  const journal = [
    { name: 'Session Chronicle', pages: chroniclePages },
    { name: 'Known Locations', pages: locationPages },
  ];
  if (state.seasonalArc?.title) {
    journal.push({
      name: `Seasonal Arc — ${state.seasonalArc.title}`,
      pages: [
        {
          name: state.seasonalArc.title,
          type: 'text',
          text: { content: `${state.seasonalArc.summary || ''}\n\nEndgame: ${state.seasonalArc.endgame || ''}`, format: 1 },
        },
      ],
    });
  }

  const json = {
    schema: 'arcane-text-foundry-v1',
    system: 'dnd5e',
    exportedAt: new Date().toISOString(),
    campaign: {
      title: state.story?.title || 'Arcane Text',
      location: state.currentLocation || 'Aurelia Crossing',
      day: state.day || 1,
      turn: state.turn || 0,
      roleMode: state.roleMode || 'player',
    },
    actors: [heroActor, ...npcActors],
    journal,
  };

  return {
    json,
    text: JSON.stringify(json, null, 2),
    filename: `${slugify(hero.name || 'campaign', 'campaign')}-foundry-dnd5e.json`,
  };
}
