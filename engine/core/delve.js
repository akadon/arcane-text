import { scene, option, home, port, camp } from './guided-scenes';

// The entrance is shared with the atlas. The room index, prize and remaining
// rope are ordinary campaign flags, so replay, saves and undo use the same path.
const rooms = [
  ['The bell stair', 'A chain of silver bells hangs across the stair. A sleeping warden breathes on the other side.', 'Muffle the bells', 'stealth', 'Unhook the clappers', 'sleight_of_hand'],
  ['The ferryman', 'An empty boat noses up to the landing. Its oars move only when you speak a name.', 'Read the names on the pier', 'investigation', 'Call the ferryman’s ghost', 'religion'],
  ['The ivory bridge', 'A broken span crosses a shaft full of pale wings. The far end is beginning to crumble.', 'Rig a safety line', 'survival', 'Vault the gap', 'athletics'],
  ['The listening door', 'A stone mouth whispers your last words back to you. Its brass tongue hides a key.', 'Find the false note', 'insight', 'Charm the mouth', 'persuasion'],
  ['The star mill', 'Two grinding moons turn on a common axle. Between them you glimpse a spiral of blue glass.', 'Chart the turning gears', 'perception', 'Slip between the moons', 'acrobatics'],
  ['The last light', 'The vault opens on a flame suspended in ice. Six shadows turn towards you.', 'Trace the binding rune', 'arcana', 'Command the shadows', 'intimidation'],
];
const descent = option('Enter the six-floor rift', 'enter the rift');
const extract = option('Bank shards and leave', 'extract from the rift');
const leave = option('Pull the emergency rope · keep half', 'pull the emergency rope');
const onwards = option('Risk the next floor', 'descend deeper');
const inspect = option('Read the portal markings', 'inspect the portal');
const outside = [home, port, camp];

function progress(step, shards, rope, torch = 6) {
  return [
    { key: 'rift_step', value: step },
    { key: 'rift_shards', value: shards },
    { key: 'rift_rope', value: rope },
    { key: 'rift_torch', value: Math.max(0, torch) },
  ];
}

// Odd steps are rooms. Even steps after floors 2, 4 and 6 are safe landings.
function describe(step, shards, rope, lead = '', torch = 6) {
  const floor = Math.ceil(step / 2);
  const torchTag = torch <= 1 ? ' · torch guttering' : ` · torch ${torch}`;
  const title = `Floor ${floor} of 6 · ${shards} shards · ${rope} rope left${torchTag}`;
  const changes = { flags: progress(step, shards, rope, torch) };
  if (step % 2 === 0) {
    const next = floor === 6 ? home : onwards;
    return scene(`${lead}${title}\n\nA portal burns in the rock. Bank your haul here for ${shards * 3} gp. ${floor === 6 ? 'Beyond the arch is daylight. The rift ends here.' : 'Beyond the arch, the stair keeps falling.'}`,
      [extract, next, inspect], changes);
  }
  const [name, text, safe, skill, risky, riskSkill] = rooms[floor - 1];
  return scene(`${lead}${title}\n\n${name}. ${text}\n\nA miss costs one length of rope. If it snaps, you escape with half your shards.`,
    [option(`${safe} · 2 shards`, `${safe} on floor ${floor}`, skill, 9 + floor),
      option(`${risky} · 5 shards`, `${risky} on floor ${floor}`, riskSkill, 13 + floor), leave], changes);
}

export function resolveDelve(draft) {
  const state = draft.draftState || draft.committedState;
  const cmd = draft.command.trim().toLowerCase();
  const flags = state.flags || {};
  const step = Number(flags.rift_step) || 0;
  if (flags.rift_closed) {
    return scene('The rift has sealed. A line of blue glass marks the spot where you came back to daylight.', outside);
  }
  if (!Number.isInteger(step) || step < 1 || step > 12) {
    if (cmd === descent.command || cmd === 'delve') return describe(1, 0, 3);
    return scene('A spiral stair winds down through the crypt. A guide offers three lengths of rope. “Six floors. Cash out at the second, fourth or sixth. Leave by the rope and you keep half.”', [descent, home, port]);
  }

  const shards = Math.max(0, Math.min(30, Number(flags.rift_shards) || 0));
  const rope = Math.max(1, Math.min(3, Number(flags.rift_rope) || 1));
  const landing = step % 4 === 0;
  const finish = (emergency) => {
    const kept = emergency ? Math.floor(shards / 2) : shards;
    const gold = kept * 3;
    const exit = emergency ? 'The rescue line whips you back to the surface. Half your haul falls into the dark.' : 'You step through the portal with your prize.';
    return scene(`${exit} The guide buys ${kept} shards for ${gold} gp. Your gear is safe. The stair seals behind you.`, outside, {
      gold, flags: [{ key: 'rift_closed', value: true }, ...progress(0, 0, 0)],
    });
  };
  if (landing) {
    if (cmd === extract.command || cmd === 'extract' || (step === 12 && (cmd === home.command || cmd.includes('aurelia')))) {
      return finish(false);
    }
    if (step < 12 && cmd === onwards.command) return describe(step + 1, shards, rope);
    return describe(step, shards, rope, cmd === inspect.command
      ? 'Three gold pieces for each shard, the runes promise. The portal only opens once.\n\n' : '');
  }

  if (cmd === leave.command || cmd === 'retreat') return finish(true);
  const floor = (step + 1) / 2;
  const room = rooms[floor - 1];
  const risk = cmd === `${room[4]} on floor ${floor}`.toLowerCase();
  const safe = cmd === `${room[2]} on floor ${floor}`.toLowerCase();
  if ((!safe && !risk) || !draft.check) return describe(step, shards, rope, 'Choose how to cross, or use your rope to leave.\n\n');
  const success = draft.check.success;
  if (!success && rope <= 1) return finish(true);
  const gain = success ? (risk ? 5 : 2) : 0;
  const lead = success ? `You make it across and pocket ${gain} shards.` : 'The rope catches you. One length frays away as you climb to safety.';
  return describe(step + (floor % 2 ? 2 : 1), shards + gain, rope - (success ? 0 : 1), `${lead}\n\n`);
}
