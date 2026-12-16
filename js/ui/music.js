/* 背景音樂播放器。
   - 歌單在「音樂/歌單.js」
   - 預設不播：點帶斜線的音樂鍵會開始播放並打開播放器
   - 從開場換到主畫面時如果正在播，會從同一首、同一個秒數接著播（瀏覽器規定要先點一下畫面）
   - 播放器按鈕：頁面上有 [data-music] 就用它（主畫面頂部列）；沒有的話放在右上角全螢幕鈕旁邊（開場）
   - 設定存在瀏覽器：開／關、音量、哪一首、播放方式、正在看哪個歌單
   - 歌單：歌單.js 每首歌的 list；玩家自己加的歌在「我的歌」。點一下歌單選它、再點一次取消；選了歌單，上一首／下一首／隨機就在那個歌單裡換，沒選就是全部的歌 */
(function () {
  'use strict';
  const d = document;
  const KEY = 'starmaker.music.v2'; // v2：改成預設不播
  const POS = 'starmaker.music.pos.v1'; // 換頁時記住播到哪（只存在這次開啟的分頁）
  const list = Array.isArray(window.SM_MUSIC) ? window.SM_MUSIC.filter(t => t && t.file) : [];
  const MODES = { all: '列表循環', one: '單曲循環', shuffle: '隨機' };
  // 播放方式只用一顆按鈕：按一下換下一種，按鈕上顯示符號
  const MODE_ICON = {
    all: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
    one: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/><path d="M11 10h1v4"/>',
    shuffle: '<path d="M16 3h5v5"/><path d="M4 20L21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/>'
  };
  const modeIcon = (mode, size = 18) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MODE_ICON[mode] || MODE_ICON.all}</svg>`;
  const nextMode = () => { const keys = Object.keys(MODES); cfg.mode = keys[(keys.indexOf(cfg.mode) + 1) % keys.length]; save(); render(); };
  const OWN = '我的歌';
  const listOf = t => (t && t.list) || (t && t.id ? OWN : '歌曲');
  const ALL = ''; // 沒選歌單＝全部的歌
  const playlists = () => { const names = [...new Set(list.map(listOf))]; return [...names.filter(n => n !== OWN), ...names.filter(n => n === OWN)]; };
  const tracksIn = name => list.map((t, i) => i).filter(i => name === ALL || listOf(list[i]) === name);

  const load = () => { try { return { on: false, volume: 0.5, track: 0, mode: 'all', ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return { on: false, volume: 0.5, track: 0, mode: 'all' }; } };
  const cfg = load();
  const wantOwn = cfg.own || ''; // 上次聽的是玩家自己的歌，等讀出來再接回去
  if (!(cfg.track >= 0 && cfg.track < list.length)) cfg.track = 0;
  if (!MODES[cfg.mode]) cfg.mode = 'all';
  // 選了哪個歌單（空的＝沒選，全部的歌）。每次開網頁都從「沒選」開始，不沿用上次的選擇
  let view = ALL; cfg.view = ALL; cfg.pool = ALL;
  // 播完、上一首、下一首、隨機在哪個歌單裡換：從哪個歌單點歌就用哪個；預設全部
  const poolOk = () => cfg.pool === ALL || (cfg.pool && list.some(t => listOf(t) === cfg.pool));
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* 忽略 */ } };

  let audio = new Audio(), queued = null, request = 0;
  audio.preload = 'auto';
  audio.volume = cfg.volume;
  let playing = false, err = '', unlocked = false, fadeTimer = null;
  const src = i => list[i].url || '音樂/' + encodeURIComponent(list[i].file);

  // 玩家自己的歌存在這台電腦的瀏覽器（IndexedDB），不進存檔，也不會上傳。
  function store(mode, work) {
    return new Promise((resolve, reject) => {
      const opening = indexedDB.open('starmaker.music', 1);
      opening.onupgradeneeded = () => opening.result.createObjectStore('tracks', { keyPath: 'id' });
      opening.onerror = () => reject(opening.error);
      opening.onsuccess = () => {
        const db = opening.result, tx = db.transaction('tracks', mode), req = work(tx.objectStore('tracks'));
        tx.oncomplete = () => { db.close(); resolve(req.result); };
        tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
  }
  const ownTrack = row => ({ id: row.id, title: row.title, url: URL.createObjectURL(row.blob) });
  async function loadOwn() {
    try { list.push(...(await store('readonly', s => s.getAll())).map(ownTrack)); } catch (e) { /* 讀不到自選歌曲時沿用內建歌單 */ }
    if (view && !playlists().includes(view)) view = ALL;
    const at = list.findIndex(t => t.id && t.id === wantOwn);
    if (!audio.src) { setTrack(at >= 0 ? at : cfg.track, true); restorePos(); }
    render();
  }
  // 回傳加不進來的檔名
  async function addFiles(files) {
    const failed = [];
    for (const file of files) {
      const ok = (file.type.startsWith('audio/') || /\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(file.name)) && file.size <= 50 * 1024 * 1024;
      const row = { id: `own_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, title: file.name.replace(/\.[^.]+$/, '').slice(0, 80), blob: file };
      try { if (!ok) throw new Error('不支援'); await store('readwrite', s => s.add(row)); list.push(ownTrack(row)); } catch (e) { failed.push(file.name); }
    }
    if (files.length > failed.length) { view = OWN; cfg.view = view; save(); }
    render();
    return failed;
  }
  async function removeOwn(id) {
    const at = list.findIndex(t => t.id === id);
    if (at < 0) return;
    try { await store('readwrite', s => s.delete(id)); } catch (e) { return; }
    const [gone] = list.splice(at, 1);
    if (at === cfg.track) { audio.pause(); playing = false; cfg.on = false; setTrack(0); }
    else if (at < cfg.track) { cfg.track -= 1; save(); }
    URL.revokeObjectURL(gone.url);
    if (view && !playlists().includes(view)) { view = ALL; cfg.view = view; cfg.pool = view; save(); }
    render();
  }

  function setTrack(i, keepTime) {
    cfg.track = (i + list.length) % list.length; cfg.own = list[cfg.track].id || ''; save();
    request++;
    clearInterval(fadeTimer);
    audio.pause();
    playing = false;
    if (queued && queued.track === list[cfg.track] && !queued.player.error) {
      release(audio);
      audio = queued.player;
      queued = null;
      audio.volume = cfg.volume;
    } else {
      clearNext();
      if (audio.getAttribute('src') !== src(cfg.track) || audio.error) audio.src = src(cfg.track);
    }
    if (!keepTime) audio.currentTime = 0;
    err = '';
  }
  function fadeIn() {
    clearInterval(fadeTimer);
    audio.volume = 0;
    fadeTimer = setInterval(() => { audio.volume = Math.min(cfg.volume, audio.volume + cfg.volume / 15); if (audio.volume >= cfg.volume) clearInterval(fadeTimer); }, 60);
  }
  async function play() {
    if (!list.length) return;
    if (!audio.src) setTrack(cfg.track);
    const ticket = ++request;
    try { await audio.play(); if (ticket !== request) return; playing = true; err = ''; fadeIn(); }
    catch (e) { if (ticket !== request) return; playing = false; if (e && e.name !== 'NotAllowedError' && e.name !== 'AbortError') err = '這首歌播不了（檔案不見了或格式不支援）'; }
    render();
  }
  function pause() { request++; audio.pause(); playing = false; render(); }
  function toggle() { cfg.on = !playing; save(); if (playing) pause(); else play(); }
  // 只在正在播的那首歌的歌單裡換歌
  function choose(step) {
    if (!list.length) return;
    const pool = tracksIn(poolOk() ? cfg.pool : ALL);
    const at = pool.indexOf(cfg.track);
    let i = pool[((at < 0 ? 0 : at + step) % pool.length + pool.length) % pool.length];
    if (cfg.mode === 'shuffle' && pool.length > 1) { do { i = pool[Math.floor(Math.random() * pool.length)]; } while (i === cfg.track); }
    return i;
  }
  function release(player) {
    player.removeAttribute('src');
    player.load();
  }
  function clearNext() {
    if (queued) release(queued.player);
    queued = null;
  }
  // 播放成功後才準備一首，隨機模式也沿用同一次抽選。
  function prepareNext() {
    if (queued && (queued.mode !== cfg.mode || queued.pool !== cfg.pool || !list.includes(queued.track))) clearNext();
    if (!playing || queued || cfg.mode === 'one') return;
    const i = choose(1);
    if (i === cfg.track || !list[i]) return;
    const player = new Audio();
    player.preload = 'auto';
    queued = { player, track: list[i], mode: cfg.mode, pool: cfg.pool };
    player.src = src(i);
    listen(player);
  }
  function next(step = 1) {
    if (!list.length) return;
    const i = step === 1 && queued ? list.indexOf(queued.track) : choose(step);
    const was = playing; setTrack(i); if (was) play(); else render();
  }
  // 切換顯示的歌單（只是看，不換正在播的歌）
  // 點一下選這個歌單，再點一次取消（回到全部的歌）；播完、上一首、下一首、隨機都跟著選的歌單
  const setView = name => { if (!playlists().includes(name)) return; view = view === name ? ALL : name; cfg.view = view; cfg.pool = view; save(); render(); };
  function listen(player) {
    player.addEventListener('ended', () => { if (player !== audio) return; if (cfg.mode === 'one') { audio.currentTime = 0; play(); } else next(1); });
    player.addEventListener('error', () => { if (player !== audio) return; if (!audio.src) return; err = list[cfg.track]?.url ? '這首歌播不了，請換成 MP3 再加一次' : '找不到這首歌的檔案：音樂/' + (list[cfg.track] || {}).file; playing = false; render(); });
    // 預載的音檔會在切歌時接手播放。只有目前這首能更新兩個播放器。
    const syncTime = () => {
      if (player !== audio) return;
      if (panel && !panel.hidden) renderTime();
      d.dispatchEvent(new Event('sm-music-time'));
    };
    player.addEventListener('timeupdate', syncTime);
    player.addEventListener('loadedmetadata', syncTime);
    player.addEventListener('seeked', syncTime);
  }
  listen(audio);

  // 換頁接著播
  window.addEventListener('pagehide', () => { try { sessionStorage.setItem(POS, JSON.stringify({ track: cfg.track, t: audio.currentTime || 0, playing })); } catch (e) { /* 忽略 */ } });
  let resume = false; // 換頁前正在播 → 這頁第一次點畫面就接著播
  function restorePos() {
    try {
      const p = JSON.parse(sessionStorage.getItem(POS) || 'null');
      if (p && p.track === cfg.track && p.t > 0) { audio.currentTime = p.t; }
      resume = !!(p && p.playing);
    } catch (e) { /* 忽略 */ }
  }

  // 第一次點畫面或按鍵：開著音樂就開始播
  function unlock(e) {
    if (unlocked) return; unlocked = true;
    ['pointerdown', 'keydown'].forEach(ev => d.removeEventListener(ev, unlock, true));
    if (e && e.target && e.target.closest && e.target.closest('[data-music],.music-pop')) return; // 點的是播放器本身，交給它處理
    if (resume) play();
  }

  // ---------- 畫面 ----------
  function musicIcon() {
    return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>${playing ? '' : '<path d="M3 3l18 18" stroke="var(--surface)" stroke-width="5"/><path d="M3 3l18 18"/>'}</svg>`;
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = s => (isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
  let btns = [], panel = null;

  const setMode = mode => { if (MODES[mode]) { cfg.mode = mode; save(); render(); } };
  const select = i => { cfg.on = true; cfg.pool = view; setTrack(i); return play(); };
  function render() {
    prepareNext();
    d.dispatchEvent(new Event('sm-music')); // 小手機的音樂 App 跟著更新
    btns.forEach(b => {
      b.classList.toggle('is-playing', playing);
      const label = playing ? `暫停背景音樂（${list[cfg.track].title}）` : '播放背景音樂';
      b.setAttribute('aria-label', label); b.title = label;
      b.setAttribute('aria-expanded', String(!!(panel && !panel.hidden)));
      b.innerHTML = musicIcon() + (b.dataset.music === 'text' ? '<span>音樂</span>' : '');
    });
    d.querySelectorAll('[data-now-playing]').forEach(el => { el.hidden = !playing; el.textContent = playing ? list[cfg.track].title : ''; });
    if (!panel || panel.hidden) return;
    const t = list[cfg.track];
    panel.innerHTML = `
      <div class="mp-now"><div class="mp-title">${esc(t.title)}</div></div>
      <div class="mp-seek"><span data-mp-cur>0:00</span><input type="range" min="0" max="1000" value="0" data-mp-seek aria-label="播放進度"><span data-mp-dur>0:00</span></div>
      <div class="mp-ctrl">
        <button type="button" data-mp="prev" aria-label="上一首"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg></button>
        <button type="button" data-mp="play" class="mp-main" aria-label="${playing ? '暫停' : '播放'}">${playing ? '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>' : '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg>'}</button>
        <button type="button" data-mp="next" aria-label="下一首"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg></button>
        <button type="button" data-mp-cycle aria-label="播放方式：${MODES[cfg.mode]}（按一下切換）" title="${MODES[cfg.mode]}">${modeIcon(cfg.mode)}</button>
      </div>
      <label class="mp-vol"><span>音量</span><input type="range" min="0" max="100" value="${Math.round(cfg.volume * 100)}" data-mp-vol><output>${Math.round(cfg.volume * 100)}</output></label>
      ${playlists().length > 1 ? `<div class="mp-modes mp-lists" role="group" aria-label="歌單">${playlists().map(name => `<button type="button" data-mp-list="${esc(name)}" aria-pressed="${view === name}">${esc(name)}</button>`).join('')}</div>` : ''}
      <ol class="mp-list">${tracksIn(view).map(i => `<li><button type="button" data-mp-track="${i}" aria-current="${i === cfg.track}">${i === cfg.track && playing ? '♪ ' : ''}${esc(list[i].title)}</button></li>`).join('')}</ol>
      ${err ? `<div class="mp-err" role="alert">${esc(err)}</div>` : ''}
      <div class="mp-note">要加歌：進遊戲後打開小手機的「音樂」，按「加入歌曲」。</div>`;
    renderTime();
  }
  function renderTime() {
    if (!panel) return;
    const cur = panel.querySelector('[data-mp-cur]'), dur = panel.querySelector('[data-mp-dur]'), seek = panel.querySelector('[data-mp-seek]');
    if (!cur) return;
    cur.textContent = fmt(audio.currentTime); dur.textContent = fmt(audio.duration);
    if (!seek.matches(':active')) seek.value = audio.duration ? Math.round(audio.currentTime / audio.duration * 1000) : 0;
  }
  function openPanel(show) {
    panel.hidden = !show;
    render();
    if (show) {
      // 貼著按鈕下方；靠右對齊按鈕，超出畫面就往內收
      const r = (btns.find(x => x.offsetParent) || btns[0]).getBoundingClientRect(), w = panel.offsetWidth;
      panel.style.top = Math.round(r.bottom + 8) + 'px';
      panel.style.left = Math.round(Math.min(Math.max(8, r.right - w), innerWidth - w - 8)) + 'px';
    }
  }

  function mount() {
    if (!list.length) return;
    btns = Array.from(d.querySelectorAll('[data-music]'));
    if (!btns.length) {
      const b = d.createElement('button');
      b.type = 'button'; b.className = 'music-btn'; b.dataset.music = 'icon';
      d.body.appendChild(b); btns = [b];
    }
    panel = d.createElement('div');
    panel.className = 'music-pop'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', '背景音樂');
    d.body.appendChild(panel);
    btns.forEach(b => {
      b.setAttribute('aria-haspopup', 'dialog');
      b.addEventListener('click', () => {
        const start = !playing;
        toggle();
        openPanel(start);
      });
    });
    d.addEventListener('pointerdown', e => { if (!panel.hidden && !panel.contains(e.target) && !btns.some(b => b.contains(e.target))) openPanel(false); });
    d.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { openPanel(false); btns[0].focus(); } });
    window.addEventListener('resize', () => { if (!panel.hidden) openPanel(true); });
    panel.addEventListener('click', e => {
      const a = e.target.closest('[data-mp]'), tr = e.target.closest('[data-mp-track]'), md = e.target.closest('[data-mp-mode]'), pl = e.target.closest('[data-mp-list]');
      if (pl) setView(pl.dataset.mpList);
      if (a) { if (a.dataset.mp === 'play') toggle(); else next(a.dataset.mp === 'prev' ? -1 : 1); }
      if (tr) { cfg.on = true; cfg.pool = view; setTrack(+tr.dataset.mpTrack); play(); }
      if (md) { cfg.mode = md.dataset.mpMode; save(); render(); }
      if (e.target.closest('[data-mp-cycle]')) nextMode();
      unlocked = true;
    });
    panel.addEventListener('input', e => {
      if (e.target.matches('[data-mp-vol]')) { cfg.volume = e.target.value / 100; clearInterval(fadeTimer); audio.volume = cfg.volume; e.target.nextElementSibling.textContent = e.target.value; save(); }
      if (e.target.matches('[data-mp-seek]') && audio.duration) audio.currentTime = e.target.value / 1000 * audio.duration;
    });
    if (!wantOwn) { setTrack(cfg.track); restorePos(); }
    loadOwn();
    ['pointerdown', 'keydown'].forEach(ev => d.addEventListener(ev, unlock, true));
    render();
  }

  window.SM = window.SM || {};
  window.SM.Music = { list, modes: MODES, modeIcon, nextMode, playlists, tracksIn, listOf, setView, get view() { return view; }, addFiles, removeOwn, get error() { return err; }, select, setMode, play, pause, toggle, next, get playing() { return playing; }, get config() { return { ...cfg }; }, get audio() { return audio; } };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', mount); else mount();
})();
