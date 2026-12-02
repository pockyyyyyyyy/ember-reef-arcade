// The three upgrade cards offered between waves. drawUpgradeOffer picks three
// different upgrades at random; the player takes one with a click or keys 1-3.
import { UPGRADES } from './config.js';

/** Three different upgrades, drawn with `random`. */
export function drawUpgradeOffer(random) {
  const pool = UPGRADES.slice();
  const offer = [];
  for (let i = 0; i < 3 && pool.length > 0; i += 1) {
    const index = Math.floor(random() * pool.length);
    offer.push(pool.splice(index, 1)[0]);
  }
  return offer;
}
