'use strict';

(() => {
  const Engine = globalThis.TwinDropEngine;
  const AudioFx = globalThis.TwinDropAudio;
  const el = id => document.getElementById(id);

  const STORAGE = {
    lang: 'twin-drop.language',
    theme: 'twin-drop.theme',
    muted: 'twin-drop.muted',
    bestPrefix: 'twin-drop.best.',
    recent: 'twin-drop.recent'
  };

  // --- Toast & i18n ---
  const language = el('language');
  const dialog = document.querySelector('dialog');
  const toast = el('toast');
  let toastTimer = 0;

  function showToast(message, durationMs = 1800) {
    if (!toast) return;
    clearTimeout(toastTimer);
    toast.textContent = String(message ?? '');
    if (typeof toast.showPopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
      try { toast.showPopover(); } catch {}
    }
    toast.classList.add('show');
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
      if (typeof toast.hidePopover === 'function') {
        try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
      }
    }, durationMs);
  }

  let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
  try { choice ||= matchLanguage(localStorage.getItem(STORAGE.lang)); } catch {}
  el('version').textContent = RELEASE;
  language.add(new Option('', 'auto'));
  for (const [code, text] of Object.entries(messages)) {
    language.add(new Option(text.name, code));
  }

  function currentT() {
    const code = choice || detectLanguage(navigator.languages, navigator.language);
    return { code, t: messages[code] || messages.en };
  }

  function readStore(key, fallback = '') {
    try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch { return fallback; }
  }
  function writeStore(key, val) {
    try { localStorage.setItem(key, String(val)); } catch {}
  }

  let theme = readStore(STORAGE.theme, 'geo') === 'lcd' ? 'lcd' : 'geo';
  let muted = readStore(STORAGE.muted, '0') === '1';
  AudioFx.setMuted(muted);

  function bestKey(mode, seed) {
    return STORAGE.bestPrefix + (mode === 'daily' ? 'daily.' + seed : mode);
  }
  function getBest(mode, seed) {
    return Math.max(0, parseInt(readStore(bestKey(mode, seed), '0'), 10) || 0);
  }
  function saveBest(mode, seed, score) {
    if (score > getBest(mode, seed)) {
      writeStore(bestKey(mode, seed), score);
      return true;
    }
    return false;
  }

  function getRecentRuns() {
    try {
      const arr = JSON.parse(readStore(STORAGE.recent, '[]'));
      return Array.isArray(arr) ? arr.slice(0, 5) : [];
    } catch { return []; }
  }
  function logRun(entry) {
    const list = getRecentRuns();
    list.unshift(entry);
    try { localStorage.setItem(STORAGE.recent, JSON.stringify(list.slice(0, 5))); } catch {}
  }

  // --- Boot state ---
  const urlParams = new URLSearchParams(location.search);
  const paramMode = ['zen', 'arcade', 'daily'].includes(urlParams.get('mode')) ? urlParams.get('mode') : 'zen';
  const paramSeed = urlParams.get('seed') || '';
  const paramTarget = Math.max(0, parseInt(urlParams.get('target') || '0', 10) || 0);

  let state = Engine.createGame({
    mode: paramSeed ? 'daily' : paramMode,
    seed: paramSeed || undefined,
    targetScore: paramTarget
  });
  let isNewBest = false;
  let chainBannerText = '';
  let chainBannerTimer = 0;

  globalThis.webAppCanReload = () => state.piecesDropped === 0 || state.status === 'gameover';

  function applyTheme() {
    document.body.dataset.theme = theme;
    el('themeToggle').textContent = theme === 'lcd' ? 'LCD' : 'GEO';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'lcd' ? '#d9dfc9' : '#f5f3ec');
  }

  function applyMuteUI() {
    el('muteBtn').setAttribute('aria-pressed', String(muted));
    el('iconSoundOn').hidden = muted;
    el('iconSoundOff').hidden = !muted;
  }

  function renderRecentRuns() {
    const { t } = currentT();
    const listEl = el('recentList');
    const emptyEl = el('recentEmpty');
    const runs = getRecentRuns();
    listEl.textContent = '';
    emptyEl.hidden = runs.length > 0;
    for (const r of runs) {
      const li = document.createElement('li');
      const left = document.createElement('span');
      left.className = 'recent-tag';
      left.textContent = t[r.mode] || r.mode;
      const right = document.createElement('strong');
      right.className = 'num';
      right.dir = 'ltr';
      right.textContent = `${r.score} · ×${Math.max(1, r.maxChain)}`;
      li.append(left, right);
      listEl.append(li);
    }
  }

  // --- Drawing helpers (shape-coded for colorblind & LCD readability) ---
  function getColors() {
    if (theme === 'lcd') {
      return {
        bg: '#b4c096',
        grid: 'rgba(30, 39, 27, 0.10)',
        ghost: 'rgba(30, 39, 27, 0.22)',
        blocks: { 1: '#1e271b', 2: '#1e271b', 3: '#1e271b', 4: '#1e271b' },
        glyph: '#b4c096',
        banner: '#1e271b'
      };
    }
    return {
      bg: '#1c2023',
      grid: 'rgba(245, 243, 236, 0.08)',
      ghost: 'rgba(245, 243, 236, 0.18)',
      blocks: {
        1: '#d9534f', // vermilion
        2: '#49a078', // sage
        3: '#d99b26', // ochre
        4: '#5c7fa3'  // slate
      },
      glyph: '#1c2023',
      banner: '#f5f3ec'
    };
  }

  function drawBlock(c, x, y, size, type, pal, isGhost = false) {
    const pad = Math.max(2, Math.floor(size * 0.08));
    const bx = x + pad;
    const by = y + pad;
    const bs = size - pad * 2;
    if (isGhost) {
      c.strokeStyle = pal.ghost;
      c.lineWidth = 2;
      c.strokeRect(bx + 1, by + 1, bs - 2, bs - 2);
      return;
    }
    c.fillStyle = pal.blocks[type] || pal.blocks[1];
    c.fillRect(bx, by, bs, bs);

    // Distinct minimalist geometric inner glyph per type (accessible in monochrome LCD too)
    c.strokeStyle = pal.glyph;
    c.fillStyle = pal.glyph;
    c.lineWidth = Math.max(2, Math.floor(bs * 0.1));
    const cx = bx + bs / 2;
    const cy = by + bs / 2;
    const r = bs * 0.22;
    if (type === 1) {
      // Solid dot
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.fill();
    } else if (type === 2) {
      // Diagonal slash
      c.beginPath();
      c.moveTo(bx + bs * 0.24, by + bs * 0.76);
      c.lineTo(bx + bs * 0.76, by + bs * 0.24);
      c.stroke();
    } else if (type === 3) {
      // Hollow ring
      c.beginPath();
      c.arc(cx, cy, r * 1.15, 0, Math.PI * 2);
      c.stroke();
    } else {
      // Cross mark
      c.beginPath();
      c.moveTo(cx - r, cy);
      c.lineTo(cx + r, cy);
      c.moveTo(cx, cy - r);
      c.lineTo(cx, cy + r);
      c.stroke();
    }
  }

  function renderNextPreview(canvasEl) {
    if (!canvasEl) return;
    const c = canvasEl.getContext('2d');
    const pal = getColors();
    c.fillStyle = pal.bg;
    c.fillRect(0, 0, canvasEl.width, canvasEl.height);
    const sz = Math.min(canvasEl.height, Math.floor(canvasEl.width / 2));
    const ox = Math.floor((canvasEl.width - sz * 2) / 2);
    const oy = Math.floor((canvasEl.height - sz) / 2);
    drawBlock(c, ox, oy, sz, state.nextPair[0], pal);
    drawBlock(c, ox + sz, oy, sz, state.nextPair[1], pal);
  }

  const canvas = el('board');
  const ctx = canvas.getContext('2d');

  function renderBoard() {
    const w = canvas.width;
    const h = canvas.height;
    const cellSize = w / Engine.COLS;
    const pal = getColors();

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle grid lines
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    for (let col = 1; col < Engine.COLS; col++) {
      ctx.beginPath();
      ctx.moveTo(col * cellSize, 0);
      ctx.lineTo(col * cellSize, h);
      ctx.stroke();
    }
    for (let row = 1; row < Engine.ROWS; row++) {
      ctx.beginPath();
      ctx.moveTo(0, row * cellSize);
      ctx.lineTo(w, row * cellSize);
      ctx.stroke();
    }

    // Settled grid
    for (let r = 0; r < Engine.ROWS; r++) {
      for (let c = 0; c < Engine.COLS; c++) {
        const v = state.grid[r * Engine.COLS + c];
        if (v > 0) drawBlock(ctx, c * cellSize, r * cellSize, cellSize, v, pal);
      }
    }

    // Ghost landing preview + active pair
    if (state.active) {
      const ghosts = Engine.getGhostCells(state);
      for (const g of ghosts) {
        if (g.r >= 0) drawBlock(ctx, g.c * cellSize, g.r * cellSize, cellSize, g.t, pal, true);
      }
      const actives = Engine.getCells(state.active);
      for (const a of actives) {
        if (a.r >= 0) drawBlock(ctx, a.c * cellSize, a.r * cellSize, cellSize, a.t, pal);
      }
    }

    // Floating chain indicator
    if (chainBannerTimer > 0 && chainBannerText) {
      ctx.fillStyle = pal.banner;
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(chainBannerText, w / 2, h * 0.36);
    }

    renderNextPreview(el('nextCanvas'));
    renderNextPreview(el('mNextCanvas'));
  }

  function syncUI() {
    const { t } = currentT();
    const best = Math.max(state.score, getBest(state.mode, state.seed));

    el('scoreVal').textContent = String(state.score);
    el('bestVal').textContent = String(best);
    el('chainVal').textContent = `×${Math.max(1, state.maxChain)}`;
    el('levelBadge').textContent = `LV ${state.level}`;

    el('mScoreVal').textContent = String(state.score);
    el('mBestVal').textContent = String(best);

    for (const [id, m] of [['modeZen', 'zen'], ['modeArcade', 'arcade'], ['modeDaily', 'daily']]) {
      const active = state.mode === m;
      el(id).classList.toggle('active', active);
      el(id).setAttribute('aria-pressed', String(active));
    }
    el('seedTag').textContent = state.seed;

    const banner = el('challengeBanner');
    if (state.targetScore > 0) {
      banner.hidden = false;
      el('challengeTargetVal').textContent = String(state.targetScore);
    } else {
      banner.hidden = true;
    }

    const pauseDisabled = state.mode === 'zen' || state.status === 'gameover';
    el('pauseBtn').disabled = pauseDisabled;
    el('pauseBtn').textContent = state.status === 'paused' ? t.resume : t.pause;
    el('mPauseBtn').disabled = pauseDisabled;

    const overlay = el('stageOverlay');
    overlay.hidden = state.status === 'playing';
    el('panelPaused').hidden = state.status !== 'paused';
    el('panelGameOver').hidden = state.status !== 'gameover';

    if (state.status === 'gameover') {
      el('newBestBadge').hidden = !isNewBest;
      el('finalScoreVal').textContent = String(state.score);
      el('finalChainVal').textContent = `×${Math.max(1, state.maxChain)}`;
      el('finalClearedVal').textContent = String(state.cleared);
      el('finalLevelVal').textContent = String(state.level);
      const out = el('targetOutcome');
      if (state.targetScore > 0) {
        out.hidden = false;
        out.textContent = state.score >= state.targetScore
          ? (t.targetBeaten || 'Target beaten!')
          : (t.targetMissed || 'Below target — try again');
      } else {
        out.hidden = true;
      }
    }
    renderBoard();
  }

  function translate() {
    const { code, t } = currentT();
    document.documentElement.lang = code;
    document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
    document.title = t.appTitle || 'Twin Drop';
    language.options[0].textContent = t.auto;
    language.value = choice || 'auto';
    for (const id of ['language', 'help', 'close']) {
      if (el(id) && t[id]) el(id).setAttribute('aria-label', t[id]);
    }
    for (const node of document.querySelectorAll('[data-text]')) {
      const key = node.dataset.text;
      if (t[key] !== undefined) node.textContent = t[key];
    }
    const moreApps = el('moreApps');
    if (moreApps) moreApps.setAttribute('aria-label', t.moreAppsAria);
    const fb = el('feedback');
    if (fb) {
      const ver = typeof RELEASE === 'string' ? RELEASE : '';
      const params = new URLSearchParams({ app: 'twin-drop', v: ver, lang: code });
      fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
    }
    renderRecentRuns();
    syncUI();
  }

  language.onchange = () => {
    choice = matchLanguage(language.value);
    try {
      if (choice) localStorage.setItem(STORAGE.lang, choice);
      else localStorage.removeItem(STORAGE.lang);
    } catch {}
    if (location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      history.replaceState(null, '', url);
    }
    translate();
  };
  window.addEventListener('languagechange', () => { if (!choice) translate(); });

  function onLockedResult(res) {
    if (!res || !res.locked) return;
    if (res.chain > 0) {
      AudioFx.chain(res.chain);
      chainBannerText = res.allClear ? 'ALL CLEAR!' : `CHAIN ×${res.chain}`;
      chainBannerTimer = 0.85;
    } else {
      AudioFx.drop();
    }
    if (state.score > getBest(state.mode, state.seed)) {
      isNewBest = saveBest(state.mode, state.seed, state.score) || isNewBest;
    }
    if (res.gameOver) {
      AudioFx.gameOver();
      logRun({ mode: state.mode, score: state.score, maxChain: state.maxChain, seed: state.seed });
      renderRecentRuns();
    }
    syncUI();
  }

  function handleRestart(modeOverride = null) {
    const mode = modeOverride || state.mode;
    const seed = mode === 'daily' ? (paramSeed || Engine.todaySeed()) : undefined;
    isNewBest = false;
    chainBannerTimer = 0;
    state = Engine.createGame({ mode, seed, targetScore: mode === 'daily' ? paramTarget : 0 });
    syncUI();
  }

  function handlePauseToggle() {
    if (state.mode === 'zen' || state.status === 'gameover') return;
    state.status = state.status === 'paused' ? 'playing' : 'paused';
    syncUI();
  }

  async function handleShare() {
    const { t } = currentT();
    const displayScore = state.score > 0 ? state.score : getBest(state.mode, state.seed);
    let url = '';
    if (/^https?:$/.test(location.protocol)) {
      const u = new URL(location.origin + location.pathname);
      u.searchParams.set('mode', 'daily');
      u.searchParams.set('seed', state.mode === 'daily' ? state.seed : Engine.todaySeed());
      if (displayScore > 0) u.searchParams.set('target', String(displayScore));
      url = u.toString();
    }
    const title = t.appTitle || 'Twin Drop';
    const text = displayScore > 0
      ? `${title} (${t[state.mode] || state.mode}) — ${t.score}: ${displayScore} · ${t.maxChain}: ×${Math.max(1, state.maxChain)}`
      : `${title} — ${t.ruleChain}`;
    const summary = url ? `${text}\n${url}` : text;

    if (typeof navigator.share === 'function') {
      try { await navigator.share(url ? { title, text, url } : { title, text }); return; } catch (err) { if (err?.name === 'AbortError') return; }
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try { await navigator.clipboard.writeText(summary); showToast(t.shareCopied); return; } catch {}
    }
    try {
      const area = document.createElement('textarea');
      area.value = summary;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      showToast(ok ? t.shareCopied : t.shareFailed);
    } catch { showToast(t.shareFailed); }
  }

  // --- Wire Controls ---
  el('help').onclick = () => {
    if (state.mode !== 'zen' && state.status === 'playing') { state.status = 'paused'; syncUI(); }
    dialog.showModal();
  };
  el('themeToggle').onclick = () => { theme = theme === 'geo' ? 'lcd' : 'geo'; writeStore(STORAGE.theme, theme); applyTheme(); renderBoard(); };
  el('muteBtn').onclick = () => { muted = !muted; AudioFx.setMuted(muted); writeStore(STORAGE.muted, muted ? '1' : '0'); applyMuteUI(); };
  el('modeZen').onclick = () => handleRestart('zen');
  el('modeArcade').onclick = () => handleRestart('arcade');
  el('modeDaily').onclick = () => handleRestart('daily');
  el('pauseBtn').onclick = () => handlePauseToggle();
  el('mPauseBtn').onclick = () => handlePauseToggle();
  el('resumeBtn').onclick = () => handlePauseToggle();
  el('restartBtn').onclick = () => handleRestart();
  el('overlayRestartBtn').onclick = () => handleRestart();
  el('retryBtn').onclick = () => handleRestart();
  el('share').onclick = () => handleShare();
  el('overlayShareBtn').onclick = () => handleShare();

  el('btnLeft').onclick = () => { if (Engine.moveHorizontal(state, -1)) { AudioFx.move(); renderBoard(); } };
  el('btnRight').onclick = () => { if (Engine.moveHorizontal(state, 1)) { AudioFx.move(); renderBoard(); } };
  el('btnRotate').onclick = () => { if (Engine.rotate(state, 1)) { AudioFx.rotate(); renderBoard(); } };
  el('btnDrop').onclick = () => { onLockedResult(Engine.hardDrop(state)); };

  // Canvas swipe/tap controls
  let pStartX = null;
  let pStartY = null;
  canvas.addEventListener('pointerdown', e => { pStartX = e.clientX; pStartY = e.clientY; });
  canvas.addEventListener('pointerup', e => {
    if (pStartX === null || pStartY === null || state.status !== 'playing') return;
    const dx = e.clientX - pStartX;
    const dy = e.clientY - pStartY;
    pStartX = null; pStartY = null;
    if (Math.hypot(dx, dy) < 16) {
      if (Engine.rotate(state, 1)) { AudioFx.rotate(); renderBoard(); }
      return;
    }
    if (Math.abs(dx) > Math.abs(dy)) {
      if (Engine.moveHorizontal(state, dx > 0 ? 1 : -1)) { AudioFx.move(); renderBoard(); }
    } else if (dy > 28) {
      onLockedResult(Engine.hardDrop(state));
    }
  });

  window.addEventListener('keydown', e => {
    if (dialog.open) return;
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); if (Engine.moveHorizontal(state, -1)) { AudioFx.move(); renderBoard(); } }
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); if (Engine.moveHorizontal(state, 1)) { AudioFx.move(); renderBoard(); } }
    else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === 'x' || e.key === 'X') { e.preventDefault(); if (Engine.rotate(state, 1)) { AudioFx.rotate(); renderBoard(); } }
    else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); const r = Engine.softDrop(state); if (r.locked) onLockedResult(r); else if (r.moved) renderBoard(); }
    else if (e.key === ' ') { e.preventDefault(); if (state.status === 'gameover') handleRestart(); else onLockedResult(Engine.hardDrop(state)); }
    else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') { e.preventDefault(); handlePauseToggle(); }
    else if (e.key === 'm' || e.key === 'M') { el('muteBtn').click(); }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.mode !== 'zen' && state.status === 'playing') { state.status = 'paused'; syncUI(); }
  });

  // Main loop for Arcade/Daily gravity & chain banner fade
  let lastTs = performance.now();
  function tick(now) {
    const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    let dirty = false;
    if (chainBannerTimer > 0) {
      chainBannerTimer = Math.max(0, chainBannerTimer - dt);
      dirty = true;
    }
    const res = Engine.stepGravity(state, dt);
    if (res.locked) {
      onLockedResult(res);
      dirty = true;
    } else if (res.moved) {
      dirty = true;
    }
    if (dirty) renderBoard();
    requestAnimationFrame(tick);
  }

  applyTheme();
  applyMuteUI();
  translate();
  requestAnimationFrame(tick);
})();

;(function () {
  const fsBtn = document.getElementById('fullscreenBtn');
  const fsExitBtn = document.getElementById('fsExitBtn');
  const fsTarget = document.querySelector('.play-col, .stage-col, main');
  if (!fsBtn || !fsTarget) return;
  if (!document.fullscreenEnabled) {
    fsBtn.hidden = true;
    return;
  }
  function toggleFs() {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(function () {});
    } else {
      fsTarget.requestFullscreen().catch(function () {});
    }
  }
  function syncFs() {
    const isFs = !!document.fullscreenElement;
    if (fsExitBtn) fsExitBtn.hidden = !isFs;
  }
  fsBtn.addEventListener('click', toggleFs);
  if (fsExitBtn) fsExitBtn.addEventListener('click', toggleFs);
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.key && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleFs();
    }
  });
})();

;(() => {
  const b = typeof document !== 'undefined' && document.getElementById('helpShareApp');
  if (!b || b.dataset.boundShareApp) return;
  b.dataset.boundShareApp = '1';
  b.addEventListener('click', async () => {
    const u = (location.protocol === 'http:' || location.protocol === 'https:') ? (location.origin + location.pathname) : location.href;
    const title = document.title || '';
    try {
      if (navigator.share) { await navigator.share({ title, url: u }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(u); } catch { const ta = document.createElement('textarea'); ta.value = u; ta.setAttribute('readonly',''); ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch {} document.body.removeChild(ta); }
  });
})();

/* Retro Encyclopedia Fullscreen Max-Fill Fit v2 */
;(function () {
  function fitFsCanvas() {
    const fsEl = document.fullscreenElement;
    const all = document.querySelectorAll('canvas:not(#contactSheet)');
    if (!fsEl) {
      all.forEach(function (cv) {
        cv.style.removeProperty('width');
        cv.style.removeProperty('height');
      });
      return;
    }
    const cv = fsEl.querySelector('canvas:not(#contactSheet)');
    if (!cv) return;
    const wrap = cv.parentElement || fsEl;
    const availW = Math.max(100, wrap.clientWidth);
    const availH = Math.max(100, wrap.clientHeight);
    const cw = cv.width || 480;
    const ch = cv.height || 320;
    const scale = Math.min(availW / cw, availH / ch);
    cv.style.setProperty('width', Math.floor(cw * scale) + 'px', 'important');
    cv.style.setProperty('height', Math.floor(ch * scale) + 'px', 'important');
  }
  function scheduleFit() {
    fitFsCanvas();
    requestAnimationFrame(fitFsCanvas);
    setTimeout(fitFsCanvas, 120);
  }
  document.addEventListener('fullscreenchange', scheduleFit);
  window.addEventListener('resize', function () {
    if (document.fullscreenElement) fitFsCanvas();
  });
})();
