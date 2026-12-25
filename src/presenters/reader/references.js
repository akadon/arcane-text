// Inline clickable reference parser (first-mention only per narration entry to reduce clutter)
function parseTextForReferences(text, inventory, codexNpcs, codexLocations, seenRefs = null) {
  if (!text || text.length < 3) return [{ type: 'text', text }];
  const segments = [];
  let remaining = text;

  const refs = [];
  for (const item of (inventory || [])) {
    if (item?.identified !== false && item?.name && item.name.length > 3) {
      refs.push({ text: item.name, type: 'item', data: item });
    }
  }
  for (const npc of (codexNpcs || [])) {
    if (npc.name && npc.name.length > 2) refs.push({ text: npc.name, type: 'npc', data: npc });
  }
  for (const loc of (codexLocations || [])) {
    if (loc.name && loc.name.length > 3) refs.push({ text: loc.name, type: 'location', data: loc });
  }

  refs.sort((a, b) => b.text.length - a.text.length);

  while (remaining.length > 0) {
    let earliestMatch = null;
    let earliestIdx = Infinity;

    for (const ref of refs) {
      const key = `${ref.type}:${ref.text.toLowerCase()}`;
      if (seenRefs && seenRefs.has(key)) continue;
      const idx = remaining.toLowerCase().indexOf(ref.text.toLowerCase());
      if (idx >= 0 && idx < earliestIdx) {
        earliestIdx = idx;
        earliestMatch = ref;
      }
    }

    if (earliestMatch) {
      if (earliestIdx > 0) {
        segments.push({ type: 'text', text: remaining.slice(0, earliestIdx) });
      }
      const refText = remaining.slice(earliestIdx, earliestIdx + earliestMatch.text.length);
      if (seenRefs) seenRefs.add(`${earliestMatch.type}:${earliestMatch.text.toLowerCase()}`);
      segments.push({ type: earliestMatch.type, text: refText, data: earliestMatch.data });
      remaining = remaining.slice(earliestIdx + earliestMatch.text.length);
    } else {
      segments.push({ type: 'text', text: remaining });
      break;
    }
  }

  return segments;
}

export { parseTextForReferences };
