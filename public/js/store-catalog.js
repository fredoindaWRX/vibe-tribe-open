// The station store: things members buy with Vibe Credits and wear. Shared by the server (prices, ownership) and the
// client (store, wardrobe, and how each item is drawn on the avatar). Four slots, one item each:
//   outfit (the plating colours), hat, acc (back and neck) and badge (the chest).
// Brand drops are made from the businesses on the station: every approved room gets a chest badge and a cap in its
// own colours with its own name, the way brands sell clothing for players' avatars in other apps.
export const SLOTS = ['outfit', 'hat', 'acc', 'badge'];
export const SLOT_LABEL = { outfit: 'Outfits', hat: 'Hats', acc: 'Back and neck', badge: 'Badges' };

export const STORE = [
  { id: 'o_navy', slot: 'outfit', name: 'Station Navy', price: 40, main: '#2B3F66', trim: '#C9D3E0' },
  { id: 'o_sunset', slot: 'outfit', name: 'Sunset Orange', price: 40, main: '#E8743B', trim: '#3A2A22' },
  { id: 'o_mint', slot: 'outfit', name: 'Mint Lab', price: 40, main: '#7FD6B8', trim: '#F4F1E9' },
  { id: 'o_forest', slot: 'outfit', name: 'Forest Ranger', price: 50, main: '#4F7A4A', trim: '#C9A46A' },
  { id: 'o_graph', slot: 'outfit', name: 'Graphite', price: 60, main: '#3A3F46', trim: '#F2C06B' },
  { id: 'o_arctic', slot: 'outfit', name: 'Arctic White', price: 60, main: '#EEF2F5', trim: '#5FB3FF' },
  { id: 'o_crimson', slot: 'outfit', name: 'Crimson Racer', price: 80, main: '#B3263B', trim: '#16181C' },
  { id: 'o_rose', slot: 'outfit', name: 'Rose Gold', price: 120, main: '#D9A08B', trim: '#F6E3D6', metal: 0.7 },
  { id: 'h_cap', slot: 'hat', name: 'Ball cap', price: 50, shape: 'cap', color: '#2B3F66' },
  { id: 'h_beanie', slot: 'hat', name: 'Knit beanie', price: 45, shape: 'beanie', color: '#C94F3D' },
  { id: 'h_bucket', slot: 'hat', name: 'Bucket hat', price: 55, shape: 'bucket', color: '#C9B48A' },
  { id: 'h_phones', slot: 'hat', name: 'Studio headphones', price: 90, shape: 'phones', color: '#22262C' },
  { id: 'h_top', slot: 'hat', name: 'Top hat', price: 120, shape: 'top', color: '#16181C' },
  { id: 'h_halo', slot: 'hat', name: 'Halo ring', price: 300, shape: 'halo', color: '#F2C06B' },
  { id: 'a_lanyard', slot: 'acc', name: 'Station ID lanyard', price: 0, shape: 'lanyard', color: '#72C6BD' },
  { id: 'a_scarf', slot: 'acc', name: 'Wool scarf', price: 40, shape: 'scarf', color: '#C94F3D' },
  { id: 'a_pack', slot: 'acc', name: 'Day pack', price: 70, shape: 'pack', color: '#4F7A4A' },
  { id: 'a_jet', slot: 'acc', name: 'Jet pack', price: 250, shape: 'jet', color: '#9AA3AD' },
];

const initials = name => (String(name).match(/[A-Za-z0-9]+/g) || ['?']).slice(0, 2).map(w => w[0]).join('').toUpperCase();
// rooms: approved rooms ({id, slug, name, colors})
export function brandItems(rooms = []) {
  const out = [];
  for (const r of rooms) {
    if (!r?.id || !r.name) continue;
    const key = r.id.replace(/^r_/, '').slice(0, 10), primary = r.colors?.primary || '#F2C06B', accent = r.colors?.accent || '#72C6BD';
    const brand = { slug: r.slug, name: r.name, primary, accent, mark: initials(r.name) };
    out.push({ id: `b${key}t`, slot: 'badge', name: `${r.name} badge`, price: 30, shape: 'badge', color: primary, brand });
    out.push({ id: `b${key}c`, slot: 'hat', name: `${r.name} cap`, price: 60, shape: 'cap', color: primary, brand });
  }
  return out;
}

// a look is stored and sent as "outfit|hat|acc|badge" (empty = nothing in that slot)
export const lookCode = look => SLOTS.map(s => (look && look[s]) || '').join('|');
export const parseLook = code => { const p = String(code || '').split('|'); return Object.fromEntries(SLOTS.map((s, i) => [s, p[i] || ''])); };
