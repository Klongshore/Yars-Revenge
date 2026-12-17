/*
 * Bramblewing - drawing. All art is drawn with canvas shapes; no image files.
 */
(function (root) {
  'use strict';

  const G = () => root.Bramblewing.game;

  function createRenderer(canvas) {
    const ctx = canvas.getContext('2d');
    const cfg = G().CONFIG;
    const W = cfg.width;
    const H = cfg.height;
    const particles = [];
    const floaters = [];
    let flash = 0;
    let shake = 0;

    // Background stars and dew drops are decoration only, so they use Math.random.
    const motes = [];
    for (let i = 0; i < 40; i++) {
      motes.push({ x: Math.random() * W, y: Math.random() * H * 0.8, p: Math.random() * 6.28, s: 0.5 + Math.random() });
    }
    const dewDrops = [];
    for (let i = 0; i < 46; i++) {
      dewDrops.push({ x: Math.random(), y: Math.random() * H, v: 14 + Math.random() * 30, r: 1 + Math.random() * 2.4, p: Math.random() * 6.28 });
    }
    const grass = [];
    for (let x = 0; x < W; x += 7) grass.push({ x, h: 10 + Math.random() * 22, lean: Math.random() * 6 - 3 });

    function burst(x, y, color, n, speed, life) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = speed * (0.3 + Math.random());
        particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, color, r: 1.5 + Math.random() * 2.5 });
      }
    }

    function handleEvents(events) {
      for (const e of events) {
        switch (e.type) {
          case 'bite': burst(e.x, e.y, '#7fbf4d', 6, 70, 0.35); break;
          case 'cellShot':
          case 'lanceBlocked': burst(e.x, e.y, '#9bd35a', 10, 110, 0.45); break;
          case 'points': floaters.push({ x: e.x, y: e.y, text: String(e.points), life: 0.9 }); break;
          case 'death':
            burst(e.x, e.y, '#6ff0d8', 28, 160, 0.9);
            burst(e.x, e.y, '#ffffff', 10, 90, 0.6);
            shake = 0.4;
            break;
          case 'enemyDown':
            burst(e.x, e.y, '#ffcf4a', 60, 260, 1.4);
            burst(e.x, e.y, '#c04a8a', 40, 180, 1.2);
            flash = 1;
            shake = 0.6;
            break;
          case 'whirlLaunch': burst(e.x, e.y, '#d9e86a', 14, 90, 0.5); break;
          case 'lanceFire': burst(e.x + 10, e.y, '#fff1a8', 12, 120, 0.4); break;
          default: break;
        }
      }
    }

    function update(dt) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
      for (let i = floaters.length - 1; i >= 0; i--) {
        floaters[i].y -= 30 * dt;
        floaters[i].life -= dt;
        if (floaters[i].life <= 0) floaters.splice(i, 1);
      }
      for (const d of dewDrops) {
        d.y += d.v * dt;
        if (d.y > H + 4) d.y = -4;
      }
      if (flash > 0) flash = Math.max(0, flash - dt * 1.4);
      if (shake > 0) shake = Math.max(0, shake - dt);
    }

    function clearEffects() {
      particles.length = 0;
      floaters.length = 0;
      flash = 0;
      shake = 0;
    }

    // ------------------------------------------------------------ scenery

    function drawBackground(t) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#1b1036');
      g.addColorStop(0.55, '#2a1d47');
      g.addColorStop(1, '#14301f');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // a low moon
      ctx.fillStyle = 'rgba(255, 236, 200, 0.08)';
      ctx.beginPath();
      ctx.arc(150, 90, 60, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 236, 200, 0.18)';
      ctx.beginPath();
      ctx.arc(150, 90, 30, 0, Math.PI * 2);
      ctx.fill();
      for (const m of motes) {
        const a = 0.25 + 0.25 * Math.sin(t * m.s * 2 + m.p);
        ctx.fillStyle = 'rgba(230, 255, 160,' + a.toFixed(3) + ')';
        ctx.fillRect(m.x + Math.sin(t * 0.4 + m.p) * 6, m.y, 2, 2);
      }
      ctx.strokeStyle = 'rgba(60, 120, 60, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const b of grass) {
        const sway = Math.sin(t * 1.3 + b.x * 0.05) * 2;
        ctx.moveTo(b.x, H);
        ctx.quadraticCurveTo(b.x + b.lean, H - b.h * 0.6, b.x + b.lean * 2 + sway, H - b.h);
      }
      ctx.stroke();
    }

    function drawDew(t) {
      const d = cfg.dew;
      const g = ctx.createLinearGradient(d.x, 0, d.x + d.w, 0);
      g.addColorStop(0, 'rgba(120, 200, 255, 0)');
      g.addColorStop(0.2, 'rgba(120, 200, 255, 0.13)');
      g.addColorStop(0.5, 'rgba(170, 225, 255, 0.2)');
      g.addColorStop(0.8, 'rgba(120, 200, 255, 0.13)');
      g.addColorStop(1, 'rgba(120, 200, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(d.x - 6, 0, d.w + 12, H);
      for (const p of dewDrops) {
        const x = d.x + 4 + p.x * (d.w - 8) + Math.sin(t * 1.5 + p.p) * 3;
        const a = 0.35 + 0.35 * Math.sin(t * 3 + p.p);
        ctx.fillStyle = 'rgba(210, 240, 255,' + a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(x, p.y, p.r * 0.8, p.r * 1.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // ------------------------------------------------------------- actors

    function drawBramble(s) {
      const cs = cfg.fort.cell;
      const t = s.time;
      // a few vines behind the hedge
      ctx.strokeStyle = 'rgba(40, 80, 35, 0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const x = cfg.fort.x + 10 + i * 38;
        ctx.moveTo(x, s.fort.top - 6);
        ctx.bezierCurveTo(x + 18, s.fort.top + 120, x - 18, s.fort.top + 240, x + 6, s.fort.top + cfg.fort.rows * cs + 6);
      }
      ctx.stroke();
      G().forEachCell(s, (row, col, x, y) => {
        const shade = 30 + ((row * 7 + col * 13) % 5) * 6;
        ctx.fillStyle = 'rgb(' + (shade + 10) + ',' + (shade + 70) + ',' + (shade + 10) + ')';
        roundRect(x + 1, y + 1, cs - 2, cs - 2, 5);
        ctx.fill();
        ctx.fillStyle = 'rgba(160, 220, 110, 0.35)';
        ctx.beginPath();
        ctx.ellipse(x + 7, y + 7, 4, 2.5, -0.6, 0, Math.PI * 2);
        ctx.fill();
        // thorns
        ctx.strokeStyle = '#c9b48a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        const k = (row + col) % 2;
        ctx.moveTo(x + 2, y + 10 + k * 4);
        ctx.lineTo(x - 2, y + 8 + k * 4);
        ctx.moveTo(x + 12, y + 2);
        ctx.lineTo(x + 14 + Math.sin(t + row) * 0.5, y - 2);
        ctx.stroke();
      });
    }

    function drawRotcapBody(x, y, t, glare) {
      // stem
      ctx.fillStyle = '#e8dcc0';
      roundRect(x - 6, y + 2, 12, 16, 4);
      ctx.fill();
      // cap
      const g = ctx.createRadialGradient(x - 4, y - 6, 2, x, y, 20);
      g.addColorStop(0, '#e05aa0');
      g.addColorStop(1, '#6a1d55');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, 20, 13, 0, Math.PI, 0);
      ctx.quadraticCurveTo(x + 18, y + 6, x, y + 5);
      ctx.quadraticCurveTo(x - 18, y + 6, x - 20, y);
      ctx.fill();
      ctx.fillStyle = '#f6e6ff';
      [[-9, -6, 3], [2, -9, 2.5], [10, -4, 2.2], [-2, -2, 1.8]].forEach(([dx, dy, r]) => {
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
        ctx.fill();
      });
      // a single sleepy, glaring eye on the stem, which watches Kestra
      ctx.fillStyle = '#1a0d16';
      ctx.beginPath();
      ctx.ellipse(x, y + 9, 4.5, glare ? 3.5 : 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = glare ? '#ffef5a' : '#b5ff7a';
      ctx.beginPath();
      ctx.arc(x - 1 + Math.sin(t * 2) * 1, y + 9, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawEnemy(s) {
      if (!s.rotcap.alive) return;
      const w = s.whirl;
      const t = s.time;
      if (w.state === 'flying') {
        drawWhirlcap(w.x, w.y, w.spin, t);
        return;
      }
      const p = G().rotcapPos(s);
      if (w.state === 'winding') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.sin(w.spin) * 0.35);
        ctx.translate(-p.x, -p.y);
        drawRotcapBody(p.x, p.y, t, true);
        ctx.restore();
        ctx.strokeStyle = 'rgba(255, 220, 90,' + (0.4 + 0.4 * Math.sin(t * 20)).toFixed(3) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y + 2, 26, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        drawRotcapBody(p.x, p.y + Math.sin(t * 2.2) * 1.5, t, false);
      }
    }

    function drawWhirlcap(x, y, spin, t) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(spin);
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.fillStyle = i % 2 ? '#c0438a' : '#7a2463';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(14, -6, 17, 4);
        ctx.lineTo(0, 0);
        ctx.fill();
      }
      ctx.fillStyle = '#f6e6ff';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(217, 232, 106, 0.5)';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(x + Math.sin(t * 9 + i * 2) * 14, y + Math.cos(t * 7 + i * 2) * 14, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawHero(s) {
      const h = s.hero;
      if (s.phase === 'dying') return;
      if (h.invuln > 0 && Math.floor(h.invuln * 12) % 2 === 0) return;
      const t = s.time;
      const ang = Math.atan2(h.fy, h.fx);
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(ang);
      // wings: two pairs, flickering
      const flap = Math.sin(t * (h.moving ? 60 : 30)) * 0.5 + 0.5;
      ctx.fillStyle = 'rgba(200, 245, 255, 0.45)';
      ctx.strokeStyle = 'rgba(230, 255, 255, 0.7)';
      ctx.lineWidth = 0.8;
      [[2, 1], [-3, 0.85]].forEach(([ox, scale]) => {
        [-1, 1].forEach((side) => {
          ctx.beginPath();
          ctx.ellipse(ox, side * (7 + flap * 2) * scale, 4 * scale, (9 + flap * 2) * scale, side * 0.25, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
      });
      // long body
      const g = ctx.createLinearGradient(-14, 0, 10, 0);
      g.addColorStop(0, '#1d7f86');
      g.addColorStop(1, '#4ef0d0');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(-4, 0, 11, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2bb7a8';
      ctx.beginPath();
      ctx.ellipse(6, 0, 4.2, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
      // big eyes
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(10, -2.4, 2.2, 0, Math.PI * 2);
      ctx.arc(10, 2.4, 2.2, 0, Math.PI * 2);
      ctx.fill();
      // tail bands
      ctx.strokeStyle = '#0f4d52';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        ctx.moveTo(-6 - i * 3, -2.2);
        ctx.lineTo(-6 - i * 3, 2.2);
      }
      ctx.stroke();
      ctx.restore();
    }

    function drawSpore(s) {
      const sp = s.spore;
      const t = s.time;
      const pulse = 1 + Math.sin(t * 8) * 0.15;
      const g = ctx.createRadialGradient(sp.x, sp.y, 1, sp.x, sp.y, 14 * pulse);
      g.addColorStop(0, 'rgba(230, 255, 120, 0.9)');
      g.addColorStop(1, 'rgba(230, 255, 120, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 14 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d6f05a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = i * (Math.PI / 4) + t * 2;
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(sp.x + Math.cos(a) * 8, sp.y + Math.sin(a) * 8);
      }
      ctx.stroke();
      ctx.fillStyle = '#f4ffb0';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawDart(s) {
      const d = s.dart;
      if (!d) return;
      const a = Math.atan2(d.vy, d.vx);
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(a);
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-6, -2);
      ctx.lineTo(-6, 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawLance(s) {
      const l = s.lance;
      const lc = cfg.lance;
      if (l.state === 'idle') return;
      const t = s.time;
      const cx = l.x + lc.w / 2;
      if (l.state === 'flying') {
        const tg = ctx.createLinearGradient(l.x - 80, 0, l.x + lc.w, 0);
        tg.addColorStop(0, 'rgba(255, 210, 80, 0)');
        tg.addColorStop(1, 'rgba(255, 230, 120, 0.7)');
        ctx.fillStyle = tg;
        ctx.fillRect(l.x - 80, l.y - 3, 80 + lc.w, 6);
      }
      // a sun lens with rays
      ctx.save();
      ctx.translate(cx, l.y);
      ctx.rotate(t * 3);
      ctx.strokeStyle = 'rgba(255, 220, 90, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 6);
        ctx.lineTo(Math.cos(a) * 15, Math.sin(a) * 9);
      }
      ctx.stroke();
      ctx.restore();
      const g = ctx.createRadialGradient(cx, l.y, 1, cx, l.y, 10);
      g.addColorStop(0, '#fffbe0');
      g.addColorStop(1, '#ffb52e');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, l.y, lc.w / 2 - 4, lc.h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      if (l.state === 'ready') {
        ctx.strokeStyle = 'rgba(255, 240, 160, 0.25)';
        ctx.setLineDash([6, 10]);
        ctx.beginPath();
        ctx.moveTo(l.x + lc.w, l.y);
        ctx.lineTo(W, l.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    function drawEffects() {
      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r);
      }
      ctx.globalAlpha = 1;
      ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      for (const f of floaters) {
        ctx.globalAlpha = Math.min(1, f.life * 2);
        ctx.fillStyle = '#fff2b0';
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;
      if (flash > 0) {
        ctx.fillStyle = 'rgba(255, 230, 170,' + (flash * 0.55).toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
      }
    }

    // ----------------------------------------------------------------- HUD

    function text(str, x, y, size, color, align) {
      ctx.font = 'bold ' + size + 'px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.textAlign = align || 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillText(str, x + 2, y + 2);
      ctx.fillStyle = color || '#fff';
      ctx.fillText(str, x, y);
    }

    function drawMiniHero(x, y) {
      ctx.fillStyle = 'rgba(200, 245, 255, 0.6)';
      ctx.beginPath();
      ctx.ellipse(x, y - 4, 2.5, 4, 0, 0, Math.PI * 2);
      ctx.ellipse(x, y + 4, 2.5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4ef0d0';
      ctx.fillRect(x - 7, y - 1.5, 12, 3);
    }

    function drawHud(s, ui) {
      text('SCORE ' + s.score, 14, 24, 16, '#fff2b0', 'left');
      text('LEVEL ' + s.level, W / 2, 24, 16, '#bfe8ff');
      for (let i = 0; i < Math.min(s.lives, 9); i++) drawMiniHero(W - 24 - i * 22, 18);
      // sun charge pips
      const n = cfg.lance.charge;
      for (let i = 0; i < n; i++) {
        const lit = s.lance.state !== 'idle' || i < s.charge;
        ctx.fillStyle = lit ? '#ffcf4a' : 'rgba(255, 207, 74, 0.2)';
        ctx.beginPath();
        ctx.arc(20 + i * 14, 42, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (s.lance.state === 'ready') text('SUNLANCE READY', 20 + n * 14 + 6, 47, 12, '#ffcf4a', 'left');
      if (ui.muted) text('MUTED', W - 14, 44, 12, '#ccc', 'right');
      if (ui.touch) drawTouchButton(ui);
    }

    function drawTouchButton(ui) {
      const b = ui.fireButton;
      ctx.fillStyle = ui.fireHeld ? 'rgba(255, 207, 74, 0.45)' : 'rgba(255, 207, 74, 0.2)';
      ctx.strokeStyle = 'rgba(255, 207, 74, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      text('FIRE', b.x, b.y + 5, 14, '#fff2b0');
      // pause button
      const p = ui.pauseButton;
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillRect(p.x + 9, p.y + 7, 4, p.h - 14);
      ctx.fillRect(p.x + p.w - 13, p.y + 7, 4, p.h - 14);
    }

    function panel(y, h) {
      ctx.fillStyle = 'rgba(15, 8, 30, 0.78)';
      roundRect(W / 2 - 250, y, 500, h, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 207, 74, 0.4)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    function drawScoreTable(scores, y, highlight) {
      text('TOP SCORES', W / 2, y, 16, '#ffcf4a');
      if (!scores.length) {
        text('No scores yet', W / 2, y + 26, 14, '#cfc6e6');
        return;
      }
      scores.forEach((e, i) => {
        const col = i === highlight ? '#6ff0d8' : '#e8e0ff';
        const yy = y + 26 + i * 22;
        text(i + 1 + '.', W / 2 - 150, yy, 14, col, 'left');
        text(e.name, W / 2 - 115, yy, 14, col, 'left');
        text(String(e.score), W / 2 + 40, yy, 14, col, 'right');
        text('Lv ' + e.level, W / 2 + 60, yy, 14, col, 'left');
        text(e.date || '', W / 2 + 150, yy, 12, col, 'right');
      });
    }

    function drawTitle(ui, t) {
      panel(70, 420);
      ctx.save();
      text('BRAMBLEWING', W / 2, 130, 44, '#6ff0d8');
      ctx.restore();
      text('Kestra the dragonfly vs the Rotcap', W / 2, 160, 16, '#e8e0ff');
      const lines = [
        'Nibble or shoot through the bramble hedge.',
        'Bite 5 thorns, or brush the Rotcap, to call the SUNLANCE.',
        'Fire it at the Rotcap, and dodge it yourself!',
        'The drifting spore hunts you. In the dew band it can\'t hurt you,',
        'but you can\'t shoot there. Watch for the spinning Rotcap!',
      ];
      lines.forEach((l, i) => text(l, W / 2, 196 + i * 21, 13, '#cfc6e6'));
      text('Move: arrows / WASD / mouse / drag   Fire: Space / click / FIRE', W / 2, 312, 12, '#bfe8ff');
      text('P pause   M mute   Gamepad works too', W / 2, 330, 12, '#bfe8ff');
      drawScoreTable(ui.scores, 364, -1);
      if (Math.floor(t * 2) % 2 === 0) text(ui.touch ? 'TAP TO START' : 'PRESS SPACE OR CLICK TO START', W / 2, 474, 16, '#ffcf4a');
    }

    function drawGameOver(s, ui, t) {
      panel(90, 380);
      text('GAME OVER', W / 2, 140, 36, '#e05aa0');
      text('Score ' + s.score + '   Level ' + s.level, W / 2, 172, 16, '#fff2b0');
      if (ui.screen === 'entry') {
        text('New top score! Type your initials', W / 2, 210, 15, '#6ff0d8');
        const name = (ui.entryName + '___').slice(0, 3);
        text(name.split('').join(' '), W / 2, 248, 30, '#ffffff');
        text(ui.touch ? 'Tap to save' : 'Enter to save', W / 2, 276, 13, '#cfc6e6');
      } else {
        drawScoreTable(ui.scores, 220, ui.highlight);
        if (Math.floor(t * 2) % 2 === 0) text(ui.touch ? 'TAP TO PLAY AGAIN' : 'PRESS SPACE OR CLICK TO PLAY AGAIN', W / 2, 450, 15, '#ffcf4a');
      }
    }

    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    function draw(s, ui, wallTime) {
      const t = s ? s.time : wallTime;
      ctx.save();
      if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 14, (Math.random() - 0.5) * shake * 14);
      drawBackground(wallTime);
      drawDew(wallTime);
      if (s) {
        drawBramble(s);
        drawEnemy(s);
        drawLance(s);
        drawDart(s);
        drawHero(s);
        drawSpore(s);
        drawEffects();
      }
      ctx.restore();
      if (ui.screen === 'title') {
        drawTitle(ui, wallTime);
        return;
      }
      if (s) drawHud(s, ui);
      if (s && s.phase === 'clear') {
        const k = s.lastKill;
        text(k && k.kind === 'whirl' ? 'CAUGHT IN FLIGHT!' : 'ROTCAP DOWN!', W / 2, H / 2 - 30, 34, '#ffcf4a');
        if (k) text('+' + k.points + '   level bonus +' + k.bonus, W / 2, H / 2 + 4, 16, '#fff2b0');
        text('Level ' + (s.level + 1) + ' next', W / 2, H / 2 + 30, 14, '#cfc6e6');
      }
      if (ui.screen === 'paused') {
        panel(H / 2 - 60, 110);
        text('PAUSED', W / 2, H / 2 - 10, 32, '#6ff0d8');
        text('P, Esc or tap to go on', W / 2, H / 2 + 22, 14, '#cfc6e6');
      }
      if (ui.screen === 'gameover' || ui.screen === 'entry') drawGameOver(s, ui, wallTime);
      void t;
    }

    return { draw, update, handleEvents, clearEffects };
  }

  root.Bramblewing = root.Bramblewing || {};
  root.Bramblewing.createRenderer = createRenderer;
})(typeof self !== 'undefined' ? self : this);
