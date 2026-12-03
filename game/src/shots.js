// Screenshot scenes: drive the real race forward from a fresh start with a
// simple autopilot (steer at the centreline ahead, brake for tight turns),
// so each ?shot= frame is what a short real game looks like. Same seed,
// same frame.
import { PHASE_RACE } from './race.js';
import { stepCar, aiDrive, raceProgress } from './car.js';

const STEP = 1 / 60;

function autopilot(car, samples) {
  const count = samples.count;
  // Off the road: aim straight back at the centreline to recover.
  const aim = car.offTrack ? car.sample : (car.sample + 45) % count;
  const p = samples.points[aim];
  const desired = Math.atan2(p.x - car.x, p.z - car.z);
  let steer = desired - car.heading;
  while (steer > Math.PI) steer -= Math.PI * 2;
  while (steer < -Math.PI) steer += Math.PI * 2;
  steer = Math.max(-1, Math.min(1, steer / 0.5));
  const t = samples.tangents[car.sample];
  const t2 = samples.tangents[(car.sample + 80) % count];
  const turn = Math.abs(Math.atan2(t2.x, t2.z) - Math.atan2(t.x, t.z));
  const target = turn > 0.9 ? 26 : 60;
  return {
    steer,
    throttle: car.speed < target ? 1 : 0,
    brake: car.speed > target + 8 ? 1 : 0,
  };
}

/** Advance `race` to the named scene and return the HUD phase to draw. */
export function stageShot(name, race, samples, pads) {
  race.start();
  // Skip the countdown: shots are mid-race frames.
  race._forceRace();
  const seconds = name === 'finish' ? 185 : name === 'boost' ? 120 : name === 'race' ? 32 : 12;
  let t = 0;
  const player = race.player;
  while (t < seconds) {
    const dt = STEP;
    t += dt;
    for (const car of race.cars) {
      if (car.isPlayer) {
        const d = autopilot(car, samples);
        stepCar(car, dt, d.steer, d.throttle, d.brake, samples, pads, t);
      } else {
        const d = aiDrive(car, samples, dt, car.aiDifficulty);
        stepCar(car, dt, d.steer, d.throttle, d.brake, samples, pads, t);
      }
      if (!car.finished && car.lap > 3) { car.finished = true; car.finishTime = t; }
    }
    // Boost shot: stop the moment the player rides a pad, so the cyan pad
    // and the BOOST! callout are in the frame.
    if (name === 'boost' && player.boostTimer > 1.2) break;
    if (name === 'finish' && player.finished) break;
  }
  // Finish shot: guarantee the player crosses the line on camera. If the
  // sim did not finish 3 laps in time, park the car just before the line on
  // lap 3 and let the autopilot drive it through the gantry.
  if (name === 'finish' && !player.finished) {
    const count = samples.count;
    player.unwrapped = 3 * count - 30;
    player.sample = (3 * count - 30) % count;
    player.lap = 3;
    player.halfPassed = true;
    const p = samples.points[player.sample];
    const tg = samples.tangents[player.sample];
    player.x = p.x;
    player.z = p.z;
    player.heading = Math.atan2(tg.x, tg.z);
    player.speed = 50;
    for (let i = 0; i < 240; i += 1) {
      const d = autopilot(player, samples);
      stepCar(player, STEP, d.steer, d.throttle, d.brake, samples, pads, t);
      t += STEP;
      if (player.lap > 3) { player.finished = true; player.finishTime = t; break; }
    }
  }
  return { phase: PHASE_RACE, raceTime: t };
}

export function shotSeconds(name) {
  return name === 'finish' ? 185 : name === 'boost' ? 55 : name === 'race' ? 32 : 12;
}
