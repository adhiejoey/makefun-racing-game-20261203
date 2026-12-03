// HUD: DOM overlay (lap, position, speed, time, story, messages, minimap)
// kept off the road so the 3D frame stays clean at 300px.
export function createHud(samples) {
  const $ = (id) => document.getElementById(id);
  const lapEl = $('hud-lap');
  const posEl = $('hud-pos');
  const speedEl = $('hud-speed');
  const timeEl = $('hud-time');
  const msgEl = $('hud-msg');
  const countEl = $('hud-count');
  const bannerEl = $('hud-banner');
  const map = $('minimap');
  const mapCtx = map.getContext('2d');
  let msgTimer = 0;

  // Pre-render the track outline once.
  const pts = samples.points;
  let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  const pad = 12;
  const scale = Math.min(
    (map.width - pad * 2) / (maxX - minX),
    (map.height - pad * 2) / (maxZ - minZ));
  const ox = pad - minX * scale;
  const oz = pad - minZ * scale;
  const toMap = (x, z) => [x * scale + ox, z * scale + oz];

  function drawMap(cars, playerIndex) {
    mapCtx.clearRect(0, 0, map.width, map.height);
    mapCtx.strokeStyle = 'rgba(255,255,255,0.55)';
    mapCtx.lineWidth = 2;
    mapCtx.beginPath();
    pts.forEach((p, i) => {
      const [x, y] = toMap(p.x, p.z);
      if (i === 0) mapCtx.moveTo(x, y); else mapCtx.lineTo(x, y);
    });
    mapCtx.closePath();
    mapCtx.stroke();
    const [fx, fy] = toMap(pts[0].x, pts[0].z);
    mapCtx.fillStyle = '#ffd166';
    mapCtx.fillRect(fx - 3, fy - 3, 6, 6);
    cars.forEach((car, i) => {
      const [x, y] = toMap(car.x, car.z);
      mapCtx.fillStyle = i === playerIndex ? '#ff5a1f' : '#ffffff';
      mapCtx.beginPath();
      mapCtx.arc(x, y, i === playerIndex ? 4 : 3, 0, Math.PI * 2);
      mapCtx.fill();
    });
  }

  function fmtTime(t) {
    const m = Math.floor(t / 60);
    const s = (t % 60).toFixed(1).padStart(4, '0');
    return `${m}:${s}`;
  }

  return {
    update(state) {
      const { player, cars, position, raceTime, phase } = state;
      lapEl.textContent = `LAP ${Math.min(player.lap, 3)}/3`;
      posEl.textContent = `P${position}/4`;
      posEl.className = position === 1 ? 'pos first' : 'pos';
      speedEl.textContent = `${Math.round(Math.abs(player.speed) * 3.6)}`;
      timeEl.textContent = fmtTime(raceTime);
      bannerEl.style.display = phase === 'race' || phase === 'countdown' ? 'block' : 'none';
      if (player.boostTimer > 0) {
        msgEl.textContent = 'BOOST!';
        msgEl.className = 'hud msg boost';
      } else if (player.offTrack) {
        msgEl.textContent = 'OFF TRACK — SLOW!';
        msgEl.className = 'hud msg warn';
      } else if (player.drift > 0.6) {
        msgEl.textContent = 'DRIFT!';
        msgEl.className = 'hud msg drift';
      } else if (msgTimer <= 0) {
        msgEl.textContent = '';
        msgEl.className = 'hud msg';
      }
      msgTimer -= 1 / 60;
      drawMap(cars, 0);
    },
    flash(text, cls) {
      msgEl.textContent = text;
      msgEl.className = `hud msg ${cls || ''}`;
      msgTimer = 2.2;
    },
    countdown(text) {
      countEl.textContent = text;
      countEl.style.display = text ? 'block' : 'none';
    },
    showTitle() {
      document.body.classList.add('ui-overlay');
      $('screen-title').style.display = 'flex';
      $('screen-results').style.display = 'none';
    },
    hideTitle() {
      document.body.classList.remove('ui-overlay');
      $('screen-title').style.display = 'none';
    },
    showResults(rows, playerTime) {
      document.body.classList.add('ui-overlay');
      const el = $('screen-results');
      $('results-body').innerHTML = rows.map((r, i) =>
        `<div class="row${r.you ? ' you' : ''}"><span>${i + 1}. ${r.name}</span><span>${r.time}</span></div>`).join('');
      $('results-sub').textContent = playerTime
        ? `Your time ${playerTime} — the ferry leaves at dawn. Race again?`
        : 'Race again?';
      el.style.display = 'flex';
    },
    hideResults() {
      document.body.classList.remove('ui-overlay');
      $('screen-results').style.display = 'none';
    },
    setPaused(paused) {
      $('screen-paused').style.display = paused ? 'flex' : 'none';
    },
    fmtTime,
  };
}
