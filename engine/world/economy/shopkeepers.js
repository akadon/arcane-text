// --- Shopkeeper Generation ---
const SHOPKEEPER_NAMES = [
  'Garret', 'Myrtle', 'Tobias', 'Elara', 'Finnick', 'Bronwyn', 'Kaelen',
  'Sera', 'Orin', 'Mira', 'Durnan', 'Petra', 'Aldric', 'Yvaine', 'Corbin',
  'Lira', 'Harrick', 'Maeve', 'Thorn', 'Isla',
];

const SHOPKEEPER_PERSONALITIES = [
  { desc: 'grumpy veteran', opener: 'Make it quick.', closer: 'Don\'t break it.' },
  { desc: 'overly friendly merchant', opener: 'Welcome, friend! Come browse!', closer: 'Tell your friends about us!' },
  { desc: 'nervous bookkeeper', opener: 'Oh! A customer! I mean, hello.', closer: 'Please come again, if you want.' },
  { desc: 'cunning trader', opener: 'Everything has a price.', closer: 'A pleasure doing business.' },
  { desc: 'enthusiastic crafter', opener: 'Look at the craftsmanship!', closer: 'May it serve you well!' },
  { desc: 'mysterious collector', opener: 'I have things you won\'t find elsewhere.', closer: 'Until the stars align again.' },
  { desc: 'retired adventurer', opener: 'I used to wield one of these, you know.', closer: 'Stay sharp out there.' },
  { desc: 'distracted scholar', opener: 'Hmm? Oh, a customer. Right.', closer: 'Fascinating. Do come back.' },
];

export function generateShopkeeper(random = Math.random) {
  const name = SHOPKEEPER_NAMES[Math.floor(random() * SHOPKEEPER_NAMES.length)];
  const personality = SHOPKEEPER_PERSONALITIES[Math.floor(random() * SHOPKEEPER_PERSONALITIES.length)];
  return {
    name,
    personality: personality.desc,
    opener: personality.opener,
    closer: personality.closer,
    voice: `${personality.desc} named ${name}`,
  };
}
