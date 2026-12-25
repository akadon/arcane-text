const FAMILIES = [
  { name: 'Chained', tag: 'chain' },
  { name: 'Collared', tag: 'collar' },
  { name: 'Mirrored', tag: 'mirror' },
  { name: 'Beastbound', tag: 'beast' },
  { name: 'Feywrought', tag: 'fey' },
  { name: 'Divine', tag: 'divine' },
  { name: 'Voidtouched', tag: 'void' },
  { name: 'Bloodsworn', tag: 'blood' },
  { name: 'Gravebound', tag: 'grave' },
  { name: 'Rosewrought', tag: 'rose' },
  { name: 'Masked', tag: 'mask' },
  { name: 'Moonlit', tag: 'moon' },
  { name: 'Thorned', tag: 'thorn' },
  { name: 'Hearthbound', tag: 'hearth' },
  { name: 'Wild', tag: 'wild' },
  { name: 'Clockwork', tag: 'clockwork' },
  { name: 'Serpentine', tag: 'serpent' },
  { name: 'Draconic', tag: 'dragon' },
  { name: 'Dreaming', tag: 'dream' },
  { name: 'Ashen', tag: 'ash' },
];

const THEMES = [
  {
    key: 'slavery', tags: ['slavery', 'obedience', 'ownership'], words: ['Yoke', 'Collar', 'Chain'],
    description: 'The bearer is bound to a chosen master; direct commands from the holder are hard to disobey, and the bond tightens when the bearer resists.',
    warning: 'A faint chain-rattle follows the item.',
    effectPool: ['binding', 'disadvantage', 'rest_save'], ability: 'wis', damageType: 'psychic',
    aiPrompt: 'The curse binds the bearer to {master}; commands spoken by the holder carry weight. The bond tightens when {trigger} happens. Removal requires {removal}.',
    hooks: ['The holder can feel when the bearer is afraid.', 'A previous bearer still obeys from beyond the grave.'],
  },
  {
    key: 'feminization', tags: ['feminization', 'transformation', 'presentation'], words: ['Rose', 'Veil', 'Bloom'],
    description: 'The curse gradually reshapes the bearer’s presentation toward a chosen form; reflection, voice and clothing change first, while the bearer’s core self remains their own.',
    warning: 'Your reflection smiles a moment late.',
    effectPool: ['disadvantage', 'ac', 'rest_save'], ability: 'cha', damageType: 'psychic',
    aiPrompt: 'The curse slowly shifts the bearer’s presentation toward {form}. Reflections and voice change first; the bearer keeps their own identity. It advances when {trigger} happens. Removal: {removal}.',
    hooks: ['A tailor recognizes the changing shape before the bearer does.', 'The reflection has started giving fashion advice.'],
  },
  {
    key: 'feral', tags: ['feral', 'beast', 'instinct'], words: ['Fang', 'Claw', 'Howl'],
    description: 'Animal instinct rises. Under stress the bearer gains bestial features and struggles with language, but retains their memories and bonds.',
    warning: 'You smell wet fur when no animal is near.',
    effectPool: ['kill_save', 'disadvantage', 'rest_save'], ability: 'int', damageType: 'psychic',
    aiPrompt: 'The curse awakens a feral instinct tied to {beast}. Under {trigger} the bearer gains a bestial feature and struggles to speak. They remain themselves. Removal: {removal}.',
    hooks: ['Dogs now defer to the bearer or growl.', 'A hunter mistakes the bearer for game.'],
  },
  {
    key: 'partial_transformation', tags: ['partial_transformation', 'transformation', 'body'], words: ['Mark', 'Scale', 'Thorn'],
    description: 'One visible feature changes whenever the curse stirs; stress or moonlight makes the change spread before it recedes.',
    warning: 'A patch of skin has changed texture.',
    effectPool: ['ac', 'rest_save', 'disadvantage'], ability: 'con', damageType: 'necrotic',
    aiPrompt: 'One feature becomes {feature} when {trigger} occurs, then recedes. The change spreads under stress and never fully hides. Removal: {removal}.',
    hooks: ['A healer offers to study the change, for a price.', 'The changed feature reacts to something the bearer carries.'],
  },
  {
    key: 'pet', tags: ['pet', 'obedience', 'companion'], words: ['Collar', 'Bell', 'Leash'],
    description: 'The bearer feels a pull toward a chosen companion, cannot willingly stray far, and responds strongly to praise, treats and commands.',
    warning: 'A small bell rings when you try to leave.',
    effectPool: ['binding', 'disadvantage', 'rest_save'], ability: 'wis', damageType: 'psychic',
    aiPrompt: 'The bearer is bound to {master} as a loyal companion; they cannot willingly stray far and respond to praise and commands. The pull grows when {trigger}. Removal: {removal}.',
    hooks: ['The bell rings for the companion, not the bearer.', 'A stranger offers the bearer a treat and expects obedience.'],
  },
  {
    key: 'obedience', tags: ['obedience', 'command', 'compulsion'], words: ['Command', 'Sigil', 'Whisper'],
    description: 'A voice repeats a command the bearer cannot quite name; resisting it costs clarity and sleep.',
    warning: 'You hear your own voice giving orders.',
    effectPool: ['disadvantage', 'rest_save', 'binding'], ability: 'wis', damageType: 'psychic',
    aiPrompt: 'A repeating command ({command}) pulls at the bearer. Resisting costs {cost}. The voice becomes clearer when {trigger}. Removal: {removal}.',
    hooks: ['Someone else can hear the command.', 'The command changes when the bearer obeys.'],
  },
  {
    key: 'beast_mark', tags: ['beast', 'mark', 'transformation'], words: ['Claw', 'Hide', 'Antler'],
    description: 'A mark of a beast spreads across the skin; animals treat the bearer as kin or rival, and the mark aches near its kin.',
    warning: 'You find claw marks where you slept.',
    effectPool: ['kill_save', 'ac', 'disadvantage'], ability: 'wis', damageType: 'psychic',
    aiPrompt: 'A mark of {beast} spreads across the bearer. Animals react as kin or rival. It aches near {trigger}. Removal: {removal}.',
    hooks: ['The mark matches a local legend.', 'A beast-marked NPC recognizes the bearer as a rival.'],
  },
  {
    key: 'mirror_self', tags: ['mirror', 'identity', 'doppelganger'], words: ['Mirror', 'Twin', 'Reflection'],
    description: 'A reflection acts independently, wants something the bearer wants, and can speak when the bearer sleeps.',
    warning: 'Your reflection is one breath behind.',
    effectPool: ['rest_save', 'disadvantage', 'dawn_damage'], ability: 'cha', damageType: 'psychic',
    aiPrompt: 'A reflection with its own goal ({goal}) mirrors the bearer. It can speak while the bearer sleeps and acts when {trigger}. Removal: {removal}.',
    hooks: ['Someone has met the reflection and believes it is the bearer.', 'The reflection leaves messages in mirrors.'],
  },
  {
    key: 'vow', tags: ['vow', 'binding', 'oath'], words: ['Oath', 'Vow', 'Seal'],
    description: 'The bearer swore an oath they no longer remember; breaking it brings a visible mark and a run of bad luck.',
    warning: 'The old words feel heavy in your mouth.',
    effectPool: ['binding', 'rest_save', 'dawn_damage'], ability: 'wis', damageType: 'psychic',
    aiPrompt: 'The bearer is bound by an oath ({oath}). Breaking it brings {punishment}. The oath can be fulfilled or broken at {removal}.',
    hooks: ['A witness to the oath is still alive.', 'The oath names a person the bearer has not met.'],
  },
  {
    key: 'hunger', tags: ['hunger', 'feeding', 'appetite'], words: ['Hunger', 'Maw', 'Feast'],
    description: 'The bearer craves a strange substance; going without leaves them hollow, and indulging leaves a visible stain.',
    warning: 'You wake with the taste of ashes.',
    effectPool: ['dawn_damage', 'kill_save', 'rest_save'], ability: 'con', damageType: 'necrotic',
    aiPrompt: 'The bearer craves {substance}. Going without brings {consequence}; indulging draws attention. Removal: {removal}.',
    hooks: ['A cook knows exactly what the bearer craves.', 'The craving changes after a kill.'],
  },
  {
    key: 'nightmare', tags: ['nightmare', 'sleep', 'dream'], words: ['Dream', 'Sleep', 'Bell'],
    description: 'Sleep brings the same vision; the bearer wakes exhausted unless a difficult condition is met.',
    warning: 'You remember drowning, though you never left the bed.',
    effectPool: ['rest_save', 'disadvantage', 'dawn_damage'], ability: 'wis', damageType: 'psychic',
    aiPrompt: 'Each sleep brings {vision}; the bearer wakes exhausted unless {condition}. Removal: {removal}.',
    hooks: ['Someone else appears in the dream.', 'The dream shows a place the bearer has never visited.'],
  },
  {
    key: 'greed', tags: ['greed', 'gold', 'temptation'], words: ['Coin', 'Tithe', 'Hoard'],
    description: 'The curse takes a tithe at each dawn and whispers that one more coin will fix everything.',
    warning: 'A coin-sized stain that never polishes out.',
    effectPool: ['dawn_gold', 'disadvantage', 'ac'], ability: 'wis', damageType: 'necrotic',
    aiPrompt: 'At each dawn the curse takes {tithe} in gold. It whispers that {goal} can be bought. Removal: {removal}.',
    hooks: ['A creditor arrives with a ledger in the bearer’s name.', 'The stolen coins reappear in someone else’s purse.'],
  },
  {
    key: 'whispers', tags: ['whispers', 'truth', 'madness'], words: ['Whisper', 'Echo', 'Truth'],
    description: 'A voice tells the bearer secrets; it is often right and never kind, and it grows louder in silence.',
    warning: 'A voice you cannot quite hear speaks when the room is quiet.',
    effectPool: ['disadvantage', 'rest_save', 'dawn_damage'], ability: 'int', damageType: 'psychic',
    aiPrompt: 'A voice whispers {truth} to the bearer. It is often right and never kind, and grows louder when {trigger}. Removal: {removal}.',
    hooks: ['The voice knows a secret about a party member.', 'Silencing the room makes the voice scream.'],
  },
  {
    key: 'shadow', tags: ['shadow', 'haunting', 'darkness'], words: ['Shadow', 'Shade', 'Dusk'],
    description: 'The bearer’s shadow moves on its own, hungers for something, and returns stronger each time it is fed.',
    warning: 'Your shadow lags behind in candlelight.',
    effectPool: ['dawn_damage', 'kill_save', 'disadvantage'], ability: 'wis', damageType: 'necrotic',
    aiPrompt: 'The bearer’s shadow moves independently and hungers for {target}. It grows when {trigger}. Removal: {removal}.',
    hooks: ['The shadow has been seen in another room.', 'A child says the shadow waved first.'],
  },
  {
    key: 'bloom', tags: ['bloom', 'nature', 'growth'], words: ['Bloom', 'Thorn', 'Root'],
    description: 'Roots and blossoms grow beneath the skin; they bloom when the bearer feels strong emotion and leave seeds behind.',
    warning: 'A flower opens in your footprint.',
    effectPool: ['ac', 'rest_save', 'dawn_damage'], ability: 'con', damageType: 'poison',
    aiPrompt: 'Roots and blossoms grow beneath the bearer’s skin and bloom when {trigger}. The bloom leaves {mark} behind. Removal: {removal}.',
    hooks: ['A druid recognizes the bloom as a warning.', 'The flowers only grow where the bearer has bled.'],
  },
];

function makeEffect(kind, familyIndex, themeIndex) {
  switch (kind) {
    case 'binding':
      return { kind: 'binding' };
    case 'ac':
      return { kind: 'ac', value: -(1 + ((familyIndex + themeIndex) % 2)) };
    case 'disadvantage':
      return { kind: 'disadvantage', ability: THEMES[themeIndex].ability || 'wis' };
    case 'rest_save':
      return { kind: 'rest_save', ability: 'wis', dc: 12 + (familyIndex % 3), condition: 'exhausted' };
    case 'kill_save':
      return { kind: 'kill_save', ability: 'wis', dc: 12, dice: '2d6', damageType: THEMES[themeIndex].damageType || 'psychic' };
    case 'dawn_gold':
      return { kind: 'dawn_gold', dice: familyIndex % 2 ? '1d6' : '1d10' };
    case 'dawn_damage':
      return { kind: 'dawn_damage', dice: familyIndex % 2 ? '1d4' : '1d6', damageType: THEMES[themeIndex].damageType || 'necrotic' };
    default:
      return { kind: 'rest_save', ability: 'wis', dc: 13, condition: 'exhausted' };
  }
}

const usedNames = new Set();

export const CURSE_CATALOG = FAMILIES.flatMap((family, familyIndex) =>
  THEMES.map((theme, themeIndex) => {
    const word = theme.words[(familyIndex + themeIndex) % theme.words.length];
    let name = `${family.name} ${word}`;
    if (usedNames.has(name)) name = `${name} of ${theme.key.replace(/_/g, ' ')}`;
    usedNames.add(name);

    const effectKind = theme.effectPool[(familyIndex + themeIndex) % theme.effectPool.length];
    const effect = makeEffect(effectKind, familyIndex, themeIndex);
    const severity = effectKind === 'binding' ? 3 : effectKind === 'ac' ? 2 : effectKind === 'dawn_gold' ? 1 : 2;

    return {
      id: `curse_${theme.key}_${family.tag}`,
      name,
      family: family.name,
      familyTag: family.tag,
      theme: theme.key,
      tags: [...new Set([theme.key, ...theme.tags, family.tag])],
      description: `${family.name} mark: ${theme.description}`.replace(/\s+/g, ' ').trim(),
      warning: theme.warning,
      effect,
      severity,
      removal: `Remove Curse, a temple rite, or {removal}`,
      duration: effectKind === 'binding' ? 'until removed' : 'persistent',
      placeholders: ['{master}', '{form}', '{beast}', '{trigger}', '{feature}', '{command}', '{cost}', '{goal}', '{oath}', '{punishment}', '{substance}', '{consequence}', '{vision}', '{condition}', '{tithe}', '{truth}', '{target}', '{mark}', '{removal}'],
      aiPrompt: theme.aiPrompt,
      hooks: theme.hooks,
      contentTags: ['roleplay', 'curse', 'optional-theme', theme.key],
      count: 1,
    };
  })
);

export function getRandomCurse({ theme, tag, severity } = {}, random = Math.random) {
  let pool = CURSE_CATALOG;
  if (theme) pool = pool.filter(curse => curse.theme === String(theme).toLowerCase());
  if (tag) pool = pool.filter(curse => curse.tags.includes(String(tag).toLowerCase()));
  if (severity) pool = pool.filter(curse => curse.severity === Number(severity));
  if (pool.length === 0) pool = CURSE_CATALOG;
  return pool[Math.floor(random() * pool.length)];
}

export function searchCurses(query = '') {
  const q = String(query).toLowerCase();
  if (!q) return CURSE_CATALOG;
  return CURSE_CATALOG.filter(curse =>
    `${curse.name} ${curse.description} ${curse.warning} ${curse.tags.join(' ')} ${curse.aiPrompt}`.toLowerCase().includes(q)
  );
}
