/* 設定分頁：右側滑出的半頁抽屜，開場與之後的主畫面共用。
   區塊：AI 連線／故事怎麼寫／預設（進階）／記憶／世界書／畫面／存檔／連線紀錄 */
(function () {
  'use strict';
  const SM = window.SM;
  const U = SM.util;
  const S = SM.Settings;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = U.esc;

  // ---------- 小提示 ----------
  function toast(text, bad) {
    let wrap = $('.toast-wrap');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'toast-wrap'; wrap.setAttribute('role', 'status'); document.body.appendChild(wrap); }
    const t = document.createElement('div');
    t.className = 'toast' + (bad ? ' bad' : '');
    t.textContent = text;
    wrap.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }
  // 危險動作：第一次按變成「再按一次確認」，3 秒內再按才執行（不跳瀏覽器對話框）
  function confirmBtn(btn, label, fn) {
    if (btn.dataset.armed === '1') { btn.dataset.armed = ''; btn.textContent = btn.dataset.label; fn(); return; }
    btn.dataset.label = btn.textContent; btn.dataset.armed = '1'; btn.textContent = label || '再按一次確認';
    setTimeout(() => { if (btn.dataset.armed === '1') { btn.dataset.armed = ''; btn.textContent = btn.dataset.label; } }, 3000);
  }

  // ---------- 畫面設定套用到整頁 ----------
  // 兩頁共用，切換樣式時只補這頁尚未請求的字型。
  const requestedFonts = new Set();
  function loadFonts(skin) {
    const sans = 'Noto+Sans+TC:wght@400;500;700', serif = 'Noto+Serif+TC:wght@400;600;900';
    const families = {
      a: [sans, 'Unbounded:wght@500;700'],
      b: ['LXGW+WenKai+TC:wght@400;700', sans, serif],
      c: ['Anton', sans, serif]
    }[skin].filter(name => !requestedFonts.has(name));
    if (!families.length) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.media = 'print';
    link.onload = () => { link.media = 'all'; };
    link.onerror = () => {
      link.remove();
      families.forEach(name => requestedFonts.delete(name));
    };
    link.href = 'https://fonts.googleapis.com/css2?family=' + families.join('&family=') + '&display=swap';
    families.forEach(name => requestedFonts.add(name));
    document.head.appendChild(link);
  }

  function applyDisplay() {
    const d = S.get('display');
    const html = document.documentElement;
    html.dataset.skin = ['a', 'b', 'c'].includes(d.skin) ? d.skin : 'a';
    loadFonts(html.dataset.skin);
    const pals = PALETTES[html.dataset.skin];
    html.dataset.pal = String(d.pal >= 1 && d.pal <= pals.length ? d.pal : 1);
    html.style.setProperty('--fs', d.fontSize + 'px');
    html.style.setProperty('--lh', d.lineHeight);
    html.classList.toggle('reduce-motion', !!d.reduceMotion);
    document.dispatchEvent(new CustomEvent('sm:display'));
  }

  // demo 的三種樣式和配色（名字照 demo；B 在 demo 裡沒有按鈕，這裡也放出來比較）
  const SKINS = { a: '樣式 A｜霓虹舞台', b: '樣式 B｜方格手帳', c: '樣式 C｜娛樂週刊' };
  const PALETTES = {
    a: [['夜場', ['#120f2e', '#8fd3ff', '#c9a2ff']], ['晨光', ['#f4f2ff', '#5b5bd6', '#a24fd1']], ['粉彩', ['#fff5f8', '#d93f78', '#7a5cf0']], ['玫瑰金夜', ['#1f0d1c', '#ffb3c7', '#ffd38a']], ['極光青綠', ['#07161a', '#6ff0c8', '#8fb8ff']]],
    b: [['藍筆方格', ['#e8edf3', '#2f5fd0', '#fff06a']], ['櫻花便條', ['#f6ecef', '#c2416b', '#ffd1dc']], ['抹茶手帳', ['#e9efe4', '#3f7a4f', '#ffe9a8']]],
    c: [['桃紅', ['#ffffff', '#ff2d6f', '#111111']], ['黃黑', ['#fffdf2', '#ffd400', '#111111']], ['電光藍', ['#f7f8ff', '#2846ff', '#111111']]]
  };

  // ---------- 建立抽屜 ----------
  let drawer, scrim, gear, lastFocus, onClose;
  function mount() {
    gear = document.createElement('button');
    gear.className = 'gear'; gear.type = 'button'; gear.title = '設定'; gear.setAttribute('aria-label', '開啟設定'); gear.textContent = '⚙';
    scrim = document.createElement('div'); scrim.className = 'drawer-scrim';
    drawer = document.createElement('aside');
    drawer.className = 'drawer'; drawer.setAttribute('aria-label', '設定'); drawer.setAttribute('aria-hidden', 'true'); drawer.setAttribute('role', 'dialog'); drawer.inert = true; // 關著時鍵盤 Tab 不會跑進看不見的抽屜
    drawer.innerHTML = `<div class="drawer-head"><h2>設定</h2><button class="icon-x" type="button" aria-label="關閉設定">✕</button></div><div class="drawer-body"></div>`;
    document.body.append(gear, scrim, drawer);
    gear.addEventListener('click', open);
    drawer.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-test-jump]');
      if (!b) return;
      const target = document.getElementById(b.dataset.testJump);
      if (!target) return;
      close(); target.click();
    });
    scrim.addEventListener('click', close);
    $('.icon-x', drawer).addEventListener('click', close);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && drawer.classList.contains('open')) close(); });
    render();
  }
  function open(section, opts) {
    lastFocus = document.activeElement;
    onClose = typeof opts?.onClose === 'function' ? opts.onClose : null;
    if (opts && opts.preview) presetPreview = true;
    SM.WorldbookUI?.resort(); // 每次打開設定，世界書的藍燈重新排到最上面
    render();
    drawer.classList.add('open'); scrim.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); drawer.inert = false; gear.setAttribute('aria-expanded', 'true');
    if (typeof section === 'string') {
      const d = $(`details[data-sec="${section}"]`, drawer);
      if (d) { d.open = true; const pv = opts && opts.preview && $('.prompt-view', d); (pv || d).scrollIntoView({ block: 'start' }); }
    }
    setTimeout(() => $('.icon-x', drawer).focus(), 50);
  }
  function close() {
    const callback = onClose;
    onClose = null;
    drawer.classList.remove('open'); scrim.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); drawer.inert = true; gear.setAttribute('aria-expanded', 'false');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
    callback?.();
  }

  // 重新畫抽屜內容（保留各區塊的展開狀態）
  function render() {
    const body = $('.drawer-body', drawer);
    const openSecs = new Set($$('details[data-sec]', body).filter(d => d.open).map(d => d.dataset.sec));
    if (!openSecs.size) openSecs.add('api');
    const scroll = body.scrollTop;
    body.innerHTML = [secApi(), secStory(), secPreset(), secMemory(), secWorldbook(), secDisplay(), secSave(), secTest(), secLog()].join('');
    $$('details[data-sec]', body).forEach(d => { d.open = openSecs.has(d.dataset.sec); });
    // 預設編輯器：搜尋時展開所有分組；正在編輯的條目所在分組一定展開
    if (presetQ.trim()) $$('details.pgroup', body).forEach(d => { d.open = true; });
    if (presetEditing) {
      const it = $$('[data-entry]', body).find(x => x.dataset.entry === presetEditing);
      const g = it && it.closest('details.pgroup');
      if (g) { g.open = true; const p = g.closest('details[data-sec="preset"]'); if (p) p.open = true; }
    }
    body.scrollTop = scroll;
    bindAll(body);
  }
  const sec = (key, title, sub, inner) => `<details class="sec" data-sec="${key}"><summary>${title}${sub ? ` <small>${sub}</small>` : ''}</summary><div class="sec-body">${inner}</div></details>`;
  const chipGroup = (path, opts, labels = {}) => {
    const cur = S.get(path);
    return `<div class="chips" data-chips="${path}">${opts.map(o => `<button type="button" class="chip" aria-pressed="${cur === o}" data-val='${esc(JSON.stringify(o))}'>${esc(labels[o] ?? o)}</button>`).join('')}</div>`;
  };
  const rangeRow = (path, label, min, max, step, fmt = v => v) => {
    const v = S.get(path);
    return `<div class="row"><label>${label}</label><div class="range"><input type="range" min="${min}" max="${max}" step="${step}" value="${v}" data-range="${path}"><output>${fmt(v)}</output></div></div>`;
  };
  // 跟酒館一樣：滑桿和數字框兩個都能調，互相同步
  const numRow = (path, label, min, max, step, note = '') => {
    const v = S.get(path);
    return `<div class="row"><label>${label}</label><div class="range num-range"><input type="range" min="${min}" max="${max}" step="${step}" value="${v}" data-num-range="${path}"><input type="number" class="text-in num-in" min="${min}" max="${max}" step="1" value="${v}" data-num-in="${path}" aria-label="${label}"></div>${note ? `<div class="note">${note}</div>` : ''}</div>`;
  };
  const switchRow = (path, label) => `<label class="switch"><span>${label}</span><input type="checkbox" data-switch="${path}" ${S.get(path) ? 'checked' : ''}></label>`;

  // ===== 1. AI 連線 =====
  let apiStatus = null; // { ok, text } 或 { err }
  let apiBusy = false;  // 連線中：就算抽屜中途重畫，按鈕也保持「連線中…」，舊訊息也不會跑回來
  function errHtml(err) {
    return `<div class="err-box" role="alert"><b>${esc(err.title || '錯誤')}</b>${err.code ? ` <span class="badge bad">${esc(err.code)}${err.status ? ' · HTTP ' + err.status : ''}</span>` : ''}<div>${esc(err.hint || '')}</div>${err.detail ? `<div class="detail">伺服器訊息：${esc(SM.API.redact(err.detail))}</div>` : ''}</div>`;
  }
  // 模型下拉選單
  function modelSelectHtml(attr, models, cur, firstLabel) {
    const opts = [['', firstLabel]].concat(models.map(m => [m, m]));
    if (cur && !models.includes(cur)) opts.push([cur, cur + '（手動輸入）']);
    return `<select class="select-in" ${attr}>${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  }
  const profLabel = pr => `${pr.name}・${(SM.API.PROVIDERS[pr.provider] || {}).label || pr.provider}${pr.connectedAt ? '' : '（未連線）'}${pr.fromFile ? '・金鑰檔' : ''}`;
  const ROLE_ROWS = [['judge', '填表 API', '判定欄、數值'], ['memory', '記憶 API', '整理前情摘要'], ['phone', '小手機 API', '小手機功能還沒做，先記住設定']];
  function secApi() {
    const a = S.get('api');
    const P = SM.API.PROVIDERS;
    const profiles = S.profiles();
    const pr = S.mainProfile();
    const p = P[pr.provider] || P.custom;
    const key = S.getApiKey(pr.id);
    const models = pr.models || [];
    const connected = pr.connectedAt && models.length;
    const roleRow = ([role, name, what]) => {
      const r = a.roles[role] || {};
      const rp = (r.profile && profiles.find(x => x.id === r.profile)) || null;
      const ms = rp ? rp.models : models;
      const preferred = rp && S.profileModel(rp.id);
      const first = rp ? (preferred ? `這組的預設模型（${preferred}）` : ms.length ? '請選擇模型' : '這組還沒連線') : `跟主 API 同一個模型${a.narratorModel ? '（' + a.narratorModel + '）' : ''}`;
      return `<div class="row role-row"><label>${name} <span class="note">${what}</span></label>
        <div class="row-inline"><select class="select-in" data-role-profile="${role}"><option value="">跟隨主 API</option>${profiles.map(x => `<option value="${esc(x.id)}" ${x.id === r.profile ? 'selected' : ''}>${esc(profLabel(x))}</option>`).join('')}</select></div>
        <div class="row-inline" style="margin-top:6px">${modelSelectHtml(`data-role-model="${role}"`, ms, r.model || '', first)}<button class="btn btn-sm" type="button" data-test="${role}">測試</button></div></div>`;
    };
    return sec('api', 'AI 連線', connected ? `主 API：${esc(pr.name)} · ${models.length} 個模型` : '尚未連線', `
      <div class="row"><label for="sm-main">主 API 用哪一組 <span class="note">可以存好幾組金鑰，按 ＋ 新增</span></label>
        <div class="row-inline"><select class="select-in" id="sm-main">${profiles.map(x => `<option value="${esc(x.id)}" ${x.id === pr.id ? 'selected' : ''}>${esc(profLabel(x))}</option>`).join('')}</select><button class="btn btn-sm" type="button" id="sm-prof-add" aria-label="新增一組 API">＋</button></div>
      </div>
      <div class="prof-box">
        <div class="row"><label for="sm-prof-name">這組的名字</label><div class="row-inline"><input class="text-in" id="sm-prof-name" value="${esc(pr.name)}" maxlength="20">${profiles.length > 1 ? '<button class="btn btn-sm" type="button" id="sm-prof-del">刪除這組</button>' : ''}</div></div>
        ${pr.fromFile ? '<div class="note" style="margin:-2px 0 8px">這組來自「金鑰.local.js」。服務、網址，還有檔案裡有填的金鑰，都以檔案為準：在這裡改，下次開遊戲會被檔案蓋回去，要改請改檔案。</div>' : ''}
        <div class="row"><label for="sm-provider">服務</label>
          <select class="select-in" id="sm-provider">${Object.entries(P).map(([k, v]) => `<option value="${k}" ${k === pr.provider ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select>
          ${pr.provider === 'custom' || pr.provider === 'vertex' ? '' : `<div class="note" style="margin-top:4px">網址：${esc(p.baseUrl)}${p.site ? ` · <a href="${esc(p.site)}" target="_blank" rel="noopener">去拿金鑰</a>` : ''}</div>`}
        </div>
        ${pr.provider === 'custom' ? `<div class="row"><label for="sm-baseurl">API 網址（OpenAI 相容，通常以 /v1 結尾）</label><input class="text-in" id="sm-baseurl" placeholder="https://example.com/v1" value="${esc(pr.baseUrl)}"></div>` : ''}
        ${pr.provider === 'vertex' ? vertexRows(pr, key) : `<div class="row"><label for="sm-key">API 金鑰 <span class="note">只存在你的瀏覽器，不會上傳到任何地方（只會送給你選的服務）</span></label>
          <div class="row-inline"><input class="text-in" id="sm-key" type="password" autocomplete="off" spellcheck="false" placeholder="${esc(p.keyHint)}" value="${esc(key)}"><button class="btn btn-sm" type="button" id="sm-key-eye" aria-label="顯示或隱藏金鑰">顯示</button></div>
        </div>`}
        <button class="btn btn-primary" type="button" id="sm-connect" style="width:100%"${apiBusy ? ' disabled' : ''}>${apiBusy ? '連線中…' : connected ? '重新連線' : '連線'}</button>
        ${apiStatus && apiStatus.err ? errHtml(apiStatus.err) : ''}
        ${apiStatus && apiStatus.ok ? `<div class="ok-box">${esc(apiStatus.ok)}</div>` : ''}
        ${connected && !(apiStatus && apiStatus.err) ? `<div class="status-line"><span class="badge good">已連線</span> 上次連線 ${esc(new Date(pr.connectedAt).toLocaleString())}</div>` : ''}
        <div class="row"><label>主 API 模型 <span class="note">寫故事</span></label><div class="row-inline">${modelSelectHtml('data-main-model', models, a.narratorModel || '', models.length ? '請選擇模型' : '先按「連線」拉取模型')}<button class="btn btn-sm" type="button" data-test="narrator">測試</button></div></div>
        <div class="row"><label for="sm-manual-model">清單裡沒有？手動輸入模型名稱（填入主 API）</label><div class="row-inline"><input class="text-in" id="sm-manual-model" placeholder="例如 gpt-4o-mini"><button class="btn btn-sm" type="button" id="sm-manual-apply">套用</button></div></div>
      </div>
      ${switchRow('api.rememberKey', '記住金鑰（關掉的話，關閉分頁就忘記）')}
      <div class="lab" style="margin:14px 0 4px">其他功能用哪一組</div>
      ${ROLE_ROWS.map(roleRow).join('')}
      <div id="sm-test-result"></div>`);
  }

  // ===== Vertex：載入服務帳戶 JSON（只在你的瀏覽器讀檔，不會傳給任何人，只會拿去跟 Google 換權杖） =====
  function vertexRows(pr, key) {
    const info = SM.Vertex ? SM.Vertex.describe(key) : null;
    const bad = key && !info;
    return `<div class="row"><div class="lab">服務帳戶 JSON <span class="note">只存在你的瀏覽器，不會上傳到任何地方（只會拿去跟 Google 換一小時有效的權杖）</span></div>
        <div class="row-inline"><button class="btn btn-sm" type="button" id="sm-vx-pick">${key ? '換一個 JSON 檔' : '選擇 JSON 檔'}</button>${key ? '<button class="btn btn-sm" type="button" id="sm-vx-clear">清除</button>' : ''}<input type="file" id="sm-vx-file" accept=".json,application/json" hidden></div>
        ${info ? `<div class="ok-box" style="margin-top:6px">已載入：專案 ${esc(info.projectId)}<br>${esc(info.email)}</div>` : ''}
        ${bad ? '<div class="note" style="margin-top:6px;color:var(--bad,#c55)">目前存的內容不是有效的服務帳戶 JSON，請重新選檔。</div>' : ''}
        <details style="margin-top:6px"><summary class="note">沒辦法選檔？改成貼上 JSON 內容</summary><textarea class="text-in" id="sm-vx-paste" rows="4" spellcheck="false" autocomplete="off" placeholder='{"type": "service_account", ...}'></textarea><button class="btn btn-sm" type="button" id="sm-vx-paste-ok" style="margin-top:4px">套用</button></details>
      </div>
      <div class="row"><label for="sm-vx-loc">地區 <span class="note">不知道就填 global</span></label><input class="text-in" id="sm-vx-loc" value="${esc(pr.location || 'global')}" placeholder="global" spellcheck="false"></div>`;
  }
  function bindVertex(body, pid) {
    const pick = $('#sm-vx-pick', body);
    if (!pick) return;
    const file = $('#sm-vx-file', body);
    const useText = text => {
      const info = SM.Vertex.describe(text);
      if (!info) { toast('這不是有效的服務帳戶 JSON（要有 type、project_id、client_email、private_key）'); return; }
      S.setApiKey(JSON.stringify(JSON.parse(text)), pid);
      SM.Vertex.forget();
      apiStatus = null;
      S.updateProfile(pid, { connectedAt: '' });
      toast('已載入服務帳戶，按「連線」試試看');
    };
    pick.addEventListener('click', () => file.click());
    file.addEventListener('change', () => {
      const f = file.files && file.files[0];
      if (!f) return;
      if (f.size > 64 * 1024) { toast('檔案太大，不像服務帳戶 JSON'); return; }
      const r = new FileReader();
      r.onload = () => useText(String(r.result || ''));
      r.readAsText(f);
      file.value = '';
    });
    const clear = $('#sm-vx-clear', body);
    if (clear) clear.addEventListener('click', e => confirmBtn(e.target, '確定清除？', () => { SM.Vertex.forget(); S.setApiKey('', pid); apiStatus = null; S.updateProfile(pid, { connectedAt: '' }); }));
    const paste = $('#sm-vx-paste', body);
    $('#sm-vx-paste-ok', body).addEventListener('click', () => { const t = paste.value; paste.value = ''; useText(t); });
    const loc = $('#sm-vx-loc', body);
    loc.addEventListener('change', () => { const v = SM.Vertex.cleanLoc(loc.value); loc.value = v; S.updateProfile(pid, { location: v, connectedAt: '' }); });
  }

  // ===== 2. 故事怎麼寫（玩家開關，不是預設） =====
  function secStory() {
    return sec('story', '故事怎麼寫', '遊戲中修改，下一回合生效', `
      <div class="row"><div class="lab">藝人互動文風</div>${chipGroup('story.interactionStyle', ['沙雕輕鬆風', '溫馨治癒風'])}</div>
      <div class="row"><div class="lab">敘事模式</div>${chipGroup('story.mode', ['RP', '小說'])}</div>
      <div class="row"><div class="lab">推進速度</div>${chipGroup('story.speed', ['細膩', '標準', '快速'])}</div>
      <div class="row"><div class="lab">情感濃度 <span class="note">越高，越容易發生意料之外的戀愛關係</span></div>${chipGroup('story.emotion', ['低', '中', '高'], { 低: '低（都給我守豆德）', 中: '中（正常戀愛發展）', 高: '高（我嗑的cp是真的嗎）' })}</div>
      ${switchRow('story.romance', '旗下藝人攻略開關（情感濃度優先；關閉只禁止玩家攻略旗下藝人）')}
      ${switchRow('story.typing', '打字效果')}
      <div class="note">這些開關會連動「預設（進階）」裡對應的條目。</div>`);
  }

  // ===== 3. 預設（進階） =====
  const presetTarget = 'narrator'; // 這頁只列敘事 AI 的條目；判定 AI 的規則寫在程式裡
  let presetEditing = null;
  let presetPreview = false;
  let presetQ = '';        // 搜尋條目
  let presetOnlyOn = false; // 只看開著的
  function whenText(when) {
    if (!when || !Object.keys(when).length) return '永遠放';
    return Object.entries(when).map(([k, v]) => `${(SM.Preset.SWITCHES[k] || {}).label || k}＝${[].concat(v).map(x => (k === 'romance' ? (x ? '開' : '關') : x)).join('／')}`).join('、');
  }
  // 只有「要看故事設定才放」的條目才寫一行說明；永遠放的不寫
  function whyLine(e, cond) {
    if (!e.when || !Object.keys(e.when).length) return '';
    return `<div class="why">只在 ${esc(whenText(e.when))} 時放 · ${cond.ok ? (e.enabled ? '<span style="color:var(--good)">現在會放</span>' : '現在條件符合，但已關閉') : '現在不放'}</div>`;
  }
  function secPreset() {
    const story = { ...S.get('story'), market: ((window.SM_OPENING_DRAFT?.() || (SM.Game.has() ? SM.Game.get().setup : window.STAR_MAKER_SETUP)) || {}).market || '' };
    // 位置標記（目前狀態、歷史回合、本回合輸入、世界書、記憶、User 設定）照樣列出、可以調位置，但一定要放、不能關（🔒）
    const entries = SM.Preset.resolveEntries(SM.Preset.data(), S.get('preset.overrides')).filter(e => e.target === presetTarget || e.target === 'both');
    const q = presetQ.trim().toLowerCase();
    const itemHtml = (e, i) => {
      const cond = SM.Preset.checkWhen(e.when, story);
      const on = e.enabled && cond.ok;
      return `<div class="item ${on ? '' : 'off'}" data-entry="${esc(e.id)}">
        <div class="item-top">${e.locked ? '<span class="lock" title="一定要放，不能關（位置可以調）">🔒</span>' : `<input type="checkbox" data-entry-toggle ${e.enabled ? 'checked' : ''} aria-label="啟用 ${esc(e.name)}">`}
          <button type="button" class="name name-btn" data-edit title="點一下看內容、編輯">${esc(e.name)}${e.edited ? ' <span class="badge warn">已修改</span>' : ''}${e.marker ? ' <span class="badge">位置</span>' : ''}${!e.marker || e.role ? ` <span class="badge">${esc(e.role || 'system')}</span>` : ''}${e.content ? ` <span class="badge">約 ${Math.max(0, SM.Prompt.estimateTokens([{ content: e.content }]) - 4)} tokens</span>` : ''}</button>
          <button class="mini" type="button" data-move="-1" ${i === 0 ? 'disabled' : ''} aria-label="上移">↑</button><button class="mini" type="button" data-move="1" ${i === entries.length - 1 ? 'disabled' : ''} aria-label="下移">↓</button>
          </div>
      </div>`;
    };
    // 依分組收合（沒有分組的條目歸「STAR MAKER」）
    const groups = [];
    entries.forEach((e, i) => {
      if (q && !(`${e.name}\n${e.content || ''}`.toLowerCase().includes(q)) && presetEditing !== e.id) return;
      if (presetOnlyOn && !e.enabled && presetEditing !== e.id) return;
      const g = e.group || 'STAR MAKER';
      let G = groups.find(x => x.name === g);
      if (!G) { G = { name: g, list: [], on: 0 }; groups.push(G); }
      G.list.push(itemHtml(e, i)); if (e.enabled) G.on++;
    });
    const total = entries.length, onCount = entries.filter(e => e.enabled).length;
    const items = groups.length === 1 && groups[0].name === 'STAR MAKER' ? groups[0].list.join('') : groups.map(G => `<details class="sec pgroup" data-sec="pg-${esc(G.name)}"${q ? ' open' : ''}><summary>${esc(G.name)} <small>開 ${G.on}／${G.list.length}</small></summary><div class="sec-body list">${G.list.join('')}</div></details>`).join('');
    // 不用按預覽也看得到這次大約送多少 tokens 給 AI
    let sendTokens = 0, res;
    try { res = SM.Prompt.compose(presetTarget, '（玩家這回合的輸入）', '（本回合正文）', { preview: true }); sendTokens = res.tokens || SM.Prompt.estimateTokens(res.messages); } catch (err) { sendTokens = 0; }
    let preview = '';
    if (presetPreview && res) {
      preview = `<div class="note" style="margin-top:8px">這次大約 ${res.tokens || SM.Prompt.estimateTokens(res.messages)} tokens（輸入上限 ${S.get('api.contextTokens')}）</div><div class="prompt-view" style="margin-top:8px">${res.annotated.map(m => `<div class="msg"><span class="role">[${m.role}]</span> <span class="from">${esc(m.from)}</span>\n${esc(m.content)}</div>`).join('')}${res.warnings.length ? `<div class="err-box">${res.warnings.map(esc).join('<br>')}</div>` : ''}</div>`;
    }
    return sec('preset', '預設（進階）', SM.Preset.isCustom() ? '使用匯入的預設' : '使用 預設/starmaker-預設.js', `
      <div class="note">真正送給 AI、用來寫正文的 prompt 條目。「故事怎麼寫」的開關會決定哪些條目生效。</div>
      <h4 class="prep-h" style="margin:12px 0 4px">生成參數</h4><div class="preset-params">
        ${numRow('api.contextTokens', '輸入上限（上下文，tokens）', 4096, 1048576, 1024, '送給 AI 的提示詞超過這個量，就從最舊的歷史回合開始拿掉')}
        ${numRow('api.maxTokens', '輸出上限（回覆長度，tokens）', 200, 100000, 100, '所有 AI 角色與子任務共用此輸出上限；思考型模型的思考也算在裡面，超過模型本身的上限時服務會回錯誤')}
        ${switchRow('api.stream', '邊生成邊顯示（串流；服務不支援時自動改回一般）')}
        ${rangeRow('api.temperature', '溫度（越高越有創意）', 0, 2, 0.05)}
        ${rangeRow('api.timeoutSec', '其他 API 逾時秒數（填表、記憶、小手機；寫正文的主 API 固定等 15 分鐘）', 10, 300, 5, v => v + ' 秒')}
        ${rangeRow('api.retries', '其他 API 自動重試次數（主 API、HTTP 錯誤除外）', 0, 5, 1, v => v + ' 次')}
      </div>
      <div class="row-inline" style="margin:10px 0 8px;flex-wrap:wrap"><input class="text-in" data-preset-q placeholder="搜尋條目名稱或內容" value="${esc(presetQ)}" style="flex:1;min-width:10em"><label class="note" style="white-space:nowrap"><input type="checkbox" data-preset-onlyon ${presetOnlyOn ? 'checked' : ''}> 只看開著的</label><button class="btn btn-sm" type="button" data-preset-add>＋ 新增條目</button></div>
      <div class="note" style="margin-bottom:6px;display:flex;gap:8px;align-items:baseline"><span>共 ${total} 條，開著 ${onCount} 條。${SM.Preset.isCustom() ? '目前用的是你改過的預設（存在這台電腦的瀏覽器）。' : ''}</span>${sendTokens ? `<span style="margin-left:auto;white-space:nowrap" title="照現在的預設、世界書和歷史估算，每回合會變；實際以 AI 服務回報為準">送出約 ${sendTokens.toLocaleString()}／${(+S.get('api.contextTokens') || 0).toLocaleString()} tokens</span>` : ''}</div>
      <div class="list" data-preset-list>${items || `<div class="note">沒有符合的條目</div>`}</div>
      <div class="row-inline" style="margin-top:10px;flex-wrap:wrap">
        <button class="btn btn-sm" type="button" data-preset-preview>${presetPreview ? '收起預覽' : '預覽組好的 prompt'}</button>
        <button class="btn btn-sm" type="button" data-preset-export>匯出</button>
        <label class="btn btn-sm" style="text-align:center">匯入<input type="file" accept=".json,application/json" data-preset-import hidden></label>
        <button class="btn btn-sm btn-danger" type="button" data-preset-reset>恢復原始</button>
      </div>${preview}`);
  }

  // 預設條目：點名字在畫面中間跳出視窗看全文、編輯
  function openEntry(id, isNew) {
    const ov = () => S.get('preset.overrides') || {};
    const setOv = (patch) => { const o = ov(); o[id] = { ...(o[id] || {}), ...patch }; S.set('preset.overrides', o); };
    const e = SM.Preset.resolveEntries(SM.Preset.data(), ov()).find(x => x.id === id);
    if (!e) return;
    document.querySelector('.pe-modal')?.remove();
    presetEditing = id;
    const cond = SM.Preset.checkWhen(e.when, S.get('story'));
    const wrap = document.createElement('div');
    wrap.className = 'overlay pe-modal'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', '編輯預設條目');
    const canEdit = !(e.marker && !e.content);
    wrap.innerHTML = `<div class="pe-box">
      <div class="pe-head">${e.locked ? '<span class="pe-on" title="遊戲一定要用到，不能關">🔒 一定要放</span>' : `<label class="pe-on"><input type="checkbox" data-pe-on ${e.enabled ? 'checked' : ''}> 開著</label>`}
        <input class="text-in" data-pe-name value="${esc(e.name)}" maxlength="60" aria-label="條目名稱">
        <select class="select-in" data-pe-role aria-label="角色">${['system', 'user', 'assistant'].map(r => `<option value="${r}" ${(e.role || 'system') === r ? 'selected' : ''}>${r}</option>`).join('')}</select>
        <button class="mini" type="button" data-pe-close aria-label="關閉">✕</button></div>
      <div class="note">${esc(e.group || 'STAR MAKER')}${e.edited ? ' · <span class="badge warn">已修改</span>' : ''}</div>
      ${canEdit ? `<textarea class="text-in pe-area" data-pe-area spellcheck="false">${esc(e.content || '')}</textarea><div class="note" data-pe-count></div>` : '<div class="note">這條是位置標記（世界書、摘要、歷史放在這裡），沒有內容可以改。</div>'}
      <div class="row-inline pe-foot"><button class="btn btn-sm btn-primary" type="button" data-pe-save>儲存</button><button class="btn btn-sm" type="button" data-pe-cancel>取消</button><button class="btn btn-sm" type="button" data-pe-reset>恢復原文</button><button class="btn btn-sm" type="button" data-pe-add>在下面新增一條</button>${e.marker ? '' : '<button class="btn btn-sm btn-danger" type="button" data-pe-del>刪除這條</button>'}</div>
    </div>`;
    document.body.appendChild(wrap);
    const q = sel => wrap.querySelector(sel);
    const area = q('[data-pe-area]');
    const count = () => { if (area) q('[data-pe-count]').textContent = `${area.value.length} 字，大約 ${Math.max(0, SM.Prompt.estimateTokens([{ content: area.value }]) - 4)} tokens`; };
    count(); if (area) area.addEventListener('input', count);
    const dirty = () => (area && area.value !== (e.content || '')) || q('[data-pe-name]').value !== e.name;
    const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey, true); presetEditing = null; render(); };
    const tryClose = () => { if (!dirty()) return close(); confirmBtn(q('[data-pe-cancel]'), '還沒儲存，再按一次關掉', close); };
    const onKey = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); tryClose(); } };
    document.addEventListener('keydown', onKey, true);
    wrap.addEventListener('mousedown', ev => { if (ev.target === wrap) tryClose(); });
    q('[data-pe-close]').onclick = tryClose; q('[data-pe-cancel]').onclick = tryClose;
    if (q('[data-pe-on]')) q('[data-pe-on]').onchange = ev => setOv({ enabled: ev.target.checked });
    q('[data-pe-save]').onclick = () => {
      const patch = { name: q('[data-pe-name]').value.trim() || '未命名', role: q('[data-pe-role]').value };
      if (area) patch.content = area.value;
      setOv(patch); toast('已儲存'); close();
    };
    q('[data-pe-reset]').onclick = () => { const o = ov(); if (o[id]) { delete o[id].content; delete o[id].name; delete o[id].role; S.set('preset.overrides', o); } toast('已恢復原文'); close(); };
    q('[data-pe-add]').onclick = () => { const nid = SM.Preset.addEntry({ after: id, target: presetTarget }); close(); openEntry(nid, true); };
    const del = q('[data-pe-del]');
    if (del) del.onclick = ev => confirmBtn(ev.target, '確定刪除？', () => { SM.Preset.removeEntry(id); toast('已刪除（按「恢復原始」可以全部還原）'); close(); });
    if (isNew) toast('新增了一條，寫好內容按「儲存」');
    (area || q('[data-pe-name]')).focus();
  }

  // ===== 4. 記憶（只在這裡看得到；遊戲畫面不顯示，只在背後送給 AI） =====
  let memBusy = false;
  function secMemory() {
    const g = SM.Game.has() ? SM.Game.get() : null;
    const M = SM.Memory;
    const mem = g ? M.ensure(g) : null;
    const count = k => mem ? mem[k].length : 0;
    const box = k => `<details class="sec mem-box" data-sec="mem-${k}"><summary>${M.SECTIONS[k].title} <small>${k === 'plans' ? `${mem.plans.filter(p => !p.outcome).length} 條還沒了結` : count(k) + ' 條'}</small></summary><div class="sec-body">
        <div class="note">${M.SECTIONS[k].help}</div>
        <textarea class="text-in" rows="${Math.min(10, Math.max(3, count(k) + 1))}" data-mem-text="${k}" spellcheck="false">${esc(M.toText(g, k))}</textarea>
        <button class="btn btn-sm" type="button" data-mem-save="${k}" style="margin-top:6px">儲存</button></div></details>`;
    const pendingN = g ? g.turns.filter(t => t.status === 'done' && !mem.recordedIds.includes(t.id)).length : 0;
    return sec('memory', '記憶', '只在這裡看得到', `
      <div class="note" style="margin-bottom:8px">記憶只給 AI 看，遊戲畫面不會出現。每回合記一筆小摘要，月底整理成月份回顧，十二月底整理成年度回顧；另外記成員小檔案、約定與伏筆、成員知道你什麼。用的是「記憶 API」。</div>
      ${rangeRow('memory.recentTurns', '每次送給 AI 的最近回合數（原文）', 1, 30, 1, v => v + ' 回合')}
      ${rangeRow('memory.summaryEvery', '每幾回合記一次（0 = 不記）', 0, 10, 1, v => (+v ? v + ' 回合' : '不記'))}
      <div class="row"><label>摘要寫多細</label>${chipGroup('memory.detail', ['detailed', 'brief'], { detailed: '詳細（資訊多）', brief: '精簡（比較省）' })}</div>
      ${switchRow('memory.knows', '成員只知道記下來的事（防止成員什麼都知道）')}
      ${g ? `<div class="row-inline" style="margin:8px 0"><button class="btn btn-sm" type="button" id="sm-mem-run" ${memBusy ? 'disabled' : ''}>${memBusy ? '整理中…' : '現在整理一次'}</button><span class="note">還沒記的回合：${pendingN} 個</span></div>
        ${['leaves', 'months', 'years', 'people', 'plans', 'knows', 'calls'].map(box).join('')}
        ${g.summary ? `<div class="row"><label>舊版前情摘要 <span class="note">之前的版本留下的，還是會送給 AI；清空就不送</span></label><textarea class="text-in" id="sm-summary" rows="4">${esc(g.summary)}</textarea><button class="btn btn-sm" type="button" id="sm-summary-save" style="margin-top:6px">儲存</button></div>` : ''}
        <details class="sec mem-box" data-sec="mem-preview"><summary>這次會送給 AI 的記憶 <small>預覽</small></summary><div class="sec-body"><pre class="mem-pre">${esc(M.contextText(g) || '（還沒有記憶）')}</pre></div></details>`
      : '<div class="note">開始遊戲後才會有記憶。</div>'}`);
  }

  // ===== 5. 世界書（由 worldbook-ui 補上） =====
  function secWorldbook() {
    if (SM.WorldbookUI) return sec('worldbook', '世界書', SM.WorldbookUI.subtitle(), SM.WorldbookUI.html());
    return sec('worldbook', '世界書', '製作中', '<div class="note">世界書讀取機制最後做。</div>');
  }

  // ===== 6. 畫面 =====
  function secDisplay() {
    return sec('display', '畫面', '', `
      <div class="row"><div class="lab">樣式</div>${chipGroup('display.skin', ['a', 'b', 'c'], SKINS)}</div>
      <div class="row"><div class="lab">配色</div><div class="chips" data-chips="display.pal">${PALETTES[S.get('display.skin')] ? PALETTES[S.get('display.skin')].map(([n, c], i) => `<button type="button" class="chip" aria-pressed="${S.get('display.pal') === i + 1}" data-val="${i + 1}"><span class="sw">${c.map(x => `<i style="background:${x}"></i>`).join('')}</span> ${esc(n)}</button>`).join('') : ''}</div></div>
      ${rangeRow('display.fontSize', '文字大小', 13, 22, 1, v => v + 'px')}
      ${rangeRow('display.lineHeight', '行距', 1.4, 2.4, 0.1)}
      ${switchRow('display.reduceMotion', '減少動畫')}`);
  }

  // ===== 7. 存檔 =====
  function secSave() {
    const has = SM.Game.has();
    const slots = SM.Save.listSlots();
    return sec('save', '存檔', has ? '' : '開始遊戲後才能存', `
      <div class="row-inline"><button class="btn" type="button" id="sm-export" ${has ? '' : 'disabled'}>下載存檔</button>
        <label class="btn" style="text-align:center">讀取存檔檔案<input type="file" accept=".json,application/json" id="sm-import" hidden></label></div>
      ${switchRow('save.autosave', '自動存檔（存在這個瀏覽器）')}
      <div class="list">${slots.map(s => `<div class="item" data-slot="${s.slot}"><div class="item-top"><span class="name"><b>${esc(s.name)}</b> ${s.empty ? '<span class="note">空的</span>' : `${esc(SM.World.zhMonth(s.title))} · ${s.turns} 回合`}</span>
        ${s.slot === 'auto' ? '' : `<button class="btn btn-sm" type="button" data-slot-save ${has ? '' : 'disabled'}>存到這裡</button>`}
        <button class="btn btn-sm" type="button" data-slot-load ${s.empty ? 'disabled' : ''}>讀取</button>
        ${s.empty ? '' : `<button class="mini" type="button" data-slot-del aria-label="刪除">✕</button>`}</div>
        ${s.empty ? '' : `<div class="why">${esc(new Date(s.savedAt).toLocaleString())}</div>`}</div>`).join('')}</div>
      <div class="row"><button class="btn btn-sm btn-danger" type="button" id="sm-clear-all">清除這個網頁的所有資料</button><div class="note">包含設定、金鑰、存檔、錯誤紀錄。建議先下載存檔。</div></div>`);
  }

  // ===== 8. 連線紀錄 =====
  // 測試用：跳到月底、年底（錄 DEMO 用；按下去這一局的時間會直接往後跳）
  function secTest() {
    const has = !!(SM.Game.has && SM.Game.has());
    return sec('test', '測試用', has ? '跳到月底／年底' : '開始遊戲後才能用', `
      <div class="note">按下去這一局的時間會直接往後跳，不能回頭，建議先存檔。</div>
      <div class="row-inline" style="margin-top:8px;flex-wrap:wrap;gap:8px">
        <button class="btn btn-sm" type="button" data-test-jump="jumpend" ${has ? '' : 'disabled'}>直接跳到月底結算</button>
        <button class="btn btn-sm" type="button" data-test-jump="jumpyear" ${has ? '' : 'disabled'}>直接跳到年底頒獎</button>
      </div>`);
  }
  function secLog() {
    const list = SM.API.Log.list();
    const stats = SM.API.Log.stats();
    const fails = list.filter(e => e.ok === false).length;
    return sec('log', '連線紀錄', fails ? `${fails} 筆錯誤` : '', `
      <div class="note">每次連線、測試、AI 回覆都會記一筆（金鑰已遮蔽），可以複製給開發者改進網頁。</div>
      ${Object.keys(stats).length ? `<div class="chips" style="margin:8px 0">${Object.entries(stats).map(([c, n]) => `<span class="badge bad">${esc((SM.API.ERR[c] || {}).title || c)} × ${n}</span>`).join('')}</div>` : ''}
      <div class="prompt-view" style="padding:0;max-height:36vh">${list.slice(0, 40).map(e => `<div class="log-line"><span>${e.ok === false ? '✗' : '✓'}</span><span>${esc(e.action)} ${e.model ? '· ' + esc(e.model) : ''} ${e.ms != null ? '· ' + e.ms + 'ms' : ''}${e.ok === false ? ` · <b style="color:var(--bad)">${esc((SM.API.ERR[e.code] || {}).title || e.code)}</b>` : ''}<br><span class="t">${esc(new Date(e.time).toLocaleString())} ${esc(e.detail || '')}</span></span></div>`).join('') || '<div class="note" style="padding:10px">還沒有紀錄</div>'}</div>
      <div class="row-inline" style="margin-top:8px"><button class="btn btn-sm" type="button" id="sm-log-copy">複製紀錄</button><button class="btn btn-sm" type="button" id="sm-log-dl">下載紀錄</button><button class="btn btn-sm btn-danger" type="button" id="sm-log-clear">清除紀錄</button></div>`);
  }

  // ---------- 事件綁定 ----------
  function bindAll(body) {
    // 通用：選項按鈕、拉桿、開關
    $$('[data-chips]', body).forEach(g => g.addEventListener('click', e => {
      const b = e.target.closest('.chip'); if (!b) return;
      S.set(g.dataset.chips, JSON.parse(b.dataset.val));
      if (g.dataset.chips === 'display.skin') S.set('display.pal', 1); // 換樣式時配色回到第一套
    }));
    $$('[data-range]', body).forEach(r => {
      r.addEventListener('input', () => { r.nextElementSibling.textContent = r.value; });
      r.addEventListener('change', () => S.set(r.dataset.range, +r.value));
    });
    $$('[data-num-range]', body).forEach(r => {
      const box = r.parentElement.querySelector('[data-num-in]');
      r.addEventListener('input', () => { box.value = r.value; });
      r.addEventListener('change', () => S.set(r.dataset.numRange, +r.value));
      box.addEventListener('change', () => {
        const v = Math.round(Math.min(+box.max, Math.max(+box.min, +box.value || +box.min)));
        box.value = v; r.value = v; S.set(box.dataset.numIn, v);
      });
    });
    $$('[data-switch]', body).forEach(c => c.addEventListener('change', () => S.set(c.dataset.switch, c.checked)));

    // AI 連線（畫面上顯示的是主 API 那一組）
    const pid = S.get('api.main');
    $('#sm-main', body).addEventListener('change', e => { apiStatus = null; S.set('api.main', e.target.value); });
    $('#sm-prof-add', body).addEventListener('click', () => {
      const id = S.addProfile(); apiStatus = null;
      S.set('api.main', id);
      toast('新增了一組，已切成主 API。填好金鑰按「連線」；要用回原本那組，在上面切回去');
      setTimeout(() => { const k = $('#sm-key', drawer); if (k) k.focus(); }, 30);
    });
    const del = $('#sm-prof-del', body);
    if (del) del.addEventListener('click', e => confirmBtn(e.target, '確定刪除？', () => { apiStatus = null; S.removeProfile(pid); toast('已刪除這組和它的金鑰'); }));
    const nameIn = $('#sm-prof-name', body);
    nameIn.addEventListener('change', () => S.updateProfile(pid, { name: nameIn.value.trim() || '未命名' }));
    const prov = $('#sm-provider', body);
    prov.addEventListener('change', () => { apiStatus = null; S.updateProfile(pid, { provider: prov.value }); });
    const base = $('#sm-baseurl', body);
    if (base) base.addEventListener('change', () => { S.updateProfile(pid, { baseUrl: base.value.trim() }); });
    const keyIn = $('#sm-key', body);
    if (keyIn) {
      keyIn.addEventListener('change', () => S.setApiKey(keyIn.value, pid));
      $('#sm-key-eye', body).addEventListener('click', e => { keyIn.type = keyIn.type === 'password' ? 'text' : 'password'; e.target.textContent = keyIn.type === 'password' ? '顯示' : '隱藏'; });
    }
    bindVertex(body, pid);
    $('#sm-connect', body).addEventListener('click', async () => {
      if (apiBusy) return;
      apiBusy = true; apiStatus = null;
      if (keyIn) S.setApiKey(keyIn.value, pid);
      if (base) S.updateProfile(pid, { baseUrl: base.value.trim() });
      render();
      try {
        const r = await SM.API.listModels({ profileId: pid });
        S.updateProfile(pid, { models: r.models, connectedAt: new Date().toISOString() });
        if (S.get('api.main') === pid && !S.get('api.narratorModel') && r.models.length) S.set('api.narratorModel', r.models[0]);
        apiStatus = { ok: `連線成功，拉到 ${r.models.length} 個模型（${r.ms} 毫秒）。` };
      } catch (err) { apiStatus = { err }; S.updateProfile(pid, { connectedAt: '' }); }
      apiBusy = false;
      render();
    });
    $('[data-main-model]', body).addEventListener('change', e => S.set('api.narratorModel', e.target.value));
    $$('[data-role-profile]', body).forEach(sel => sel.addEventListener('change', () => {
      S.set(`api.roles.${sel.dataset.roleProfile}.profile`, sel.value);
    }));
    $$('[data-role-model]', body).forEach(sel => sel.addEventListener('change', () => S.set(`api.roles.${sel.dataset.roleModel}.model`, sel.value)));
    $('#sm-manual-apply', body).addEventListener('click', () => { const v = $('#sm-manual-model', body).value.trim(); if (v) { S.set('api.narratorModel', v); toast('已套用模型：' + v); } });
    $$('[data-test]', body).forEach(btn => btn.addEventListener('click', async () => {
      const out = $('#sm-test-result', body);
      const name = SM.API.ROLE_LABEL[btn.dataset.test];
      btn.disabled = true; const label = btn.textContent; btn.textContent = '測試中…';
      try {
        const r = await SM.API.test(btn.dataset.test);
        out.innerHTML = `<div class="ok-box">${esc(name)} 正常：${esc(r.model)}，${r.ms} 毫秒，回覆「${esc(r.reply)}」</div>`;
      } catch (err) { out.innerHTML = `<div class="note" style="margin-top:8px">${esc(name)}</div>` + errHtml(err); }
      btn.disabled = false; btn.textContent = label;
    }));

    // 預設（進階）
    const ov = () => S.get('preset.overrides') || {};
    const setOv = (id, patch) => { const o = ov(); o[id] = { ...(o[id] || {}), ...patch }; S.set('preset.overrides', o); };
    $$('[data-entry]', body).forEach(item => {
      const id = item.dataset.entry;
      $('[data-entry-toggle]', item)?.addEventListener('change', e => setOv(id, { enabled: e.target.checked }));
      $$('[data-move]', item).forEach(b => b.addEventListener('click', () => {
        // 和相鄰條目交換順序
        const list = SM.Preset.resolveEntries(SM.Preset.data(), ov()).filter(e => e.target === presetTarget || e.target === 'both');
        const i = list.findIndex(e => e.id === id), j = i + +b.dataset.move;
        if (j < 0 || j >= list.length) return;
        let a = list[i].order, c = list[j].order;
        if (a === c) c = a + (+b.dataset.move); // 同順序的條目也能分開
        setOv(list[i].id, { order: c }); setOv(list[j].id, { order: a });
      }));
      $('[data-edit]', item).addEventListener('click', () => openEntry(id));
    });
    $('[data-preset-preview]', body).addEventListener('click', () => { presetPreview = !presetPreview; render(); });
    const pq = $('[data-preset-q]', body);
    let pqTimer = 0;
    pq.addEventListener('input', () => { clearTimeout(pqTimer); pqTimer = setTimeout(() => { presetQ = pq.value; render(); const n = $('[data-preset-q]', drawer); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); });
    $('[data-preset-onlyon]', body).addEventListener('change', e => { presetOnlyOn = e.target.checked; render(); });
    $('[data-preset-add]', body).addEventListener('click', () => { const nid = SM.Preset.addEntry({ target: presetTarget }); presetQ = ''; render(); openEntry(nid, true); });
    $('[data-preset-export]', body).addEventListener('click', () => { U.download('STARMAKER_預設.json', JSON.stringify(SM.Preset.exportMerged(), null, 2)); });
    $('[data-preset-import]', body).addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      try { SM.Preset.setCustom(JSON.parse(await U.readFile(f))); S.set('preset.overrides', {}); toast('已匯入預設'); }
      catch (err) { toast('匯入失敗：' + err.message, true); }
    });
    $('[data-preset-reset]', body).addEventListener('click', e => confirmBtn(e.target, '再按一次：清除所有修改', () => { SM.Preset.clearCustom(); S.set('preset.overrides', {}); toast('已恢復原始預設'); }));

    // 記憶
    const sumSave = $('#sm-summary-save', body);
    if (sumSave) sumSave.addEventListener('click', () => { SM.Game.setSummary($('#sm-summary', body).value); toast('已儲存摘要'); });
    body.querySelectorAll('[data-mem-save]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.memSave; const bad = SM.Memory.save(k, body.querySelector(`[data-mem-text="${k}"]`).value);
      toast(bad.length ? `已儲存；有 ${bad.length} 行格式不對沒有存：${bad[0].slice(0, 30)}` : '已儲存', !!bad.length); render();
    }));
    const memRun = $('#sm-mem-run', body);
    if (memRun) memRun.addEventListener('click', async () => {
      memBusy = true; render();
      try { const r = await SM.Memory.runNow(); toast(r.batches ? `整理好了（${r.batches} 次）` : '沒有要整理的回合'); }
      catch (err) { toast('記憶整理失敗：' + (err.title || err.message), true); }
      finally { memBusy = false; render(); }
    });

    // 世界書
    if (SM.WorldbookUI) SM.WorldbookUI.bind(body, { render, toast, confirmBtn });

    // 存檔
    $('#sm-export', body).addEventListener('click', () => { try { toast('已下載：' + SM.Save.exportFile()); } catch (err) { toast(err.message, true); } });
    $('#sm-import', body).addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      try { await SM.Save.importFile(f); toast('已讀取存檔'); document.dispatchEvent(new CustomEvent('sm:gameloaded')); render(); }
      catch (err) { toast('讀取失敗：' + err.message, true); }
    });
    $$('[data-slot]', body).forEach(item => {
      const slot = item.dataset.slot;
      const sv = $('[data-slot-save]', item);
      if (sv) sv.addEventListener('click', () => SM.Save.saveSlot(slot).then(() => { toast('已存檔'); render(); }, err => toast(err.message, true)));
      $('[data-slot-load]', item).addEventListener('click', e => {
        const go = () => SM.Save.loadSlot(slot).then(() => { toast('已讀取'); document.dispatchEvent(new CustomEvent('sm:gameloaded')); render(); }, err => toast(err.message, true));
        if (SM.Game.has()) confirmBtn(e.target, '會蓋掉目前進度，再按一次', go); else go();
      });
      const del = $('[data-slot-del]', item);
      if (del) del.addEventListener('click', e => confirmBtn(e.target, '確定？', () => SM.Save.deleteSlot(slot).then(render)));
    });
    $('#sm-clear-all', body).addEventListener('click', e => confirmBtn(e.target, '再按一次：全部清除', () => { SM.Save.clearAll(); S.reset(); toast('已清除'); location.reload(); }));

    // 連線紀錄
    $('#sm-log-copy', body).addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(SM.API.Log.exportText()); toast('已複製'); }
      catch (err) { U.download('STARMAKER_連線紀錄.txt', SM.API.Log.exportText(), 'text/plain'); toast('無法複製，改成下載'); }
    });
    $('#sm-log-dl', body).addEventListener('click', () => U.download('STARMAKER_連線紀錄.txt', SM.API.Log.exportText(), 'text/plain'));
    $('#sm-log-clear', body).addEventListener('click', e => confirmBtn(e.target, '確定清除？', () => { SM.API.Log.clear(); render(); }));
  }

  // 設定改了就重畫（輸入框打字時不重畫，避免游標跳走）
  S.onChange(({ path }) => {
    if (path.startsWith('display') || path === '*') applyDisplay();
    if (!drawer) return;
    if (path === 'api.key') return;
    if (drawer.contains(document.activeElement) && document.activeElement.matches('input[type=text],input[type=password],textarea')) return;
    render();
  });

  SM.UI = { SKINS, PALETTES, errHtml, mountDrawer: mount, openDrawer: open, closeDrawer: close, toast, confirmBtn, applyDisplay, refreshDrawer: () => drawer && render() };
  applyDisplay();
})();
