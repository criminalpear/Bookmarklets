(() => {
  if (document.getElementById('ic-autoplay-ui')) {
    document.getElementById('ic-autoplay-ui').remove();
  }

  // --- State & Storage Helpers ---
  const STORAGE_KEY = 'infinite-craft-data';
  const loadData = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.elements) && parsed.elements.length > 0) return parsed;
      }
    } catch {}
    return {
      elements: [
        { text: 'Water', emoji: '💧', discovered: false },
        { text: 'Fire', emoji: '🔥', discovered: false },
        { text: 'Wind', emoji: '🌬️', discovered: false },
        { text: 'Earth', emoji: '🌍', discovered: false }
      ]
    };
  };

  const saveData = (data) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    // Try to sync live with Infinite Craft's Vue/Nuxt state if accessible
    try {
      const app = document.querySelector('#__nuxt')?.__vue__;
      if (app?.$children?.[0]?.$children?.[0]?.elements) {
        app.$children[0].$children[0].elements = data.elements;
      }
    } catch {}
  };

  // Detect Daily Challenge target from the page
  const detectDailyChallenge = () => {
    const text = document.body.innerText;
    const match = text.match(/Can you craft\s+([^\n?]+)\?/i);
    return match ? match[1].trim() : '';
  };

  let gameData = loadData();
  let running = false;
  let timer = null;
  let triedPairs = new Set();
  let stats = { attempts: 0, unlocked: 0, firstDiscoveries: 0 };

  const pairKey = (a, b) => [a, b].sort().join('|||');

  // --- Crafting API ---
  async function craftPair(first, second) {
    const url = `/api/infinite-craft/pair?first=${encodeURIComponent(first)}&second=${encodeURIComponent(second)}`;
    const res = await fetch(url, { credentials: 'include' });
    if (res.status === 429) throw new Error('RATE_LIMIT');
    if (!res.ok) throw new Error(`HTTP_${res.status}`);
    return res.json(); // { result, emoji, isNew }
  }

  // --- Pair Selection Strategies ---
  function pickPair(mode, targetWord) {
    const els = gameData.elements;
    const n = els.length;
    if (n < 2) return null;

    // Helper to find an untried pair from two candidate pools
    const sampleUntried = (poolA, poolB, maxTries = 60) => {
      for (let i = 0; i < maxTries; i++) {
        const a = poolA[Math.floor(Math.random() * poolA.length)].text;
        const b = poolB[Math.floor(Math.random() * poolB.length)].text;
        const key = pairKey(a, b);
        if (!triedPairs.has(key)) return [a, b];
      }
      return null;
    };

    if (mode === 'first-discovery') {
      // Prioritize already-rare, long, or recently unlocked items
      const rarePool = els.filter(e => e.discovered || e.text.length >= 10 || e.text.includes(' '));
      const recentPool = els.slice(-Math.min(25, n));
      const primary = rarePool.length >= 2 ? rarePool : recentPool;
      return sampleUntried(primary, recentPool) || sampleUntried(els, els);
    }

    if (mode === 'daily') {
      const target = (targetWord || '').toLowerCase();
      // Score elements by lexical overlap with the target word + recency
      const scored = els
        .map((e, idx) => {
          const lower = e.text.toLowerCase();
          let score = idx / n; // slight recency bias
          if (target) {
            if (lower.includes(target) || target.includes(lower)) score += 5;
            // Shared 3-letter chunks
            for (let i = 0; i < target.length - 2; i++) {
              if (lower.includes(target.slice(i, i + 3))) score += 1.5;
            }
          }
          return { el: e, score };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, Math.min(20, n))
        .map(x => x.el);

      return sampleUntried(scored, els) || sampleUntried(els, els);
    }

    // Default: 'random'
    return sampleUntried(els, els);
  }

  // --- UI Construction ---
  const ui = document.createElement('div');
  ui.id = 'ic-autoplay-ui';
  ui.innerHTML = `
    <style>
      #ic-autoplay-ui {
        position: fixed; top: 16px; left: 16px; z-index: 999999;
        width: 300px; background: #18181b; color: #f4f4f5;
        border: 1px solid #3f3f46; border-radius: 12px;
        font-family: system-ui, -apple-system, sans-serif; font-size: 13px;
        box-shadow: 0 12px 32px rgba(0,0,0,0.45); overflow: hidden;
      }
      #ic-header {
        background: #27272a; padding: 10px 12px; cursor: move;
        display: flex; justify-content: space-between; align-items: center;
        font-weight: 600; user-select: none;
      }
      #ic-body { padding: 12px; display: flex; flex-direction: column; gap: 10px; }
      #ic-body select, #ic-body input[type="text"] {
        width: 100%; box-sizing: border-box; padding: 6px 8px;
        background: #09090b; color: #f4f4f5; border: 1px solid #3f3f46;
        border-radius: 6px; font-size: 12px;
      }
      .ic-row { display: flex; gap: 8px; align-items: center; }
      .ic-btn {
        flex: 1; padding: 8px; border: none; border-radius: 6px;
        font-weight: 600; cursor: pointer; font-size: 12px;
      }
      #ic-toggle { background: #22c55e; color: #052e16; }
      #ic-toggle.running { background: #ef4444; color: #fff; }
      #ic-reload { background: #3f3f46; color: #f4f4f5; flex: 0 0 auto; padding: 8px 10px; }
      #ic-stats {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px;
        background: #09090b; padding: 8px; border-radius: 6px; text-align: center;
      }
      .ic-stat-val { font-size: 15px; font-weight: 700; color: #a1a1aa; }
      .ic-stat-lbl { font-size: 10px; color: #71717a; text-transform: uppercase; }
      #ic-log {
        height: 110px; overflow-y: auto; background: #09090b;
        border: 1px solid #27272a; border-radius: 6px; padding: 6px;
        font-family: ui-monospace, monospace; font-size: 11px; line-height: 1.4;
      }
      .ic-new { color: #4ade80; }
      .ic-first { color: #facc15; font-weight: 700; }
      .ic-err { color: #f87171; }
    </style>
    <div id="ic-header">
      <span>🤖 Infinite Craft Auto-Play</span>
      <span id="ic-close" style="cursor:pointer;opacity:0.7;">✕</span>
    </div>
    <div id="ic-body">
      <div>
        <label style="font-size:11px;color:#a1a1aa;">Mode</label>
        <select id="ic-mode">
          <option value="random">🎲 Random Combiner (Unlock Tons)</option>
          <option value="first-discovery">✨ First Discovery Hunter</option>
          <option value="daily">☃️ Daily Challenge Hunter</option>
        </select>
      </div>
      <div id="ic-target-wrap" style="display:none;">
        <label style="font-size:11px;color:#a1a1aa;">Target Item (auto-stops when crafted)</label>
        <input type="text" id="ic-target" placeholder="e.g. Snowman" />
      </div>
      <div>
        <div class="ic-row" style="justify-content:space-between;font-size:11px;color:#a1a1aa;">
          <span>Delay (avoid rate limit)</span>
          <span id="ic-delay-val">600ms</span>
        </div>
        <input type="range" id="ic-delay" min="250" max="2000" step="50" value="600" style="width:100%;" />
      </div>
      <div class="ic-row">
        <button id="ic-toggle" class="ic-btn">▶ Start</button>
        <button id="ic-reload" class="ic-btn" title="Refresh page to sync sidebar">↻ Sync</button>
      </div>
      <div id="ic-stats">
        <div><div class="ic-stat-val" id="st-att">0</div><div class="ic-stat-lbl">Tries</div></div>
        <div><div class="ic-stat-val" id="st-new" style="color:#4ade80;">0</div><div class="ic-stat-lbl">New</div></div>
        <div><div class="ic-stat-val" id="st-fd" style="color:#facc15;">0</div><div class="ic-stat-lbl">1st Disc</div></div>
      </div>
      <div id="ic-log">Ready. Pick a mode and hit Start.</div>
    </div>
  `;
  document.body.appendChild(ui);

  // --- Draggable Header ---
  let dragging = false, dx = 0, dy = 0;
  const header = ui.querySelector('#ic-header');
  header.onmousedown = (e) => { dragging = true; dx = e.clientX - ui.offsetLeft; dy = e.clientY - ui.offsetTop; };
  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    ui.style.left = `${e.clientX - dx}px`;
    ui.style.top = `${e.clientY - dy}px`;
  });
  window.addEventListener('mouseup', () => dragging = false);

  // --- UI References ---
  const modeEl = ui.querySelector('#ic-mode');
  const targetWrap = ui.querySelector('#ic-target-wrap');
  const targetEl = ui.querySelector('#ic-target');
  const delayEl = ui.querySelector('#ic-delay');
  const delayVal = ui.querySelector('#ic-delay-val');
  const toggleBtn = ui.querySelector('#ic-toggle');
  const logEl = ui.querySelector('#ic-log');

  targetEl.value = detectDailyChallenge();

  modeEl.onchange = () => {
    targetWrap.style.display = modeEl.value === 'daily' ? 'block' : 'none';
  };
  delayEl.oninput = () => delayVal.textContent = `${delayEl.value}ms`;
  ui.querySelector('#ic-reload').onclick = () => location.reload();
  ui.querySelector('#ic-close').onclick = () => { running = false; clearTimeout(timer); ui.remove(); };

  const log = (msg, cls = '') => {
    const line = document.createElement('div');
    if (cls) line.className = cls;
    line.textContent = msg;
    logEl.prepend(line);
    if (logEl.children.length > 60) logEl.lastChild.remove();
  };

  const updateStats = () => {
    ui.querySelector('#st-att').textContent = stats.attempts;
    ui.querySelector('#st-new').textContent = stats.unlocked;
    ui.querySelector('#st-fd').textContent = stats.firstDiscoveries;
  };

  // --- Main Loop ---
  async function step() {
    if (!running) return;
    const mode = modeEl.value;
    const target = targetEl.value.trim();
    const pair = pickPair(mode, target);

    if (!pair) {
      log('No untried pairs left!', 'ic-err');
      stop();
      return;
    }

    const [a, b] = pair;
    triedPairs.add(pairKey(a, b));
    stats.attempts++;

    try {
      const res = await craftPair(a, b);
      if (res && res.result && res.result !== 'Nothing') {
        const exists = gameData.elements.some(e => e.text === res.result);
        if (!exists) {
          gameData.elements.push({
            text: res.result,
            emoji: res.emoji || '⬜',
            discovered: !!res.isNew
          });
          saveData(gameData);
          stats.unlocked++;
          if (res.isNew) {
            stats.firstDiscoveries++;
            log(`✨ FIRST DISCOVERY: ${res.emoji || ''} ${res.result} (${a} + ${b})`, 'ic-first');
          } else {
            log(`+ ${res.emoji || ''} ${res.result} (${a} + ${b})`, 'ic-new');
          }
        } else {
          log(`${a} + ${b} = ${res.result}`);
        }

        if (mode === 'daily' && target && res.result.toLowerCase() === target.toLowerCase()) {
          log(`🎉 TARGET CRAFTED: ${res.result}!`, 'ic-first');
          stop();
          return;
        }
      } else {
        log(`${a} + ${b} = Nothing`);
      }
    } catch (err) {
      if (err.message === 'RATE_LIMIT') {
        log('⚠️ Rate limited! Backing off 5s...', 'ic-err');
        updateStats();
        timer = setTimeout(step, 5000);
        return;
      }
      log(`Error: ${err.message}`, 'ic-err');
    }

    updateStats();
    timer = setTimeout(step, Number(delayEl.value));
  }

  function stop() {
    running = false;
    clearTimeout(timer);
    toggleBtn.textContent = '▶ Start';
    toggleBtn.classList.remove('running');
  }

  toggleBtn.onclick = () => {
    if (running) {
      stop();
    } else {
      gameData = loadData();
      running = true;
      toggleBtn.textContent = '⏹ Stop';
      toggleBtn.classList.add('running');
      step();
    }
  };
})();
