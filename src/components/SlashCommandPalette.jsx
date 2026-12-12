import { useGame } from '../context/GameContext';

const ALL_COMMANDS = {
  combat: [
    { cmd: '/attack', desc: 'Roll d20 + attack with your weapon', hint: 'd20' },
    { cmd: '/defend', desc: 'Take a defensive stance (+2 AC)', hint: '' },
    { cmd: '/dodge', desc: 'Impose disadvantage on attacks vs you', hint: 'dex' },
    { cmd: '/disengage', desc: 'Move without opportunity attacks', hint: '' },
    { cmd: '/dash', desc: 'Double movement this turn', hint: '' },
    { cmd: '/help', desc: 'Grant advantage to ally\'s next attack', hint: '' },
    { cmd: '/flee', desc: 'Run from danger', hint: 'dex' },
    { cmd: '/cast', desc: 'Cast a spell (e.g. /cast Fire Bolt)', hint: 'spell' },
    { cmd: '/ready', desc: 'Ready an action with a trigger', hint: '' },
    { cmd: '/use item', desc: 'Use an item from inventory', hint: '' },
    { cmd: '/oracle', desc: 'Ask a yes/no question of fate', hint: 'wis' },
  ],
  dialogue: [
    { cmd: '/persuade', desc: 'Start social combat to convince someone', hint: 'cha' },
    { cmd: '/ask about', desc: 'Ask about a topic', hint: '' },
    { cmd: '/tell', desc: 'Tell someone something', hint: '' },
    { cmd: '/intimidate', desc: 'Threaten or coerce', hint: 'str' },
    { cmd: '/lie', desc: 'Deceive someone', hint: 'cha' },
    { cmd: '/bargain', desc: 'Negotiate a deal', hint: 'cha' },
    { cmd: '/leave', desc: 'End the conversation', hint: '' },
    { cmd: '/oracle', desc: 'Ask a yes/no question of fate', hint: 'wis' },
  ],
  exploration: [
    { cmd: '/search', desc: 'Search the area carefully', hint: 'wis' },
    { cmd: '/examine', desc: 'Look closer at something', hint: 'int' },
    { cmd: '/go to', desc: 'Travel to a location', hint: '' },
    { cmd: '/talk to', desc: 'Speak to someone nearby', hint: '' },
    { cmd: '/sneak', desc: 'Move stealthily', hint: 'dex' },
    { cmd: '/use item', desc: 'Use an item from inventory', hint: '' },
    { cmd: '/frame', desc: 'Frame the next scene', hint: '' },
    { cmd: '/search for traps', desc: 'Check area for traps', hint: 'wis' },
    { cmd: '/disarm', desc: 'Disarm a detected trap', hint: 'dex' },
  ],
  downtime: [
    { cmd: '/rest', desc: 'Rest and recover HP', hint: '' },
    { cmd: '/craft', desc: 'Craft an item from materials', hint: 'int' },
    { cmd: '/downtime', desc: 'Start a downtime activity', hint: '' },
    { cmd: '/prepare', desc: 'Prepare or unprepare a spell', hint: '' },
    { cmd: '/spells', desc: 'View spellbook and slots', hint: '' },
    { cmd: '/train', desc: 'Train to improve skills', hint: '' },
    { cmd: '/talk to', desc: 'Speak to a companion', hint: '' },
    { cmd: '/lore', desc: 'View discovered lore fragments', hint: '' },
  ],
  general: [
    { cmd: '/inspect', desc: 'Inspect your character or inventory', hint: '' },
    { cmd: '/map', desc: 'Open the world map', hint: 'M' },
    { cmd: '/journal', desc: 'Open the journal', hint: 'J' },
    { cmd: '/goal', desc: 'Set a goal for your character', hint: '' },
    { cmd: '/goals', desc: 'View your active goals', hint: '' },
    { cmd: '/relations', desc: 'Check NPC relationships and favorability', hint: '' },
    { cmd: '/factions', desc: 'View active factions and their goals', hint: '' },
    { cmd: '/explore', desc: 'Generate and explore a hex world map', hint: '' },
    { cmd: '/explore [dir]', desc: 'Travel north/south/east/west on hex map', hint: '' },
    { cmd: '/encounter [env]', desc: 'Generate CR-balanced encounter (forest, dungeon, etc.)', hint: '' },
    { cmd: '/harvest [monster]', desc: 'Harvest parts from a defeated monster', hint: '' },
    { cmd: '/mood [type]', desc: 'Set narrative mood: epic, grim, lighthearted, tense, mysterious, heroic', hint: '' },
    { cmd: '/currency [name]', desc: 'Rename currency for your setting', hint: '' },
    { cmd: '/place [environment]', desc: 'Generate and visit a new place', hint: '' },
    { cmd: '/content [places|items|curses|stories]', desc: 'Browse the content library', hint: '' },
    { cmd: '/shop', desc: 'Browse a local shop', hint: '' },
    { cmd: '/buy [item]', desc: 'Buy an item from the shop', hint: '' },
    { cmd: '/sell [item]', desc: 'Sell an item from your inventory', hint: '' },
    { cmd: '/dice d20', desc: 'Roll a d20', hint: '' },
    { cmd: '/dice 2d6', desc: 'Roll 2d6', hint: '' },
    { cmd: '/save', desc: 'Save your game', hint: 'Ctrl+S' },
    { cmd: '/help', desc: 'Show help and shortcuts', hint: '' },
    { cmd: '/hint', desc: 'Get a hint when stuck', hint: 'Ctrl+H' },
    { cmd: '/achievements', desc: 'View achievements', hint: 'Ctrl+A' },
    { cmd: '/illustrate', desc: 'Generate a scene illustration prompt', hint: '' },
  ],
};

export default function SlashCommandPalette({ filter, onSelect, selectedIdx }) {
  const { state } = useGame();
  const sceneType = state.sceneType || 'exploration';

  const sceneCommands = ALL_COMMANDS[sceneType] || ALL_COMMANDS.exploration;
  const allCommands = [...sceneCommands, ...ALL_COMMANDS.general];

  const q = filter.replace(/^\//, '').toLowerCase();
  const filtered = q.length === 0
    ? allCommands
    : allCommands.filter(c => c.cmd.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q));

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

export { ALL_COMMANDS };
