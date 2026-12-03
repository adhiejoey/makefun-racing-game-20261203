// Cars: distinct silhouettes per driver, plus the arcade physics shared by the
// player and the three AI rivals (steering, drift, off-track drag, boost, bumps).
import * as THREE from 'three';
import { RACE, TRACK } from './config.js';

/** Build one car mesh. Shapes differ by silhouette so rivals read at a glance. */
export function buildCarMesh(spec) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.3, metalness: 0.55 });
  const accentMat = new THREE.MeshStandardMaterial({ color: spec.accent, roughness: 0.4, metalness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0a1420, roughness: 0.1, metalness: 0.9 });
  const len = spec.shape === 'long' ? 5.4 : spec.shape === 'box' ? 4.2 : 4.6;
  const wid = spec.shape === 'box' ? 2.5 : 2.2;

  const body = new THREE.Mesh(new THREE.BoxGeometry(wid, 0.55, len), bodyMat);
  body.position.y = 0.45;
  g.add(body);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.92, 0.4, 0.9), accentMat);
  nose.position.set(0, 0.38, -len / 2 + 0.2);
  g.add(nose);
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(wid * 0.78, 0.5, spec.shape === 'long' ? 2.4 : 1.7), glassMat);
  cabin.position.set(0, 0.95, spec.shape === 'wedge' ? 0.35 : 0.1);
  g.add(cabin);
  if (spec.shape === 'wedge') {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.3, 0.12, 0.5), accentMat);
    wing.position.set(0, 0.95, len / 2 - 0.3);
    g.add(wing);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 1.1), accentMat);
    fin.position.set(0, 1.15, len / 2 - 0.5);
    g.add(fin);
  }
  if (spec.shape === 'box') {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.9, 0.35, 2.2), bodyMat);
    roof.position.set(0, 1.25, 0);
    g.add(roof);
  }
  // Headlights (real lights are expensive; emissive discs read as beams at night).
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff6c9 });
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.16, 10), lightMat);
    hl.position.set(side * wid * 0.32, 0.45, -len / 2 - 0.01);
    hl.rotation.y = Math.PI;
    g.add(hl);
  }
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  for (const side of [-1, 1]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.06), tailMat);
    tl.position.set(side * wid * 0.32, 0.5, len / 2 + 0.01);
    g.add(tl);
  }
  // Wheels.
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.3, 14);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.9 });
  const wheelPos = [
    [-wid / 2, -len / 2 + 0.9], [wid / 2, -len / 2 + 0.9],
    [-wid / 2, len / 2 - 0.9], [wid / 2, len / 2 - 0.9],
  ];
  const wheels = [];
  for (const [x, z] of wheelPos) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, 0.36, z);
    g.add(w);
    wheels.push(w);
  }
  // Headlight beam cone (faked with a translucent cone, cheap at night).
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(2.6, 14, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }));
  beam.rotation.x = -Math.PI / 2 - 0.06;
  beam.position.set(0, 0.5, -len / 2 - 7);
  g.add(beam);
  g.userData.wheels = wheels;
  return g;
}

export function createCar(spec, samples, startSample, lateral) {
  const idx = (((startSample % samples.count) + samples.count) % samples.count);
  const p = samples.points[idx];
  const t = samples.tangents[idx];
  const n = { x: -t.z, z: t.x };
  const mesh = buildCarMesh(spec);
  return {
    spec,
    mesh,
    x: p.x + n.x * lateral,
    z: p.z + n.z * lateral,
    heading: Math.atan2(t.x, t.z),
    speed: 0,
    sample: idx,
    unwrapped: startSample,
    lap: 1,
    halfPassed: false,
    boostTimer: 0,
    boostCooldown: 0,
    offTrack: false,
    drift: 0,
    finished: false,
    finishTime: null,
    lateral,
    aiOffset: lateral,
    bestLap: null,
    lapStart: 0,
  };
}

function clampAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * One physics step. `steer` in [-1,1], `throttle` 0..1, `brake` 0..1.
 * Returns events: { boosted, scraped } for sound/HUD.
 */
export function stepCar(car, dt, steer, throttle, brake, samples, pads, now) {
  const events = { boosted: false, scraped: false };
  const count = samples.count;
  // Nearest sample + lateral distance (recomputed from the previous sample window).
  let best = car.sample;
  let bestD = Infinity;
  for (let k = -6; k <= 24; k += 1) {
    const i = (((car.sample + k) % count) + count) % count;
    const p = samples.points[i];
    const dx = p.x - car.x;
    const dz = p.z - car.z;
    const d = dx * dx + dz * dz;
    if (d < bestD) { bestD = d; best = i; }
  }
  // Unwrap progress across the start line.
  let delta = best - car.sample;
  if (delta > count / 2) delta -= count;
  if (delta < -count / 2) delta += count;
  car.sample = best;
  car.unwrapped += delta;
  const lateralDist = Math.sqrt(bestD);
  car.offTrack = lateralDist > TRACK.halfWidth + 1.2;

  // Steering: sharper at low speed, drift builds at high speed + full lock.
  const steerAuthority = 1 - Math.min(0.55, Math.abs(car.speed) / RACE.playerTopSpeed * 0.55);
  car.heading += steer * RACE.steerRate * steerAuthority * dt * Math.sign(car.speed || 1) * Math.min(1, Math.abs(car.speed) / 8 + 0.25);
  car.drift = Math.abs(steer) > 0.85 && Math.abs(car.speed) > 30 ? Math.min(1, car.drift + dt * 2) : Math.max(0, car.drift - dt * 3);

  // Longitudinal.
  const top = car.boostTimer > 0 ? RACE.playerTopSpeed + RACE.boostAdd : RACE.playerTopSpeed;
  if (throttle > 0) car.speed += RACE.accel * throttle * dt * (1 - Math.max(0, car.speed) / (top * 1.15));
  if (brake > 0) car.speed -= RACE.brake * brake * dt;
  car.speed -= car.speed * (car.offTrack ? RACE.offTrackDrag : RACE.drag) * dt * 0.35;
  if (car.speed < 0) car.speed = Math.max(car.speed, -8);
  if (car.speed > top) car.speed = Math.max(top, car.speed - 30 * dt);

  // Boost pads.
  car.boostCooldown = Math.max(0, car.boostCooldown - dt);
  car.boostTimer = Math.max(0, car.boostTimer - dt);
  if (car.boostCooldown <= 0 && !car.offTrack) {
    for (const pad of pads) {
      const pd = Math.abs(((car.sample - pad.sample + count / 2) % count) - count / 2);
      if (pd < 6) {
        car.boostTimer = RACE.boostSeconds;
        car.boostCooldown = 4;
        car.speed = Math.min(car.speed + 8, top + RACE.boostAdd);
        events.boosted = true;
        break;
      }
    }
  }

  // Move; barrier scrape pushes the car back inside and bounces its heading
  // back toward the road, so a car can never wedge itself against the rail.
  const nx = car.x + Math.sin(car.heading) * car.speed * dt;
  const nz = car.z + Math.cos(car.heading) * car.speed * dt;
  car.x = nx; car.z = nz;
  car.scrapeCooldown = Math.max(0, (car.scrapeCooldown || 0) - dt);
  if (lateralDist > TRACK.halfWidth + 3.2) {
    const p = samples.points[car.sample];
    const dx = car.x - p.x;
    const dz = car.z - p.z;
    const len = Math.hypot(dx, dz) || 1;
    const push = (TRACK.halfWidth + 3.2) / len;
    car.x = p.x + dx * push;
    car.z = p.z + dz * push;
    const t = samples.tangents[car.sample];
    const tanHeading = Math.atan2(t.x, t.z);
    let dh = tanHeading - car.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    car.heading += dh * 0.45;
    car.speed *= 0.8;
    if (car.scrapeCooldown <= 0) {
      car.scrapeCooldown = 0.4;
      events.scraped = true;
    }
  }

  // Lap bookkeeping: a lap counts only after the halfway checkpoint.
  const total = car.unwrapped;
  const lapLen = count;
  if (!car.halfPassed && total >= lapLen / 2) car.halfPassed = true;
  if (car.halfPassed && total >= car.lap * lapLen) {
    car.lap += 1;
    car.halfPassed = false;
    if (car.lapStart > 0) car.bestLap = now - car.lapStart;
    car.lapStart = now;
  }

  // Mesh pose: yaw + lean into corners + bob on boost.
  car.mesh.position.set(car.x, 0.05 + Math.sin(now * 22) * 0.012 * Math.abs(car.speed) / 60, car.z);
  car.mesh.rotation.y = car.heading;
  car.mesh.rotation.z = -steer * 0.06 * Math.min(1, Math.abs(car.speed) / 40);
  car.mesh.rotation.x = car.boostTimer > 0 ? -0.03 : 0;
  const spin = car.speed * dt * 2.4;
  for (const w of car.mesh.userData.wheels) w.rotation.x += spin;
  return events;
}

/** AI steering: aim at a point ahead on the centreline plus a personal offset. */
export function aiDrive(car, samples, dt, difficulty) {
  const count = samples.count;
  // Off the road: aim straight back at the centreline to recover.
  const aimSample = car.offTrack ? car.sample : (car.sample + 26) % count;
  const p = samples.points[aimSample];
  const t = samples.tangents[aimSample];
  const n = { x: -t.z, z: t.x };
  const wobble = Math.sin(car.unwrapped * 0.02 + car.aiOffset * 3) * 2.5;
  const tx = p.x + n.x * (car.aiOffset + wobble);
  const tz = p.z + n.z * (car.aiOffset + wobble);
  const desired = Math.atan2(tx - car.x, tz - car.z);
  let steer = clampAngle(desired - car.heading) / 0.6;
  steer = Math.max(-1, Math.min(1, steer));
  // Brake for the hairpin: look at how much the tangent turns ahead.
  const ahead2 = (car.sample + 70) % count;
  const t2 = samples.tangents[ahead2];
  const turn = Math.abs(clampAngle(Math.atan2(t2.x, t2.z) - Math.atan2(t.x, t.z)));
  const target = turn > 0.55 ? 30 : RACE.aiTopSpeed * difficulty;
  const throttle = car.speed < target ? 1 : 0;
  const brake = car.speed > target + 6 ? 1 : 0;
  return { steer, throttle, brake };
}

export function raceProgress(car, samples) {
  return (car.lap - 1) * samples.count + car.unwrapped;
}
