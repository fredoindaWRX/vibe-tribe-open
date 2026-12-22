// Art-sheet PDF (pdf-lib, standard fonts). Generic sheet, or a room variant with the room's own fields.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { template } from './template.mjs';
import { config } from './env.mjs';

const W = 612, H = 792, M = 40;

function hex(h) {
  const n = parseInt(h.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}
const C = {
  canvas: hex(template.palette.canvas),
  outline: hex(template.palette.outline),
  signs: hex(template.palette.signs),
  screens: hex(template.palette.screens),
  shadows: hex(template.palette.shadows),
  panel: hex('#18202B'),
  panel2: hex('#1E2836'),
  muted: hex('#9AA8B6'),
  faint: hex('#2A3646'),
};

// Standard fonts only cover WinAnsi; map the few characters we use and drop the rest.
function safe(s) {
  return String(s ?? '')
    .replace(/[←-⇿]/g, '->').replace(/≤/g, '<=').replace(/≥/g, '>=')
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/−/g, '-')
    .replace(/[^\x20-\x7E -ÿ–—•…]/g, '');
}

function wrap(text, font, size, width) {
  const out = [];
  for (const para of safe(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      const t = line ? line + ' ' + word : word;
      if (font.widthOfTextAtSize(t, size) <= width || !line) line = t;
      else { out.push(line); line = word; }
    }
    out.push(line);
  }
  return out;
}

class Sheet {
  constructor(doc, fonts) {
    this.doc = doc;
    this.f = fonts;
  }
  page() {
    const p = this.doc.addPage([W, H]);
    p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: C.canvas });
    this.p = p;
    return p;
  }
  text(s, x, y, { size = 10, font = this.f.reg, color = C.outline } = {}) {
    this.p.drawText(safe(s), { x, y, size, font, color });
  }
  para(s, x, y, width, { size = 9, font = this.f.reg, color = C.outline, lead = 1.38 } = {}) {
    for (const line of wrap(s, font, size, width)) {
      this.text(line, x, y, { size, font, color });
      y -= size * lead;
    }
    return y;
  }
  label(s, x, y, color = C.signs) {
    this.text(s.toUpperCase(), x, y, { size: 7.5, font: this.f.bold, color });
  }
  panel(x, y, w, h, color = C.panel) {
    this.p.drawRectangle({ x, y, width: w, height: h, color, borderColor: C.faint, borderWidth: 0.6 });
  }
  line(x1, y1, x2, y2, color = C.outline, thickness = 1, dash) {
    this.p.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, color, thickness, dashArray: dash });
  }
  chips(items, x, y, width, { size = 8 } = {}) {
    // Pill-style list that wraps; returns the y below the last row.
    let cx = x, cy = y;
    for (const it of items) {
      const tw = this.f.mono.widthOfTextAtSize(it, size) + 10;
      if (cx + tw > x + width) { cx = x; cy -= size + 9; }
      this.p.drawRectangle({ x: cx, y: cy - 4, width: tw, height: size + 7, color: C.panel2, borderColor: C.faint, borderWidth: 0.5 });
      this.text(it, cx + 5, cy, { size, font: this.f.mono, color: C.outline });
      cx += tw + 4;
    }
    return cy - size - 10;
  }
  footer(n, total) {
    this.line(M, 30, W - M, 30, C.faint, 0.6);
    this.text('Vibe Tribe  ·  art sheet', M, 18, { size: 7.5, color: C.muted });
    const s = `${config.PUBLIC_URL}   ${n} / ${total}`;
    this.text(s, W - M - this.f.reg.widthOfTextAtSize(safe(s), 7.5), 18, { size: 7.5, color: C.muted });
  }
}

// Isometric 2:1 footprint diagram. Local metres -> page points.
function drawFootprint(s, cx, cy, k, room, box) {
  const P = (x, z) => ({ x: cx + (x - z) * k, y: cy - (x + z) * k / 2 });
  const L = (a, b, color, th, dash) => s.line(a.x, a.y, b.x, b.y, color, th, dash);
  const half = template.footprint.size_m / 2; // 8
  const [lo, hi] = template.footprint.local_range;

  // Grid every 2 m.
  for (let v = -half + 2; v < half; v += 2) {
    L(P(v, -half), P(v, half), C.faint, 0.5);
    L(P(-half, v), P(half, v), C.faint, 0.5);
  }
  // Clear edge (props live inside [-7, 7]).
  const ce = [P(lo, lo), P(hi, lo), P(hi, hi), P(lo, hi)];
  for (let i = 0; i < 4; i++) L(ce[i], ce[(i + 1) % 4], C.screens, 0.8, [3, 3]);
  // Back walls (light comes from upper left, so the back-left and back-right edges get a wall hint).
  const wallH = k * 3.2;
  const back = [P(-half, half), P(-half, -half), P(half, -half)];
  for (const pt of back) L(pt, { x: pt.x, y: pt.y + wallH }, C.shadows, 1);
  L({ x: back[0].x, y: back[0].y + wallH }, { x: back[1].x, y: back[1].y + wallH }, C.shadows, 1);
  L({ x: back[1].x, y: back[1].y + wallH }, { x: back[2].x, y: back[2].y + wallH }, C.shadows, 1);
  // Outer 16 m footprint.
  const o = [P(-half, -half), P(half, -half), P(half, half), P(-half, half)];
  for (let i = 0; i < 4; i++) L(o[i], o[(i + 1) % 4], C.outline, 1.6);
  // Centre cross + mainframe marker.
  L(P(-0.6, 0), P(0.6, 0), C.signs, 1);
  L(P(0, -0.6), P(0, 0.6), C.signs, 1);
  // Props of the room (room variant), drawn as small diamonds.
  if (room?.props?.length) {
    for (const pr of room.props) {
      const c = P(pr.x, pr.z);
      const r = 2.4 * (pr.scale || 1);
      const d = [{ x: c.x, y: c.y + r / 2 }, { x: c.x + r, y: c.y }, { x: c.x, y: c.y - r / 2 }, { x: c.x - r, y: c.y }];
      const col = pr.type.includes('sign') ? C.signs : pr.type === 'screen' ? C.screens : C.outline;
      for (let i = 0; i < 4; i++) L(d[i], d[(i + 1) % 4], col, 1);
    }
  }
  // Dimension: 16 m along the front-right edge.
  const d1 = P(half, -half), d2 = P(half, half);
  const off = 9;
  L({ x: d1.x + off, y: d1.y - off / 2 }, { x: d2.x + off, y: d2.y - off / 2 }, C.muted, 0.6);
  s.text('16 m', (d1.x + d2.x) / 2 + off + 5, (d1.y + d2.y) / 2 - off / 2 - 5, { size: 8, font: s.f.bold, color: C.muted });

  // Axis indicator (bottom left of the panel): +x runs down-right, +z (front) runs down-left.
  const o0 = { x: box.x + 46, y: box.y + 58 };
  const arrow = (dx, dz, label, lx, ly) => {
    const e = { x: o0.x + (dx - dz) * 2.4 * 7, y: o0.y - (dx + dz) * 2.4 * 3.5 };
    s.line(o0.x, o0.y, e.x, e.y, C.outline, 1);
    const ang = Math.atan2(e.y - o0.y, e.x - o0.x);
    for (const da of [0.5, -0.5]) s.line(e.x, e.y, e.x - Math.cos(ang + da) * 5, e.y - Math.sin(ang + da) * 5, C.outline, 1);
    s.text(label, e.x + lx, e.y + ly, { size: 7.5, font: s.f.bold, color: C.muted });
  };
  arrow(1, 0, '+x', 3, -6);
  arrow(0, 1, '+z front', -26, -11);
  s.p.drawCircle({ x: o0.x, y: o0.y, size: 1.6, color: C.outline });

  // Legend (bottom right of the panel).
  let gy = box.y + (room?.props?.length ? 70 : 58);
  const gx = box.x + box.w - 150;
  s.line(gx, gy + 3, gx + 18, gy + 3, C.screens, 0.8, [3, 3]);
  s.text('1 m clear edge: props in [-7, 7]', gx + 24, gy, { size: 7, color: C.muted });
  gy -= 13;
  s.line(gx, gy + 3, gx + 18, gy + 3, C.outline, 1.6);
  s.text('16 x 16 m footprint', gx + 24, gy, { size: 7, color: C.muted });
  gy -= 13;
  s.line(gx + 6, gy + 3, gx + 12, gy + 3, C.signs, 1);
  s.line(gx + 9, gy, gx + 9, gy + 6, C.signs, 1);
  s.text('centre: mainframe (automatic)', gx + 24, gy, { size: 7, color: C.muted });
  gy -= 13;
  // 2:1 slope sample.
  s.line(gx, gy - 1, gx + 18, gy + 8, C.outline, 1);
  s.line(gx, gy - 1, gx + 18, gy - 1, C.muted, 0.5);
  s.line(gx + 18, gy - 1, gx + 18, gy + 8, C.muted, 0.5);
  s.text('2 across : 1 up', gx + 24, gy, { size: 7, color: C.muted });
  if (room?.props?.length) {
    gy -= 13;
    const dm = (x, y, col) => { const d = [[x, y + 2], [x + 4, y], [x, y - 2], [x - 4, y]]; for (let i = 0; i < 4; i++) s.line(d[i][0], d[i][1], d[(i + 1) % 4][0], d[(i + 1) % 4][1], col, 1); };
    dm(gx + 4, gy + 3, C.screens); dm(gx + 13, gy + 3, C.signs); dm(gx + 22, gy + 3, C.outline);
    s.text('props: screen, sign, other', gx + 32, gy, { size: 7, color: C.muted });
  }

  // Light: sun at upper left with an arrow pointing into the room.
  const sun = { x: box.x + 44, y: box.y + box.h - 66 };
  s.p.drawCircle({ x: sun.x, y: sun.y, size: 9, color: C.signs });
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    s.line(sun.x + Math.cos(a) * 12, sun.y + Math.sin(a) * 12, sun.x + Math.cos(a) * 16, sun.y + Math.sin(a) * 16, C.signs, 1);
  }
  const tip = { x: cx - 3 * k, y: cy + 1.5 * k };
  const from = { x: sun.x + 20, y: sun.y - 14 };
  s.line(from.x, from.y, tip.x, tip.y, C.signs, 1.4);
  const ang = Math.atan2(tip.y - from.y, tip.x - from.x);
  for (const da of [0.45, -0.45])
    s.line(tip.x, tip.y, tip.x - Math.cos(ang + da) * 8, tip.y - Math.sin(ang + da) * 8, C.signs, 1.4);
  s.text('light: upper left', sun.x + 22, sun.y + 4, { size: 7.5, font: s.f.bold, color: C.signs });
}

function exampleBrief(room) {
  const name = room?.name || 'Lumen Bakery';
  return [
    `Build a Vibe Tribe room for "${name}".`,
    `1. Call get_room_template and follow it exactly.`,
    `2. create_room_draft: name "${name}", tagline under 90 chars,`,
    `   floor "${room?.floor || 'oak'}", walls "${room?.walls || 'glass'}", icon "${room?.icon || 'spark'}",`,
    `   6-12 props inside x,z [-7, 7] that tell the story:`,
    `   always one "screen" and one sign (neon_sign / on_air_sign).`,
    `   Fill the profile: story, audience, problem, price, location,`,
    `   traction + traction_date, featured work and contact.`,
    `3. Draw the room as an isometric 2:1 transparent PNG,`,
    `   light from the upper left, palette colors only;`,
    `   upload_room_image kind "art" (and a square "logo").`,
    `4. pay_listing_fee (test card 4242 4242 4242 4242),`,
    `   then submit_for_review. An admin places it on the grid.`,
  ];
}

export async function buildArtSheet(room = null) {
  const doc = await PDFDocument.create();
  doc.setTitle(room ? `Vibe Tribe art sheet: ${safe(room.name)}` : 'Vibe Tribe art sheet');
  doc.setAuthor('Vibe Tribe');
  doc.setCreator('Vibe Tribe server');
  const fonts = {
    reg: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    mono: await doc.embedFont(StandardFonts.Courier),
    monoBold: await doc.embedFont(StandardFonts.CourierBold),
  };
  const s = new Sheet(doc, fonts);
  const mcpUrl = `${config.PUBLIC_URL}/mcp`;
  const apiUrl = `${config.PUBLIC_URL}/api/v1`;

  // ---------------- page 1 ----------------
  s.page();
  // Header band.
  s.p.drawRectangle({ x: 0, y: H - 96, width: W, height: 96, color: C.panel });
  s.p.drawRectangle({ x: 0, y: H - 98, width: W, height: 2, color: C.signs });
  s.label('Vibe Tribe', M, H - 36);
  s.text(room ? `Room art sheet: ${room.name}` : 'Room art sheet', M, H - 62, { size: 24, font: fonts.bold });
  s.text(room ? room.tagline || 'Everything your agent needs to build this room.' :
    'Everything an artist or an agent needs to build a room that fits the city.', M, H - 80, { size: 10, color: C.muted });
  // Lantern mark (top right): a small glowing diamond.
  const lx = W - M - 22, ly = H - 50;
  s.p.drawSvgPath('M 0 -18 L 14 0 L 0 18 L -14 0 Z', { x: lx, y: ly, color: C.signs, opacity: 0.95 });
  s.p.drawSvgPath('M 0 -9 L 7 0 L 0 9 L -7 0 Z', { x: lx, y: ly, color: C.canvas });

  // Footprint diagram panel.
  const dTop = H - 116, dH = 276, dW = 340;
  s.panel(M, dTop - dH, dW, dH);
  s.label('Footprint  ·  isometric 2:1', M + 14, dTop - 20);
  drawFootprint(s, M + dW / 2 + 4, dTop - dH / 2 + 12, 9.2, room, { x: M, y: dTop - dH, w: dW, h: dH });

  // Spec column.
  const sx = M + dW + 16, sw = W - M - sx;
  s.panel(sx, dTop - dH, sw, dH);
  let y = dTop - 20;
  const spec = (k, v) => {
    s.label(k, sx + 12, y, C.screens);
    y = s.para(v, sx + 12, y - 11, sw - 24, { size: 8.4, lead: 1.3 }) - 6;
  };
  spec('Footprint', `${template.footprint.shape}, ${template.footprint.size_m} m per side. Keep a ${template.footprint.clear_edge_m} m clear edge; props sit at local x,z in [${template.footprint.local_range.join(', ')}] m.`);
  spec('View', template.view.projection + '.');
  spec('Light', `${template.view.light}. Shadows fall to the lower right in ${template.palette.shadows}.`);
  spec('Grid', 'Rooms attach edge to edge around Tribe Center (2 x 2 cells). +z is the front.');
  spec('Limits', `${template.limits.props_max} props max · text ${template.limits.text_max} chars · PNG up to ${(template.limits.png_max_bytes / 1048576).toFixed(0)} MB and ${template.limits.png_max_px} px.`);
  spec('Images', "'art' = the whole room drawn at this view. 'logo' = a square brand mark. Both transparent PNG.");

  // Palette swatches.
  y = dTop - dH - 22;
  s.label('Palette', M, y);
  const names = Object.entries(template.palette);
  const swW = (W - 2 * M - (names.length - 1) * 10) / names.length;
  names.forEach(([name, h], i) => {
    const x = M + i * (swW + 10);
    s.p.drawRectangle({ x, y: y - 64, width: swW, height: 50, color: hex(h), borderColor: C.shadows, borderWidth: 0.8 });
    s.text(name, x, y - 78, { size: 9, font: fonts.bold });
    s.text(h, x, y - 90, { size: 8.5, font: fonts.mono, color: C.muted });
  });

  // Bottom section: room fields (room variant) or the three routes overview (generic).
  y = y - 112;
  const bH = y - 44;
  s.panel(M, 44, W - 2 * M, bH);
  let by = y - 20;
  if (room) {
    s.label('This room', M + 14, by);
    by -= 18;
    const rows = [
      ['Name', room.name], ['Tagline', room.tagline || '-'], ['URL', room.url || '-'],
      ['Icon', room.icon], ['Floor / walls', `${room.floor} / ${room.walls}`],
      ['Sign', room.sign || '-'], ['Screen', room.screen || '-'],
      ['Props', `${room.props.length}: ${[...new Set(room.props.map((p) => p.type))].join(', ') || 'none yet'}`],
      ['Status', `${room.status}${room.paid ? ' · paid' : ' · not paid'}${room.has_pending ? ` · pending edits (${room.pending_status})` : ''}`],
      ['Cell', room.cell ? `(${room.cell.x}, ${room.cell.z})  world x ${room.cell.x * 16}..${room.cell.x * 16 + 16}, z ${room.cell.z * 16}..${room.cell.z * 16 + 16}` : 'not placed yet (an admin places it on approval)'],
    ];
    const colX = M + 14, valX = M + 110, valW = W - 2 * M - 220;
    for (const [k, v] of rows) {
      s.text(k, colX, by, { size: 8.5, font: fonts.bold, color: C.muted });
      by = s.para(v, valX, by, valW, { size: 8.5, lead: 1.3 }) - 2.5;
    }
    // Colour chips on the right.
    const cx = W - M - 96;
    let cy = y - 38;
    for (const [k, v] of Object.entries(room.colors || {})) {
      s.p.drawRectangle({ x: cx, y: cy - 22, width: 26, height: 26, color: hex(v), borderColor: C.shadows, borderWidth: 0.8 });
      s.text(k, cx + 32, cy - 6, { size: 8.5, font: fonts.bold });
      s.text(v, cx + 32, cy - 18, { size: 8, font: fonts.mono, color: C.muted });
      cy -= 36;
    }
    if (room.description) {
      s.text('About', cx, cy - 4, { size: 8.5, font: fonts.bold, color: C.muted });
      s.para(room.description, cx, cy - 16, 82, { size: 7.5, color: C.muted });
    }
  } else {
    s.label('Three ways in', M + 14, by);
    by -= 20;
    const cols = [
      ['MCP', 'Point your agent at the MCP URL and call link_account with the 8-character code from your dashboard.'],
      ['API key', 'Create a key on the dashboard and POST /api/v1/rooms with Authorization: Bearer vtk_...'],
      ['PDF + PNG', 'Print this sheet, draw the room at the view above, and upload a transparent PNG on the site.'],
    ];
    const cw = (W - 2 * M - 28 - 20) / 3;
    cols.forEach(([t, d], i) => {
      const x = M + 14 + i * (cw + 10);
      s.text(`${i + 1}`, x, by - 4, { size: 22, font: fonts.bold, color: C.signs });
      s.text(t, x + 22, by, { size: 11, font: fonts.bold });
      s.para(d, x + 22, by - 14, cw - 22, { size: 8.5, color: C.muted });
    });
  }
  s.footer(1, 2);

  // ---------------- page 2 ----------------
  s.page();
  y = H - 48;
  s.label('Building blocks', M, y);
  s.text('Use only these names: anything else is rejected.', M, y - 16, { size: 10, color: C.muted });
  y -= 36;
  const colW = (W - 2 * M - 16) / 2;
  const lists = [
    ['Floors', template.floors], ['Walls', template.walls],
  ];
  let ly2 = y;
  lists.forEach(([t, items], i) => {
    const x = M + i * (colW + 16);
    s.text(t, x, ly2, { size: 10, font: fonts.bold, color: C.screens });
    s.chips(items, x, ly2 - 16, colW);
  });
  y = ly2 - 66;
  s.text('Props', M, y, { size: 10, font: fonts.bold, color: C.screens });
  y = s.chips(template.props, M, y - 16, W - 2 * M);
  s.text('Icons', M, y, { size: 10, font: fonts.bold, color: C.screens });
  y = s.chips(template.icons, M, y - 16, W - 2 * M) - 4;

  // Rules.
  s.label('Rules', M, y);
  y -= 14;
  for (const r of template.rules) {
    s.p.drawCircle({ x: M + 3, y: y + 3, size: 1.8, color: C.signs });
    y = s.para(r, M + 12, y, W - 2 * M - 12, { size: 9 }) - 3;
  }
  y -= 8;

  // Example agent brief (left) + submit routes (right).
  const boxTop = y;
  const leftW = 292;
  const brief = exampleBrief(room);
  const bh = brief.length * 10.5 + 34;
  s.panel(M, boxTop - bh, leftW, bh, hex('#0B0F15'));
  s.label('Example agent brief', M + 12, boxTop - 16, C.screens);
  let ey = boxTop - 32;
  for (const line of brief) {
    s.text(line, M + 12, ey, { size: 6.6, font: fonts.mono, color: C.outline });
    ey -= 10.5;
  }

  const rx = M + leftW + 16, rw = W - M - rx;
  s.label('How to submit', rx, boxTop - 8);
  let ry = boxTop - 24;
  const route = (n, title, lines) => {
    s.text(`${n}`, rx, ry - 2, { size: 16, font: fonts.bold, color: C.signs });
    s.text(title, rx + 16, ry, { size: 9.5, font: fonts.bold });
    ry -= 12;
    for (const [kind, txt] of lines) {
      if (kind === 'mono') {
        for (const l of wrap(txt, fonts.mono, 7, rw - 16)) {
          s.text(l, rx + 16, ry, { size: 7, font: fonts.mono, color: C.screens });
          ry -= 9;
        }
      } else ry = s.para(txt, rx + 16, ry, rw - 16, { size: 8, color: C.muted, lead: 1.3 });
    }
    ry -= 7;
  };
  route(1, 'MCP (Claude, Cursor, any MCP client)', [
    ['mono', mcpUrl],
    ['text', 'Add it as a Streamable HTTP server, then call link_account {code} with the code from your dashboard (or send Authorization: Bearer vtk_...).'],
  ]);
  route(2, 'REST API with a key', [
    ['mono', `POST ${apiUrl}/rooms`],
    ['mono', 'Authorization: Bearer vtk_...'],
    ['text', 'Then PUT /rooms/:id/art (image/png), POST /checkout, POST /submit.'],
  ]);
  route(3, 'PDF + PNG on the web', [
    ['text', 'Draw on this sheet, export a transparent PNG, and upload it on the site (dashboard: PDF route). Same review, same $10 test checkout.'],
  ]);
  if (room) {
    s.text(`Room id: ${room.id}  ·  slug: ${room.slug}`, rx, ry - 2, { size: 7.5, font: fonts.mono, color: C.muted });
    ry -= 14;
  }

  // Checklist + review note.
  let cy2 = Math.min(boxTop - bh, ry) - 22;
  const checks = [
    'Transparent PNG (RGBA or tRNS), up to 4 MB and 2048 px.',
    'Drawn at isometric 2:1 with light from the upper left; shadows in #566675.',
    'Palette colours on a #10151D canvas; sign text in #F2C06B, screens in #72C6BD.',
    'One screen and one sign; every prop inside x,z [-7, 7]; 40 props max.',
    'Floor, walls, icon and prop names exactly as listed above.',
    'Listing fee paid (simulated, test card 4242 4242 4242 4242), then submit.',
  ];
  const chH = Math.ceil(checks.length / 2) * 26 + 44;
  if (cy2 - chH > 44) {
    s.panel(M, cy2 - chH, W - 2 * M, chH);
    s.label('Before you submit', M + 14, cy2 - 18);
    let ly3 = cy2 - 36;
    const colw = (W - 2 * M - 28) / 2;
    checks.forEach((c, i) => {
      const x = M + 14 + (i % 2) * colw, yy = ly3 - Math.floor(i / 2) * 26;
      s.p.drawRectangle({ x, y: yy - 2, width: 8, height: 8, borderColor: C.screens, borderWidth: 0.8 });
      s.para(c, x + 14, yy, colw - 24, { size: 8, color: C.outline, lead: 1.25 });
    });
    cy2 -= chH + 16;
  }
  if (cy2 > 52) {
    s.para('Every room and every later edit goes through admin review. Visitors keep seeing the last approved version until the new one is approved.',
      M, cy2, W - 2 * M, { size: 8.5, color: C.muted });
  }
  s.footer(2, 2);

  return Buffer.from(await doc.save());
}
