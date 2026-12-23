(() => {
  if (window.__scBot) window.__scBot.stop();

  const oldUi = document.getElementById('sc-bot-ui');
  if (oldUi) oldUi.remove();

  const ui = document.createElement('div');
  ui.id = 'sc-bot-ui';
  ui.style.cssText = `
    position: fixed; top: 16px; right: 16px; z-index: 99999;
    width: 315px; background: #18181b; color: #f4f4f5;
    font-family: system-ui, sans-serif; font-size: 13px;
    border: 1px solid #3f3f46; border-radius: 10px;
    padding: 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.45);
  `;
  ui.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <strong style="font-size:14px;">Stimulation Bot (Ultimate)</strong>
      <button id="sc-toggle" style="background:#22c55e;color:#000;border:none;border-radius:6px;padding:4px 10px;font-weight:600;cursor:pointer;">Start</button>
    </div>
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
      <span style="color:#a1a1aa;">Burst:</span>
      <input id="sc-burst" type="range" min="4" max="40" value="24" style="flex:1;" />
      <span id="sc-burst-val" style="width:44px;text-align:right;">24x</span>
    </div>
    <div style="display:flex;flex-direction:column;gap:4px;margin-bottom:8px;font-size:12px;">
      <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
        <input id="sc-auto-buy" type="checkbox" checked />
        <span>Max-ROI auto-buy (SPS & multipliers first)</span>
      </label>
      <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
        <input id="sc-auto-mini" type="checkbox" checked />
        <span>Auto-start mini-games & claim popups</span>
      </label>
      <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
        <input id="sc-auto-sweep" type="checkbox" checked />
        <span>Fast Item Shop, Achievements & Inbox sweep</span>
      </label>
      <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
        <input id="sc-auto-ocean" type="checkbox" />
        <span>Allow "Go to the Ocean" (irreversible)</span>
      </label>
    </div>
    <div id="sc-status" style="color:#a1a1aa;line-height:1.35;">Ready.</div>
  `;
  document.body.appendChild(ui);

  const toggleBtn = ui.querySelector('#sc-toggle');
  const burstInput = ui.querySelector('#sc-burst');
  const burstVal = ui.querySelector('#sc-burst-val');
  const autoBuyCb = ui.querySelector('#sc-auto-buy');
  const autoMiniCb = ui.querySelector('#sc-auto-mini');
  const autoSweepCb = ui.querySelector('#sc-auto-sweep');
  const autoOceanCb = ui.querySelector('#sc-auto-ocean');
  const statusEl = ui.querySelector('#sc-status');

  const setStatus = (m) => { statusEl.textContent = m; };
  burstInput.addEventListener('input', () => { burstVal.textContent = `${burstInput.value}x`; });

  const parseNum = (raw) => {
    if (!raw) return 0;
    const clean = String(raw).replace(/,/g, '').trim();
    const sci = clean.match(/^([\d.]+)e\+?(-?\d+)$/i);
    if (sci) return parseFloat(sci[1]) * Math.pow(10, parseInt(sci[2], 10));
    const n = parseFloat(clean);
    return Number.isFinite(n) ? n : 0;
  };

  const isVisible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
  };

  const getStim = () => {
    const m = document.body.innerText.match(/([\d,.]+(?:e\+\d+)?)\s*stimulation/i);
    return m ? parseNum(m[1]) : 0;
  };

  const findMainClickBtn = () =>
    Array.from(document.querySelectorAll('button, [role="button"]')).find(
      (el) => !ui.contains(el) && isVisible(el) && /click me/i.test((el.textContent || '').trim())
    );

  const fireClick = (el) => {
    const target = el.closest('button, [role="button"]') || el.querySelector('button, [role="button"]') || el;
    const r = target.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    target.click();
    target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: cx, clientY: cy, buttons: 1 }));
    target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, clientX: cx, clientY: cy, buttons: 0 }));
  };

  const burstClick = (target, count) => {
    if (!target) return 0;
    for (let i = 0; i < count; i++) fireClick(target);
    return count;
  };

  const scoreUpgrade = (txt, cost) => {
    const t = txt.toLowerCase();
    let weight = 1;
    if (/per second|sps|auto|hydraulics/i.test(t)) weight *= 4.5;
    if (/10x|multiplier|faster|corner hits/i.test(t)) weight *= 3.5;
    if (/level up/i.test(t)) weight *= 3.0;
    if (/ui upgrade|colors|gradients/i.test(t)) weight *= 0.25;
    return weight / Math.max(1, Math.log10(cost + 10));
  };

  const getRankedUpgrades = () => {
    const stim = getStim();
    const cards = Array.from(document.querySelectorAll('button, [role="button"], div, section')).filter((el) => {
      if (ui.contains(el) || !isVisible(el)) return false;
      if (el.closest('[class*="achieve"], [id*="achieve"]')) return false;
      const txt = (el.innerText || '').trim();
      if (!txt || /achievements/i.test(txt) || /click me/i.test(txt)) return false;
      if (!autoOceanCb.checked && /go to the ocean/i.test(txt)) return false;
      const m = txt.match(/cost:\s*([\d,.]+(?:e\+\d+)?)\s*stimulation/i);
      if (!m) return false;
      const cost = parseNum(m[1]);
      return cost > 0 && (stim === 0 || cost <= stim) && el.childElementCount <= 7;
    });

    return cards
      .filter((el) => !cards.some((o) => o !== el && el.contains(o)))
      .map((el) => {
        const txt = (el.innerText || '').trim();
        const cost = parseNum((txt.match(/cost:\s*([\d,.]+(?:e\+\d+)?)/i) || [, '0'])[1]);
        return { el, cost, score: scoreUpgrade(txt, cost) };
      })
      .sort((a, b) => b.score - a.score || a.cost - b.cost);
  };

  const clickByText = (rx) => {
    const el = Array.from(document.querySelectorAll('button, [role="button"], div, span, a')).find((node) => {
      if (ui.contains(node) || !isVisible(node)) return false;
      const t = (node.innerText || '').trim();
      return t && t.length < 90 && rx.test(t);
    });
    if (el) { fireClick(el); return true; }
    return false;
  };

  const closeModal = () => {
    const btn = Array.from(document.querySelectorAll('button, [role="button"], div, span')).find((el) => {
      if (ui.contains(el) || !isVisible(el)) return false;
      const t = (el.innerText || '').trim();
      const r = el.getBoundingClientRect();
      return /^(×|x|close)$/i.test(t) && r.width < 70 && r.height < 70 && r.top < window.innerHeight * 0.6;
    });
    if (btn) fireClick(btn);
  };

  const handleMiniGamesAndPopups = () => {
    if (!autoMiniCb.checked) return;
    clickByText(/collect\s*\+[\d,.]+/i);
    clickByText(/^start$/i);
    if (/which language is spoken by more people/i.test(document.body.innerText)) {
      clickByText(/^mandarin$/i);
    }
  };

  const tabs = ['Item Shop', 'Achievements', 'Inbox'];
  let tabIdx = 0;
  let sweeping = false;

  const bot = {
    running: false,
    rafId: null,
    buyTimer: null,
    sweepTimer: null,
    clicks: 0,
    boughtTotal: 0,
    lastStim: 0,

    frameLoop() {
      if (!this.running) return;
      const burst = Math.max(4, parseInt(burstInput.value, 10) || 24);
      const mainBtn = findMainClickBtn();
      if (mainBtn) {
        this.clicks += burstClick(mainBtn, burst);
        setStatus(`Clicks: ${this.clicks} | Bought: ${this.boughtTotal}`);
      }
      this.rafId = requestAnimationFrame(() => this.frameLoop());
    },

    start() {
      if (this.running) return;
      this.running = true;
      this.lastStim = getStim();
      toggleBtn.textContent = 'Stop';
      toggleBtn.style.background = '#ef4444';
      toggleBtn.style.color = '#fff';

      this.rafId = requestAnimationFrame(() => this.frameLoop());

      this.buyTimer = setInterval(() => {
        if (!this.running || sweeping) return;
        handleMiniGamesAndPopups();
        if (!autoBuyCb.checked) return;

        const ranked = getRankedUpgrades().slice(0, 4);
        for (const item of ranked) fireClick(item.el);

        const nowStim = getStim();
        if (this.lastStim > 0 && nowStim < this.lastStim * 0.96) {
          this.boughtTotal += Math.max(1, ranked.length);
        }
        this.lastStim = nowStim;
      }, 280);

      this.sweepTimer = setInterval(async () => {
        if (!this.running || !autoSweepCb.checked || sweeping) return;
        sweeping = true;
        try {
          const name = tabs[tabIdx % tabs.length];
          tabIdx++;
          if (!clickByText(new RegExp(`^${name}(\\s*\\d+)?$`, 'i'))) return;
          await new Promise((r) => setTimeout(r, 140));
          const items = getRankedUpgrades().slice(0, 6);
          for (const item of items) fireClick(item.el);
          clickByText(/^(buy|claim|collect|unlock)\b/i);
          await new Promise((r) => setTimeout(r, 120));
          closeModal();
        } finally {
          sweeping = false;
        }
      }, 3600);
    },

    stop() {
      this.running = false;
      sweeping = false;
      cancelAnimationFrame(this.rafId);
      clearInterval(this.buyTimer);
      clearInterval(this.sweepTimer);
      toggleBtn.textContent = 'Start';
      toggleBtn.style.background = '#22c55e';
      toggleBtn.style.color = '#000';
      setStatus(`Stopped. Clicks: ${this.clicks} | Bought: ${this.boughtTotal}`);
    },
  };

  toggleBtn.addEventListener('click', () => (bot.running ? bot.stop() : bot.start()));
  window.__scBot = bot;
})();
