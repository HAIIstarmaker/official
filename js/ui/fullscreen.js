/* 全螢幕切換鍵。
   - 頁面上有 [data-fs] 的按鈕就用它（主畫面放在頂部列）；沒有的話在右上角齒輪旁邊放一顆圓鈕（開場）
   - 從開場進主畫面會換頁，瀏覽器規定換頁後要重新按一下才能全螢幕；
     所以有記住「剛剛是全螢幕」時，主畫面第一次點任何地方就自動回到全螢幕
   - 不支援全螢幕的瀏覽器（例如 iPhone 的 Safari）不顯示這顆鍵 */
(function () {
  'use strict';
  const FLAG = 'starmaker.fullscreen.v1';
  const d = document, root = d.documentElement;
  const supported = !!(d.fullscreenEnabled || d.webkitFullscreenEnabled);
  const isFs = () => !!(d.fullscreenElement || d.webkitFullscreenElement);
  const enter = () => { try { const r = root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen && root.webkitRequestFullscreen(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* 忽略 */ } };
  const exit = () => { try { const r = d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen && d.webkitExitFullscreen(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* 忽略 */ } };
  const toggle = () => (isFs() ? exit() : enter());

  const ICON_IN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  const ICON_OUT = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';

  let leaving = false;
  window.addEventListener('pagehide', () => { leaving = true; });

  function sync(btns) {
    const on = isFs();
    btns.forEach(b => {
      const label = on ? '離開全螢幕' : '全螢幕';
      b.setAttribute('aria-label', label); b.title = label + '（Esc 也可以離開）';
      b.setAttribute('aria-pressed', String(on));
      b.innerHTML = (on ? ICON_OUT : ICON_IN) + (b.dataset.fs === 'text' ? `<span>${label}</span>` : '');
    });
    try { if (on) sessionStorage.setItem(FLAG, '1'); else if (!leaving) sessionStorage.removeItem(FLAG); } catch (e) { /* 忽略 */ }
  }

  function mount() {
    let want = false; try { want = sessionStorage.getItem(FLAG) === '1'; } catch (e) { /* 忽略 */ }
    let btns = Array.from(d.querySelectorAll('[data-fs]'));
    if (!supported) { btns.forEach(b => { b.hidden = true; }); return; }
    if (!btns.length) {
      const b = d.createElement('button');
      b.type = 'button'; b.className = 'fs-btn'; b.dataset.fs = 'icon';
      d.body.appendChild(b); btns = [b];
    }
    btns.forEach(b => b.addEventListener('click', toggle));
    ['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => d.addEventListener(ev, () => sync(btns)));
    sync(btns);
    // 換頁前是全螢幕：第一次點畫面就回到全螢幕（點的是全螢幕鍵本身就交給它處理）
    if (want && !isFs()) {
      try { sessionStorage.setItem(FLAG, '1'); } catch (e) { /* 忽略 */ }
      const once = e => { d.removeEventListener('pointerdown', once, true); if (!(e.target.closest && e.target.closest('[data-fs]'))) enter(); };
      d.addEventListener('pointerdown', once, true);
    }
  }

  window.SM = window.SM || {};
  window.SM.Fullscreen = { supported, isFs, enter, exit, toggle };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', mount); else mount();
})();
