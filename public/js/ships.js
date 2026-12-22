import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;

function paint(THREE, geometry, color) {
  const tint = new THREE.Color(color), count = geometry.attributes.position.count;
  const values = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) tint.toArray(values, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
  return geometry;
}

// All source geometries are private to this build and are released after batching.
function batch(THREE, parent, parts, material, name) {
  const normalized = parts.map(source => {
    const geometry = source.index ? source.toNonIndexed() : source;
    if (geometry !== source) source.dispose();
    geometry.clearGroups();
    return geometry;
  });
  const geometry = mergeGeometries(normalized, false);
  normalized.forEach(part => part.dispose());
  if (!geometry) throw new Error('Incompatible geometry in ' + name);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = !material.isMeshBasicMaterial;
  mesh.receiveShadow = !material.isMeshBasicMaterial;
  parent.add(mesh);
  return mesh;
}

function emitter(THREE, glow, color, intensity) {
  return glow ? glow(color, intensity) : new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(intensity), toneMapped: false
  });
}

function randomFrom(seed) {
  let state = Number(seed) >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let value = Math.imul(state ^ state >>> 15, 1 | state);
    value ^= value + Math.imul(value ^ value >>> 7, 61 | value);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

/** Personal spaceplane, meters, nose +Z. Gear sits on Y=0; hide it in flight. */
export function makeShip(THREE, { color = '#72C6BD', seed = 1, glow, tier = 'high' } = {}) {
  const low = tier === 'low', rand = randomFrom(seed);
  const sweep = rand() * 0.48, engineRadius = 0.43 + rand() * 0.075;
  const twinFin = rand() > 0.43;
  const accent = new THREE.Color(color);
  const secondary = accent.clone().offsetHSL((rand() - 0.5) * 0.12, -0.13, -0.17);
  const ship = new THREE.Group();
  ship.name = 'Member spaceplane ' + seed;
  const gear = new THREE.Group();
  gear.name = 'Retractable landing gear';
  ship.add(gear);
  const hull = [], trim = [], livery = [], glazing = [], lamps = [], undercarriage = [];
  const radial = low ? 16 : 24, profileSteps = low ? 13 : 20;
  const ivory = '#dce1df', graphite = '#26333b';
  const add = (list, geometry, tint) => { list.push(paint(THREE, geometry, tint)); return geometry; };
  const box = (x, y, z, px, py, pz) => new THREE.BoxGeometry(x, y, z).translate(px, py, pz);
  const tube = (points, radius, segments = low ? 8 : 14) => new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), segments, radius, low ? 3 : 4, false
  );
  function surface(points, segments = radial, phi = 0, length = TAU) {
    const curve = new THREE.CatmullRomCurve3(points.map(([r, z]) => new THREE.Vector3(r, z, 0)));
    const profile = curve.getPoints(profileSteps).map(p => new THREE.Vector2(Math.max(0, p.x), p.y));
    return new THREE.LatheGeometry(profile, segments, phi, length).rotateX(Math.PI / 2);
  }
  function plate(points, thickness, bevel = 0.04) {
    const shape = new THREE.Shape();
    shape.moveTo(...points[0]);
    for (const p of points.slice(1)) shape.lineTo(...p);
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, { depth: thickness, steps: 1,
      bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel,
      bevelSegments: low ? 1 : 2, curveSegments: low ? 4 : 8 });
  }
  const profile = [[0,-3.9],[0.43,-3.77],[0.73,-3.2],[1.02,-1.7],[1.06,-0.45],
    [0.94,1.05],[0.7,2.5],[0.31,3.82],[0,4.5]];
  add(hull, surface(profile).scale(1, 0.64, 1).translate(0, 1.29, 0), ivory);
  // Narrow surface ribbons follow the same loft as the fuselage, offset above the paint.
  for (const side of [-1, 1]) {
    const angle = side === 1 ? 1.93 : 4.23;
    add(livery, surface(profile, low ? 2 : 3, angle, 0.13)
      .scale(1.012, 0.648, 1).translate(0, 1.29, 0), accent);
    add(livery, surface(profile, 1, angle + 0.15, 0.035)
      .scale(1.014, 0.65, 1).translate(0, 1.29, 0), secondary);
  }

  // A low glass blister with an opaque gasket avoids transmission/render sorting costs.
  add(trim, new THREE.TorusGeometry(1,0.022,4,low ? 24 : 40)
    .rotateX(Math.PI/2).scale(0.66,1,1.46).rotateX(0.09).translate(0,1.81,1.15), graphite);
  add(glazing, new THREE.SphereGeometry(1, low ? 16 : 24, low ? 7 : 10, 0, TAU, 0, Math.PI / 2)
    .scale(0.635, 0.445, 1.41).rotateX(0.09).translate(0, 1.815, 1.15), '#163f50');
  const bow = [];
  for (let i = 0; i <= 12; i++) {
    const a = i / 12 * Math.PI;
    bow.push([Math.cos(a) * 0.64, 1.825 + Math.sin(a) * 0.448, 1.14]);
  }
  add(trim, tube(bow, 0.019), graphite);

  for (const side of [-1, 1]) {
    const wing = [[0.68,0.48],[1.22,0.25],[2.96,-1.38-sweep],[2.98,-2.27-sweep],
      [2.54,-2.5-sweep*0.4],[0.69,-2.57]].map(([x,z]) => [x*side,z]);
    add(hull, plate(wing, 0.12, 0.045).rotateX(Math.PI / 2).translate(0, 1.16, 0), ivory);
    const stripe = [[1.06,-0.07],[1.28,-0.19],[2.91,-1.6-sweep],[2.91,-1.85-sweep],
      [1.08,-0.38]].map(([x,z]) => [x*side,z]);
    add(livery, plate(stripe, 0.008, 0.004).rotateX(Math.PI / 2).translate(0, 1.212, 0), accent);
    add(trim, tube([[1.16*side,1.217,-2.16],[2.25*side,1.217,-2.12-sweep*0.6],
      [2.79*side,1.217,-2.23-sweep]], 0.011, low ? 3 : 6), graphite);
    // Small canted winglets and a dark leading-edge protector.
    add(hull, plate([[-2.55-sweep,0],[-1.49-sweep,0],[-2.25-sweep,0.49],[-2.62-sweep,0.49]], 0.045, 0.018)
      .rotateY(-Math.PI / 2).rotateZ(-side*0.16).translate(side*2.94, 1.15, 0), ivory);
    // Looking forward along +Z with +Y up, port/left is +X.
    add(lamps, new THREE.SphereGeometry(0.065, 8, 4).scale(1,0.65,1.6)
      .translate(side*2.99,1.24,-2.03-sweep), side === 1 ? '#ff233d' : '#22ff8a');

    const x = side * 1.91, y = 1.15;
    const nacelle = [[0.32,-4.17],[engineRadius*0.97,-4.08],[engineRadius*1.08,-3.65],
      [engineRadius*1.11,-2.12],[engineRadius,-1.56],[0.29,-1.13],[0,-1.1]];
    add(hull, surface(nacelle, low ? 14 : 20).translate(x,y,0), ivory);
    add(trim, new THREE.TorusGeometry(engineRadius*0.91, 0.066, low ? 4 : 6, low ? 14 : 22)
      .translate(x,y,-4.14), graphite);
    add(trim, new THREE.CylinderGeometry(0.31,0.31,0.08,low ? 12 : 20)
      .rotateX(Math.PI/2).translate(x,y,-4.15), '#101d25');
    add(livery, new THREE.TorusGeometry(engineRadius*1.1, 0.035, 4, low ? 14 : 22)
      .translate(x,y,-2.5), secondary);
    add(trim, box(0.26,0.13,0.85,x,1.22,-0.96), graphite);
  }

  const finXs = twinFin ? [-0.69,0.69] : [0];
  for (const x of finXs) {
    const fin = [[-3.64,1.52],[-1.62,1.55],[-2.85,2.53],[-3.33,2.57]];
    add(hull, plate(fin, 0.07, 0.025).rotateY(-Math.PI / 2).translate(x+0.035,0,0), ivory);
    const finStripe = [[-3.42,1.88],[-2.17,1.91],[-2.42,2.11],[-3.39,2.09]];
    for (const face of [-1,1]) add(livery, plate(finStripe,0.005,0.002)
      .rotateY(-Math.PI/2).translate(x+face*0.064,0,0), face === 1 ? accent : secondary);
  }
  add(lamps, new THREE.SphereGeometry(0.06,8,4).translate(0,1.49,-3.84), '#eff6ff');
  // Shallow seams and service panels read at hangar distance without decals or textures.
  const hullProfile = new THREE.CatmullRomCurve3(profile.map(([r,z])=>new THREE.Vector3(r,z,0))).getPoints(profileSteps);
  for (const z of [-2.65, 2.98]) {
    const upper = hullProfile.findIndex(point=>point.y>=z);
    const a = hullProfile[upper-1], b = hullProfile[upper];
    const r = THREE.MathUtils.lerp(a.x,b.x,(z-a.y)/(b.y-a.y))*1.015;
    const seam = [];
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI * (0.1 + i / 16 * 0.8);
      seam.push([Math.cos(a)*r, 1.29+Math.sin(a)*r*0.64+0.012, z]);
    }
    add(trim, tube(seam,0.009,low ? 8 : 16), '#58646a');
  }
  for (const side of [-1,1]) {
    add(trim, box(0.022,0.14,0.46,side*1.06,1.33,-0.78), graphite);
    for (let i=0; i<(low?2:4); i++) add(trim, box(0.022,0.045,0.22,side*0.98,1.57,-1.1-i*0.16), '#56646c');
  }

  for (const [x,z] of [[0,2.28],[-0.77,-1.85],[0.77,-1.85]]) {
    const strut = tube([[x,0.28,z],[x,0.76,z-0.14],[x,0.92,z-0.22]],0.053,low ? 3 : 5);
    add(undercarriage,strut,'#b7c2c6');
    add(undercarriage,box(0.18,0.22,0.16,x,0.72,z-0.12),graphite);
    for (const offset of [-0.12,0.12]) {
      add(undercarriage,new THREE.CylinderGeometry(0.21,0.21,0.115,low ? 8 : 12)
        .rotateZ(Math.PI/2).translate(x+offset,0.21,z),'#18232a');
    }
  }
  const gearMat = new THREE.MeshStandardMaterial({vertexColors:true,metalness:0.45,roughness:0.56});
  batch(THREE,gear,undercarriage,gearMat,'Landing struts and wheels');
  if (low) {
    // One physical body batch trades surface-specific roughness for a five-call parked ship.
    const material = new THREE.MeshPhysicalMaterial({vertexColors:true,metalness:0.25,
      roughness:0.3,clearcoat:0.8,clearcoatRoughness:0.18,transmission:0});
    batch(THREE,ship,[...hull,...trim,...livery,...glazing],material,'Hull, paint and canopy (low)');
  } else {
    batch(THREE,ship,hull,new THREE.MeshPhysicalMaterial({vertexColors:true,metalness:0.22,
      roughness:0.34,clearcoat:0.45,clearcoatRoughness:0.25}),'Composite hull and airfoils');
    batch(THREE,ship,trim,new THREE.MeshStandardMaterial({vertexColors:true,metalness:0.52,roughness:0.42}),'Seams and engine hardware');
    batch(THREE,ship,livery,new THREE.MeshStandardMaterial({vertexColors:true,metalness:0.28,roughness:0.3}),'Two-tone livery');
    batch(THREE,ship,glazing,new THREE.MeshPhysicalMaterial({vertexColors:true,metalness:0.26,
      roughness:0.12,clearcoat:1,clearcoatRoughness:0.06,transmission:0}),'Tinted canopy');
  }
  const navMat = emitter(THREE,glow,'#ffffff',1.7).clone();
  navMat.vertexColors = true;
  batch(THREE,ship,lamps,navMat,'Port, starboard and tail navigation lights');
  const exhaustMat = emitter(THREE,glow,'#91dfff',2.5).clone();
  const exhaust = [];
  const ring = () => new THREE.TorusGeometry(engineRadius*0.71,0.042,low ? 4 : 5,low ? 16 : 24);
  for (const side of [-1,1]) {
    const rings = low ? [ring()] : [ring(),new THREE.TorusGeometry(engineRadius*0.46,0.018,4,16)];
    const mesh = batch(THREE,ship,rings,exhaustMat,'Engine exhaust '+(side>0?'port':'starboard'));
    mesh.position.set(side*1.91,1.15,-4.23);
    exhaust.push(mesh);
  }
  const bounds = new THREE.Box3().setFromObject(ship);
  for (const child of ship.children) child.position.y -= bounds.min.y;
  ship.userData.gear = gear;
  ship.userData.exhaust = exhaust;
  ship.userData.design = {seed,tier,wingSweep:sweep,engineRadius,finCount:finXs.length};
  return ship;
}

/** Split blast doors in XY, front +Z, opening centered on the origin. */
export function makeBayDoors(THREE, { radius = 9, glow } = {}) {
  const r = Number.isFinite(radius) && radius > 0 ? radius : 9;
  const root = new THREE.Group();
  root.name = 'Docking port blast doors';
  const bodyMat = new THREE.MeshStandardMaterial({color:'#78868e',metalness:0.72,roughness:0.44});
  const darkMat = new THREE.MeshStandardMaterial({color:'#1d2a32',metalness:0.75,roughness:0.55});
  const hazardMat = new THREE.MeshStandardMaterial({color:'#edb849',metalness:0.3,roughness:0.53});
  const box = (w,h,d,x,y,z,angle=0) => new THREE.BoxGeometry(w,h,d).rotateZ(angle).translate(x,y,z);
  const extrude = (shape,depth,bevel,z) => new THREE.ExtrudeGeometry(shape,{depth,steps:1,
    bevelEnabled:true,bevelSegments:2,bevelSize:bevel,bevelThickness:bevel,curveSegments:40}).translate(0,0,z);
  const frame = new THREE.Shape();
  frame.absarc(0,0,r*1.135,0,TAU,false);
  const opening = new THREE.Path();
  opening.absarc(0,0,r*1.025,0,TAU,true);
  frame.holes.push(opening);
  batch(THREE,root,[extrude(frame,r*0.1,r*0.008,-r*0.05),
    new THREE.TorusGeometry(r*1.11,r*0.012,6,64).translate(0,0,r*0.065)],darkMat,'Dock collar');
  const guides = [];
  for (let i=0;i<32;i++) {
    const angle=i*TAU/32;
    guides.push(box(r*0.018,r*0.047,r*0.009,Math.cos(angle)*r*1.075,
      Math.sin(angle)*r*1.075,r*0.068,angle));
  }
  batch(THREE,root,guides,emitter(THREE,glow,'#8ae5df',2),'Approach guide lights');
  const halves=[];
  for (let side=0;side<2;side++) {
    const half=new THREE.Group();
    half.name=side===0?'Port blast door':'Starboard blast door';
    half.rotation.z=side===0?Math.PI:0;
    root.add(half);
    halves.push(half);
    const outline=new THREE.Shape();
    outline.moveTo(0,-r);
    outline.absarc(0,0,r,-Math.PI/2,Math.PI/2,false);
    outline.closePath();
    const armor=new THREE.Shape();
    armor.moveTo(r*0.15,-r*0.79);
    armor.quadraticCurveTo(r*0.82,-r*0.67,r*0.88,0);
    armor.quadraticCurveTo(r*0.82,r*0.67,r*0.15,r*0.79);
    armor.closePath();
    // Recess opposite seam faces slightly in Z so the bevels do not z-fight when closed.
    half.position.z=side===0?-r*0.002:0;
    batch(THREE,half,[extrude(outline,r*0.06,r*0.008,-r*0.03),
      extrude(armor,r*0.018,r*0.005,r*0.036)],bodyMat,'Beveled armor');
    const ribs=[box(r*0.095,r*1.62,r*0.008,r*0.07,0,r*0.063)];
    for (const fraction of [0.45,0.69,0.9]) ribs.push(new THREE.TorusGeometry(r*fraction,r*0.006,4,24,Math.PI)
      .rotateZ(-Math.PI/2).translate(0,0,r*0.065));
    batch(THREE,half,ribs,darkMat,'Seam track and ribs');
    const stripes=[];
    for(let i=-7;i<=7;i++) stripes.push(box(r*0.073,r*0.025,r*0.005,r*0.07,i*r*0.103,r*0.071,-Math.PI/4));
    batch(THREE,half,stripes,hazardMat,'Seam hazard striping');
  }
  root.userData.setOpen=t=>{
    const clamped=THREE.MathUtils.clamp(Number.isFinite(t)?t:0,0,1);
    const eased=clamped*clamped*(3-2*clamped);
    halves[0].position.x=-r*1.03*eased;
    halves[1].position.x=r*1.03*eased;
    root.userData.open=clamped;
  };
  root.userData.setOpen(0);
  return root;
}
