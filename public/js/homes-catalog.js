// Terrace homes members can buy with Vibe Credits (simulated, no real money). Shared by the server (prices, ids)
// and the browser (where each home stands). Pure data, no three.js.
//
// The ring follows the 1975 Stanford torus layout: six sections, homes and farms taking turns. Homes for sale sit
// on the four terrace steps up both walls of the three housing sections (0, 2 and 4); section 0 is Tribe Center's.
export const RING_R = 200;
export const RING_C = Math.PI * 2 * RING_R;
export const SECTION_L = RING_C / 6;
export const HOME_SECTIONS = [0, 2, 4];
export const PER_ROW = 4, SPACING = 14;
export const SECTION_NAMES = { 0: 'Tribe Center', 2: 'Lakeside', 4: 'Orchard Hill' };
export const PRICES = [120, 160, 200, 260]; // by terrace step: higher up, better view

export function homesCatalog() {
  const out = [];
  for (const sec of HOME_SECTIONS) for (const side of [1, -1]) for (let level = 0; level < 4; level++) for (let n = 0; n < PER_ROW; n++) {
    const x = sec * SECTION_L + (n - (PER_ROW - 1) / 2) * SPACING + (side > 0 ? 0 : SPACING / 2);
    out.push({
      id: `h${sec}${side > 0 ? 'n' : 's'}${level + 1}${n + 1}`,
      name: `${SECTION_NAMES[sec]}, ${side > 0 ? 'north' : 'south'} terrace ${level + 1}, home ${n + 1}`,
      section: sec, side, level: level + 1, price: PRICES[level],
      // flat ring coordinates (x round the ring, y up from the valley floor, z across): the roof of the home
      x: ((x % RING_C) + RING_C) % RING_C, h: 6 * (level + 1), z: (60 + 6 * level + 3.4) * side,
    });
  }
  return out;
}
