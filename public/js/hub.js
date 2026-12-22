import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;

/**
 * Hardware in ring-world coordinates, about (0, RING_R, 0), with +z north.
 * Reparent userData.fixed to the stationary scene (preserving its world matrix),
 * or counter-transform it about that axis when the caller rotates the habitat.
 * Reflectors use the scene environment; they do not simulate redirected sunlight.
 */
export function hubKit(THREE, { RING_R, shellMat, glassMat, glow }) {
  const kit = new THREE.Group();
  kit.name = 'Stanford torus hub hardware';
  kit.userData.ringNative = true;
  const fixed = new THREE.Group();
  fixed.name = 'Stationary hub hardware';
  fixed.userData.ringNative = true;
  kit.add(fixed);
  kit.userData.fixed = fixed;

  const mirrorMat = new THREE.MeshPhysicalMaterial({
    color: 0xe7f3fa, metalness: 1, roughness: 0.045,
    envMapIntensity: 1.35, side: THREE.DoubleSide,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x71818b, metalness: 0.8, roughness: 0.32 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x18252f, metalness: 0.55, roughness: 0.6 });
  const radiatorMat = new THREE.MeshStandardMaterial({ color: 0x243942, metalness: 0.35, roughness: 0.8 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xc4945d, metalness: 0.75, roughness: 0.32 });
  const windowsMat = glassMat.clone();
  windowsMat.color.set(0x376a7d);
  windowsMat.transparent = true;
  windowsMat.opacity = 0.88;
  windowsMat.depthWrite = false;
  windowsMat.side = THREE.FrontSide;
  windowsMat.forceSinglePass = true;
  windowsMat.roughness = 0.1;
  windowsMat.metalness = 0.3;
  if ('transmission' in windowsMat) windowsMat.transmission = 0;
  const cyan = glow('#a9edff', 1.8);
  const amber = glow('#ffc77e', 1.5);
  const axisY = new THREE.Vector3(0, 1, 0);
  const axisZ = new THREE.Vector3(0, 0, 1);

  // Bake small details into one mesh per material and assembly. No material groups.
  function assembly(parent, name, x, y, z) {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(x, y, z);
    parent.add(group);
    const batches = new Map();
    return {
      group,
      add(geometry, material) {
        const normalized = geometry.index ? geometry.toNonIndexed() : geometry;
        if (normalized !== geometry) geometry.dispose();
        for (const key of Object.keys(normalized.attributes)) {
          if (!['position', 'normal', 'uv'].includes(key)) normalized.deleteAttribute(key);
        }
        if (!normalized.attributes.normal) normalized.computeVertexNormals();
        if (!normalized.attributes.uv) {
          normalized.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(normalized.attributes.position.count * 2), 2));
        }
        if (!batches.has(material)) batches.set(material, []);
        batches.get(material).push(normalized);
      },
      finish() {
        for (const [material, parts] of batches) {
          const geometry = mergeGeometries(parts, false);
          for (const part of parts) part.dispose();
          if (!geometry) throw new Error('Unable to merge hub assembly: ' + name);
          geometry.computeBoundingBox();
          geometry.computeBoundingSphere();
          const mesh = new THREE.Mesh(geometry, material);
          mesh.name = name + ' / ' + (material === mirrorMat ? 'reflectors' : material.type);
          mesh.userData.noOcc = true;
          mesh.castShadow = !material.transparent && material !== cyan && material !== amber;
          mesh.receiveShadow = material !== mirrorMat;
          group.add(mesh);
        }
        batches.clear();
        return group;
      },
    };
  }

  const lathe = (profile, segments = 64) => new THREE.LatheGeometry(
    profile.map(([r, z]) => new THREE.Vector2(r, z)), segments,
  ).rotateX(Math.PI / 2);
  const collar = (r, tube, z, segments = 80) => new THREE.TorusGeometry(r, tube, 6, segments).translate(0, 0, z);
  function beam(a, b, radius = 0.3, sides = 6) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const direction = end.clone().sub(start);
    return new THREE.CylinderGeometry(radius, radius, direction.length(), sides)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(axisY, direction.normalize()))
      .translate(...start.add(end).multiplyScalar(0.5).toArray());
  }
  function roundedPlate(width, height, depth, bevel = 0.25) {
    const x = width / 2, y = height / 2, b = Math.min(bevel, x / 3, y / 3);
    const shape = new THREE.Shape();
    shape.moveTo(-x + b, -y);
    shape.lineTo(x - b, -y); shape.lineTo(x, -y + b);
    shape.lineTo(x, y - b); shape.lineTo(x - b, y);
    shape.lineTo(-x + b, y); shape.lineTo(-x, y - b);
    shape.lineTo(-x, -y + b); shape.closePath();
    return new THREE.ExtrudeGeometry(shape, {
      depth, steps: 1, bevelEnabled: true, bevelSegments: 1,
      bevelSize: b * 0.4, bevelThickness: Math.min(depth / 4, b * 0.4), curveSegments: 1,
    }).translate(0, 0, -depth / 2);
  }
  const radial = (r, angle, z) => [r * Math.cos(angle), r * Math.sin(angle), z];

  // Flat tiled collector. The +z face normal is (-x + z)/sqrt(2), redirecting
  // a nominal +x incident ray along +z toward the hub at a 45 degree incidence.
  const primary = assembly(fixed, 'Primary solar mirror', 0, RING_R, -260);
  primary.group.rotation.y = -Math.PI / 4;
  primary.add(new THREE.CircleGeometry(8, 48).translate(0, 0, 0.12), mirrorMat);
  for (let band = 0; band < 4; band++) {
    const inner = 8 + band * 28, outer = inner + 28;
    for (let sector = 0; sector < 24; sector++) {
      primary.add(new THREE.RingGeometry(inner + 0.08, outer - 0.08, 8, 1,
        sector * TAU / 24 + 0.001, TAU / 24 - 0.002).translate(0, 0, 0.12), mirrorMat);
    }
  }
  primary.add(lathe([[0, -1.6], [119.3, -1.6], [120.25, -0.9], [120.25, -0.2], [119.6, 0], [0, 0]], 192), darkMat);
  primary.add(collar(120, 0.55, -0.15, 192), frameMat);
  for (const r of [36, 64, 92]) primary.add(collar(r, 0.27, -2, 120), frameMat);
  primary.add(lathe([[0, -9], [5.5, -9], [8, -6], [8, -2], [0, -2]], 48), frameMat);
  for (let k = 0; k < 8; k++) {
    const a = k * TAU / 8;
    primary.add(beam(radial(7, a, -6), radial(119, a, -2), 0.5), frameMat);
    primary.add(beam(radial(36, a, -2), radial(92, a + TAU / 8, -2), 0.22), frameMat);
  }
  primary.finish();

  // Twenty-four individually aimed facets sit outside the existing 24 m collar.
  const secondary = assembly(kit, 'Secondary mirror crown', 0, RING_R, -34);
  secondary.add(collar(32, 0.5, 2.9, 96), frameMat);
  for (let k = 0; k < 24; k++) {
    const a = k * TAU / 24, c = Math.cos(a), s = Math.sin(a);
    const outgoing = new THREE.Vector3((RING_R - 32) * c, (RING_R - 32) * s, 34).normalize();
    const normal = axisZ.clone().sub(outgoing).normalize();
    const tangent = new THREE.Vector3(-s, c, 0);
    const up = normal.clone().cross(tangent).normalize();
    const matrix = new THREE.Matrix4().makeBasis(tangent, up, normal).setPosition(32 * c, 32 * s, 0);
    secondary.add(roundedPlate(7.7, 13.5, 0.6, 0.35).applyMatrix4(matrix), frameMat);
    secondary.add(new THREE.PlaneGeometry(7.15, 12.85).translate(0, 0, 0.48).applyMatrix4(matrix), mirrorMat);
    secondary.add(beam(radial(25.4, a, 3), radial(32, a, 3), 0.22), frameMat);
  }
  secondary.finish();

  // Pressure barrel: full 60 m span from the old hub's north face to the bearing.
  const dock = assembly(kit, 'Rotating docking barrel', 0, RING_R, 0);
  dock.add(lathe([[0, 30], [6.5, 30], [7.15, 31], [7.5, 33], [7.5, 84],
    [7.15, 87], [6.5, 89], [6.5, 90], [0, 90]], 80), shellMat);
  for (const z of [33, 45, 57, 69, 81, 88.5]) dock.add(collar(7.53, 0.17, z), frameMat);
  for (let k = 0; k < 12; k++) {
    const a = k * TAU / 12;
    dock.add(beam(radial(7.51, a, 34), radial(7.51, a, 82), 0.065, 4), frameMat);
    for (const z of [40, 64, 76]) {
      const pane = roundedPlate(1.6, 2.7, 0.12, 0.15)
        .rotateX(-Math.PI / 2).rotateZ(a - Math.PI / 2)
        .translate(7.6 * Math.cos(a), 7.6 * Math.sin(a), z);
      dock.add(pane, windowsMat);
    }
  }
  for (let k = 0; k < 8; k++) {
    const a = k * TAU / 8;
    dock.add(beam(radial(7.65, a, 84), radial(7.65, a, 87), 0.1), cyan);
  }
  dock.finish();

  const cap = assembly(fixed, 'Stationary docking port', 0, RING_R, 0);
  cap.add(lathe([[4.6, 90.3], [6.4, 90.3], [7, 91], [7, 93.5], [6.3, 95.2],
    [4.9, 95.2], [4.6, 94.6], [4.6, 90.3]], 80), shellMat);
  cap.add(lathe([[0, 91], [4.55, 91], [4.55, 93.3], [0, 93.3]], 64), darkMat);
  cap.add(collar(5.2, 0.13, 95.3), cyan);
  // Split hatch, latching dogs and three capture petals make the port legible.
  for (const side of [-1, 1]) cap.add(roundedPlate(3.65, 5.6, 0.22, 0.5).translate(side * 1.88, 0, 93.5), frameMat);
  for (let k = 0; k < 12; k++) {
    const a = k * TAU / 12;
    cap.add(roundedPlate(0.65, 1.05, 0.55, 0.12).translate(0, 5.85, 94.9).rotateZ(a), frameMat);
  }
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3;
    cap.add(roundedPlate(1.55, 2.7, 0.65, 0.2).rotateX(-0.35)
      .translate(0, 6.25, 96).rotateZ(a), shellMat);
    cap.add(new THREE.SphereGeometry(0.32, 10, 6).translate(0, 7.1, 95.8).rotateZ(a), amber);
  }
  cap.finish();

  // Ribbed, independently panelled fabrication sphere with an equatorial gallery.
  const fab = assembly(fixed, 'Fabrication sphere', 0, RING_R, -110);
  fab.add(new THREE.SphereGeometry(49.35, 72, 36), darkMat);
  for (let half = 0; half < 2; half++) {
    const start = half === 0 ? 0.025 : Math.PI / 2 + 0.055;
    const end = half === 0 ? Math.PI / 2 - 0.055 : Math.PI - 0.025;
    for (let band = 0; band < 6; band++) {
      const t0 = start + (end - start) * band / 6;
      const t1 = start + (end - start) * (band + 1) / 6;
      for (let sector = 0; sector < 24; sector++) {
        fab.add(new THREE.SphereGeometry(50, 6, 4, sector * TAU / 24 + 0.004,
          TAU / 24 - 0.008, t0 + 0.003, t1 - t0 - 0.006).rotateX(Math.PI / 2), shellMat);
      }
    }
  }
  for (let k = 1; k < 12; k++) {
    const t = k * Math.PI / 12;
    if (k !== 6) fab.add(collar(50.05 * Math.sin(t), 0.17, 50.05 * Math.cos(t), 96), frameMat);
  }
  for (let k = 0; k < 12; k++) {
    const a = k * TAU / 12, points = [];
    for (let j = 1; j < 40; j++) {
      const t = j * Math.PI / 40;
      points.push(new THREE.Vector3(50.07 * Math.sin(t) * Math.cos(a), 50.07 * Math.sin(t) * Math.sin(a), 50.07 * Math.cos(t)));
    }
    fab.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 48, 0.16, 4), frameMat);
  }
  for (const z of [-2.75, 2.75]) fab.add(collar(49.95, 0.32, z, 120), frameMat);
  for (let k = 0; k < 48; k++) {
    const a = k * TAU / 48;
    fab.add(new THREE.SphereGeometry(49.9, 3, 2, a + 0.025, TAU / 48 - 0.05,
      Math.PI / 2 - 0.039, 0.078).rotateX(Math.PI / 2), windowsMat);
  }
  // Service collars cap the panel seams at the poles.
  for (const side of [-1, 1]) {
    fab.add(lathe([[0, 49.5], [4.6, 49.5], [4.6, 50.6], [3.7, 51.3], [0, 51.3]], 48)
      .rotateX(side < 0 ? Math.PI : 0), frameMat);
  }
  // Hexagonal open truss stops at the old hub face (z=-30) and the sphere cap.
  for (const z of [51, 65, 79.7]) fab.add(collar(6.5, 0.4, z, 6), frameMat);
  for (let k = 0; k < 6; k++) {
    const a = k * TAU / 6, next = (k + 1) * TAU / 6;
    fab.add(beam(radial(6.5, a, 49.4), radial(6.5, a, 79.7), 0.36), frameMat);
    for (const [z0, z1] of [[51, 65], [65, 79.7]]) {
      fab.add(beam(radial(6.5, a, z0), radial(6.5, next, z1), 0.21), frameMat);
    }
  }
  fab.finish();

  const radiators = assembly(fixed, 'Fabrication radiator wings', 0, RING_R, -110);
  for (const side of [-1, 1]) {
    for (const y of [-10, 10]) {
      radiators.add(beam([side * 47, y, 0], [side * 65, y, 0], 0.65), frameMat);
      radiators.add(beam([side * 43, y, -12], [side * 65, y, 0], 0.35), frameMat);
    }
    for (let bay = 0; bay < 5; bay++) {
      const x = side * (67 + bay * 12.5);
      radiators.add(roundedPlate(12, 38, 0.75, 0.45).translate(x, 0, 0), frameMat);
      for (const face of [-1, 1]) {
        radiators.add(roundedPlate(10.8, 36.5, 0.12, 0.35).translate(x, 0, face * 0.62), radiatorMat);
        for (let row = -8; row <= 8; row++) {
          radiators.add(beam([x - 5.15, row * 2, face * 0.79], [x + 5.15, row * 2, face * 0.79], 0.055, 4), copperMat);
        }
      }
    }
    for (const y of [-19.4, 19.4]) radiators.add(beam([side * 61, y, 0], [side * 123.3, y, 0], 0.28), copperMat);
  }
  radiators.finish();

  let triangles = 0, meshes = 0;
  kit.traverse(object => {
    if (!object.isMesh) return;
    meshes++;
    triangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3;
  });
  // Base-pass estimate; the caller's shadow/postprocessing passes can add draws.
  kit.userData.budget = { triangles, meshes, estimatedDrawCalls: meshes };
  return kit;
}
