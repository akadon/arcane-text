// --- Animated Dice Roller ------------------------------------------------

/**
 * Roll a single die with a simulated animation delay, returning a promise
 * that resolves once the "animation" is complete.
 *
 * @param {number} sides Number of sides on the die (default 20).
 * @returns {Promise<{sides: number, result: number, animationDuration: number}>}
 */
export function rollDiceAnimated(sides = 20) {
  const animationDuration = 200 + Math.floor(Math.random() * 201); // 200-400ms

  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        sides,
        result: 1 + Math.floor(Math.random() * sides),
        animationDuration,
      });
    }, animationDuration);
  });
}

/**
 * Roll multiple dice with staggered animation delays so they feel like a
 * real handful hitting the table one after another.
 *
 * @param {number} count Number of dice to roll.
 * @param {number} sides Sides per die (default 20).
 * @returns {Promise<Array<{sides: number, result: number, animationDuration: number}>>}
 */
export function rollMultipleAnimated(count, sides = 20) {
  const rolls = [];
  const stagger = 80; // ms between each die

  for (let i = 0; i < count; i++) {
    rolls.push(
      new Promise((resolve) => {
        const delay = 200 + Math.floor(Math.random() * 201) + i * stagger;
        setTimeout(() => {
          resolve({
            sides,
            result: 1 + Math.floor(Math.random() * sides),
            animationDuration: delay,
          });
        }, delay);
      }),
    );
  }

  return Promise.all(rolls);
}
