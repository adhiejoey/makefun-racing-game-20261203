// Race state machine: title -> countdown -> race (3 laps, 4 cars) -> results.
// Lap counting lives in car.js; this file owns phase, positions and results.
import { RACE, RIVALS, PLAYER } from './config.js';
import { createCar, stepCar, aiDrive, raceProgress } from './car.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_DONE = 'done';

export function createRace(samples, pads, scene) {
  let cars = [];
  let phase = PHASE_TITLE;
  let countdown = 0;
  let raceTime = 0;
  let lastCount = -1;
  let paused = false;
  const events = { onCount: null, onLap: null, onFinish: null, onBoost: null, onScrape: null };

  function buildCars() {
    for (const c of cars) scene.remove(c.mesh);
    cars = [];
    const grid = [
      { spec: PLAYER, sample: 0, lateral: 3.5, ai: false },
      { spec: RIVALS[0], sample: -14, lateral: -3.5, ai: true },
      { spec: RIVALS[1], sample: -28, lateral: 3.5, ai: true },
      { spec: RIVALS[2], sample: -42, lateral: -3.5, ai: true },
    ];
    for (const g of grid) {
      const car = createCar(g.spec, samples, g.sample, g.lateral);
      car.isPlayer = !g.ai;
      car.aiDifficulty = 0.94 + (g.spec === RIVALS[0] ? 0.05 : 0);
      car.lapStart = 0;
      scene.add(car.mesh);
      cars.push(car);
    }
  }

  function positionOf(player) {
    const order = [...cars].sort((a, b) => raceProgress(b, samples) - raceProgress(a, samples));
    return order.indexOf(player) + 1;
  }

  function sortedResults() {
    const order = [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return raceProgress(b, samples) - raceProgress(a, samples);
    });
    return order;
  }

  buildCars();

  return {
    events,
    get cars() { return cars; },
    get player() { return cars[0]; },
    get phase() { return phase; },
    get raceTime() { return raceTime; },
    get paused() { return paused; },
    get position() { return positionOf(cars[0]); },

    start() {
      buildCars();
      phase = PHASE_COUNTDOWN;
      countdown = RACE.countdownSeconds;
      raceTime = 0;
      lastCount = -1;
    },
    toTitle() {
      buildCars();
      phase = PHASE_TITLE;
      raceTime = 0;
    },
    // Screenshot mode only: jump straight into the race, skipping the countdown.
    _forceRace() {
      phase = PHASE_RACE;
      raceTime = 0;
      for (const c of cars) c.lapStart = 0;
    },
    togglePause() {
      if (phase === PHASE_RACE || phase === PHASE_COUNTDOWN) {
        paused = !paused;
        return paused;
      }
      return false;
    },

    update(dt, input, audio, hud) {
      if (paused) return;
      if (phase === PHASE_COUNTDOWN) {
        countdown -= dt;
        const n = Math.ceil(countdown);
        if (n !== lastCount && n > 0) { lastCount = n; hud.countdown(String(n)); if (events.onCount) events.onCount(false); }
        if (countdown <= 0) {
          phase = PHASE_RACE;
          hud.countdown('GO!');
          if (events.onCount) events.onCount(true);
          setTimeout(() => hud.countdown(''), 700);
          for (const c of cars) c.lapStart = 0;
        }
        return;
      }
      if (phase !== PHASE_RACE) return;
      raceTime += dt;
      const player = cars[0];
      const prevLap = player.lap;
      for (let i = 0; i < cars.length; i += 1) {
        const car = cars[i];
        if (car.finished) continue; // Already across the line: hold its result.
        let ev;
        if (car.isPlayer) {
          const inp = input.read();
          ev = stepCar(car, dt, inp.steer, inp.throttle, inp.brake, samples, pads, raceTime);
          if (audio) {
            audio.setEngine(Math.min(1, Math.abs(car.speed) / RACE.playerTopSpeed), car.boostTimer > 0);
            if (car.drift > 0.6) audio.skid(car.drift * 0.4);
          }
        } else {
          // Rubber-band: a rival far behind gets a little extra pace.
          const gap = raceProgress(player, samples) - raceProgress(car, samples);
          const diff = car.aiDifficulty + Math.max(-0.04, Math.min(0.06, gap / samples.count * 0.5));
          const d2 = aiDrive(car, samples, dt, diff);
          ev = stepCar(car, dt, d2.steer, d2.throttle, d2.brake, samples, pads, raceTime);
        }
        if (ev.boosted && events.onBoost) events.onBoost(car.isPlayer);
        if (ev.scraped && car.isPlayer && events.onScrape) events.onScrape();
        if (!car.finished && car.lap > RACE.laps) {
          car.finished = true;
          car.finishTime = raceTime;
          if (car.isPlayer && events.onFinish) events.onFinish(raceTime);
        }
      }
      if (player.lap !== prevLap && player.lap <= RACE.laps) {
        if (events.onLap) events.onLap(player.lap);
      }
      if (cars.every((c) => c.finished) || (player.finished && raceTime - player.finishTime > 12)) {
        phase = PHASE_DONE;
        const order = sortedResults();
        const rows = order.map((c) => ({
          name: c.isPlayer ? 'YOU — Courier 7' : c.spec.name,
          you: c.isPlayer,
          time: c.finishTime != null ? hud.fmtTime(c.finishTime) : 'DNF',
        }));
        hud.showResults(rows, player.finishTime != null ? hud.fmtTime(player.finishTime) : null);
        if (events.onFinish && !player.finished) events.onFinish(null);
      }
    },
  };
}
