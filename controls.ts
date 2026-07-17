// Input handling: mobile joystick + camera drag + keyboard

export interface JoyState { x: number; y: number; active: boolean; }
export interface CamState { yaw: number; pitch: number; }

export interface Controls {
  joy: JoyState;
  cam: CamState;
  running: boolean;
  jumping: boolean;
  action: boolean;
  mount: boolean;
  tick: () => void;
  cleanup: () => void;
}

export function createControls(container: HTMLElement): Controls {
  const joy: JoyState = { x: 0, y: 0, active: false };
  const cam: CamState = { yaw: 0, pitch: 0.35 };
  let running = false;
  let jumping = false;
  let action = false;
  let mount = false;

  const keys: Record<string, boolean> = {};

  // Keyboard
  const onKeyDown = (e: KeyboardEvent) => {
    keys[e.code] = true;
    if (e.code === 'Space') { jumping = true; e.preventDefault(); }
    if (e.code === 'KeyF') mount = true;
    if (e.code === 'KeyE') action = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') running = true;
  };
  const onKeyUp = (e: KeyboardEvent) => {
    keys[e.code] = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') running = false;
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // Update joy.x/y from keys each frame (call from game loop)
  function tickKeys() {
    let x = 0, y = 0;
    if (keys['KeyW'] || keys['ArrowUp'])    y = -1;
    if (keys['KeyS'] || keys['ArrowDown'])  y = 1;
    if (keys['KeyA'] || keys['ArrowLeft'])  x = -1;
    if (keys['KeyD'] || keys['ArrowRight']) x = 1;
    if (x !== 0 || y !== 0) {
      joy.active = true;
      joy.x = x; joy.y = y;
    } else if (!joy.active) {
      joy.x = 0; joy.y = 0;
    }
  }

  // Touch joystick (left side)
  let joyTouchId = -1;
  let joyOriginX = 0, joyOriginY = 0;
  const JOY_RADIUS = 55;

  // Camera drag (right side)
  let camTouchId = -1;
  let camLastX = 0, camLastY = 0;

  // Mouse camera drag
  let mouseDrag = false;
  let mouseLastX = 0, mouseLastY = 0;

  const onTouchStart = (e: TouchEvent) => {
    e.preventDefault();
    for (const t of Array.from(e.changedTouches)) {
      const isLeft = t.clientX < window.innerWidth * 0.45;
      if (isLeft && joyTouchId === -1) {
        joyTouchId = t.identifier;
        joyOriginX = t.clientX; joyOriginY = t.clientY;
        joy.active = true;
      } else if (!isLeft && camTouchId === -1) {
        camTouchId = t.identifier;
        camLastX = t.clientX; camLastY = t.clientY;
      }
    }
  };
  const onTouchMove = (e: TouchEvent) => {
    e.preventDefault();
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === joyTouchId) {
        const dx = t.clientX - joyOriginX;
        const dy = t.clientY - joyOriginY;
        const len = Math.hypot(dx, dy);
        const scale = len > JOY_RADIUS ? JOY_RADIUS / len : 1;
        joy.x = (dx * scale) / JOY_RADIUS;
        joy.y = (dy * scale) / JOY_RADIUS;
      } else if (t.identifier === camTouchId) {
        const dx = t.clientX - camLastX;
        const dy = t.clientY - camLastY;
        cam.yaw -= dx * 0.005;
        cam.pitch = Math.max(0.08, Math.min(1.3, cam.pitch + dy * 0.004));
        camLastX = t.clientX; camLastY = t.clientY;
      }
    }
  };
  const onTouchEnd = (e: TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === joyTouchId) {
        joyTouchId = -1; joy.x = 0; joy.y = 0; joy.active = false;
      }
      if (t.identifier === camTouchId) camTouchId = -1;
    }
  };

  container.addEventListener('touchstart', onTouchStart, { passive: false });
  container.addEventListener('touchmove',  onTouchMove,  { passive: false });
  container.addEventListener('touchend',   onTouchEnd,   { passive: false });
  container.addEventListener('touchcancel',onTouchEnd,   { passive: false });

  const onMouseDown = (e: MouseEvent) => {
    if (e.button === 0) { mouseDrag = true; mouseLastX = e.clientX; mouseLastY = e.clientY; }
  };
  const onMouseMove = (e: MouseEvent) => {
    if (!mouseDrag) return;
    const dx = e.clientX - mouseLastX, dy = e.clientY - mouseLastY;
    cam.yaw -= dx * 0.004;
    cam.pitch = Math.max(0.08, Math.min(1.3, cam.pitch + dy * 0.003));
    mouseLastX = e.clientX; mouseLastY = e.clientY;
  };
  const onMouseUp = () => { mouseDrag = false; };
  container.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);

  const ctrl = {
    joy, cam,
    get running() { return running; },
    set running(v) { running = v; },
    get jumping() { return jumping; },
    set jumping(v) { jumping = v; },
    get action() { return action; },
    set action(v) { action = v; },
    get mount() { return mount; },
    set mount(v) { mount = v; },
    tick() { tickKeys(); },
    cleanup() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('touchend', onTouchEnd);
      container.removeEventListener('touchcancel', onTouchEnd);
      container.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    }
  };

  return ctrl;
}
