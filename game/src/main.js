// Midnight Harbor GP — entry point. Three.js night race: chase camera, rain,
// lighthouse sweep, neon harbor. ?shot=title|race|boost|finish stages a
// deterministic scene for screenshots instead of running the live loop.
import * as THREE from 'three';
import { STORY, RACE } from './config.js';
import { buildTrackCurve, sampleTrack, buildTrackScene } from './track.js';
import { createRace, PHASE_TITLE, PHASE_RACE, PHASE_DONE } from './race.js';
import { createHud } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070b16);
scene.fog = new THREE.FogExp2(0x0e1830, 0.0021);

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 1200);
camera.position.set(0, 8, -30);

scene.add(new THREE.AmbientLight(0x4a5a80, 1.5));
const moonLight = new THREE.DirectionalLight(0xbfd4ff, 1.7);
moonLight.position.set(-120, 180, -160);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(2048, 2048);
moonLight.shadow.camera.left = -260;
moonLight.shadow.camera.right = 260;
moonLight.shadow.camera.top = 260;
moonLight.shadow.camera.bottom = -260;
moonLight.shadow.camera.far = 600;
scene.add(moonLight);
// Warm street lamps along the quay straight.
for (const [x, z] of [[-40, -158], [40, -158], [120, -130], [-120, -120], [150, 60], [-150, 60]]) {
  const lamp = new THREE.PointLight(0xffc978, 30, 55);
  lamp.position.set(x, 7, z);
  scene.add(lamp);
}

// Player headlights: one spotlight that rides with the car so the road ahead
// always reads at night.
const headlight = new THREE.SpotLight(0xfff2c0, 900, 70, 0.62, 0.45, 1.4);
scene.add(headlight);
scene.add(headlight.target);

const curve = buildTrackCurve();
const samples = sampleTrack(curve);
const { pads, rain, lhBeam } = buildTrackScene(scene, samples);

const audio = createAudio();
const input = createInput(audio);
const race = createRace(samples, pads, scene);
const hud = createHud(samples);

let shotState = null;
if (shot) {
  if (shot === 'title') {
    shotState = { phase: PHASE_TITLE, raceTime: 0 };
  } else {
    shotState = stageShot(shot, race, samples, pads);
    document.getElementById('screen-title').style.display = 'none';
    // Race shots run with the title screen dismissed, so the HUD must show.
    document.body.classList.remove('ui-overlay');
  }
  if (shot === 'boost') hud.flash('BOOST!', 'boost');
  if (shot === 'finish') hud.flash('FINAL LAP — FINISH AHEAD!', 'boost');
}

race.events.onCount = (final) => audio.count(final);
race.events.onLap = (lap) => {
  hud.flash(lap >= RACE.laps ? 'FINAL LAP!' : `LAP ${lap}/3`, 'boost');
  audio.count(false);
};
race.events.onBoost = (isPlayer) => { if (isPlayer) audio.boost(); };
race.events.onScrape = () => audio.scrape();
race.events.onFinish = (time) => { if (time != null) audio.fanfare(); };

input.onStart = () => {
  audio.unlock();
  if (race.phase === PHASE_TITLE || race.phase === PHASE_DONE) {
    hud.hideTitle();
    hud.hideResults();
    race.start();
  }
};
input.onRestart = () => {
  audio.unlock();
  hud.hideTitle();
  hud.hideResults();
  race.start();
};
input.onPause = () => {
  const paused = race.togglePause();
  hud.setPaused(paused);
};
document.getElementById('btn-start').addEventListener('click', () => input.start());
document.getElementById('btn-again').addEventListener('click', () => input.restart());
document.getElementById('btn-how').addEventListener('click', () => {
  const el = document.getElementById('howto');
  el.style.display = el.style.display === 'block' ? 'none' : 'block';
});
document.getElementById('btn-mute').addEventListener('click', (e) => {
  audio.unlock();
  e.target.textContent = audio.toggleMute() ? 'SOUND: OFF' : 'SOUND: ON';
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Chase camera ----------------------------------------------------------
const camPos = new THREE.Vector3(0, 8, -30);
const camTarget = new THREE.Vector3();
function updateCamera(dt, player) {
  const back = 13 + Math.min(6, Math.abs(player.speed) * 0.06);
  const desired = new THREE.Vector3(
    player.x - Math.sin(player.heading) * back,
    5.2 + Math.min(2, Math.abs(player.speed) * 0.02),
    player.z - Math.cos(player.heading) * back);
  camPos.lerp(desired, 1 - Math.pow(0.001, dt));
  camera.position.copy(camPos);
  camTarget.lerp(new THREE.Vector3(player.x, 1.4, player.z), 1 - Math.pow(0.0005, dt));
  camera.lookAt(camTarget);
  camera.fov = 68 + Math.min(14, Math.abs(player.speed) * 0.22);
  camera.updateProjectionMatrix();
}

// --- Rain follows the player ------------------------------------------------
const rainPos = rain.geometry.attributes.position;
function updateRain(dt, player, time) {
  for (let i = 0; i < rainPos.count; i += 1) {
    let y = rainPos.getY(i) - dt * 42;
    if (y < 0) {
      y = 55;
      rainPos.setX(i, player.x + (Math.random() - 0.5) * 220);
      rainPos.setZ(i, player.z + (Math.random() - 0.5) * 220);
    }
    rainPos.setY(i, y);
  }
  rainPos.needsUpdate = true;
  rain.position.y = 0;
  if (lhBeam) lhBeam.rotation.y = time * 0.35;
}

// --- Main loop ---------------------------------------------------------------
// Debug handle (also handy for play-testing): live race state.
window.__game = { race, samples, get player() { return race.player; } };

let last = performance.now();
let elapsed = 0;
let painted = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  elapsed += dt;
  if (!shot) race.update(dt, input, audio, hud);
  const player = race.player;
  updateCamera(dt, player);
  headlight.position.set(player.x, 2.2, player.z);
  headlight.target.position.set(
    player.x + Math.sin(player.heading) * 30, 0, player.z + Math.cos(player.heading) * 30);
  updateRain(dt, player, elapsed);
  hud.update({
    player,
    cars: race.cars,
    position: race.position,
    raceTime: shot ? shotState.raceTime : race.raceTime,
    phase: shot ? shotState.phase : race.phase,
  });
  renderer.render(scene, camera);
  painted += 1;
  if (shot && painted >= 3) window.__shotReady = true;
}
requestAnimationFrame(frame);
if (shot) {
  // Deterministic staged frame: snap the chase camera onto the car first
  // (the lerp would otherwise still be travelling from the spawn point),
  // then paint immediately so a fast screenshot still catches the scene.
  updateCamera(1, race.player);
  updateCamera(1, race.player);
  headlight.position.set(race.player.x, 2.2, race.player.z);
  headlight.target.position.set(
    race.player.x + Math.sin(race.player.heading) * 30, 0,
    race.player.z + Math.cos(race.player.heading) * 30);
  renderer.render(scene, camera);
}
