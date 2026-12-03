// Keyboard + mouse input. Arrows / WASD drive; mouse steers while the pointer
// is held down (pointer X relative to screen centre); Space brakes, M mutes,
// Enter / click starts, R restarts, P pauses.
export function createInput(audio) {
  const keys = new Set();
  let mouseSteer = 0;
  let mouseHeld = false;
  let onStart = null;
  let onPause = null;
  let onRestart = null;

  const CODE = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'brake',
  };

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' && onStart) { onStart(); return; }
    if (e.code === 'KeyR' && onRestart) { onRestart(); return; }
    if (e.code === 'KeyP' && onPause) { onPause(); return; }
    if (e.code === 'KeyM' && audio) { audio.toggleMute(); return; }
    if (CODE[e.code]) {
      keys.add(CODE[e.code]);
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (CODE[e.code]) keys.delete(CODE[e.code]);
  });
  window.addEventListener('blur', () => keys.clear());
  window.addEventListener('mousedown', (e) => {
    mouseHeld = true;
    mouseSteer = (e.clientX / window.innerWidth) * 2 - 1;
  });
  window.addEventListener('mouseup', () => { mouseHeld = false; mouseSteer = 0; });
  window.addEventListener('mousemove', (e) => {
    if (mouseHeld) mouseSteer = Math.max(-1, Math.min(1, (e.clientX / window.innerWidth) * 2 - 1));
  });

  return {
    read() {
      let steer = 0;
      if (keys.has('left')) steer -= 1;
      if (keys.has('right')) steer += 1;
      if (mouseHeld) steer = Math.max(-1, Math.min(1, steer + mouseSteer * 0.9));
      return {
        steer: Math.max(-1, Math.min(1, steer)),
        throttle: keys.has('up') || mouseHeld ? 1 : 0,
        brake: keys.has('down') || keys.has('brake') ? 1 : 0,
      };
    },
    set onStart(fn) { onStart = fn; },
    set onPause(fn) { onPause = fn; },
    set onRestart(fn) { onRestart = fn; },
    start() { if (onStart) onStart(); },
    pause() { if (onPause) onPause(); },
    restart() { if (onRestart) onRestart(); },
  };
}
