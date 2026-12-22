// The axial hub uses ordinary world coordinates: its floor is inside the hub shell.
export function hubSurface(x, z) {
  if (Math.abs(x) <= 4.2 && z >= 16 && z < 30) return 184 + (z - 16) * (10 / 14);
  if (Math.abs(x) <= 11.5 && z >= -24 && z <= 24) return 184;
  if (Math.abs(x) <= 4.2 && z >= 30 && z <= 100) return 194;
  return Infinity;
}

export function createHubInterior({ THREE, ST, canvasTex, merge }) {
  const group = new THREE.Group(); group.name = 'axialHubInterior'; group.userData.ringNative = true;
  const blockers = [], structure = [], trim = [], floor = new THREE.MeshStandardMaterial({ color: 0x5f686d, roughness: 0.8 });
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.userData.noOcc = true; group.add(m); return m; };
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  add(box(23, 0.3, 48, 0, 183.85, 0), floor);
  const ramp = new THREE.PlaneGeometry(8.4, 14, 1, 8).rotateX(-Math.PI / 2);
  const p = ramp.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i) + 23; p.setXYZ(i, p.getX(i), 184 + (z - 16) * (10 / 14), z); } ramp.computeVertexNormals();
  add(ramp, floor); add(box(8.4, 0.3, 70, 0, 193.85, 65), floor);
  function wall(x0, x1, z0, z1, y = 184) {
    structure.push(box(Math.max(0.18, x1 - x0), 4.6, Math.max(0.18, z1 - z0), (x0 + x1) / 2, y + 2.3, (z0 + z1) / 2));
    blockers.push({ s: [x0, z0, x1, z1], r: 0.16, y });
  }
  for (const side of [-1, 1]) {
    wall(side * 11.5, side * 11.5, -24, 24);
    for (const [a, b] of [[-24, -15], [-9, 9], [15, 24]]) wall(side * 3.8, side * 3.8, a, b);
    wall(Math.min(side * 3.8, side * 11.5), Math.max(side * 3.8, side * 11.5), 0, 0);
    wall(side * 4.2, side * 4.2, 30, 100, 194);
    for (let z = -22; z < 24; z += 4) trim.push(box(0.08, 0.05, 2.4, side * 3.45, 184.025, z));
    trim.push(box(0.08, 0.05, 59, side * 3.8, 194.025, 70));
  }
  wall(-11.5, 11.5, -24, -24);
  wall(-11.5, -4.2, 24, 24); wall(4.2, 11.5, 24, 24);
  add(merge(structure), ST.shell); add(merge(trim), ST.glow('#f2c06b', 1.3));
  for (const side of [-1, 1]) add(box(7.7, 0.18, 48, side * 7.65, 189.1, 0), ST.panel);
  add(box(7.6, 0.18, 40, 0, 189.1, -4), ST.panel);
  add(box(8.6, 0.18, 70, 0, 200.5, 65), ST.panel);
  const panel = (name, detail, x, y, z, ry = 0) => {
    const texture = canvasTex(512, 192, (c, W, H) => { c.fillStyle = '#12232d'; c.fillRect(0, 0, W, H); c.fillStyle = '#f2c06b'; c.fillRect(0, 0, 8, H); c.fillStyle = '#f5eee0'; c.font = 'bold 39px system-ui'; c.fillText(name, 25, 68); c.fillStyle = '#8ed8d2'; c.font = '24px system-ui'; c.fillText(detail, 25, 119); });
    const m = add(new THREE.PlaneGeometry(4.8, 1.8), new THREE.MeshBasicMaterial({ map: texture })); m.position.set(x, y, z); m.rotation.y = ry;
  };
  panel('CENTRAL CONCOURSE', 'North Dock  →  /  Four chambers', 0, 187.1, -23.8);
  panel('NORTH DOCK LIFT', 'E · Return to the hangar', 0, 196.1, 98.5, Math.PI);
  const interactions = [{ kind: 'transit', x: 0, y: 194, z: 94, radius: 3, label: 'Lift to North Dock hangar', destination: { native: false, x: -34, y: 24, z: 112 } }];
  const names = ['TECH EXCHANGE', 'CREATOR STUDIO', 'WELLNESS LOUNGE', 'DESIGN GALLERY'];
  const slugs = ['colateral', 'tommyyipxyz', 'vital', 'novafront'];
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1, z = i < 2 ? -12 : 12, x = side * 7.7;
    panel(names[i], 'E · Visit the business profile', x, 186.1, z - 8.3);
    add(box(4.2, 0.14, 1.4, x, 185.05, z - 5.4), ST.deck);
    add(box(3.4, 0.95, 1.05, x, 184.475, z - 5.4), ST.hullDark);
    add(box(4, 0.42, 1.1, x, 184.21, z + 5.1), ST.deck);
    blockers.push({ b: [x - 2.1, x + 2.1, z - 6.1, z - 4.7], y: 184 });
    blockers.push({ b: [x - 2, x + 2, z + 4.55, z + 5.65], y: 184 });
    interactions.push({ kind: 'screen', x, y: 184, z: z - 3.2, radius: 2.4, label: names[i], slug: slugs[i] });
  }
  const lights = []; for (const z of [-14, 14, 65]) { const light = new THREE.PointLight(0xffdfad, 35, 35, 2); light.position.set(0, z > 40 ? 198 : 188, z); group.add(light); lights.push(light); }
  group.traverse(o => { if (o.isMesh) o.userData.noOcc = true; });
  return { group, blockers, interactions, lights };
}
