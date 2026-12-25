const QUICK_COMMANDS = [
  { cmd: '/oracle', desc: 'Ask fate a yes/no question', hint: 'Ctrl+O' },
  { cmd: '/inventory', desc: 'Open your pack and review gear', hint: 'I' },
  { cmd: '/rest', desc: 'Make camp & recover HP/slots', hint: 'R' },
  { cmd: '/shop', desc: 'Trade at a local merchant', hint: '' },
  { cmd: '/cast', desc: 'Cast a prepared spell (e.g. /cast Fire Bolt)', hint: '' },
  { cmd: '/spells', desc: 'Open inline quick Spell Picker', hint: '' },
  { cmd: '/duel', desc: 'Open a formal Social Duel vs an NPC', hint: '' },
  { cmd: '/name', desc: 'Change your name without spending a turn', hint: 'New name' },
  { cmd: '/info', desc: 'Ask about the scene without taking a turn', hint: '' },
  { cmd: '/vow', desc: 'Swear a 10-box Ironsworn Vow (or /vow progress)', hint: '' },
  { cmd: '/goal', desc: 'Pin a personal wanderer goal', hint: '' },
  { cmd: '/mood [type]', desc: 'Shift tone: epic, grim, lighthearted, tense, mysterious', hint: '' },
  { cmd: '/frame', desc: 'Guide the tone of the next scene', hint: '' },
  { cmd: '/map', desc: 'Expand the Living World Atlas', hint: 'M' },
  { cmd: '/save', desc: 'Open manual save slots', hint: 'Ctrl+S' },
  { cmd: '/help', desc: 'Shortcuts & guide', hint: '?' },
];

export default function SlashCommandPalette({ filter, onSelect, selectedIdx }) {
  const q = String(filter || '').replace(/^\//, '').toLowerCase();
  const filtered = q.length === 0
    ? QUICK_COMMANDS
    : QUICK_COMMANDS.filter(c => c.cmd.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q));

  if (filtered.length === 0) return null;

  return (
    <div className="slash-palette">
      {filtered.map((c, i) => (
        <div
          key={c.cmd}
          className={`slash-item ${i === selectedIdx ? 'selected' : ''}`}
          onMouseDown={e => { e.preventDefault(); onSelect(c.cmd); }}
        >
          <span className="slash-cmd">{c.cmd}</span>
          <span className="slash-desc">{c.desc}</span>
          {c.hint && <span className="slash-hint">{c.hint}</span>}
        </div>
      ))}
    </div>
  );
}

export { QUICK_COMMANDS as ALL_COMMANDS };
