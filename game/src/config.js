// Midnight Harbor GP — shared constants and the harbor circuit definition.
// Original track: a night loop around the container harbor, over the drawbridge,
// through the hairpin at the lighthouse and back down the long quay straight.
export const TRACK = {
  width: 15,
  halfWidth: 7.5,
  laps: 3,
  // Closed loop control points (x, z). The shape is the memory hook: a long quay
  // straight, a tight lighthouse hairpin, an S through the container yard.
  points: [
    [0, -165], [85, -158], [150, -118], [172, -45], [142, 28],
    [162, 102], [112, 162], [32, 172], [-52, 148], [-122, 168],
    [-172, 112], [-182, 32], [-152, -58], [-102, -122], [-42, -152],
  ],
  // Boost pads sit at these fractions of a lap: quay straight, bridge exit, yard S.
  boostPads: [0.16, 0.52, 0.84],
};

export const RACE = {
  laps: 3,
  countdownSeconds: 3,
  playerTopSpeed: 62, // world units / s (~225 km/h on the HUD scale)
  aiTopSpeed: 58,
  accel: 40,
  brake: 55,
  drag: 0.28,
  offTrackDrag: 2.2,
  steerRate: 2.1,
  boostAdd: 26,
  boostSeconds: 1.6,
};

export const RIVALS = [
  { name: 'VELA', color: 0x19c2b8, accent: 0x0a5e59, shape: 'wedge' },
  { name: 'KITE', color: 0x9b5cff, accent: 0x4a1d96, shape: 'box' },
  { name: 'MARLOWE', color: 0xffc21c, accent: 0x7a5200, shape: 'long' },
];

export const PLAYER = { name: 'YOU', color: 0xff5a1f, accent: 0x7a1e00, shape: 'wedge' };

export const STORY =
  '03:12 AM — the harbor\u2019s last courier run. Beat the dawn ferry: 3 laps, no second chances.';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
