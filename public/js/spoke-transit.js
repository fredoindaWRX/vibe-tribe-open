export function createSpokeTransit({ THREE, ST, canvasTex, bendPoint, ringRadius, circumference }) {
  const group = new THREE.Group(); group.name = 'sixSpokePassengerLifts'; group.userData.ringNative = true;
  const ground = [], hub = [], names = ['Tribe Center', 'Grain Gardens', 'Lakeside', 'Market Farms', 'Orchard Hill', 'Green Commons'];
  const steel = [], lights = [];
  const point = (x, y, z) => bendPoint(new THREE.Vector3(x, y, z));
  const label = (title, position, native = true) => {
    const t = canvasTex(512, 128, (c, W, H) => { c.fillStyle = '#1c2b33'; c.fillRect(0, 0, W, H); c.fillStyle = '#f2c06b'; c.font = 'bold 38px system-ui'; c.fillText(title, 18, 52); c.fillStyle = '#def3ed'; c.font = '26px system-ui'; c.fillText('E · Passenger lift', 18, 98); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.825), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })); m.position.copy(position); group.add(m); return m;
  };
  for (let i = 0; i < 6; i++) {
    const angleX = i * circumference / 6, x = angleX + 18 > circumference / 2 ? angleX + 18 - circumference : angleX + 18;
    const base = point(x, 0, 0), mid = point(angleX, 84, 0), top = point(angleX, ringRadius - 20, 0);
    const path = new THREE.CatmullRomCurve3([base, mid, top]);
    steel.push(new THREE.TubeGeometry(path, 48, 1.9, 10, false));
    lights.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([base.clone().add(new THREE.Vector3(0, 0, 2.05)), mid.clone().add(new THREE.Vector3(0, 0, 2.05)), top.clone().add(new THREE.Vector3(0, 0, 2.05))]), 48, 0.07, 5, false));
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.08, 24), ST.deck); pad.position.copy(base); pad.rotation.z = x / ringRadius; group.add(pad);
    label('HUB · ' + (i + 1), point(x, 2.4, -1.5));
    const hx = i % 2 ? 2.5 : -2.5, hz = -18 + Math.floor(i / 2) * 12;
    const sign = label(names[i], new THREE.Vector3(Math.sign(hx) * 3.68, 186.1, hz)); sign.rotation.y = hx < 0 ? Math.PI / 2 : -Math.PI / 2;
    ground.push({ kind: 'transit', x, y: 0, z: 0, radius: 2.6, label: 'Spoke lift to central hub', route: [mid.toArray(), top.toArray()], destination: { native: true, x: hx, y: 184, z: hz } });
    hub.push({ kind: 'transit', x: hx, y: 184, z: hz, radius: 1.8, label: 'Spoke lift · ' + names[i], route: [top.toArray(), mid.toArray()], destination: { native: false, x, y: 0, z: 0 } });
  }
  // Small independent shaft meshes avoid a giant uncullable station-wide batch.
  const shaftMaterial = new THREE.MeshStandardMaterial({ color: 0x495c67, roughness: 0.65, metalness: 0.35, side: THREE.DoubleSide, transparent: true, opacity: 0.28, depthWrite: false });
  for (const geometry of steel) { const m = new THREE.Mesh(geometry, shaftMaterial); m.userData.noOcc = true; group.add(m); }
  for (const geometry of lights) group.add(new THREE.Mesh(geometry, ST.glow('#80c6bd', 1.25)));
  return { group, ground, hub };
}
