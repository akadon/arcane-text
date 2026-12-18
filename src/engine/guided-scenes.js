export function scene(text, choices, changes = {}) {
  const block = '```';
  return `${text}\n\n${block}json\n${JSON.stringify({ ...changes, choices })}\n${block}`;
}

export function option(label, command, check = 'free', dc) {
  return { label, command, check, dc };
}

export const home = option('Return to the guild', 'travel to Aurelia Crossing');
export const crypt = option('Explore Hollowbone Crypts', 'travel to Hollowbone Crypts');
export const port = option('Follow Maren to Vespera', 'travel to Vespera Port');
export const camp = option('Make camp', 'rest');
