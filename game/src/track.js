// Harbor circuit geometry: ribbon road, kerbs, barriers, finish gantry, boost pads,
// and the night-harbor set dressing (water, skyline, lighthouse, rain, moon).
import * as THREE from 'three';
import { TRACK, mulberry32 } from './config.js';

const SAMPLES = 720;

export function buildTrackCurve() {
  const pts = TRACK.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  return new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.6);
}

export function sampleTrack(curve) {
  const pts = curve.getSpacedPoints(SAMPLES);
  const tangents = [];
  for (let i = 0; i <= SAMPLES; i += 1) {
    const a = pts[i % SAMPLES];
    const b = pts[(i + 1) % SAMPLES];
    tangents.push(new THREE.Vector3().subVectors(b, a).setY(0).normalize());
  }
  return { points: pts, tangents, count: SAMPLES };
}

/** Nearest sample index to a position (brute force over the sampled loop). */
export function nearestSample(samples, x, z) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < samples.count; i += 1) {
    const p = samples.points[i];
    const dx = p.x - x;
    const dz = p.z - z;
    const d = dx * dx + dz * dz;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, distance: Math.sqrt(bestD) };
}

function checkerTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 32;
  const g = c.getContext('2d');
  for (let i = 0; i < 16; i += 1) {
    g.fillStyle = i % 2 ? '#111111' : '#f5f5f5';
    g.fillRect(i * 16, 0, 16, 16);
    g.fillStyle = i % 2 ? '#f5f5f5' : '#111111';
    g.fillRect(i * 16, 16, 16, 16);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function textTexture(text, fg, bg) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 96);
  g.fillStyle = fg; g.font = 'bold 56px Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 52);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function windowTexture(random) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#0b1020'; g.fillRect(0, 0, 64, 128);
  for (let y = 6; y < 122; y += 12) {
    for (let x = 6; x < 58; x += 12) {
      g.fillStyle = random() < 0.45 ? (random() < 0.7 ? '#ffd166' : '#7ee7ff') : '#131a2e';
      g.fillRect(x, y, 7, 8);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildTrackScene(scene, samples) {
  const random = mulberry32(20261203);
  const group = new THREE.Group();
  const half = TRACK.halfWidth;

  // --- Road ribbon ---------------------------------------------------------
  const roadGeo = new THREE.BufferGeometry();
  const verts = [];
  const uvs = [];
  const idx = [];
  for (let i = 0; i <= samples.count; i += 1) {
    const p = samples.points[i % samples.count];
    const t = samples.tangents[i % samples.count];
    const n = new THREE.Vector3(-t.z, 0, t.x);
    verts.push(p.x - n.x * half, 0.02, p.z - n.z * half);
    verts.push(p.x + n.x * half, 0.02, p.z + n.z * half);
    uvs.push(0, i / 24, 1, i / 24);
    if (i < samples.count) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roadGeo.setIndex(idx);
  roadGeo.computeVertexNormals();
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x3d4457, roughness: 0.5, metalness: 0.2, emissive: 0x11141d, emissiveIntensity: 0.7 });
  group.add(new THREE.Mesh(roadGeo, roadMat));

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);

  // Kerb strips: red/white blocks hugging both edges.
  const kerbGeo = new THREE.BoxGeometry(1.1, 0.18, 3.4);
  const kerbRed = new THREE.MeshStandardMaterial({ color: 0xd21f2b, roughness: 0.7 });
  const kerbWhite = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.7 });
  const kerbs = new THREE.InstancedMesh(kerbGeo, kerbRed, 240);
  const kerbsW = new THREE.InstancedMesh(kerbGeo, kerbWhite, 240);
  let kr = 0; let kw = 0;
  for (let i = 0; i < 120; i += 1) {
    const s = Math.floor((i / 120) * samples.count);
    const p = samples.points[s];
    const t = samples.tangents[s];
    const n = new THREE.Vector3(-t.z, 0, t.x);
    const yaw = Math.atan2(t.x, t.z);
    for (const side of [-1, 1]) {
      const pos = new THREE.Vector3(p.x + n.x * half * side, 0.1, p.z + n.z * half * side);
      q.setFromAxisAngle(up, yaw);
      m.compose(pos, q, new THREE.Vector3(1, 1, 1));
      if ((i + (side > 0 ? 1 : 0)) % 2 === 0) kerbs.setMatrixAt(kr++, m);
      else kerbsW.setMatrixAt(kw++, m);
    }
  }
  kerbs.count = kr; kerbsW.count = kw;
  group.add(kerbs, kerbsW);

  // Barriers: low glowing rails outside the kerbs.
  const railMat = new THREE.MeshStandardMaterial({ color: 0x39415a, roughness: 0.4, metalness: 0.7, emissive: 0x0a2a44, emissiveIntensity: 0.6 });
  for (const side of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= samples.count; i += 8) {
      const p = samples.points[i % samples.count];
      const t = samples.tangents[i % samples.count];
      const n = new THREE.Vector3(-t.z, 0, t.x);
      pts.push(new THREE.Vector3(p.x + n.x * (half + 2.2) * side, 0.9, p.z + n.z * (half + 2.2) * side));
    }
    const railCurve = new THREE.CatmullRomCurve3(pts, true);
    const rail = new THREE.Mesh(
      new THREE.TubeGeometry(railCurve, 220, 0.14, 6, true), railMat);
    group.add(rail);
  }

  // --- Finish gantry + start line ------------------------------------------
  const start = samples.points[0];
  const startTan = samples.tangents[0];
  const startN = new THREE.Vector3(-startTan.z, 0, startTan.x);
  const checker = checkerTexture();
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(half * 2, 3),
    new THREE.MeshBasicMaterial({ map: checker }));
  line.rotation.x = -Math.PI / 2;
  line.rotation.z = -Math.atan2(startTan.x, startTan.z);
  line.position.set(start.x, 0.06, start.z);
  group.add(line);

  const gantryMat = new THREE.MeshStandardMaterial({ color: 0x4a5468, roughness: 0.5, metalness: 0.6, emissive: 0x1a2030, emissiveIntensity: 0.8 });
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7, 0.8), gantryMat);
    post.position.set(start.x + startN.x * (half + 1.5) * side, 3.5, start.z + startN.z * (half + 1.5) * side);
    group.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry((half + 1.5) * 2, 1.1, 0.8), gantryMat);
  beam.position.set(start.x, 7, start.z);
  beam.rotation.y = Math.atan2(startTan.x, startTan.z);
  group.add(beam);
  const finishSign = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 2.4),
    new THREE.MeshBasicMaterial({ map: textTexture('★ FINISH ★', '#ffd166', '#10131c') }));
  finishSign.position.set(start.x - startTan.x * 0.6, 7, start.z - startTan.z * 0.6);
  // Face the sign toward the cars approaching the line (against the tangent).
  // It sits 0.6 in front of the beam so the beam never occludes it.
  finishSign.rotation.y = Math.atan2(-startTan.x, -startTan.z);
  group.add(finishSign);
  const beamLight = new THREE.PointLight(0xffd166, 60, 40);
  beamLight.position.set(start.x, 8, start.z);
  group.add(beamLight);

  // --- Boost pads: glowing cyan strips across the road ---------------------
  const padMat = new THREE.MeshBasicMaterial({ color: 0x22e6ff, transparent: true, opacity: 0.85 });
  const padEdgeMat = new THREE.MeshBasicMaterial({ color: 0x9ff3ff });
  const pads = [];
  for (const frac of TRACK.boostPads) {
    const s = Math.floor(frac * samples.count) % samples.count;
    const p = samples.points[s];
    const t = samples.tangents[s];
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 - 1, 4), padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.rotation.z = -Math.atan2(t.x, t.z);
    pad.position.set(p.x, 0.08, p.z);
    group.add(pad);
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 - 1, 0.5), padEdgeMat);
    edge.rotation.x = -Math.PI / 2;
    edge.rotation.z = -Math.atan2(t.x, t.z);
    edge.position.set(p.x + t.x * 2.1, 0.09, p.z + t.z * 2.1);
    group.add(edge);
    pads.push({ sample: s, x: p.x, z: p.z });
    const glow = new THREE.PointLight(0x22e6ff, 25, 22);
    glow.position.set(p.x, 3, p.z);
    group.add(glow);
  }

  // --- Ground, water, skyline, lighthouse, moon ----------------------------
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 900),
    new THREE.MeshStandardMaterial({ color: 0x0d1420, roughness: 0.9 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.15;
  group.add(ground);

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 260),
    new THREE.MeshStandardMaterial({ color: 0x06182e, roughness: 0.15, metalness: 0.6 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.4, -330);
  group.add(water);

  const winTex = windowTexture(random);
  const skylineMat = new THREE.MeshStandardMaterial({ color: 0x141a2c, roughness: 0.8, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.9 });
  const skylineMat2 = new THREE.MeshStandardMaterial({ color: 0x1a1426, roughness: 0.8, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.7 });
  for (let i = 0; i < 46; i += 1) {
    const angle = random() * Math.PI * 2;
    const r = 250 + random() * 90;
    const w = 14 + random() * 22;
    const h = 22 + random() * 68;
    const d = 14 + random() * 22;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), i % 2 ? skylineMat : skylineMat2);
    b.position.set(Math.cos(angle) * r, h / 2 - 0.2, Math.sin(angle) * r);
    b.rotation.y = random() * Math.PI;
    group.add(b);
  }
  // Container stacks inside the loop (the yard the S-curves thread through).
  const contColors = [0xc23b2e, 0x2e7fc2, 0x3fae5a, 0xe8a13c, 0x7a4fd0];
  for (let i = 0; i < 26; i += 1) {
    const x = -120 + random() * 220;
    const z = -40 + random() * 130;
    const c = new THREE.Mesh(
      new THREE.BoxGeometry(12, 2.6, 2.6),
      new THREE.MeshStandardMaterial({ color: contColors[i % contColors.length], roughness: 0.7 }));
    c.position.set(x, 1.3 + (i % 3) * 2.6, z);
    c.rotation.y = (i % 2 ? 0 : Math.PI / 2) + (random() - 0.5) * 0.2;
    group.add(c);
  }
  // Lighthouse at the hairpin (north-west corner).
  const lhBase = new THREE.Mesh(
    new THREE.CylinderGeometry(4, 5.5, 26, 12),
    new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.6 }));
  lhBase.position.set(-196, 13, 96);
  group.add(lhBase);
  const lhTop = new THREE.Mesh(
    new THREE.CylinderGeometry(3, 3, 4, 12),
    new THREE.MeshStandardMaterial({ color: 0xd21f2b, roughness: 0.5 }));
  lhTop.position.set(-196, 28, 96);
  group.add(lhTop);
  const lhBeam = new THREE.Mesh(
    new THREE.ConeGeometry(9, 60, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
  lhBeam.rotation.z = Math.PI / 2;
  lhBeam.position.set(-166, 28, 96);
  group.add(lhBeam);
  const lhLight = new THREE.PointLight(0xfff2b0, 80, 90);
  lhLight.position.set(-196, 29, 96);
  group.add(lhLight);

  // Moon + stars.
  const moon = new THREE.Mesh(
    new THREE.CircleGeometry(14, 32),
    new THREE.MeshBasicMaterial({ color: 0xf4ecd8, fog: false }));
  moon.position.set(-180, 190, -320);
  moon.lookAt(0, 0, 0);
  group.add(moon);
  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  for (let i = 0; i < 500; i += 1) {
    const a = random() * Math.PI * 2;
    const e = 0.25 + random() * 1.2;
    const r = 600;
    starPos.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  group.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xcfe4ff, size: 1.6, sizeAttenuation: false, fog: false })));

  // Rain: one Points cloud, recycled in main.js.
  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(1600 * 3);
  for (let i = 0; i < 1600; i += 1) {
    rainPos[i * 3] = (random() - 0.5) * 260;
    rainPos[i * 3 + 1] = random() * 60;
    rainPos[i * 3 + 2] = (random() - 0.5) * 260;
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({
    color: 0x9fc8ff, size: 0.35, transparent: true, opacity: 0.55,
  }));
  group.add(rain);

  scene.add(group);
  return { group, pads, rain, lhBeam };
}
