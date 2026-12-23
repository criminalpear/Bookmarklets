(() => {
  const g = window.__game;
  if (!g || typeof g.step !== 'function') {
    console.error('window.__game not found. Open https://flappybird.io/ and wait for the game to load first.');
    return;
  }

  if (window.__flappyRL && typeof window.__flappyRL.destroy === 'function') {
    window.__flappyRL.destroy();
  }

  const GENOME = new Float32Array([
    0.25619674, 0.26476860, -0.14461081, 0.13688351, -0.03594160, -0.33155990, -0.40937889,
    -0.23726125, -0.17193216, -0.52331305, 0.48510322, -0.03583848, -0.29637057, 0.47428378,
    0.58680248, 0.18811104, 0.03074218, -0.18234834, -0.23829651, -0.41933402, 0.18149261,
    -0.21524790, 0.21448898, -0.45852739, -0.27459469, -0.10751180, 0.16303642, -0.02111267,
    -0.14134990, 0.32646596, -0.17880394, -0.04576268, -0.28534201, -0.79445350, 0.27842990,
    0.03125592, -0.31521371, -0.03644369, 0.31613252, -0.25023890, -0.39893514, 0.13924998,
    0.31958553, -0.20539990, -0.20123652, -0.30698165, -1.19992805, -0.18692327, -0.22686481,
    0.17256747, 0.07713991, -0.39753437, -1.16059995, -0.08068422, -0.08527439, -0.27838597,
    -0.16095023, -0.15424731, 0.05811669, -0.67763788, -0.90854460, -0.09553821, -0.23353693,
    0.69247282, 0.47312370, 0.01164091, -0.02351419, 0.10937615, 0.54886258, 0.35071075,
    0.57671911, -0.02357521, 0.04312178, -0.46732351, -0.10975447, -0.01751520, 0.14026494,
    -0.34977698, 0.16449511, 0.08814471, 0.09927557, -0.64283621, -0.11256739, -0.15469763,
    -0.75168872, 0.54958713, -0.03199423, 0.47013944, 0.14883523, 0.05282766, -0.21065785,
    -0.33383414, -0.17185783, 0.62222260, -0.23870109, 0.47744840, 0.11666346, 0.20347500,
    0.70804965, -0.24683969, -0.71405298, -0.33453545, -0.48917627, -0.26361284, 0.05738701,
    -0.65030211, 0.04580869, 0.67058450, -0.53090525, -0.05241993, -1.15042722, 0.71415144,
    -0.22756268, -0.12151339, 0.20121957, -0.37679353, -0.09898196, -0.54644972, -0.87295979,
    0.28115493, -0.73001307, 0.30469188, 0.05561975, 0.26569176, 0.08325416, -0.21514103,
    -0.02916366, 0.06737020, 0.09179245, 0.16757867, 0.13044159, 0.29893425, -0.32875675,
    0.04916624, 0.06996876, 0.43249595, -0.21087196, -0.18450041, -0.12128931, 0.94215328,
    0.10756201, -0.07634996, -0.26235932, 0.15904668, -0.10656112, -0.01242333, 0.44963741,
    -0.02686799, -0.01763604, -0.20576739, -0.04445527, 0.05103239, -0.20075706, 0.02179083,
    -0.20242032, -0.04010932, 0.13127580, 0.16664217, -0.05289584, 0.23820537,
    -0.31979424, -0.42447382, 0.06889158, 0.90800864, 0.76019794, 0.40854982, -0.37786961,
    -0.01989650, 0.72605497, 0.03278948, 0.12788343, -0.23989670, -0.31192237, -0.25592929,
    0.04532237, 0.02510951, 0.63755739, 0.53329295, 0.25025105, -0.08396453,
    -0.21301085
  ]);

  const INV_SCALE = 1 / 1048576;
  const PIPE_CLEAR_X = 136318 + 71303;

  function evalBrain(x0, x1, x2, x3, x4, x5, x6) {
    let out = GENOME[180];
    for (let h = 0; h < 20; h++) {
      const r = h * 7;
      out += GENOME[160 + h] * Math.tanh(
        GENOME[140 + h] +
        GENOME[r] * x0 + GENOME[r + 1] * x1 + GENOME[r + 2] * x2 +
        GENOME[r + 3] * x3 + GENOME[r + 4] * x4 + GENOME[r + 5] * x5 + GENOME[r + 6] * x6
      );
    }
    return out;
  }

  let enabled = true;
  let autoRestart = false;
  let restartTimer = null;
  let lastDecision = 'GLIDE';
  const origStep = g.step.bind(g);

  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;top:12px;right:12px;z-index:999999;background:rgba(15,23,42,0.9);color:#f8fafc;padding:10px 14px;border-radius:12px;border:1px solid #334155;font:600 13px/1.4 system-ui,sans-serif;box-shadow:0 10px 25px rgba(0,0,0,0.4);display:flex;flex-direction:column;gap:6px';
  ui.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
      <span>FlappyRL Brain</span>
      <button id="frlToggle" style="background:#4ade80;color:#052e16;border:none;border-radius:6px;padding:3px 9px;font-weight:700;cursor:pointer;">ON (B)</button>
    </div>
    <div style="font-size:12px;color:#94a3b8;display:flex;justify-content:space-between;gap:12px;">
      <span id="frlScore">Score: 0</span>
      <span id="frlAct" style="color:#38bdf8;">GLIDE</span>
    </div>
    <label style="font-size:11px;color:#cbd5e1;display:flex;align-items:center;gap:6px;cursor:pointer;">
      <input id="frlAuto" type="checkbox" /> Auto-restart on death
    </label>
  `;
  document.body.appendChild(ui);

  const btnToggle = ui.querySelector('#frlToggle');
  const elScore = ui.querySelector('#frlScore');
  const elAct = ui.querySelector('#frlAct');
  const chkAuto = ui.querySelector('#frlAuto');

  function updateUI() {
    btnToggle.textContent = enabled ? 'ON (B)' : 'OFF (B)';
    btnToggle.style.background = enabled ? '#4ade80' : '#475569';
    btnToggle.style.color = enabled ? '#052e16' : '#f8fafc';
    elScore.textContent = `Score: ${g.score}`;
    elAct.textContent = lastDecision;
    elAct.style.color = lastDecision === 'FLAP' ? '#4ade80' : '#38bdf8';
  }

  function toggle() {
    enabled = !enabled;
    if (enabled && g.currentState === 'getready') g.flap();
    updateUI();
  }

  btnToggle.onclick = toggle;
  chkAuto.onchange = () => { autoRestart = chkAuto.checked; };
  const onKey = (e) => { if (e.key === 'b' || e.key === 'B') toggle(); };
  window.addEventListener('keydown', onKey);

  g.step = function (dt) {
    if (enabled) {
      if (g.currentState === 'play' && g.playStep % 2 === 0) {
        let p1 = null, p2 = null;
        for (let i = 0; i < g.pipes.length; i++) {
          const p = g.pipes[i];
          if (p.x + PIPE_CLEAR_X >= 0) {
            if (!p1) p1 = p;
            else { p2 = p; break; }
          }
        }
        const y = g.birdY * INV_SCALE;
        const vy = (g.birdVy * INV_SCALE) / 2.2;
        let dx1, dy1, hg1, dy2, gapDelta;
        if (p1) {
          dx1 = (p1.x * INV_SCALE) / 1.2;
          const g1 = p1.gapY * INV_SCALE;
          dy1 = y - g1;
          hg1 = p1.halfGap * INV_SCALE;
          const g2 = p2 ? p2.gapY * INV_SCALE : g1;
          dy2 = p2 ? y - g2 : dy1;
          gapDelta = g2 - g1;
        } else {
          const ticksLeft = Math.max(0, 180 - g.playStep);
          dx1 = Math.min((1.2 + (ticksLeft * 0.6) / 120) / 1.2, 1.8);
          dy1 = y - 0.25;
          hg1 = 0.31;
          dy2 = dy1;
          gapDelta = 0;
        }

        if (evalBrain(y, vy, dx1, dy1, hg1, dy2, gapDelta) > 0) {
          g.flap();
          lastDecision = 'FLAP';
        } else {
          lastDecision = 'GLIDE';
        }
      } else if (g.currentState === 'gameover' && autoRestart && !restartTimer) {
        restartTimer = setTimeout(() => {
          restartTimer = null;
          if (!enabled) return;
          if (g.currentState === 'gameover') g.restart();
          setTimeout(() => { if (enabled && g.currentState === 'getready') g.flap(); }, 150);
        }, 1100);
      }
      if (g.playStep % 6 === 0) updateUI();
    }
    return origStep(dt);
  };

  if (enabled && g.currentState === 'getready') g.flap();
  updateUI();

  window.__flappyRL = {
    toggle,
    destroy() {
      g.step = origStep;
      window.removeEventListener('keydown', onKey);
      if (restartTimer) clearTimeout(restartTimer);
      ui.remove();
      delete window.__flappyRL;
    },
  };
  console.log('FlappyRL Brain active! Press B to toggle, or __flappyRL.destroy() to remove.');
})();
