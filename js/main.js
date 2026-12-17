/*
 * Bramblewing - wires the rules, drawing, sound and input together.
 */
(function (root) {
  'use strict';

  const BW = root.Bramblewing;
  const game = BW.game;
  const scores = BW.scores;
  const audio = BW.audio;
  const W = game.CONFIG.width;
  const H = game.CONFIG.height;
  const STEP = 1 / 120;

  const canvas = document.getElementById('game');
  canvas.width = W;
  canvas.height = H;
  const renderer = BW.createRenderer(canvas);
  const input = BW.createInput(canvas, { width: W, height: H });

  let storage = null;
  try {
    storage = root.localStorage;
  } catch (e) {
    storage = null;
  }
  const MUTE_KEY = 'bramblewing.muted';
  try {
    audio.setMuted(storage && storage.getItem(MUTE_KEY) === '1');
  } catch (e) {
    /* ignore */
  }

  const ui = {
    screen: 'title', // title | play | paused | gameover | entry
    scores: scores.load(storage),
    entryName: '',
    highlight: -1,
    muted: audio.isMuted(),
    touch: false,
    fireHeld: false,
    fireButton: input.fireButton,
    pauseButton: input.pauseButton,
  };

  let state = null;
  let acc = 0;
  let last = performance.now();
  let wall = 0;
  let screenTime = 0; // guards against a key press both ending and restarting

  function setScreen(name) {
    ui.screen = name;
    screenTime = 0;
  }

  function startGame() {
    audio.unlock();
    state = game.createGame({ seed: (Math.random() * 0xffffffff) >>> 0 });
    renderer.clearEffects();
    input.clearFire();
    ui.highlight = -1;
    setScreen('play');
    audio.play('start');
  }

  function saveEntry() {
    const r = scores.insert(ui.scores, {
      name: ui.entryName,
      score: state.score,
      level: state.level,
      date: scores.today(),
    });
    ui.scores = r.list;
    ui.highlight = r.rank;
    scores.save(storage, ui.scores);
    setScreen('gameover');
  }

  input.on('action', (src) => {
    audio.unlock();
    if (screenTime < 0.5) return;
    if (ui.screen === 'title' || ui.screen === 'gameover') {
      startGame();
    } else if (ui.screen === 'entry' && (src === 'touch' || src === 'touch-steer' || src === 'pad')) {
      saveEntry();
    } else if (ui.screen === 'paused' && (src === 'touch' || src === 'touch-steer')) {
      setScreen('play');
    }
  });
  input.on('pause', () => {
    if (ui.screen === 'play') setScreen('paused');
    else if (ui.screen === 'paused') setScreen('play');
  });
  input.on('mute', () => {
    if (ui.screen === 'entry') return;
    audio.unlock();
    ui.muted = audio.toggle();
    try {
      if (storage) storage.setItem(MUTE_KEY, ui.muted ? '1' : '0');
    } catch (e) {
      /* ignore */
    }
  });
  input.on('letter', (ch) => {
    if (ui.screen !== 'entry') return false;
    if (ui.entryName.length < 3) ui.entryName += ch;
    return true;
  });
  input.on('backspace', () => {
    if (ui.screen === 'entry') ui.entryName = ui.entryName.slice(0, -1);
  });
  input.on('enter', () => {
    if (ui.screen === 'entry') saveEntry();
    else if ((ui.screen === 'title' || ui.screen === 'gameover') && screenTime >= 0.5) startGame();
  });

  // Pause when the tab is hidden.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && ui.screen === 'play') setScreen('paused');
  });

  function onGameEvents(events) {
    renderer.handleEvents(events);
    for (const e of events) {
      if (e.type === 'points') continue;
      audio.play(e.type);
      if (e.type === 'gameOver') {
        if (scores.qualifies(ui.scores, state.score)) {
          ui.entryName = '';
          setScreen('entry');
        } else {
          ui.highlight = -1;
          setScreen('gameover');
        }
      }
    }
  }

  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.1) dt = 0.1;
    wall += dt;
    screenTime += dt;
    ui.touch = input.usedTouch;
    ui.fireHeld = input.fireHeld;

    if (ui.screen === 'play' && state) {
      acc += dt;
      let first = true;
      while (acc >= STEP) {
        const inp = input.poll(state.hero);
        if (!first) inp.fire = false;
        first = false;
        game.step(state, inp, STEP);
        acc -= STEP;
        onGameEvents(game.drainEvents(state));
        if (ui.screen !== 'play') break;
      }
    } else {
      acc = 0;
      input.poll(state ? state.hero : null);
    }
    if (ui.screen !== 'paused') renderer.update(dt);
    renderer.draw(state, ui, wall);
    root.requestAnimationFrame(frame);
  }

  // Keep the 800x560 playfield as large as the window allows.
  function fit() {
    const scale = Math.min(root.innerWidth / W, root.innerHeight / H);
    canvas.style.width = Math.floor(W * scale) + 'px';
    canvas.style.height = Math.floor(H * scale) + 'px';
  }
  root.addEventListener('resize', fit);
  fit();

  root.requestAnimationFrame(frame);

  // Handy for poking at the game from the browser console.
  BW.debug = { get state() { return state; }, ui };
})(typeof self !== 'undefined' ? self : this);
