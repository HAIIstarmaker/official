/* 遊戲主畫面上的手機入口、未讀、來電與通知。 */
(function () {
  'use strict';
  const SM = window.SM, G = SM.Game, P = SM.Phone, esc = SM.util.esc;
  const RING_LIMIT = 30;
  let tone;
  function stopTone(id) {
    if (id && tone?.id !== id) return;
    if (!tone) return;
    const { ctx, timer } = tone;
    tone = null;
    clearInterval(timer);
    ctx.close().catch(() => {});
  }
  // ring：有人打來的鈴聲（兩聲一組）；沒有就是撥號的嘟聲
  function startTone(id, ring = false) {
    stopTone();
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      tone = { ctx, id };
      const beep = () => ring ? [[660, 0], [880, 0.28], [660, 0.7], [880, 0.98]].forEach(([pitch, after]) => note(pitch, after, 0.24)) : note(440, 0, 0.72);
      const note = (pitch, after, length) => {
        const osc = ctx.createOscillator(), volume = ctx.createGain(), now = ctx.currentTime + after;
        osc.frequency.value = pitch;
        volume.gain.setValueAtTime(0, now);
        volume.gain.linearRampToValueAtTime(0.065, now + 0.02);
        volume.gain.setValueAtTime(0.065, now + length - 0.04);
        volume.gain.linearRampToValueAtTime(0, now + length);
        osc.connect(volume).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + length + 0.01);
      };
      beep();
      tone.timer = setInterval(beep, ring ? 2600 : 2000);
    } catch { stopTone(); } // 不支援音效時仍可撥號
  }
  window.addEventListener('pagehide', () => stopTone());
  const hash = value => [...String(value)].reduce((sum, char) => (sum * 31 + char.codePointAt(0)) >>> 0, 7);
  function portrait(name, url, fallback) {
    return `<span class="phone-avatar" style="--h:${hash(name || fallback) % 360}" aria-hidden="true">${esc(name?.[0] || fallback)}${url ? `<img src="${esc(url)}" alt="">` : ''}</span>`;
  }
  const callIcon = '<path d="M6.500 3.500 9 4l1.500 4.500-2 1.700a12 12 0 0 0 5.300 5.300l1.700-2L20 15l.5 2.500c0 1.700-1.300 3-3 3A14.500 14.500 0 0 1 3.500 6.500c0-1.700 1.300-3 3-3Z"/>';
  const renderGlyph = () => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${callIcon}</svg>`;

  // 已成功的資源留在頁面；失敗只重試該項。背景和點擊共用同一個請求。
  function resource(tag, url) {
    let pending;
    return () => pending ||= new Promise((resolve, reject) => {
      const el = document.createElement(tag);
      if (tag === 'script') el.src = url;
      else { el.rel = 'stylesheet'; el.href = url; }
      const timer = setTimeout(fail, 15000);
      function fail() {
        clearTimeout(timer);
        el.onload = el.onerror = null;
        el.remove();
        pending = null;
        reject(new Error(url));
      }
      el.onerror = fail;
      el.onload = () => {
        if (tag === 'script' && !SM.PhoneApps) return fail();
        clearTimeout(timer);
        resolve();
      };
      document.head.appendChild(el);
    });
  }
  const loadScript = resource('script', 'js/ui/phone-ui.js');
  const loadStyle = resource('link', 'css/phone.css');

  let mounted;
  function mount(button) {
    if (!button) return;
    if (mounted) return mounted;
    const unreadBadge = button.querySelector('[data-phone-count]');
    const achievement = document.querySelector('#sm-achievement');
    let apps, answering = false;
    function updateBadge(game) {
      const phone = P.read(game.world);
      const unread = phone.posts.filter(post => !P.isExample(post) && post.kind === 'trending' && post.unread).length
        + phone.messages.filter(message => message.unread).length + (phone.socialNotices?.length || 0);
      button.hidden = false;
      button.setAttribute('aria-label', unread ? `開啟小手機，${unread} 則未讀` : '開啟小手機');
      unreadBadge.textContent = unread;
      unreadBadge.hidden = !unread;
    }
    // 有人打來：跳出來電畫面，響 30 秒沒接就算未接。正在講別通電話時先等，講完再響。
    const ringBox = document.createElement('dialog');
    ringBox.className = 'phone-ring'; ringBox.setAttribute('aria-labelledby', 'phone-ring-name');
    document.body.append(ringBox);
    let ringId = '', ringTimer = 0;
    function stopRing() {
      clearTimeout(ringTimer);
      if (ringId) stopTone(ringId);
      ringId = '';
      if (ringBox.open) ringBox.close();
    }
    function checkRing() {
      const call = P.ringingCall();
      if (ringId && call?.id !== ringId) stopRing();
      if (!call || ringId || achievement.open || answering || pending?.call || apps?.busy()) return;
      if (pending?.award && loading) return;
      if (pending) hideProgress();
      const game = G.view();
      ringId = call.id;
      const face = game.state.成員[call.member]?.頭像;
      const npc = SM.State.npcOf?.(call.member);
      const photo = G.memberPhoto(typeof face === 'string' ? P.localPhoto(face) : '') || (npc?.avatar && window.SM_IMAGES?.url ? window.SM_IMAGES.url(npc.avatar) : '');
      ringBox.innerHTML = `<p>來電</p>${portrait(call.member, photo, '團')}<h2 id="phone-ring-name" tabindex="-1" autofocus>${esc(call.member)}</h2>
        <div class="phone-ring-keys"><button type="button" class="phone-hangup" data-ring="declined" aria-label="拒接">${renderGlyph()}</button>
        <button type="button" class="phone-answer" data-ring="answer" aria-label="接聽">${renderGlyph()}</button></div>`;
      ringBox.showModal();
      startTone(ringId, true);
      ringTimer = setTimeout(() => settleRing('missed'), RING_LIMIT * 1000);
    }
    function settleRing(choice) {
      const id = ringId;
      if (!id) return;
      stopRing();
      if (choice !== 'answer') P.refuseCall(id, choice);
      else {
        answering = true;
        try { if (P.answerCall(id)) enter(id); }
        finally { answering = false; }
      }
      present(G.view());
    }
    ringBox.addEventListener('click', e => { const key = e.target.closest('[data-ring]'); if (key) settleRing(key.dataset.ring); });
    ringBox.addEventListener('cancel', e => { e.preventDefault(); settleRing('declined'); });
    // 懸浮球可以拖到畫面任何位置（記在這台瀏覽器）；拖動超過幾像素就不算點擊
    const fabKey = 'starmaker.phone.fab';
    const placeFab = (x, y) => {
      const w = button.offsetWidth || 54, h = button.offsetHeight || 54;
      x = Math.min(Math.max(4, x), window.innerWidth - w - 4); y = Math.min(Math.max(4, y), window.innerHeight - h - 4);
      Object.assign(button.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto' });
      return { x, y };
    };
    try { const pos = JSON.parse(localStorage.getItem(fabKey) || 'null'); if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) placeFab(pos.x, pos.y); } catch (e) { /* 忽略 */ }
    let drag = null, dragged = false;
    button.style.touchAction = 'none';
    button.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const r = button.getBoundingClientRect();
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
      dragged = false;
      try { button.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
    });
    button.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
      drag.moved = true; button.classList.add('dragging');
      drag.pos = placeFab(e.clientX - drag.dx, e.clientY - drag.dy);
    });
    const endDrag = e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (drag.moved) { dragged = true; button.classList.remove('dragging'); try { localStorage.setItem(fabKey, JSON.stringify(drag.pos)); } catch (err) { /* 忽略 */ } }
      drag = null;
    };
    button.addEventListener('pointerup', endDrag);
    button.addEventListener('pointercancel', endDrag);
    window.addEventListener('resize', () => { if (button.style.left) placeFab(parseFloat(button.style.left), parseFloat(button.style.top)); });
    button.addEventListener('click', e => {
      if (dragged) { dragged = false; e.preventDefault(); return; }
      if (!pending && !ringBox.open && !achievement.open) enter();
    });

    // 等候期間只保留操作目的，載入完成後再查目前存檔。
    const progress = document.createElement('dialog');
    progress.className = 'phone-achievement';
    progress.setAttribute('aria-label', '小手機');
    progress.innerHTML = '<p role="status"></p><button type="button" class="btn" hidden>重試</button> <button type="button" class="btn">關閉</button>';
    const [retry, cancel] = progress.querySelectorAll('button');
    document.body.appendChild(progress);
    let pending = null, loading = false, started = false;

    function hideProgress() {
      pending = null;
      if (progress.open) progress.close();
    }
    function dismiss() {
      const call = pending?.call;
      hideProgress();
      if (call) P.endCall(call);
      checkRing();
    }
    cancel.onclick = dismiss;
    progress.oncancel = e => { e.preventDefault(); dismiss(); };

    function enter(call = '', award = '') {
      if (apps) {
        if (call) apps.answer(call);
        else if (award) apps.present();
        else apps.open();
        return;
      }
      pending = { game: G.currentId(), turn: G.lastTurnInfo()?.id, call, award };
      cancel.textContent = call ? '掛斷' : '關閉';
      if (!progress.open) progress.showModal();
      load();
    }
    function load() {
      if (apps) return;
      retry.hidden = true;
      progress.querySelector('p').textContent = '正在開啟小手機…';
      if (loading) return;
      started = loading = true;
      Promise.all([loadScript(), loadStyle()]).then(() => {
        loading = false;
        apps = SM.PhoneApps.mount(button, ringBox);
        const action = pending;
        hideProgress();
        if (!action || action.game !== G.currentId() || action.turn !== G.lastTurnInfo()?.id) return;
        const phone = P.read(G.view().world);
        if (action.call) {
          if (phone.calls?.some(c => c.id === action.call && !c.ended)) apps.answer(action.call);
          apps.present();
        } else if (action.award) {
          if (phone.achievements.some(a => a.id === action.award && !a.shown)) apps.present();
        } else if (!button.disabled && !ringBox.open) {
          apps.open();
        }
        checkRing();
      }, () => {
        loading = false;
        progress.querySelector('p').textContent = '小手機載入失敗，請重試。';
        retry.hidden = false;
        checkRing();
      });
    }
    retry.onclick = load;

    function present(game) {
      if (ringBox.open || achievement.open || pending?.call || answering) return;
      if (apps) return apps.present();
      const item = game && P.read(game.world).achievements.find(a => !a.shown);
      if (item && !pending?.award) enter('', item.id);
    }
    achievement.addEventListener('close', () => { present(G.view()); checkRing(); });
    function refresh() {
      const game = G.view();
      if (!game) return;
      updateBadge(game);
      apps?.refresh(game);
      present(game);
    }
    G.onChange(({ type }) => {
      const reset = ['load', 'new', 'rollback', 'branch'].includes(type);
      if (reset) {
        hideProgress();
        if (ringId && P.ringingCall()?.id !== ringId) stopRing();
      } else if (pending && pending.turn !== G.lastTurnInfo()?.id) dismiss();
      if (reset || type === 'phone') refresh();
      checkRing();
    });
    mounted = { refresh };
    refresh();
    checkRing();
    const warm = () => { if (!started) load(); };
    if (window.requestIdleCallback) window.requestIdleCallback(warm, { timeout: 1500 });
    else setTimeout(warm, 100);
    return mounted;
  }
  SM.PhoneUI = { mount, startTone, stopTone, hash, portrait, callIcon };
})();
