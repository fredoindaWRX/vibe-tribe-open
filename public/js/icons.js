// Line icons on a 24-unit grid. One path string feeds both the UI (SVG) and the 3D screens (Path2D).
export const ICONS = {
  layers: 'M12 3 3 7.5l9 4.5 9-4.5L12 3Z M3 12l9 4.5 9-4.5 M3 16.5 12 21l9-4.5',
  rocket: 'M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9-.8-.8-2.1-.8-2.9-.1Z M12 15l-3-3a22 22 0 0 1 2-3.9A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22 22 0 0 1-4 2Z M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0 M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5',
  camera: 'M3 6.5h11v8H3Z M14 9.5l5-3v8l-5-3 M8.5 14.5V18 M8.5 18 5 22 M8.5 18l3.5 4',
  dumbbell: 'M6.5 7v10 M3.5 9.5v5 M17.5 7v10 M20.5 9.5v5 M6.5 12h11',
  tiles: 'M12 3.5 20.5 8 12 12.5 3.5 8 12 3.5Z M7.8 5.8 16.3 10.3 M16.2 5.8 7.7 10.3 M3.5 8v4.5L12 17l8.5-4.5V8 M12 12.5V17',
  stopwatch: 'M12 21.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15Z M12 10v4l2.5 2 M9.5 2.5h5 M12 2.5v4 M18.5 6.5 20 5',
  easel: 'M4 3.5h16v10.5H4Z M12 14v3 M8 21l4-4 4 4 M7 11l3-3 2.5 2.5L17 6.5',
  phone: 'M4.5 9.5c0-2.2 3.4-4.5 7.5-4.5s7.5 2.3 7.5 4.5l-2.3 1.4L15 9.5V8.3H9v1.2l-2.2 1.4Z M6 12h12l2 8.5H4Z M9 14.8h.01 M12 14.8h.01 M15 14.8h.01 M9 17.6h.01 M12 17.6h.01 M15 17.6h.01',
  laptop: 'M4.5 4.5h15v10h-15Z M2 19.5h20l-2.5-5h-15Z M9.2 7.6l1.3 4.4 1.5-3.2 1.5 3.2 1.3-4.4',
  column: 'M3 21h18 M5 18h14 M6.5 9.5v8.5 M10.2 9.5v8.5 M13.8 9.5v8.5 M17.5 9.5v8.5 M4.5 9.5h15 M12 3 4 7.5h16L12 3Z',
  spark: 'M12 2.5v5 M12 16.5v5 M2.5 12h5 M16.5 12h5 M5.3 5.3l3 3 M15.7 15.7l3 3 M5.3 18.7l3-3 M15.7 8.3l3-3',
  chat: 'M4 4.5h16v11.5H9.5L5 20v-4H4Z M8 8.8h8 M8 12h5',
  bag: 'M5 8h14l-1.2 13H6.2Z M9 8V6.5a3 3 0 0 1 6 0V8',
  music: 'M9 18V5.5l12-2.2V16 M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z M21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  book: 'M4 19.5V5a2 2 0 0 1 2-2h14v15.5H6A2 2 0 0 0 4 20.5 2 2 0 0 0 6 22.5h14 M8 7h8',
  leaf: 'M11 20A7 7 0 0 1 4 13c0-6 6-9 16-10-1 10-4 16-9 17Z M4 21c3-6 7-9 11-11',
  code: 'M8 7 3 12l5 5 M16 7l5 5-5 5 M14 4l-4 16',
  heart: 'M12 20.5S3.5 15.8 3.5 9.8A4.6 4.6 0 0 1 12 7.2a4.6 4.6 0 0 1 8.5 2.6c0 6-8.5 10.7-8.5 10.7Z',
  lock: 'M6 11h12v10H6Z M8.5 11V7.5a3.5 3.5 0 0 1 7 0V11',
  arch: 'M5 21V11a7 7 0 0 1 14 0v10 M9 21v-9a3 3 0 0 1 6 0v9 M3 21h18',
};
export const svg = (name, size = 20, sw = 1.6) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name] || ICONS.spark}"/></svg>`;
const cache = {};
export function drawIcon(g, name, x, y, size, color, width = 1.7) {
  const p = cache[name] || (cache[name] = new Path2D(ICONS[name] || ICONS.spark));
  g.save(); g.translate(x, y); g.scale(size / 24, size / 24);
  g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(p); g.restore();
}
