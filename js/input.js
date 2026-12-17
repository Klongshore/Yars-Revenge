/*
 * Bramblewing - keyboard, mouse, touch and gamepad input.
 * Turns everything into { dx, dy, fire } for the game rules.
 */
(function (root) {
  'use strict';

  function createInput(canvas, opts) {
    const W = opts.width;
    const H = opts.height;
    const keys = new Set();
    let firePressed = false;
    let mode = 'keys'; // keys | pointer | touch
    let pointer = null; // target in game coordinates
    let touchSteer = null; // touch id steering Kestra
    let touchFire = null; // touch id on the fire button
    let usedTouch = false;
    let padFireWas = false;
    let padStartWas = false;
    const handlers = { action: () => {}, pause: () => {}, mute: () => {}, letter: () => {}, backspace: () => {}, enter: () => {} };

    const fireButton = { x: W - 70, y: H - 70, r: 46 };
    const pauseButton = { x: W - 60, y: 54, w: 40, h: 34 };

    function toGame(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      return { x: ((clientX - r.left) / r.width) * W, y: ((clientY - r.top) / r.height) * H };
    }

    function onFireButton(p) {
      return Math.hypot(p.x - fireButton.x, p.y - fireButton.y) <= fireButton.r + 10;
    }

    function onPauseButton(p) {
      return p.x >= pauseButton.x && p.x <= pauseButton.x + pauseButton.w && p.y >= pauseButton.y && p.y <= pauseButton.y + pauseButton.h;
    }

    const MOVE_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];
    const FIRE_KEYS = ['Space', 'KeyJ', 'KeyZ', 'ControlLeft', 'ControlRight'];

    root.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        handlers.enter();
        e.preventDefault();
        return;
      }
      if (e.code === 'Backspace') {
        handlers.backspace();
        e.preventDefault();
        return;
      }
      if (/^Key[A-Z]$/.test(e.code) || /^Digit[0-9]$/.test(e.code)) {
        if (handlers.letter(e.code.slice(-1))) {
          e.preventDefault();
          return;
        }
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (!e.repeat) handlers.pause();
        e.preventDefault();
        return;
      }
      if (e.code === 'KeyM') {
        if (!e.repeat) handlers.mute();
        return;
      }
      if (MOVE_KEYS.includes(e.code)) {
        keys.add(e.code);
        mode = 'keys';
        e.preventDefault();
      }
      if (FIRE_KEYS.includes(e.code)) {
        if (!e.repeat) {
          firePressed = true;
          handlers.action();
        }
        e.preventDefault();
      }
    });
    root.addEventListener('keyup', (e) => keys.delete(e.code));
    root.addEventListener('blur', () => keys.clear());

    canvas.addEventListener('mousemove', (e) => {
      pointer = toGame(e.clientX, e.clientY);
      if (mode !== 'touch') mode = 'pointer';
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      pointer = toGame(e.clientX, e.clientY);
      mode = 'pointer';
      firePressed = true;
      handlers.action();
    });
    canvas.addEventListener('mouseleave', () => {
      if (mode === 'pointer') pointer = null;
    });

    function touchStart(e) {
      e.preventDefault();
      usedTouch = true;
      mode = 'touch';
      for (const t of e.changedTouches) {
        const p = toGame(t.clientX, t.clientY);
        if (onPauseButton(p)) {
          handlers.pause('touch');
          continue;
        }
        if (onFireButton(p)) {
          touchFire = t.identifier;
          firePressed = true;
          handlers.action('touch');
        } else if (touchSteer === null) {
          touchSteer = t.identifier;
          pointer = p;
          handlers.action('touch-steer');
        }
      }
    }
    function touchMove(e) {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === touchSteer) pointer = toGame(t.clientX, t.clientY);
      }
    }
    function touchEnd(e) {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === touchSteer) {
          touchSteer = null;
          pointer = null;
        }
        if (t.identifier === touchFire) touchFire = null;
      }
    }
    canvas.addEventListener('touchstart', touchStart, { passive: false });
    canvas.addEventListener('touchmove', touchMove, { passive: false });
    canvas.addEventListener('touchend', touchEnd, { passive: false });
    canvas.addEventListener('touchcancel', touchEnd, { passive: false });

    function readPad() {
      const pads = root.navigator && root.navigator.getGamepads ? root.navigator.getGamepads() : [];
      for (const p of pads || []) {
        if (!p || !p.connected) continue;
        let dx = p.axes[0] || 0;
        let dy = p.axes[1] || 0;
        if (Math.abs(dx) < 0.2) dx = 0;
        if (Math.abs(dy) < 0.2) dy = 0;
        const b = (i) => p.buttons[i] && p.buttons[i].pressed;
        if (b(14)) dx = -1;
        if (b(15)) dx = 1;
        if (b(12)) dy = -1;
        if (b(13)) dy = 1;
        const fire = b(0) || b(1) || b(2) || b(7);
        const start = b(9);
        return { dx, dy, fire, start };
      }
      return null;
    }

    function poll(hero) {
      let dx = 0;
      let dy = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) dx -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) dx += 1;
      if (keys.has('ArrowUp') || keys.has('KeyW')) dy -= 1;
      if (keys.has('ArrowDown') || keys.has('KeyS')) dy += 1;

      if (dx === 0 && dy === 0 && pointer && hero && mode !== 'keys') {
        let vx = pointer.x - hero.x;
        let vy = pointer.y - hero.y;
        // Kestra wraps top to bottom, so steer the short way round.
        if (vy > H / 2) vy -= H;
        if (vy < -H / 2) vy += H;
        const d = Math.hypot(vx, vy);
        if (d > 6) {
          const m = Math.min(1, d / 24);
          dx = (vx / d) * m;
          dy = (vy / d) * m;
        }
      }

      const pad = readPad();
      if (pad) {
        if (pad.dx || pad.dy) {
          dx = pad.dx;
          dy = pad.dy;
          mode = 'keys';
        }
        if (pad.fire && !padFireWas) {
          firePressed = true;
          handlers.action('pad');
        }
        if (pad.start && !padStartWas) handlers.pause();
        padFireWas = pad.fire;
        padStartWas = pad.start;
      }

      const fire = firePressed;
      firePressed = false;
      return { dx, dy, fire };
    }

    return {
      poll,
      on(name, fn) { handlers[name] = fn; },
      get usedTouch() { return usedTouch; },
      get fireHeld() { return touchFire !== null; },
      clearFire() { firePressed = false; },
      fireButton,
      pauseButton,
    };
  }

  root.Bramblewing = root.Bramblewing || {};
  root.Bramblewing.createInput = createInput;
})(typeof self !== 'undefined' ? self : this);
