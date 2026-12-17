/* 設定分頁的「世界書」區塊 */
(function () {
  'use strict';
  const SM = window.SM, U = SM.util, S = SM.Settings, esc = U.esc;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  let tryText = '';
  let editingKeys = null;
  let blueFirst = null; // 目前排在上面的藍燈。切換藍綠燈不會馬上換位置，按更新或重開設定才重排
  const POS = { before: '世界書（前）', after: '世界書（後）', depth: '插進歷史' };

  function entries() { return SM.Worldbook.resolveEntries(SM.Worldbook.data(), S.get('worldbook.overrides')).filter(e => e.hidden !== true); }
  const MIN = 200, MAX = 200000, ROUTE = { agency: '一般路線', bankrupt: '接手倒閉公司路線' };

  function portraitHtml(entry) {
    const assets = window.SM_IMAGES;
    if (!assets || !entry.portrait || ![assets.captain, assets.supervisor, ...assets.presetMale, ...Object.values(assets.lumiere)].includes(entry.portrait)) return '';
    return `<img class="wb-portrait" src="${esc(assets.url(entry.portrait))}" alt="${esc(entry.name)}肖像" width="56" height="56" loading="lazy">`;
  }

  // 估算 tokens（跟預設、預覽同一套算法）
  const tok = text => Math.max(0, SM.Prompt.estimateTokens([{ content: text || '' }]) - 4);
  SM.WorldbookUI = {
    resort() { blueFirst = null; },
    subtitle() {
      const es = entries().filter(e => e.enabled);
      return `${es.length} 條啟用（藍燈 ${es.filter(e => e.constant).length}／綠燈 ${es.filter(e => !e.constant).length}；藍燈每回合約 ${es.filter(e => e.constant).reduce((n, e) => n + tok(e.content), 0)} tokens）`;
    },
    html() {
      const cfg = S.get('worldbook');
      // 畫面上藍燈列在最上面；送給 AI 的先後仍照「順序」數字
      const all = entries();
      blueFirst ||= new Set(all.filter(e => e.constant).map(e => e.id));
      const list = all.sort((a, b) => (blueFirst.has(b.id) - blueFirst.has(a.id)) || (a.order - b.order)).map(e => `<div class="item ${e.enabled ? '' : 'off'}" data-wb="${esc(e.id)}">
        <div class="item-top"><input type="checkbox" data-wb-toggle ${e.enabled ? 'checked' : ''} aria-label="啟用 ${esc(e.name)}">
          <button class="mini" type="button" data-wb-light ${e.teamScope ? 'disabled title="預設團條目只使用綠燈"' : 'title="切換藍燈／綠燈"'}>${e.constant ? '🔵' : '🟢'}</button>
          ${portraitHtml(e)}
          <span class="name" title="${esc(e.name)}">${esc(e.name)}${e.edited ? ' <span class="badge warn">已修改</span>' : ''} <span class="badge">約 ${tok(e.content)} tokens</span></span>
          ${e.constant ? '' : '<button class="mini" type="button" data-wb-keys>關鍵字</button>'}</div>
        <div class="why">${e.market ? `只在${esc(SM.Preset.SWITCHES.market.fmt(e.market))}載入 · ` : ''}${e.constant ? '藍燈：每回合都放' : `綠燈：${e.keys.length ? esc(e.keys.join('、')) : '（沒有關鍵字）'}`} · ${POS[e.position]}${e.position === 'depth' ? ` ${e.depth}` : ''}${e.route ? ` · 只在${[].concat(e.route).map(r => ROUTE[r] || esc(r)).join('、')}` : ''} · 順序 ${e.order} · ${String(e.content).length} 字</div>
        ${editingKeys === e.id ? `<div class="row-inline" style="margin-top:6px"><input class="text-in" data-wb-keys-in value="${esc(e.keys.join('、'))}" placeholder="用頓號或逗號分隔"><button class="btn btn-sm btn-primary" type="button" data-wb-keys-save>儲存</button></div>` : ''}
      </div>`).join('');
      let trial = '';
      if (tryText) {
        const r = SM.Worldbook.scanForPreview(tryText);
        trial = `<div class="prompt-view" style="margin-top:8px">會放 ${r.activated.length} 條（${r.usedChars}／${r.budget} 字，約 ${r.activated.reduce((n, a) => n + tok(a.content || (entries().find(e => e.id === a.id) || {}).content), 0)} tokens）：\n${r.activated.map(a => `✓ ${esc(a.name)}：${esc(a.why)}`).join('\n') || '（沒有）'}\n\n不放：\n${r.skipped.map(s => `· ${esc(s.name)}：${esc(s.why)}`).join('\n') || '（沒有）'}</div>`;
      }
      return `<div class="note">世界觀與角色資料。藍燈每回合都放；綠燈要在最近幾則訊息裡出現關鍵字才放。內容請改 世界書/starmaker-世界書.js。</div>
        <div class="row"><label>掃描深度（看最近幾則訊息，含這回合的輸入）</label><div class="range"><input type="range" min="1" max="20" step="1" value="${cfg.scanDepth}" data-range="worldbook.scanDepth"><output>${cfg.scanDepth}</output></div></div>
        <div class="row"><label>字數上限（超過時藍燈優先、再依順序保留）</label><div class="range"><input type="range" min="${MIN}" max="${MAX}" step="100" value="${cfg.budgetChars}" data-wb-budget aria-label="字數上限"><input type="number" class="text-in num-in" min="${MIN}" max="${MAX}" step="100" inputmode="numeric" value="${cfg.budgetChars}" data-wb-budget aria-label="字數上限（直接輸入）" style="width:7.5em;flex:none"></div></div>
        <div style="display:flex;justify-content:flex-end"><button class="mini" type="button" data-wb-resort title="重新排列：藍燈排到最上面" aria-label="重新排列：藍燈排到最上面" style="display:grid;place-items:center;width:36px;height:36px"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/></svg></button></div>
        <div class="list">${list || '<div class="note">沒有條目</div>'}</div>
        <div class="row"><label for="sm-wb-try">試試看：輸入一段話，看哪些條目會被觸發</label><div class="row-inline"><input class="text-in" id="sm-wb-try" value="${esc(tryText)}" placeholder="例如：帶大家去練習室"><button class="btn btn-sm" type="button" id="sm-wb-try-go">檢查</button></div>${trial}</div>
        <div class="row-inline" style="flex-wrap:wrap"><button class="btn btn-sm" type="button" id="sm-wb-export">匯出</button>
          <label class="btn btn-sm" style="text-align:center">匯入<input type="file" accept=".json,application/json" id="sm-wb-import" hidden></label>
          <button class="btn btn-sm btn-danger" type="button" id="sm-wb-reset">恢復原始</button></div>
        <div class="note">${SM.Worldbook.isCustom() ? '目前使用匯入的世界書。' : '目前使用 世界書/starmaker-世界書.js。'}</div>`;
    },
    bind(body, { render, toast, confirmBtn }) {
      const ov = () => S.get('worldbook.overrides') || {};
      const setOv = (id, patch) => { const o = ov(); o[id] = { ...(o[id] || {}), ...patch }; S.set('worldbook.overrides', o); };
      $('[data-wb-resort]', body).addEventListener('click', () => { blueFirst = null; render(); $('[data-wb-resort]', body)?.focus({ preventScroll: true }); });
      const budget = $$('[data-wb-budget]', body);
      budget.forEach(input => {
        input.addEventListener('input', () => { if (input.type === 'range') budget[1].value = input.value; });
        input.addEventListener('change', () => {
          const value = U.clamp(Math.round(+input.value) || S.get('worldbook.budgetChars'), MIN, MAX);
          budget.forEach(other => { other.value = value; });
          S.set('worldbook.budgetChars', value);
        });
      });
      $$('[data-wb]', body).forEach(item => {
        const id = item.dataset.wb;
        const e = entries().find(x => x.id === id);
        $('[data-wb-toggle]', item).addEventListener('change', ev => setOv(id, { enabled: ev.target.checked }));
        if (!e.teamScope) $('[data-wb-light]', item).addEventListener('click', () => setOv(id, { constant: !e.constant }));
        const k = $('[data-wb-keys]', item);
        if (k) k.addEventListener('click', () => { editingKeys = editingKeys === id ? null : id; render(); });
        const ks = $('[data-wb-keys-save]', item);
        if (ks) ks.addEventListener('click', () => { const keys = $('[data-wb-keys-in]', item).value.split(/[、,，]/).map(s => s.trim()).filter(Boolean); editingKeys = null; setOv(id, { keys }); toast('已儲存關鍵字'); });
      });
      $('#sm-wb-try-go', body).addEventListener('click', () => { tryText = $('#sm-wb-try', body).value; render(); });
      $('#sm-wb-try', body).addEventListener('keydown', ev => { if (ev.key === 'Enter' && !ev.isComposing) { tryText = ev.target.value; render(); } });
      $('#sm-wb-export', body).addEventListener('click', () => {
        const d = U.clone(SM.Worldbook.data());
        d.entries = entries().map(({ edited, teamScope, ...rest }) => rest);
        U.download('STARMAKER_世界書.json', JSON.stringify(d, null, 2));
      });
      $('#sm-wb-import', body).addEventListener('change', async ev => {
        const f = ev.target.files[0]; if (!f) return;
        try { blueFirst = null; SM.Worldbook.setCustom(JSON.parse(await U.readFile(f))); S.set('worldbook.overrides', {}); toast('已匯入世界書'); }
        catch (err) { toast('匯入失敗：' + err.message, true); }
      });
      $('#sm-wb-reset', body).addEventListener('click', ev => confirmBtn(ev.target, '再按一次：清除所有修改', () => { blueFirst = null; SM.Worldbook.clearCustom(); S.set('worldbook.overrides', {}); toast('已恢復原始世界書'); }));
    }
  };
})();
