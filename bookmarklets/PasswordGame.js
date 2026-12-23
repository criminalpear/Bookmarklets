(() => {
  if (window.__pwBot) window.__pwBot.stop();

  const getEditor = () => document.querySelector('.ProseMirror');
  const RAW_BASE = 'https://raw.githubusercontent.com/Mabi19/password-game-tas/main/';

  // --- Floating UI ---
  const oldUi = document.getElementById('pw-bot-ui');
  if (oldUi) oldUi.remove();

  const ui = document.createElement('div');
  ui.id = 'pw-bot-ui';
  ui.style.cssText = `
    position: fixed; top: 16px; right: 16px; z-index: 99999;
    width: 315px; background: #18181b; color: #f4f4f5;
    font-family: system-ui, sans-serif; font-size: 13px;
    border: 1px solid #3f3f46; border-radius: 10px;
    padding: 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.45);
  `;
  ui.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <strong style="font-size:14px;">Password Game Bot (v6.6 Turbo)</strong>
      <button id="pw-bot-toggle" style="background:#22c55e;color:#000;border:none;border-radius:6px;padding:4px 10px;font-weight:600;cursor:pointer;">Start Autoplay</button>
    </div>
    <div id="pw-bot-status" style="color:#a1a1aa;margin-bottom:8px;line-height:1.4;">Pre-fetching databases...</div>
    <div id="pw-bot-prompt" style="display:none;flex-direction:column;gap:6px;">
      <label id="pw-bot-label" style="color:#facc15;font-weight:600;"></label>
      <div style="display:flex;gap:6px;">
        <input id="pw-bot-input" type="text" placeholder="Enter answer..." style="flex:1;padding:6px 8px;border-radius:6px;border:1px solid #52525b;background:#27272a;color:#fff;" />
        <button id="pw-bot-submit" style="background:#3b82f6;color:#fff;border:none;border-radius:6px;padding:6px 10px;font-weight:600;cursor:pointer;">OK</button>
      </div>
    </div>
  `;
  document.body.appendChild(ui);

  const statusEl = ui.querySelector('#pw-bot-status');
  const toggleBtn = ui.querySelector('#pw-bot-toggle');
  const promptBox = ui.querySelector('#pw-bot-prompt');
  const promptLabel = ui.querySelector('#pw-bot-label');
  const promptInput = ui.querySelector('#pw-bot-input');
  const promptSubmit = ui.querySelector('#pw-bot-submit');

  const setStatus = (msg) => {
    statusEl.textContent = msg;
    console.log('[PW Bot v6.6]', msg);
  };

  // --- Pre-fetch GitHub DBs in Parallel ---
  const dbCache = {};
  async function fetchDb(file) {
    if (dbCache[file]) return dbCache[file];
    const res = await fetch(RAW_BASE + file);
    if (!res.ok) throw new Error(`Failed to fetch ${file}`);
    const text = await res.text();
    dbCache[file] = text;
    return text;
  }

  Promise.all([
    fetchDb('geoguessr.ts'),
    fetchDb('chess.ts'),
    fetchDb('youtube.ts'),
  ])
    .then(() => setStatus('Databases ready! Click Start Autoplay.'))
    .catch(() => setStatus('Ready (some DBs will load on demand).'));

  // --- Helpers ---
  const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
  const countChars = (str) => [...segmenter.segment(str)].length;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const escapeHtml = (ch) =>
    ch.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const isPrime = (n) => {
    if (n < 2) return false;
    for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
    return true;
  };

  const sumDigits = (str) =>
    (str.match(/\d/g) || []).reduce((acc, d) => acc + parseInt(d, 10), 0);

  const buildDigitPad = (currentSum) => {
    let rem = 25 - currentSum;
    if (rem <= 0) return '';
    let pad = '';
    while (rem > 0) {
      const take = Math.min(9, rem);
      pad += String(take);
      rem -= take;
    }
    return pad;
  };

  // --- Moon Phase Calculator (Rule 13) ---
  const MOONS = ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'];
  const getEstimatedMoonIndex = () => {
    const knownNewMoon = Date.UTC(2000, 0, 6, 18, 14, 0);
    const synodicMonthMs = 29.53058867 * 86400000;
    const phase = ((Date.now() - knownNewMoon) % synodicMonthMs) / synodicMonthMs;
    return Math.round(((phase + 1) % 1) * 8) % 8;
  };

  // --- Roman Numeral Product Helper (Rule 9) ---
  const romanToInt = (s) => {
    const map = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
    let total = 0;
    for (let i = 0; i < s.length; i++) {
      const cur = map[s[i]], next = map[s[i + 1]] || 0;
      total += cur < next ? -cur : cur;
    }
    return total;
  };

  const romanProduct = (str) => {
    const matches = str.match(/[IVXLCDM]+/g) || [];
    return matches.reduce((prod, r) => prod * romanToInt(r), 1);
  };

  const getRomanFiller = (otherText) => {
    const p = romanProduct(otherText);
    if (p === 1) return 'XXXV';
    if (p === 5) return 'VII';
    if (p === 7) return 'V';
    if (p === 35) return '';
    return 'XXXV';
  };

  // --- Periodic Table (Rule 18) ---
  const ELEMENTS = {
    H:1,He:2,Li:3,Be:4,B:5,C:6,N:7,O:8,F:9,Ne:10,Na:11,Mg:12,Al:13,Si:14,P:15,S:16,Cl:17,Ar:18,
    K:19,Ca:20,Sc:21,Ti:22,V:23,Cr:24,Mn:25,Fe:26,Co:27,Ni:28,Cu:29,Zn:30,Ga:31,Ge:32,As:33,Se:34,Br:35,Kr:36,
    Rb:37,Sr:38,Y:39,Zr:40,Nb:41,Mo:42,Tc:43,Ru:44,Rh:45,Pd:46,Ag:47,Cd:48,In:49,Sn:50,Sb:51,Te:52,I:53,Xe:54,
    Cs:55,Ba:56,La:57,Ce:58,Pr:59,Nd:60,Pm:61,Sm:62,Eu:63,Gd:64,Tb:65,Dy:66,Ho:67,Er:68,Tm:69,Yb:70,Lu:71,
    Hf:72,Ta:73,W:74,Re:75,Os:76,Ir:77,Pt:78,Au:79,Hg:80,Tl:81,Pb:82,Bi:83,Po:84,At:85,Rn:86,Fr:87,Ra:88,
    Ac:89,Th:90,Pa:91,U:92,Np:93,Pu:94,Am:95,Cm:96,Bk:97,Cf:98,Es:99,Fm:100,Md:101,No:102,Lr:103,
    Rf:104,Db:105,Sg:106,Bh:107,Hs:108,Mt:109,Ds:110,Rg:111,Cn:112,Nh:113,Fl:114,Mc:115,Lv:116,Ts:117,Og:118
  };

  const SAFE_ELEMENTS = Object.entries(ELEMENTS)
    .filter(([sym]) => !/[IVXLCDM]/.test(sym))
    .sort((a, b) => b[1] - a[1]);

  const calcAtomicSum = (str) => {
    let sum = 0;
    for (let i = 0; i < str.length; i++) {
      const two = str.slice(i, i + 2);
      const one = str[i];
      if (ELEMENTS[two]) { sum += ELEMENTS[two]; i++; }
      else if (ELEMENTS[one]) { sum += ELEMENTS[one]; }
    }
    return sum;
  };

  const buildAtomicPad = (currentStr) => {
    let rem = 200 - calcAtomicSum(currentStr);
    if (rem <= 0) return '';
    let pad = '';
    for (const [sym, num] of SAFE_ELEMENTS) {
      while (rem >= num) { pad += sym; rem -= num; }
    }
    return pad;
  };

  const startMoonIdx = getEstimatedMoonIndex();

  const bot = {
    running: false,
    busy: false,
    waitingForUser: false,
    loopTimer: null,
    fireTimer: null,
    paulTimer: null,
    winTimer: null,
    askedRules: new Set(),
    sacrificed: false,
    moonIdx: startMoonIdx,
    activeFlags: { needAtomic: false, needLength: false, needPrime: false },
    lastRenderedText: '',

    parts: {
      base: 'maypepsi!He0🏋️‍♂️🏋️‍♂️🏋️‍♂️iamloved',
      moon: MOONS[startMoonIdx],
      captcha: '',
      wordle: '',
      country: '',
      chess: '',
      youtube: '',
      hex: '',
      time: '',
      paul: '',
      worms: '',
    },

    askUser(ruleKey, message) {
      if (this.waitingForUser) return;
      this.waitingForUser = true;
      promptLabel.textContent = message;
      promptInput.value = '';
      promptBox.style.display = 'flex';
      promptInput.focus();
      setStatus(`Paused: waiting for ${ruleKey}...`);

      return new Promise((resolve) => {
        const finish = () => {
          const val = promptInput.value.trim();
          if (!val) return;
          promptBox.style.display = 'none';
          this.waitingForUser = false;
          promptSubmit.removeEventListener('click', finish);
          promptInput.removeEventListener('keydown', onKey);
          setStatus('Speedrunning...');
          resolve(val);
        };
        const onKey = (e) => { if (e.key === 'Enter') finish(); };
        promptSubmit.addEventListener('click', finish);
        promptInput.addEventListener('keydown', onKey);
      });
    },

    readCaptcha() {
      const img = document.querySelector('.captcha-img, img[src*="captcha"]');
      if (!img) return null;
      const m = img.src.match(/captchas?\/([^/.]+)/i);
      return m ? m[1] : null;
    },

    async rollSafeCaptcha(maxDigitSum = 2) {
      for (let i = 0; i < 60; i++) {
        const cap = this.readCaptcha();
        const isSafe =
          cap &&
          sumDigits(cap) <= maxDigitSum &&
          !/[IVXLCDM]/.test(cap) &&
          calcAtomicSum(cap) <= 20;
        if (isSafe) return cap;
        const btn = document.querySelector('.captcha-refresh, .rule.captcha button, .rule.captcha img[src*="refresh"]');
        if (!btn) return cap;
        btn.click();
        await sleep(80);
      }
      return this.readCaptcha();
    },

    async solveGeoGuessr() {
      try {
        const iframe = document.querySelector('.geo-wrapper iframe, iframe[src*="google.com/maps"]');
        if (!iframe) return null;
        const db = await fetchDb('geoguessr.ts');
        const pbMatch = iframe.src.match(/!1s([^!]+)/);
        const key = pbMatch ? pbMatch[1] : iframe.src;
        const idx = db.indexOf(key);
        if (idx === -1) return null;
        const before = db.slice(Math.max(0, idx - 800), idx);
        const titles = [...before.matchAll(/title:\s*['"]([^'"]+)['"]/g)];
        return titles.length ? titles[titles.length - 1][1].toLowerCase() : null;
      } catch {
        return null;
      }
    },

    async solveChess() {
      try {
        const img = document.querySelector('.chess-img, img[src*="chess"]');
        if (!img) return null;
        const m = img.src.match(/(\d+)\.(svg|png|jpg)/i);
        if (!m) return null;
        const idx = parseInt(m[1], 10);
        const db = await fetchDb('chess.ts');
        const sols = [...db.matchAll(/sol:\s*['"]([^'"]+)['"]/g)].map((x) => x[1]);
        return sols[idx] || null;
      } catch {
        return null;
      }
    },

    async solveYouTube(ruleText) {
      try {
        const m = ruleText.match(/(\d+)\s*minute(?:s)?(?:\s*(\d+)\s*second)?/i);
        if (!m) return null;
        const key = `${m[1]}:${String(m[2] || '0').padStart(2, '0')}`;
        const db = await fetchDb('youtube.ts');
        const match = db.match(new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`));
        if (!match || match[1].startsWith('BROKEN')) return null;
        return `youtu.be/${match[1].slice(0, 11)}`;
      } catch {
        return null;
      }
    },

    detectHex() {
      const swatch = document.querySelector('.rand-color');
      if (!swatch) return '';
      const bg = window.getComputedStyle(swatch).backgroundColor;
      const m = bg.match(/\d+/g);
      if (!m) return '';
      return '#' + m.slice(0, 3).map((n) => parseInt(n, 10).toString(16).padStart(2, '0')).join('');
    },

    async rollLowDigitHex(maxSum = 1) {
      for (let i = 0; i < 40; i++) {
        const hex = this.detectHex();
        if (hex && sumDigits(hex) <= maxSum) return hex;
        const btn = document.querySelector('.rand-color button, .rand-color .refresh, .rand-color img');
        if (!btn) return hex;
        btn.click();
        await sleep(80);
      }
      return this.detectHex();
    },

    buildFormattedHTML(rawText) {
      const chars = [...segmenter.segment(rawText)].map((s) => s.segment);
      const letterCounts = {};
      const validSizes = [0, 1, 4, 9, 12, 16, 25, 28, 32, 36, 42, 49, 64, 81];

      const isVowel = (c) => /^[aeiouyAEIOUY]$/.test(c);
      const isRoman = (c) => /^[IVXLCDM]$/.test(c);
      const isDigit = (c) => /^[0-9]$/.test(c);
      const isLetter = (c) => /^[a-zA-Z]$/.test(c);

      const targetWingdings = Math.ceil(chars.length * 0.45);
      let wingdingsUsed = 0;

      const htmlParts = chars.map((ch) => {
        const styles = [];
        const bold = isVowel(ch);
        const italic = !bold;

        if (isRoman(ch)) {
          styles.push('font-family: Times New Roman');
        } else if (wingdingsUsed < targetWingdings) {
          styles.push('font-family: Wingdings');
          wingdingsUsed++;
        }

        if (isDigit(ch)) {
          const d = parseInt(ch, 10);
          styles.push(`font-size: ${d * d}px`);
        } else if (isLetter(ch)) {
          const lower = ch.toLowerCase();
          const idx = letterCounts[lower] || 0;
          letterCounts[lower] = idx + 1;
          styles.push(`font-size: ${validSizes[idx % validSizes.length]}px`);
        } else {
          styles.push('font-size: 28px');
        }

        let content = escapeHtml(ch);
        if (bold) content = `<strong>${content}</strong>`;
        if (italic) content = `<em>${content}</em>`;
        return `<span style="${styles.join('; ')}">${content}</span>`;
      });

      return `<p>${htmlParts.join('')}</p>`;
    },

    computePasswordString() {
      const editor = getEditor();
      if (editor) {
        const cur = editor.innerText;
        if (cur.includes('🐔')) this.parts.paul = '🐔';
        else if (cur.includes('🥚')) this.parts.paul = '🥚';
      }

      const withoutRoman = [
        this.parts.base,
        this.parts.moon,
        this.parts.captcha,
        this.parts.wordle,
        this.parts.country,
        this.parts.chess,
        this.parts.youtube,
        this.parts.hex,
        this.parts.time,
        this.parts.paul,
        this.parts.worms,
      ].join('');

      let core = getRomanFiller(withoutRoman) + withoutRoman;

      if (this.activeFlags.needAtomic) core += buildAtomicPad(core);

      if (!this.activeFlags.needLength && !this.activeFlags.needPrime) {
        const sum = sumDigits(core);
        return sum <= 25 ? core + buildDigitPad(sum) : core;
      }

      const baseLen = countChars(core);
      for (let L = baseLen + 2; L < baseLen + 100; L++) {
        if (this.activeFlags.needPrime && !isPrime(L)) continue;
        const lenStr = this.activeFlags.needLength ? String(L) : '';
        const sumWithLen = sumDigits(core + lenStr);
        if (sumWithLen > 25) continue;

        const digitPad = buildDigitPad(sumWithLen);
        const total = baseLen + lenStr.length + digitPad.length;
        if (total <= L) {
          return core + lenStr + digitPad + '!'.repeat(L - total);
        }
      }
      return core;
    },

    syncPassword(force = false) {
      const editor = getEditor();
      if (!editor) return;

      const finalStr = this.computePasswordString();
      if (!force && finalStr === this.lastRenderedText) return;

      const html = this.buildFormattedHTML(finalStr);
      editor.focus();
      document.execCommand('selectAll', false, null);
      document.execCommand('insertHTML', false, html);
      this.lastRenderedText = finalStr;
    },

    getFailingRules() {
      return Array.from(document.querySelectorAll('.rule-error')).map((el) =>
        el.innerText.trim()
      );
    },

    autoSacrifice() {
      const editor = getEditor();
      if (!editor) return false;
      const used = new Set(editor.innerText.toUpperCase().replace(/[^A-Z]/g, '').split(''));
      const avoid = new Set(['A', 'B', 'C', 'D', 'E', 'F', 'I', 'V', 'X', 'L', 'M']);
      const preferred = 'QKJZGWUBPHONRSTY';

      const keys = Array.from(
        document.querySelectorAll('.rule.sacrifices button, .sacrifices button, button')
      ).filter((b) => /^[A-Z]$/.test(b.innerText.trim()) && !b.disabled);

      const safe = keys
        .filter((b) => !used.has(b.innerText.trim()) && !avoid.has(b.innerText.trim()))
        .sort((a, b) => {
          const ia = preferred.indexOf(a.innerText.trim());
          const ib = preferred.indexOf(b.innerText.trim());
          return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        });

      if (safe.length < 2) return false;

      safe[0].click();
      setTimeout(() => {
        safe[1].click();
        setTimeout(() => {
          const confirmBtn = Array.from(document.querySelectorAll('button')).find(
            (b) => /sacrifice/i.test(b.innerText) && !b.disabled
          );
          if (confirmBtn) {
            confirmBtn.click();
          } else {
            this.sacrificed = false; // Retry if button wasn't ready yet
          }
        }, 250);
      }, 150);

      setStatus(`Auto-sacrificed: ${safe[0].innerText.trim()} & ${safe[1].innerText.trim()}`);
      return true;
    },

    async tick() {
      if (!this.running || this.waitingForUser || this.busy) return;
      this.busy = true;

      try {
        const errors = this.getFailingRules();
        if (errors.length === 0) {
          setStatus('All visible rules passing!');
          return;
        }

        if (sumDigits(this.computePasswordString()) > 25) {
          setStatus('Digit sum > 25: auto-rolling CAPTCHA & Hex...');
          if (this.parts.captcha && sumDigits(this.parts.captcha) > 0) {
            const cap = await this.rollSafeCaptcha(0);
            if (cap) this.parts.captcha = cap;
          }
          if (this.parts.hex && sumDigits(this.parts.hex) > 0) {
            const hex = await this.rollLowDigitHex(0);
            if (hex) this.parts.hex = hex;
          }
          this.syncPassword(true);
          return;
        }

        for (const err of errors) {
          const lower = err.toLowerCase();

          if (lower.includes('captcha') && !this.askedRules.has('captcha')) {
            this.askedRules.add('captcha');
            const auto = await this.rollSafeCaptcha(2);
            this.parts.captcha = auto || await this.askUser('CAPTCHA', 'Rule 10: Enter the CAPTCHA text:');
            setStatus(auto ? `Auto-solved CAPTCHA: ${auto}` : 'Applied CAPTCHA');
            this.syncPassword(true);
            return;
          }

          if (lower.includes('wordle') && !this.askedRules.has('wordle')) {
            this.askedRules.add('wordle');
            this.parts.wordle = await this.askUser('Wordle', "Rule 11: Enter today's Wordle answer:");
            this.syncPassword(true);
            return;
          }

          if (lower.includes('moon')) {
            this.moonIdx = (this.moonIdx + 1) % MOONS.length;
            this.parts.moon = MOONS[this.moonIdx];
            setStatus(`Testing moon phase: ${this.parts.moon}`);
            this.syncPassword(true);
            return;
          }

          if (lower.includes('country') && !this.askedRules.has('country')) {
            this.askedRules.add('country');
            const auto = await this.solveGeoGuessr();
            this.parts.country = auto || await this.askUser('GeoGuessr', 'Rule 14: Enter the Street View country:');
            setStatus(auto ? `Auto-solved GeoGuessr: ${auto}` : 'Applied GeoGuessr');
            this.syncPassword(true);
            return;
          }

          if (lower.includes('chess') && !this.askedRules.has('chess')) {
            this.askedRules.add('chess');
            const auto = await this.solveChess();
            this.parts.chess = auto || await this.askUser('Chess', 'Rule 16: Enter the best chess move:');
            setStatus(auto ? `Auto-solved Chess: ${auto}` : 'Applied Chess');
            this.syncPassword(true);
            return;
          }

          if (lower.includes('paul') && !this.parts.paul) {
            this.parts.paul = '🥚';
            this.syncPassword(true);
            return;
          }

          // Rule 23: Feed Paul instantly when he hatches
          if ((lower.includes('hatched') || lower.includes('feed him')) && this.parts.worms !== '🐛🐛') {
            this.parts.worms = '🐛🐛';
            setStatus('Fed Paul immediately 🐛');
            this.syncPassword(true);
            return;
          }

          if (lower.includes('atomic') && !this.activeFlags.needAtomic) {
            this.activeFlags.needAtomic = true;
            setStatus('Auto-solving Rule 18 (Atomic = 200)...');
            this.syncPassword(true);
            return;
          }

          if (lower.includes('youtube') && !this.askedRules.has('youtube')) {
            this.askedRules.add('youtube');
            const auto = await this.solveYouTube(err);
            this.parts.youtube = auto || await this.askUser('YouTube', 'Rule 24: Paste a YouTube URL of the exact length:');
            setStatus(auto ? `Auto-solved YouTube: ${auto}` : 'Applied YouTube');
            this.syncPassword(true);
            return;
          }

          if (lower.includes('sacrifice') && !this.sacrificed) {
            if (this.autoSacrifice()) {
              this.sacrificed = true;
              return;
            }
          }

          if (lower.includes('hex') && !this.parts.hex) {
            const hex = await this.rollLowDigitHex(1);
            if (hex) {
              this.parts.hex = hex;
              setStatus(`Auto-solved Rule 28 Hex: ${hex}`);
              this.syncPassword(true);
              return;
            }
          }

          if (lower.includes('length of your password') && !this.activeFlags.needLength) {
            this.activeFlags.needLength = true;
            this.syncPassword(true);
            return;
          }

          if (lower.includes('prime number') && !this.activeFlags.needPrime) {
            this.activeFlags.needPrime = true;
            this.syncPassword(true);
            return;
          }

          if (lower.includes('current time')) {
            const now = new Date();
            const h = now.getHours() % 12 || 12;
            const m = String(now.getMinutes()).padStart(2, '0');
            const timeStr = `${h}:${m}`;
            if (this.parts.time !== timeStr) {
              this.parts.time = timeStr;
              setStatus(`Auto-updated Rule 35 Time: ${timeStr}`);
              this.syncPassword(true);
              return;
            }
          }
        }

        setStatus(`Working on: ${errors[0].slice(0, 45)}...`);
      } finally {
        this.busy = false;
      }
    },

    startFireWatcher() {
      this.fireTimer = setInterval(() => {
        const editor = getEditor();
        if (editor && editor.innerText.includes('🔥')) {
          this.syncPassword(true);
          setStatus('Extinguished fire & restored text! 🔥');
        }
      }, 150);
    },

    startPaulWatcher() {
      this.paulTimer = setInterval(() => {
        const editor = getEditor();
        if (!editor || !editor.innerText.includes('🐔')) return;
        const worms = (editor.innerText.match(/🐛/g) || []).length;
        if (worms < 2) {
          this.parts.worms = '🐛🐛';
          this.syncPassword(true);
          setStatus('Fed Paul 🐛');
        }
      }, 15000);
    },

    startWinWatcher() {
      this.winTimer = setInterval(() => {
        const yesBtn = Array.from(document.querySelectorAll('button')).find(
          (b) => b.innerText.trim().toLowerCase() === 'yes'
        );
        if (yesBtn) {
          const finalText = this.lastRenderedText;
          this.stop();
          yesBtn.click();
          setStatus('Clicked YES! Auto-filling re-type box...');

          const fillTimer = setInterval(() => {
            const boxes = document.querySelectorAll('.ProseMirror');
            if (boxes.length >= 2) {
              clearInterval(fillTimer);
              const retypeBox = boxes[boxes.length - 1];
              retypeBox.focus();
              document.execCommand('selectAll', false, null);
              document.execCommand('insertHTML', false, this.buildFormattedHTML(finalText));
              setStatus('Victory! Password re-typed automatically.');
            }
          }, 100);
        }
      }, 60);
    },

    start() {
      this.running = true;
      toggleBtn.textContent = 'Stop';
      toggleBtn.style.background = '#ef4444';
      toggleBtn.style.color = '#fff';
      this.syncPassword(true);
      this.startFireWatcher();
      this.startPaulWatcher();
      this.startWinWatcher();
      this.loopTimer = setInterval(() => this.tick(), 120);
      setStatus('Speedrunning (v6.6 Turbo)...');
    },

    stop() {
      this.running = false;
      this.waitingForUser = false;
      promptBox.style.display = 'none';
      clearInterval(this.loopTimer);
      clearInterval(this.fireTimer);
      clearInterval(this.paulTimer);
      clearInterval(this.winTimer);
      toggleBtn.textContent = 'Start Autoplay';
      toggleBtn.style.background = '#22c55e';
      toggleBtn.style.color = '#000';
      setStatus('Stopped.');
    },
  };

  toggleBtn.addEventListener('click', () => {
    if (bot.running) bot.stop();
    else bot.start();
  });

  window.__pwBot = bot;
})();
