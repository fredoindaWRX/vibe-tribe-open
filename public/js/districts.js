// Trade districts. The business district around Tribe Center is split into streets by trade, so a business sits with
// others in its line of work: telecom on one row, health on another, the tech quarter right by the gate. The ten demo
// rooms already sit at the cells the brief gives them, and the streets are drawn so each one lands in its own trade.
// Cells are 16 m; Tribe Center is the 2x2 block x,z in [-1, 0].
export const DISTRICTS = {
  tech:      { name: 'Tech Quarter',     color: '#5FB3FF', at: [-1.2, -17.2] },
  history:   { name: 'History Walk',     color: '#C9A46A', at: [17.2, -17.2] },
  farm:      { name: 'Growers Lane',     color: '#8CC36A', at: [-17.2, -17.2] },
  phone:     { name: 'Telecom Row',      color: '#4FD1C5', at: [-17.2, -1.2] },
  health:    { name: 'Health Row',       color: '#6EE7A8', at: [17.2, -1.2] },
  media:     { name: 'Media Row',        color: '#FF7A59', at: [-17.2, 17.2] },
  creative:  { name: 'Design Row',       color: '#E879F9', at: [17.2, 17.2] },
  calm:      { name: 'Calm Row',         color: '#A7B7FF', at: [-1.2, 17.2] },
  web:       { name: 'Web Row',          color: '#38BDF8', at: [-1.2, 33.2] },
  community: { name: 'Community Square', color: '#F2C06B', at: [14.8, 30.8] },
};

// which trade's street a cell belongs to (null for Tribe Center itself)
export function districtOf(x, z) {
  if (x >= -1 && x <= 0 && z >= -1 && z <= 0) return null;
  if (z <= -2) return x <= -2 ? 'farm' : x >= 1 ? 'history' : 'tech';
  if (z === -1) return x <= -2 ? 'phone' : 'health';
  if (z === 0) return x <= -2 ? 'media' : 'creative';
  return x <= -1 ? (z === 1 ? 'calm' : 'web') : 'community';
}

// the open slot for a new room of this trade: the nearest free lot on its own street, else the nearest anywhere.
// `slots` is the world's open_slots list, already sorted nearest first.
export function slotFor(trade, slots = []) {
  return slots.find(s => districtOf(s.x, s.z) === trade) || slots[0] || null;
}
