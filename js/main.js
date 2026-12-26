/* 主畫面：照 star-maker-demo.html 搬過來，改成讀真正的遊戲數值、真的呼叫 AI。
   每回合：玩家行動 → 敘事 AI（正文＋選項）→ 判定 AI（數值變化 JSON）→ 程式檢查、夾範圍 → 推進時間 → 更新畫面 → 自動存檔。 */
(async function () {
  'use strict';
  const SM = window.SM, U = SM.util, S = SM.Settings, W = SM.World, G = SM.Game;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = U.esc;
  const fmt = n => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 4 });
  // 存檔可能是別人給的：會畫進畫面的顏色和數字，先確認格式再用
  const col = c => (typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c) ? c : '#8fd3ff');
  const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const POS = ['隊長', '主唱', '副唱', '門面', '舞擔', 'Rapper', '忙內', '綜藝', '創作', '演員']; // 開場的定位＋demo 的定位（哪個為準待你決定）

  // ---------- 讀遊戲 ----------
  if (!G.has()) { try { await SM.Save.loadSlot('auto'); } catch (e) { /* 沒有存檔 */ } }
  if (!G.has()) { $('#no-game').hidden = false; return; }
  // 通告有固定日期時段：新開的遊戲或舊存檔還沒排日期的，先排好
  if ((G.view().world.通告 || []).some(x => !x.done && !Number.isInteger(x.day))) G.mutate((s, w) => W.fixGigDates(s, w));
  $('#app').hidden = false;
  SM.UI.mountDrawer();
  SM.PhoneUI.mount($('#phone-open'));

  // 只在同步渲染期間共用快照；任何寫入、非同步事件仍走原本隔離的 Game API。
  let renderSnapshot=null;
  const st = () => renderSnapshot ? renderSnapshot.state : G.state();
  const game = () => renderSnapshot || G.view();
  let busy = false;
  let monthStage = null, monthRunning = false;
  const monthLabels={advice:'經營建議',rivals:'對手團數據更新',gigs:'新月份通告生成',memory:'劇情記憶整理'};
  // 報告與續跑仍取得完整月報；只有開關判斷使用布林值。
  const pendingReport = () => W.pendingMonth(game().world);
  const pendingMonth = () => renderSnapshot ? !!W.pendingMonth(renderSnapshot.world) : G.hasPendingMonth();
  const monthPaused = () => !monthRunning && pendingMonth();
  let turnCtrl = null; // 同一前景操作共用取消訊號
  let lastError = null;   // { err, retry }
  let typingTurn = null;  // 正在打字效果的回合 id


  // Part D: only the UI owns requests; A/B own eligibility, identity and settlement.
  const endedGame = () => renderSnapshot ? renderSnapshot.state.世界.已結束 === true : G.hasEnded();
  const activityReady = () => ['checkActivity','beginActivity','settleActivity'].every(k => typeof W[k] === 'function') && typeof SM.State.checkWork === 'function' && typeof SM.State.calculateActivity === 'function';
  const resultOK = r => !!r && r.ok === true && r.status === 'ok';
  // 給玩家看的訊息：不顯示 pending／invalid 這類內部狀態碼，重複的句子只留一次
  const STATUS_TEXT = { pending: '待確認', invalid: '無法執行', duplicate: '已經處理過了', ended: '遊戲已結束' };
  const resultMessage = r => [...new Set([r && (r.reason || r.error) || (r && STATUS_TEXT[r.status]), ...((r && Array.isArray(r.warnings)) ? r.warnings : [])].filter(Boolean))].join('：') || '核心未回傳有效結果';
  const errorText = e => String(e && (e.title || e.message) || e || '未知錯誤');
  const rejectEnded = () => { if(monthPaused()){toast('請先重新生成月報');return true;} if (!endedGame()) return false; toast('本年度已結束，可查閱報告或存讀檔。'); return true; };
  function activityFailure(message, retry) {
    lastError = { err: { code: 'ACTIVITY', title: '活動未完成', message }, retry };
    const box = $('#turn-error');
    box.innerHTML = '<div class="err-box"><b>活動未完成</b><div>' + esc(message) + '</div></div>' + (retry ? '<div class="turn-tools"><button class="mbtn" type="button" id="activity-retry">重新確認並再試一次</button></div>' : '');
    const b = $('#activity-retry'); if (b) b.onclick = () => { if (!busy && !rejectEnded()) retry(); };
    syncConflictControls();
  }
  function requestIssue(request) {
    if (!request || !Array.isArray(request.members) || !request.members.length || new Set(request.members).size !== request.members.length || request.members.some(n => !Object.prototype.hasOwnProperty.call(st().成員, n))) return '請選擇有效成員。';
    if (!Number.isFinite(request.hours) || request.hours <= 0) return '請填入正數的實際活動時長。';
    if (!Number.isInteger(request.hours * 2)) return '時間最小單位是半小時。';
    if (!activityReady()) return '活動功能沒有載入完整，現在不能執行或結算。';
    return '';
  }
  function inspectActivity(request) {
    const issue = requestIssue(request);
    if (issue) return { ok:false, status:'pending', reason:issue, members:[] };
    const g = game(), per = [];
    try {
      request.members.forEach(member => {
        const r = W.checkActivity(U.clone(g.state), U.clone(g.world), { ...request, members:[member] });
        per.push({member, result:r});
      });
      if (per.some(p => !resultOK(p.result))) return {ok:false,status:'pending',reason:per.map(p => p.member + '：' + (resultOK(p.result) ? '可進入判定' : resultMessage(p.result))).join('；') + '。請重新選擇成員，不會自動取消或排除其他人。',members:per};
      const r = W.checkActivity(U.clone(g.state), U.clone(g.world), U.clone(request));
      return {...r,members:per};
    } catch(e) { return {ok:false,status:'invalid',reason:errorText(e),members:per}; }
  }
  function activityInput(r) {
    const gig=game().world.通告紀錄?.[r.gigId];
    return r.members.join('、') + (gig ? '去跑通告「' + gig.n + '」。' + (gig.task ? '本集任務：' + gig.task + '。' : '') : '去做' + r.type + '。');
  }
  function startActivity(request, opts = {}) {
    if (busy || rejectEnded()) return;
    const r = inspectActivity(request);
    if (!resultOK(r)) { toast(resultMessage(r)); return; }
    const exhausted = r.eligibility.filter(member => member.status === 'stage-collapse');
    if (exhausted.length && !window.confirm(exhausted.length === 1
      ? '該成員體力為 0，確定要開始活動嗎？'
      : `${exhausted.map(({ member }) => member).join('、')}的體力為 0，確定要開始活動嗎？`)) return;
    closeSheet();
    return runTurn(opts.input || activityInput(request), {...opts.turn, activityRequest: U.clone(request)});
  }
  // For UI-only requests, copying core results back via Game.mutate preserves autosave.
  // Never copy a failed or incomplete result into live state.
  function installResult(s,w,r) {
    if (!resultOK(r) || !U.isObj(r.state) || !U.isObj(r.world)) throw new Error(resultMessage(r));
    Object.keys(s).forEach(k => { if (!Object.prototype.hasOwnProperty.call(r.state,k)) delete s[k]; });
    Object.keys(w).forEach(k => { if (!Object.prototype.hasOwnProperty.call(r.world,k)) delete w[k]; });
    Object.assign(s,U.clone(r.state)); Object.assign(w,U.clone(r.world));
  }

  // ---------- 樣式與配色（跟設定同步） ----------
  function applySkin() {
    const d = S.get('display');
    $('#app').dataset.skin = document.documentElement.dataset.skin || 'a';
    $('#app').dataset.pal = document.documentElement.dataset.pal || '1';
    $('#app').classList.toggle('reduce-motion', !!d.reduceMotion);
  }
  document.addEventListener('sm:display', applySkin);

  let toastT;
  function toast(t) { const e = $('#mtoast'); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, 2200); }

  // ---------- 頂部、左欄、右欄 ----------
  function renderTop() {
    const s = st();
    $('#date').textContent = W.timeText(s);
    $('#cash').textContent = (s.公司.資金 < 0 ? '-$' : '$') + fmt(Math.abs(s.公司.資金));
    const debt = SM.Bank.company(game().world, s);
    $('#debt-chip').hidden = !debt;
    $('#debt').textContent = debt ? '$' + fmt(debt.負債) : '';
    $('#debt-next').textContent = !debt || s.世界.已結束 ? '' : debt.負債 ? debt.下次還款 ? '月底還 $' + fmt(debt.下次還款) : '下個月底開始還' : '已還清';
    $('#personal-cash').textContent = '$' + fmt(SM.Phone.walletBalance(game().world));
    $('#speed').value = S.get('story.speed');
    $('#mode-custom').hidden = !S.modeAdjusted(); $('#mode').value = S.modeAdjusted() ? '自訂' : S.get('story.mode'); // 調過細項就顯示「自訂」
  }
  function renderSide() {
    const g = game(), s = g.state, mgr = (g.setup || {}).manager || {};
    $('#mgr-name').textContent = s.經紀人.姓名;
    $('#mgr-sub').textContent = `${s.團體.團名} 負責人`;
    const av = $('#mgr-avatar');
    av.innerHTML = mgr.avatar ? `<img src="${esc(mgr.avatar)}" alt="">` : esc(s.經紀人.姓名[0] || '經');
    const img = av.querySelector('img'); if (img) img.onerror = () => { av.textContent = s.經紀人.姓名[0] || '經'; };
    $('#artcount').textContent = Object.keys(s.成員).length;
    $('#gigcount').textContent = game().world.通告.filter(x => !x.done).length;
  }
  document.addEventListener('error', e => {
    const img = e.target;
    if (!img.matches?.('.face img,.card .avatar img,.portrait img,.phone-avatar img') || !/^https:|^data:image/i.test(img.src)) return;
    const parent = img.parentElement;
    if (!parent) return;
    img.remove();
    parent.classList.remove('has-img');
    if (!parent.textContent.trim()) parent.textContent = parent.title?.[0] || '？';
  }, true);
  const face = (n, m, size, tag = 'span') => `<${tag} class="face" style="background:${col(m.顏色)}${size ? `;width:${size}px;height:${size}px` : ''}" title="${esc(n)}">${m.頭像 ? `<img referrerpolicy="no-referrer" src="${esc(G.memberPhoto(m.頭像))}" alt="">` : esc(n.slice(-2, -1) || n[0])}</${tag}>`;
  function renderStatus() {
    const s = st();
    $('#status-title').textContent = `${s.團體.團名} 狀態`;
    $('#k-fans').textContent = fmt(s.團體.粉絲); $('#k-pop').textContent = s.團體.人氣; $('#k-rep').textContent = s.團體.口碑;
    $('#grouppos').textContent = s.團體.定位 || '未定';
    $('#memlist').innerHTML = Object.entries(s.成員).map(([n, m]) => `<div class="mem member-pick" data-focus="${esc(n)}">${face(n, m, 0, 'div')}
      <div class="nm"><b>${esc(n)}</b><span class="legend">${esc(W.locOf(s, n))}・${esc(W.actOf(s, n))}</span></div>
      <div class="mbar"><span>體力</span><div class="bar"><i style="width:${num(m.體力)}%"></i></div></div>
      <div class="mbar"><span>壓力</span><div class="bar st"><i style="width:${Math.min(100, num(m.壓力))}%"></i></div></div></div>`).join('');
  }
  // 上一次判定：每條變化＋原因、心聲、經過的時間
  function renderJudge() {
    const done = game().turns.filter(t => t.status === 'done');
    const t = done[done.length - 1];
    if (!t || !t.judge) { $('#judge').innerHTML = '<b>上一次判定</b><div class="legend">做出選擇後，判定 AI 會在這裡列出心聲與數值變化。</div>'; return; }
    const j = t.judge, items = [];
    (j.applied || []).forEach(a => {
      const name = a.path.replace(/^(?:成員|角色)\./, '').replace(/\.好感度$/, ' 好感').replace(/\./g, ' ');
      if (a.path.endsWith('.心聲')) { items.push(`<li>${esc(a.path.split('.')[1])} 心聲更新：「${esc(a.after)}」</li>`); return; }
      const d = a.delta;
      items.push(`<li>${esc(name)} <b class="${d >= 0 ? 'up' : 'down'}">${d > 0 ? '+' : ''}${fmt(d)}</b>${a.reason ? `<div class="why">${esc(a.reason)}</div>` : ''}${a.note ? `<div class="why">（${esc(a.note)}）</div>` : ''}</li>`);
    });
    const rej = j.rejected || [], SHOW = 4;
    (j.warnings || []).forEach(w => items.push(`<li class="rej">${esc(w)}</li>`));
    rej.slice(0, SHOW).forEach(r => items.push(`<li class="rej">擋下：${esc((r.change || {}).path || '?')}（${esc(r.why)}）</li>`));
    if (rej.length > SHOW) items.push(`<li class="rej">另外還擋下 ${rej.length - SHOW} 條（同一欄位合計超過上限、或不能改的欄位）</li>`);
    if (t.timeLabel) items.push(`<li>時間 ${esc(t.timeLabel)}</li>`);
    const err = j.ok ? '' : `<div class="legend rej">判定沒有成功：${esc(j.error || '')}，這回合數值不變。</div>`;
    const src = t.hideInput ? (/開場/.test(t.input) ? '開場第一幕' : '新的一天') : `你決定：${String(t.input || '').slice(0, 40)}${String(t.input || '').length > 40 ? '…' : ''}`;
    $('#judge').innerHTML = `<b>上一次判定</b><div class="why-src">因為${esc(src)}</div>${settlementHTML(j)}${items.length ? `<ul>${items.join('')}</ul>` : '<div class="legend">這回合沒有數值變化。</div>'}${err}<div class="legend" style="margin-top:6px">程式已檢查數值範圍後才寫入</div>`;
  }

  // ---------- 目前角色、地圖 ----------
  // 團員和其他角色用同一份在場名單。你手動點的人留到下一回合寫完；之後照判定回報的互動對象。
  const doneCount = g => g.turns.filter(t => t.status === 'done').length;
  const roleOf = (s, n) => typeof n !== 'string' || !n ? null : Object.hasOwn(s.成員 || {}, n) ? { member: true, data: s.成員[n] } : Object.hasOwn(s.角色 || {}, n) ? { member: false, data: s.角色[n] } : null;
  // NPC 名單裡的角色用專屬圖，其他角色用備用圖
  const roleImage = n => { const img = window.SM_IMAGES; return img?.url ? img.url(SM.State.npcOf?.(n)?.avatar || 'NPC/NPC-備用-1.png') : ''; };
  // 身分：角色檔 → 記憶的人物小檔案（身分）
  const roleLabel = (g, n, r) => r.身分 || (g.memory?.people || []).filter(x => x.who === n && x.kind === '身分').at(-1)?.text || '';
  function setAffinity(el, v) { const n = num(v); el.style.width = Math.min(100, Math.abs(n)) + '%'; el.classList.toggle('neg', n < 0); }
  function focusName() {
    const g = game(), s = g.state, w = g.world;
    if (w.焦點 && w.焦點回合 === doneCount(g) && roleOf(s, w.焦點)) return w.焦點;
    return W.presentNow(g).focus || null;
  }
  function pickFocus(name) {
    G.mutate((s, w, g) => { w.焦點 = name; w.焦點回合 = g.turns.filter(t => t.status === 'done').length; });
    renderWho();
    const g = game();
    if (!W.presentNow(g).who.includes(name)) toast(Object.hasOwn(g.state.成員, name) ? `${name} 目前不在這裡（在${W.locOf(g.state, name)}）` : `${name} 目前不在這裡`);
  }
  function renderWho() {
    const g = game(), s = g.state, w = g.world, here = W.presentNow(g).who, p = $('#portrait');
    const n = focusName() || (roleOf(s, w.焦點) ? w.焦點 : Object.keys(s.成員)[0]);
    const info = roleOf(s, n);
    { const old = p.querySelector('img'); if (old) old.remove(); }
    if (!info) { p.classList.remove('has-img'); p.style.background = 'var(--surface-2)'; $('#pname').textContent = '—'; $('#prole').textContent = ''; $('#paff').textContent = '—'; $('#paff').classList.remove('neg'); setAffinity($('#paffbar'), 0); $('#pthought').hidden = false; $('#pthought').textContent = '這裡沒有其他角色。'; $('#alsohere').textContent = ''; return; }
    const m = info.data, photo = info.member ? (m.頭像 ? G.memberPhoto(m.頭像) : '') : roleImage(n);
    p.style.background = `linear-gradient(160deg,${info.member ? col(m.顏色) : '#6b6f8a'},#1b1838)`; $('#pname').textContent = n;
    p.classList.toggle('has-img', !!photo);
    if (photo) { const im = document.createElement('img'); im.referrerPolicy = 'no-referrer'; im.src = photo; im.alt = ''; im.onload = () => { p.style.aspectRatio = String(Math.min(1, im.naturalWidth / im.naturalHeight)); }; p.prepend(im); }
    // 團員以外的角色：名字下面是身分；每個角色都顯示心聲
    $('#prole').textContent = info.member ? '' : roleLabel(g, n, m);
    $('#paff').textContent = Math.round(num(m.好感度)); $('#paff').classList.toggle('neg', num(m.好感度) < 0); setAffinity($('#paffbar'), m.好感度);
    $('#pthought').hidden = false;
    $('#pthought').textContent = m.心聲 || '（還沒有心聲）';
    const others = here.filter(x => x !== n);
    const away = here.includes(n) ? '' : `${here.length ? '' : '目前這裡沒有其他角色；'}${esc(n)} 目前不在這裡${info.member ? `（在${esc(W.locOf(s, n))}）` : ''}`;
    const chips = others.length ? '同在場：' + others.map(x => `<button type="button" class="who-pick" data-focus="${esc(x)}">${esc(x)}</button>`).join('、') : '';
    $('#alsohere').innerHTML = [away, chips].filter(Boolean).join('<br>');
  }
  function renderMap() {
    const s = st(), box = $('#map');
    const period = s.世界.已結束 ? '深夜' : s.世界.時段 === '晚上' ? '傍晚' : s.世界.時段;
    const images = window.SM_IMAGES;
    const backdrop = images?.url(images.map?.[period]);
    const photo = $('#map-photo');
    if (backdrop) {
      if (photo.getAttribute('src') !== backdrop) photo.src = backdrop;
      photo.hidden = false;
    } else {
      photo.hidden = true;
      photo.removeAttribute('src');
    }
    const here = s.世界.目前地點, zones = W.mapFor(game().setup);
    const spots = place => place.rooms || [place];
    const at = places => places.flatMap(place => W.membersAt(s, place.name));
    const faces = names => `<span class="faces">${names.map(n => face(n, s.成員[n])).join('')}</span>`;
    const isHere = places => places.some(place => place.name === here);
    let html = zones.map(zone => {
      const places = zone.places.flatMap(spots);
      return `<div class="pin${isHere(places) ? ' here' : ''}" style="left:${zone.x}%;top:${zone.y}%"><button type="button" data-zone="${esc(zone.name)}" aria-label="打開${esc(zone.name)}">${isHere(places) ? '📍 ' : ''}${esc(zone.name)}</button>${faces(at(places))}</div>`;
    }).join('');
    const zone = zones.find(item => item.name === mapView.zone);
    const inside = zone?.places.find(place => place.name === mapView.place);
    if (zone) {
      const picked = name => pendingMove?.name === name;
      const row = place => {
        const places = spots(place), here = isHere(places), tag = here ? '📍 ' : '';
        const title = place.rooms
          ? `<button type="button" class="map-place" data-map-open="${esc(place.name)}">${tag}${esc(place.name)} ›</button>`
          : `<button type="button" class="map-place${picked(place.name) ? ' picked' : ''}" data-loc="${esc(place.name)}" aria-label="前往${esc(place.label)}">${tag}${esc(place.label)}</button>`;
        const acts = (place.shop || place.bank ? [`<button type="button" data-map-open="${esc(place.name)}">${place.bank ? '借款／還款' : '買禮物'}</button>`] : [])
          .concat((place.actions || []).map(act => `<button type="button" data-loc-act="${esc(place.name)}" data-act-name="${esc(act)}" aria-pressed="${picked(place.name) && pendingMove.act === act}">${esc(act)}</button>`));
        return `<div class="map-row${here ? ' here' : ''}"><div class="map-row-top">${title}${faces(at(places))}</div>${acts.length ? `<div class="map-acts">${acts.join('')}</div>` : ''}</div>`;
      };
      const gifts = () => {
        const owned = SM.Phone.read(game().world).purchases || [];
        return `<p class="map-funds">公司資金 $${fmt(s.公司.資金)}</p>` + SM.Phone.gifts.map(gift => `<div class="map-row"><div class="map-row-top"><b>${esc(gift.name)}</b><button type="button" class="map-buy" data-map-buy="${esc(gift.id)}" aria-label="購買${esc(gift.name)}" ${s.世界.已結束 || s.公司.資金 < gift.price ? 'disabled' : ''}>$${fmt(gift.price)} 購買</button></div><small>持有 ${owned.filter(item => item.gift === gift.id && !item.delivery).length} 件，可從小手機送給團員</small></div>`).join('');
      };
      html += `<div class="map-panel"><div class="map-head"><button type="button" data-map-back aria-label="返回${esc(inside ? zone.name : '城市地圖')}">‹ 返回</button><b>${esc(inside?.shop ? '買禮物' : inside ? inside.name : zone.name)}</b></div><div class="map-list">${inside?.shop ? gifts() : inside?.bank ? SM.BankUI.html(game()) : (inside ? inside.rooms : zone.places).map(row).join('')}</div></div>`;
    }
    if (html === mapHtml) { syncConflictControls(); return; } // 沒變就不重畫，保留捲動位置和焦點
    const top = $('#map .map-list')?.scrollTop || 0, level = mapView.zone + '/' + mapView.place;
    let layer = $('#map-layer');
    if (!layer) { layer = document.createElement('div'); layer.id = 'map-layer'; box.appendChild(layer); }
    const focused = layer.contains(document.activeElement);
    layer.innerHTML = mapHtml = html;
    box.classList.toggle('is-open', !!zone);
    const list = $('#map .map-list');
    if (list && level === mapLevel) list.scrollTop = top;
    if (focused) (level === mapLevel && list ? list.querySelector('.picked,[aria-pressed="true"]') : $('#map [data-map-back]') || $('#map [data-zone]'))?.focus({ preventScroll: true });
    mapLevel = level;
    syncConflictControls();
  }
  let mapView = { zone: '', place: '' }, mapHtml = '', mapLevel = '/';
  let pendingMove = null; // 已帶入輸入框、等玩家送出的地點：{ name, label, act, text }

  // ---------- 劇情、選項 ----------
  // AI 有時會用 Markdown 的 **粗體**：先跳脫再把成對的 ** 換成粗體，不讓星號露在畫面上
  const bold = html => html.replace(/\*\*([^*\n]+?)\*\*/g, '<b>$1</b>');
  function paragraphs(text, cls) { return String(text || '').split(/\n+/).map(x => x.trim()).filter(Boolean).map(x => `<p${cls ? ` class="${cls}"` : ''}>${bold(esc(x))}</p>`).join(''); }
  // 劇情只畫最近 15 層；往上滑到頂（或按「看更早的劇情」）才再多載 15 層，玩久了畫面才不會越來越卡
  const LOG_PAGE = 15;
  let delMode = false;
  let logShown = LOG_PAGE;
  // AI 的思考過程摺起來，點開才看（跟酒館的自動解析一樣）
  function thinkHTML(text, thinking = false, open = false) {
    return `<details class="think"${open ? ' open' : ''}><summary>${thinking ? '思考中…' : '思考過程'}</summary><div class="think-body">${paragraphs(text)}</div></details>`;
  }
  function renderLog(keepTop = false) {
    const g = game(), notes = g.world.記事 || [];
    const out = [], byAt = new Map();
    notes.forEach(n => { if (!byAt.has(n.at)) byAt.set(n.at, []); byAt.get(n.at).push(n); });
    const noteAt = i => (byAt.get(i) || []).forEach(n => out.push(`<p class="${esc(n.cls || 'sys')}">${esc(W.zhMonth(n.text))}</p>`));
    const from = Math.max(0, g.turns.length - logShown);
    if (from > 0) out.push(`<button class="mbtn ghost log-more" type="button" data-log-more>看更早的劇情（還有 ${from} 層）</button>`);
    for (let i = from; i < g.turns.length; i++) {
      const t = g.turns[i];
      noteAt(i);
      // 刪除模式：每層上面一個按鈕，刪掉這一層和之後的全部（跟酒館一樣）
      if (delMode && t.status === 'done') out.push(`<button class="mbtn ghost floor-del" type="button" data-del-floor="${i}">刪除第 ${i + 1} 層和之後（共 ${g.turns.length - i} 層）</button>`);
      if (t.input && !t.hideInput) out.push(`<p class="you">——你決定：${esc(t.input)}</p>`);
      if (t.thinking) out.push(thinkHTML(t.thinking));
      else if (t.noThinking) out.push(`<details class="think"><summary>思考過程</summary><div class="think-body"><p>這回合 AI 沒有把思考送出來（模型在內部想完了，或沒有照 COT 寫 &lt;thinking&gt;）。</p></div></details>`);
      if (t.narrative) out.push(t.id === typingTurn ? `<div data-typing="${esc(t.id)}"></div>` : paragraphs(t.narrative));
      if(t.judge)out.push(settlementHTML(t.judge));
      // 最後一層一直有左右箭頭（跟酒館一樣）：左右換版本；在最後一個版本按 › 就重寫一個新的
      if (i === g.turns.length - 1 && t.status === 'done' && t.id !== typingTurn && !endedGame() && !t.contractTurn) {
        const total = Array.isArray(t.branches) ? t.branches.length : 1, at = Array.isArray(t.branches) ? t.branch : 0;
        out.push(`<div class="branch-nav"><button class="mbtn ghost" type="button" data-branch="-1" aria-label="上一個版本" ${at ? '' : 'disabled'}>‹</button><span>${at + 1} / ${total}</span><button class="mbtn ghost" type="button" data-branch="1" aria-label="${at === total - 1 ? '重寫一個新版本' : '下一個版本'}" title="${at === total - 1 ? '重寫一個新版本' : '下一個版本'}">›</button></div>`);
      }
    }
    noteAt(g.turns.length);
    const log = $('#log'), oldHeight = log.scrollHeight, oldTop = log.scrollTop;
    log.innerHTML = out.join('');
    // 多載了更早的劇情：畫面停在原本看的那段，不要跳到最下面
    log.scrollTop = keepTop || delMode ? log.scrollHeight - oldHeight + oldTop : 1e6;
    $('#scenetitle').textContent = W.sceneText(g.state);
    syncTurnTools(g);
    syncConflictControls();
  }
  // ⋮ 選單裡哪些能用：回合結束、AI 停下來（lock 解除）、打開選單時都重新判斷，不會卡在生成中那時的樣子
  function syncTurnTools(g = renderSnapshot) {
    const last = g ? g.turns.at(-1) : G.lastTurnInfo();
    const hasDone = g ? g.turns.some(t => t.status === 'done') : G.hasCompletedTurn();
    $('#delmode').hidden = endedGame() || !hasDone || (busy && !delMode);
    $('#delmode').setAttribute('aria-pressed', String(delMode)); $('#delmode').textContent = delMode ? '完成刪除' : '刪除樓層';
    $('#regen').hidden = !(last && last.status === 'done') || busy || endedGame() || !!last?.contractTurn;
  }
  // 今天行程的快捷按鈕：程式照行程表排，和 AI 給的選項分開
  function renderQR(g) {
    const list = g.turns.some(t => t.status === 'done') && !endedGame() ? W.quickReplies(g) : [], el = $('#qr');
    el.hidden = !list.length;
    el.innerHTML = list.length ? '<span>今天行程</span>' : '';
    list.forEach(q => { const b = document.createElement('button'); b.className = 'opt'; b.type = 'button'; b.textContent = q.label; b.disabled = busy; b.onclick = () => runQR(q); el.appendChild(b); });
  }
  function runQR(q) {
    if (busy || rejectEnded()) return;
    const s = st(), place = W.ACT[q.act], moveTo = place && place !== s.世界.目前地點 ? place : '';
    const turn = moveTo ? { moveTo } : {};
    if (q.kind === 'gig') return executeGig(q.gi, { input: q.input, turn });
    return startActivity({ type: q.act, ...(q.songId ? { songId: q.songId } : {}), members: [...q.members], hours: q.hours, day: s.世界.年內日, slot: s.世界.時段 }, { input: q.input, turn });
  }
  function setOpts() {
    const g = game(); renderQR(g);
    const done = g.turns.filter(t => t.status === 'done'), last = done[done.length - 1];
    const list = [];
    if (endedGame()) { $('#opts').textContent = '本年度已結束，請查閱月報／年度結算或存檔。'; return; }
    (last ? last.options : []).forEach(o => list.push({ l: o, go: () => runTurn(o) }));
    if (S.get('compare.optionsSource') !== 'ai') { // demo 的固定選項
      list.push({ l: '前往其他地點（點地圖）', go: () => toast('點地圖上的地點會填進輸入框，按送出才會前往') });
      list.push({ l: '結束今天', go: endDay });
    }
    if (!g.turns.length) list.unshift({ l: '開始第一幕', go: openingTurn });
    $('#opts').innerHTML = '';
    list.forEach(o => { const b = document.createElement('button'); b.className = 'opt'; b.type = 'button'; b.textContent = o.l; b.disabled = busy; b.onclick = () => !busy && o.go(); $('#opts').appendChild(b); });
  }
  function lock(on, which) {
    if (on && (!busy || !turnCtrl)) { autoShowCtrl?.abort(); turnCtrl = new AbortController(); }
    if (!on) turnCtrl = null;
    busy = on;
    const pill = which === 'judge' ? $('#judgepill') : $('#narr');
    $('#narr').classList.toggle('on', on && which !== 'judge'); $('#narr').textContent = on && which !== 'judge' ? '敘事 AI 撰寫中…' : '敘事 AI 待命';
    $('#judgepill').classList.toggle('on', on && which === 'judge'); $('#judgepill').textContent = on && which === 'judge' ? '判定 AI 更新中…' : '判定 AI 待命';
    $$('.opt,.say input,#regen').forEach(e => { e.disabled = on; });
    syncWorkControls();
    syncTurnTools();
    const md = $('#manager-settings');
    if (md?.open) $('[data-manager-status]', md).textContent = on ? '正文正在生成中，目前可先查看，等這回合結束後才能儲存。' : '';
    void pill;
  }
  function syncStopControl(pending = pendingMonth()) {
    const stopping = !!turnCtrl?.signal.aborted;
    const canStop = busy && !monthRunning && !pending;
    const sb = $('#saybtn'), sheetStop = $('#sheet-stop');
    if (sb) {
      sb.disabled = canStop ? stopping : busy || endedGame() || !!pending;
      sb.classList.toggle('stop', canStop);
      sb.textContent = canStop ? '■' : '➤';
      sb.title = canStop ? (stopping ? '正在停止…' : '停止生成') : '送出';
      sb.setAttribute('aria-label', sb.title);
    }
    if (sheetStop) {
      sheetStop.hidden = !canStop;
      sheetStop.disabled = stopping;
      sheetStop.textContent = stopping ? '正在停止…' : '■ 停止生成';
    }
    $('#turn-note').textContent = monthRunning ? '月底處理中：'+(monthLabels[monthStage]||'準備中') : pending ? '月報還沒完成，請按「重新生成月報」。' : busy ? (stopping ? '正在停止目前操作…' : $('#judgepill').classList.contains('on') ? '正在判定及結算數值，完成後即可操作。' : '處理中：相關操作暫時鎖定，可按停止生成。') : '';
    $('#month-resume').hidden=!pending||busy;$('#sheet-month-resume').hidden=!pending||busy;
    syncMonthActions(pending);
  }
  function syncMonthActions(pending) {
    const ready = !busy && !monthRunning && !pending && !revealingMonth;
    for (const button of $$('#reportlist [data-redo-month]')) button.disabled = !ready;
    if (!$('#rp-title')?.textContent.endsWith(' 月報')) return;
    const redo = $('#rp-redo');
    // AI 失敗停下來，或全部寫完，都能按「重新生成」整份重來
    redo.disabled = pending ? busy || monthRunning : !ready || !redo.dataset.redoMonth;
    $('#rp-close').disabled = !ready;
  }
  function stopRequest() {
    if (!busy || monthRunning || pendingMonth() || !turnCtrl || turnCtrl.signal.aborted) return;
    turnCtrl.abort();
    syncStopControl();
  }
  async function mainChat(messages, opts = {}) {
    const signal = opts.signal || turnCtrl?.signal;
    if (signal?.aborted) throw new SM.API.ApiError('ABORTED');
    const result = await SM.API.chat(messages, { ...opts, signal });
    if (signal?.aborted) throw new SM.API.ApiError('ABORTED');
    return result;
  }
  function showError(err, retry) {
    lastError = err ? { err, retry } : null;
    const box = $('#turn-error');
    if (!err) { box.innerHTML = ''; return; }
    box.innerHTML = SM.UI.errHtml(err) + `<div class="turn-tools" style="margin-top:8px">${retry ? '<button class="mbtn" type="button" id="err-retry">再試一次</button>' : ''}${['MISSING_KEY', 'NO_MODEL', 'AUTH', 'INVALID_URL'].includes(err.code) ? '<button class="mbtn ghost" type="button" id="err-api">打開 AI 連線設定</button>' : ''}</div>`;
    const r = $('#err-retry'); if (r) r.onclick = () => { if (busy) return; showError(null); retry(); };
    const a = $('#err-api'); if (a) a.onclick = () => { if (!busy) SM.UI.openDrawer('api'); };
    syncConflictControls();
  }
  const note = (text, cls = 'sys') => G.mutate((s, w, g) => { (w.記事 = w.記事 || []).push({ at: g.turns.length, text, cls }); });

  // 打字效果（設定裡可以關；減少動畫時也不跑）
  function typeOut(turnId, text, signal) {
    return new Promise(resolve => {
      const el = document.querySelector(`[data-typing="${turnId}"]`);
      if (!el || !S.get('story.typing') || S.get('display.reduceMotion')) { typingTurn = null; renderLog(); return resolve(); }
      let i = 0; const total = text.length; const step = Math.max(2, Math.round(total / 160));
      el.className = 'typing';
      let t, finished = false;
      const finish = () => {
        if (finished) return;
        finished = true; clearInterval(t); signal?.removeEventListener('abort', finish);
        typingTurn = null;
        try { renderLog(); } finally { resolve(); }
      };
      el.onclick = finish;
      if (signal?.aborted) { finish(); return; }
      signal?.addEventListener('abort', finish, {once:true});
      t = setInterval(() => { i += step; el.innerHTML = paragraphs(text.slice(0, i)); $('#log').scrollTop = 1e6; if (i >= total) finish(); }, 24);
    });
  }

  // ---------- 一回合 ----------
  function apiReady() { const a = S.get('api'); return !!(S.getApiKey() && a.narratorModel); }
  async function runTurn(input, opts = {}) {
    if (busy || rejectEnded()) return;
    const request = opts.activityRequest;
    const eventReq = opts.eventRequest; // 通告的取消：登錄事件後，請判定 AI 依劇情給人氣扣分
    const strict = request || eventReq; // 這兩種回合失敗時整回合退回
    if (request) { const check = inspectActivity(request); if (!resultOK(check)) { activityFailure(resultMessage(check)); return; } }
    showError(null);
    if (!apiReady()) {
      const err = new SM.API.ApiError(S.getApiKey() ? 'NO_MODEL' : 'MISSING_KEY');
      showError(err, () => runTurn(input, opts)); return;
    }
    lock(true, 'narrator');
    const ctrl = turnCtrl;
    let id = null;
    try {
    renderLog();
    // 兩次正文中間小手機裡的角色互動：送出這回合時整理一次（失敗不擋正文）
    if (!request && !eventReq && S.get('story.phoneCanon') !== false) await SM.Memory.recordPhone({ signal: ctrl.signal }).catch(e => { if (e?.code !== 'ABORTED') toast('小手機關係整理失敗：' + (e.title || e.message)); });
    if (ctrl.signal.aborted) { if (!opts.hideInput) $('#sayinput').value = input; toast('已停止生成'); return; }
    id = G.startTurn(input);
    // 換地點前先記下原本在哪，讓正文先收尾上一幕再過場。
    const before = st().世界.目前地點;
    const moveFrom = opts.moveTo && before && before !== opts.moveTo ? before : '';
    if (opts.moveTo && Object.hasOwn(W.LOC, opts.moveTo)) {
      G.mutate(s => { s.世界.目前地點 = opts.moveTo; }, 'move');
      renderAll();
    }
    let activityId = null;
    const rollbackActivity = (message, stopped = false) => {
      G.rollbackLastTurn(); typingTurn = null; renderAll();
      if (stopped) toast(eventReq ? '已停止，通告沒有取消。' : '已停止，活動未結算。');
      else activityFailure(message, () => runTurn(input, opts));
    };
    if (request) {
      try {
        const g = game(), started = W.beginActivity(g.state,g.world,U.clone(request));
        if (!resultOK(started) || !started.activity || typeof started.activity.id !== 'string' || !started.activity.id) throw new Error(resultMessage(started));
        activityId = started.activity.id;
        G.mutate((s,w,g) => {
          installResult(s,w,started);
          const t = g.turns.find(x => x.id === id);
          t.activityRequest = U.clone(request); t.activityId = activityId;
        },'activity-start');
      } catch(e) { rollbackActivity(errorText(e)); return; }
    }
    let events = [];
    if (eventReq) {
      try {
        const g = game(), r = W.registerEvent(g.state, g.world, U.clone(eventReq));
        if (!resultOK(r) || !r.event) throw new Error(resultMessage(r));
        if (r.event.status !== 'registered') throw new Error(r.event.reason || '這個事件的規則還沒定');
        events = [U.clone(r.event)];
        G.mutate((s,w,g) => { installResult(s,w,r); g.turns.find(x => x.id === id).eventRequest = U.clone(eventReq); },'event-register');
      } catch(e) { rollbackActivity(errorText(e)); return; }
    }
    G.mutate((s,w,g) => {
      const t = g.turns.find(x => x.id === id);
      if (opts.hideInput) t.hideInput = true;
      t.uiTurnOpts = {hideInput:!!opts.hideInput,noAdvance:!!opts.noAdvance,noEvent:!!opts.noEvent,...(opts.moveTo ? {moveTo:opts.moveTo} : {})};
    },'turn-start');
    let narrative = '', options = [], streamed = false, thinking = '', waitedLong = false; // 等超過 20 秒（模型有在想）卻沒收到思考：留一個說明
    try {
      const p = SM.Prompt.compose('narrator', input, '', { moveFrom });
      // 等 AI 的時候：一送出就顯示「思考中…（已等幾秒）」，點開看目前收到的思考；正文開始出來後改叫「思考過程」
      const started = Date.now();
      let liveText = '', liveReason = '';
      const paint = () => {
        let el = $('#live-narr');
        if (!el) {
          el = document.createElement('div'); el.id = 'live-narr'; el.className = 'typing';
          el.innerHTML = (opts.opening ? '<div class="open-wait" role="status"><b>第一幕生成中</b><ol></ol><small></small><div class="open-slow" hidden></div></div>' : '') + '<details class="think"><summary></summary><div class="think-body"></div></details><div class="live-body"></div>';
          $('#log').appendChild(el);
        }
        const body = SM.Preset.liveText(liveText).trim();
        const think = [liveReason, SM.Preset.extractThinking(liveText)].filter(Boolean).join('\n\n');
        const thinkingNow = !body || SM.Preset.thinkingOpen(liveText);
        // 開場第一幕：AI 還沒開始寫正文前，顯示提示卡（三行輪流的文字只是讓等待不空白，不代表實際進度）
        const wait = el.querySelector('.open-wait');
        if (wait) {
          wait.hidden = !!body;
          if (!body) {
            const sec = Math.round((Date.now() - started) / 1000), now = sec < 4 ? 0 : sec < 9 ? 1 : 2;
            const html = ['正在整理世界觀', '正在認識團員', '正在寫第一幕'].map((t, i) => `<li class="${i < now ? 'done' : i === now ? 'now' : ''}">${t}${i === now ? '…' : ''}</li>`).join('');
            const ol = wait.querySelector('ol'); if (ol.dataset.html !== html) { ol.innerHTML = html; ol.dataset.html = html; }
            wait.querySelector('small').textContent = `已等 ${sec} 秒。第一幕要讀完整份世界觀和團員設定，會比平常久一點；可以先看看旗下藝人、行程和排行榜。`;
            // 等超過一分鐘：建議換快一點的模型（換模型不影響已送出的這次，要先停止再重新開始）
            const slow = wait.querySelector('.open-slow');
            if (sec >= 60 && slow.hidden) {
              const model = S.get('api.narratorModel') || '目前設定的模型';
              slow.hidden = false;
              slow.innerHTML = `<p>等太久了嗎？現在寫故事的是「${esc(model)}」。組內實測 Gemini 4 Argon、Carbon、Neon 有可能要十分鐘以上才寫完。</p><p>想換快一點的模型：先按輸入框右邊的 ■ 停止，在設定換好模型，再從 ⋮ 選單按「開始第一幕」。</p><button class="mbtn ghost" type="button">開啟 API 設定</button>`;
              slow.querySelector('button').onclick = () => SM.UI.openDrawer('api');
            }
          }
        }
        const box = el.querySelector('details.think');
        box.hidden = !thinkingNow && !think;
        box.querySelector('summary').textContent = thinkingNow ? `思考中…（已等 ${Math.round((Date.now() - started) / 1000)} 秒）` : '思考過程';
        const tb = box.querySelector('.think-body'), html = think ? paragraphs(think) : '<p>模型還沒送出思考內容（有些模型在內部思考，想完才開始寫）。</p>';
        if (tb.dataset.html !== html) { tb.innerHTML = html; tb.dataset.html = html; if (box.open) tb.scrollTop = 1e6; }
        const lb = el.querySelector('.live-body'), bodyHtml = paragraphs(SM.Preset.liveText(liveText));
        if (lb.dataset.html !== bodyHtml) { lb.innerHTML = bodyHtml; lb.dataset.html = bodyHtml; $('#log').scrollTop = 1e6; }
      };
      let paintTimer=null;
      const live = (text, reasoning = '') => { if (ctrl.signal.aborted) return; liveText = text; liveReason = reasoning; streamed = true; if(paintTimer===null)paintTimer=setTimeout(()=>{paintTimer=null;paint();},40); };
      paint(); $('#log').scrollTop = 1e6;
      const tick = setInterval(() => { if ($('#live-narr')) paint(); }, 1000);
      let r;
      try { r = await mainChat(p.messages, { target: 'narrator', signal: ctrl.signal, onText: S.get('api.stream') ? live : undefined }); }
      finally { clearInterval(tick); if(paintTimer!==null){clearTimeout(paintTimer);paintTimer=null;if(!ctrl.signal.aborted)paint();} waitedLong = Date.now() - started > 20000; }
      const parsed = SM.Preset.parseNarrator(r.text);
      narrative = parsed.narrative; options = parsed.options;
      thinking = [r.reasoning, SM.Preset.extractThinking(r.text)].filter(Boolean).join('\n\n');
      // 只有思考、沒有正文（COT 想到一半就把長度用光）：當成錯誤，不要存一層空白的樓
      if (!narrative.trim()) throw new SM.API.ApiError(r.truncated ? 'OUT_OF_TOKENS' : 'EMPTY_RESPONSE', r.truncated ? `思考寫到一半就到了回覆長度上限（${S.get('api.maxTokens')} tokens），正文一個字都沒寫` : '回覆裡只有思考，沒有正文');
      if (r.truncated) toast('這次回覆被長度上限截斷了，可以在設定把「回覆長度上限」調高');
    } catch (err) {
      if (strict) { rollbackActivity(errorText(err),ctrl.signal.aborted); return; }
      G.rollbackLastTurn(); renderAll();
      // 玩家按了停止：這回合不算，把剛剛打的字放回輸入框
      if (ctrl.signal.aborted) { if (!opts.hideInput) $('#sayinput').value = input; toast('已停止生成'); return; }
      showError(err, () => runTurn(input, opts)); return;
    }
    // 先把正文放上畫面，再跑判定
    typingTurn = id;
    G.mutate((s, w, g) => { const t = g.turns.find(x => x.id === id); t.narrative = narrative; t.options = options; if (thinking) { t.thinking = thinking; delete t.noThinking; } else { delete t.thinking; if (waitedLong) t.noThinking = true; else delete t.noThinking; } }, 'narrative');
    renderLog();
    const typing = streamed ? (typingTurn = null, renderLog(), Promise.resolve()) : typeOut(id, narrative, ctrl.signal);
    lock(true, 'judge');
    let judgeText = null, judgeErr = null;
    try {
      const pj = SM.Prompt.compose('judge', input + (events.length ? '\n【待判定事件（遊戲資料）】' + JSON.stringify(events.map(e => ({ id: e.id, type: e.type, member: e.member, activityId: e.activityId }))) + '\n請在 assessment.events 為每個事件填同樣的 id、type、member、activityId，以及 loss（取消：人氣扣 1～3）和 reason。' : ''), narrative);
      judgeText = (await mainChat(pj.messages, { target: 'judge', signal: ctrl.signal })).text;
    } catch (err) { judgeErr = err; }
    // 判定時按了停止：整回合退回（正文、數值、時間都回到送出前），把打的字放回輸入框
    // 判定已回來就顯示完整正文，不再額外等待純視覺打字動畫。
    document.querySelector(`[data-typing="${id}"]`)?.onclick?.();
    await typing;
    if (!strict && ctrl.signal.aborted) {
      G.rollbackLastTurn(); typingTurn = null; renderAll();
      if (!opts.hideInput) $('#sayinput').value = input;
      toast('已停止生成'); return;
    }
    if (strict && (judgeErr || ctrl.signal.aborted)) { rollbackActivity(errorText(judgeErr),ctrl.signal.aborted); return; }
    let judgment, friendsBefore = null;
    const leveled = (game().world.突破紀錄 || []).length;
    try {
      friendsBefore = new Set(SM.Phone.contacts(game()).map(c => c.name));
      judgment = G.completeTurn(id, { narrative, options, judgeText: judgeText == null ? '' : judgeText, ...(activityId ? {activityId} : {}), ...(events.length ? {events} : {}),advanceHint:{speed:S.get('story.speed'),noAdvance:!!opts.noAdvance} });
      if (eventReq) {
        const ev = (game().world.事件紀錄 || {})[events[0].id];
        if (!resultOK(judgment) || !ev || ev.status !== 'settled') { rollbackActivity(resultMessage(judgment) + '；通告沒有取消。'); return; }
      }
      if (request) {
        // Old completeTurn (no status) must not appear to succeed: require formal result
        // AND the matching persisted settled activity record.
        const record = (game().world.活動紀錄 || {})[activityId];
        if (!resultOK(judgment) || !record || record.status !== 'settled') {
          rollbackActivity('活動判定未通過檢查，這次活動已撤回。請按「重新確認並再試一次」重新判定。原因：' + resultMessage(judgment));
          return;
        }
      }
    } catch(e) {
      if (strict) { rollbackActivity(errorText(e)); return; }
      G.rollbackLastTurn(); renderAll(); activityFailure(errorText(e),() => runTurn(input,opts)); return;
    }
    // 推進時間、記下本月大事
    let adv = { label: '不變', monthEnded: false };
    try {
    G.mutate((s, w, g) => {
      const t = g.turns.find(x => x.id === id);
      if (judgeErr) { t.judge.ok = false; t.judge.error = `${judgeErr.title}（${judgeErr.code}）`; }
      adv = s.世界.已結束 ? {label:'遊戲結束',gameEnded:true} : opts.noAdvance ? { label: '不變', monthEnded: false } : W.advance(s, w, S.get('story.speed'), t.judge.time, !!request?.gigId || !!(t.storyWork && !game().world.活動紀錄?.[t.storyWork]?.spot));
      t.timeLabel = adv.label;
      // 本月大事（照 demo：「成員：正文第一句」），重複的不記
      const first = (narrative.split(/[。！？\n]/)[0] || '').trim();
      const who = t.present?.focus || t.present?.who?.[0] || W.membersAt(s, s.世界.目前地點)[0] || '';
      const ev = first ? `${who ? who + '：' : ''}${first.slice(0, 60)}。` : '';
      if (ev && !opts.noEvent && !w.本月事件.includes(ev)) w.本月事件.push(ev);
    }, 'turn');
    if (strict && !adv?.contractDue && (!adv || adv.ok === false || ['pending','invalid','duplicate'].includes(adv.status))) { renderAll(); toast('已完成結算，時間未推進：'+resultMessage(adv)); return; }
    } catch(e) {
      renderAll(); toast('已完成結算，時間推進失敗：'+errorText(e)); return;
    }
    try {
      renderAll(); tellLevelUp(leveled);
      if (adv.gigWait) toast(adv.label);
      await finishBoundary(adv);
      // 劇情裡交換了聯絡方式：直接加進手機好友，並跳出「已添加 ○○ 為好友」的提示
      const added = (game().turns.find(t => t.id === id)?.addFriend || []).map(f => f.name).filter(n => friendsBefore && !friendsBefore.has(n) && SM.Phone.isContact(game(), n));
      if (added.length) toast(`已添加 ${added.join('、')} 為好友`);
      SM.Phone.recordLives();
      if (!endedGame()&&!opts.noEvent&&SM.Phone.recordTurn(id)&&!ctrl.signal.aborted&&!pendingMonth()) SM.Phone.sendProactive();
      if(!ctrl.signal.aborted&&!pendingMonth()&&!endedGame()) SM.Memory.afterTurn().catch(e => toast('記憶整理失敗（下回合會再試）：' + (e.title || e.message)));
    } catch(e) { toast('結算報告待處理：' + errorText(e)); }
    } catch (e) {
      const last = G.lastTurnInfo();
      if (id && last?.id === id && last.status === 'pending') G.rollbackLastTurn();
      typingTurn = null;
      if (ctrl.signal.aborted) toast('已停止生成');
      else if (last?.id === id && last.status === 'done') toast('已結算，後續處理未完成：'+errorText(e));
      else activityFailure(errorText(e), () => runTurn(input, opts));
    } finally {
      if (turnCtrl === ctrl) { lock(false); renderAll(); const last = G.lastTurnInfo(); if(!ctrl.signal.aborted && !pendingMonth() && id && last?.id===id && last.status==='done'&&!endedGame())void refreshShows(true,true); }
    }
  }
  function regen() {
    if (busy || rejectEnded()) return;
    const g = game(); const last = g.turns[g.turns.length - 1]; if (!last || last.status !== 'done' || last.contractTurn) return;
    const opts = last.uiTurnOpts || {hideInput:!!last.hideInput,noAdvance:!!last.hideInput};
    if (last.activityRequest) {
      if (!activityReady()) { activityFailure('活動核心尚未接入，不能重新結算。'); return; }
      opts.activityRequest = U.clone(last.activityRequest);
    }
    if (last.eventRequest) opts.eventRequest = U.clone(last.eventRequest);
    const input = G.regenLastTurn(); // 舊版本留著，之後可以左右換回來
    renderAll();
    return runTurn(input,opts);
  }
  // 只有角色建立頁帶入本局識別。讀檔、重整及返回頁面都不重送首月請求。
  let firstGigs = location.hash === '#new-' + encodeURIComponent(G.currentId())
    && (performance.getEntriesByType('navigation')[0]?.type ?? 'navigate') === 'navigate';
  if (location.hash.startsWith('#new-')) {
    // 部分本機檔案環境不允許改寫網址，仍可用導覽類型排除重整。
    try { history.replaceState(history.state, '', location.href.split('#')[0]); }
    catch { /* 保留原網址 */ }
  }
  let generatingGigs = false;
  async function openingTurn() {
    if (busy) return;
    const id = G.currentId();
    if (firstGigs && apiReady() && S.get('compare.gigSource') === 'ai' && game().world.通告來源 !== 'ai') {
      firstGigs = false;
      while (true) {
        const result = await genGigs();
        if (id !== G.currentId() || G.turnCount() || result === 'stopped') return;
        if (result === 'ok') break;
        if (!confirm('首月 AI 通告生成失敗。按「確定」重試，或按「取消」使用內建通告開始第一幕。')) {
          G.mutate((s,w)=>{w.首月通告失敗=true;});
          break;
        }
      }
      lock(true, 'judge');
      const signal = turnCtrl.signal;
      try { await SM.Save.saveSlot('auto'); }
      catch { toast('首月通告存檔失敗，請手動存檔。'); }
      finally { lock(false); }
      if (signal.aborted || id !== G.currentId() || G.turnCount() || busy) return;
    }
    const market = SM.State.marketOf(game().setup?.market);
    const context = market ? `這局是${market.label}。依照已確認的世界觀與這局設定寫第一幕；提到粉絲平台時，使用這個版本的特色（${market.feature}）。` : '';
    const g = game();
    const scene = SM.State.routeOf(g.setup) === 'bankrupt'
      ? `${g.state.經紀人?.姓名 || '經紀人'}接了一家快倒閉的公司，今天第一天當老闆，在公司見到團員。`
      : '偶像部主管簡短介紹並交代工作內容與薪資待遇，認識團員。';
    runTurn(`（開場：請寫出遊戲的第一幕。${scene}${context}）`, { hideInput: true, noAdvance: true, noEvent: true, opening: true });
  }
  // 點地圖：只把「前往某地」放進輸入框，等玩家按送出才移動、才生成（12/10 Cicily）
  function goTo(loc, act = '') {
    if (busy || rejectEnded() || !Object.hasOwn(W.LOC, loc)) return;
    const box = $('#sayinput'), label = W.placeLabel(game().setup, loc);
    let rest = box.value;
    if (pendingMove && rest.startsWith(pendingMove.text)) rest = rest.slice(pendingMove.text.length);
    else rest = rest.replace(/^請銜接上文，將地點轉移至「[^」]*」/, '').replace(/^前往[^，,。\s]*/, '');
    rest = rest.replace(/^[，,\s]+/, '').trim();
    // 移動：寫成「請銜接上文，將地點轉移至「某地」」；地圖上點了動作才接在後面（例如「，買季節花束」）。
    const stay = act && st().世界.目前地點 === loc;
    const text = stay ? `在${label}，${act}` : `請銜接上文，將地點轉移至「${label}」` + (act ? `，${act}` : '');
    box.value = text + (rest ? `，${rest}` : '');
    pendingMove = { name: loc, label, act, text };
    renderMap();
    if (!stay) $('#turn-note').textContent = '已填入移動目標，按送出才會前往。';
    box.focus();
    try { box.setSelectionRange(box.value.length, box.value.length); } catch (e) { /* 有些瀏覽器不支援 */ }
  }
  // 送出時：輸入裡還留著「轉移至「某地」」才真的移動（移動不花時間，照 demo；移動規則還沒定，暫定）
  function takePendingMove(text) {
    const move = pendingMove; pendingMove = null; mapView = { zone: '', place: '' };
    renderMap();
    if (move) $('#turn-note').textContent = '';
    return move && text.includes(`轉移至「${move.label}」`) && st().世界.目前地點 !== move.name ? move.name : '';
  }
  // 能力突破時跳一次通知
  function tellLevelUp(from) {
    (game()?.world.突破紀錄 || []).slice(from).forEach(x => toast(`${x.成員}的${x.能力}突破了！${x.從} → ${x.到}`));
  }
  async function endDay() {
    if (busy || rejectEnded()) return;
    const waiting = W.waitingGigs(st(), game().world).map(a => `${a.members.join('、')}「${game().world.通告紀錄[a.gigId]?.n || a.type}」`);
    if (waiting.length && !window.confirm(`今天還有通告沒跑：${waiting.join('；')}。現在結束今天會算缺席，確定嗎？`)) return;
    const leveled = (game().world.突破紀錄 || []).length;
    let adv,stopped=false;
    lock(true);
    try {
      G.mutate((s,w) => { adv = W.endDay(s,w); });
      if (!adv || adv.ok === false || ['pending','invalid','duplicate'].includes(adv.status)) { toast(resultMessage(adv)); if(adv?.contractDue)$('#nav [data-view="gigs"]')?.click(); return; }
      note(W.timeText(st()));
      SM.Phone.recordLives();
      renderAll(); tellLevelUp(leveled);
      await finishBoundary(adv);
    } catch(e) { toast('時間推進／結算待處理：' + errorText(e)); return; }
    finally { stopped=!!turnCtrl?.signal.aborted; lock(false); renderAll(); }
    if (!stopped && !pendingMonth() && !endedGame() && !(adv && adv.gameEnded)) runTurn('新的一天開始了（' + st().世界.星期 + '）。',{noAdvance:true,hideInput:true});
  }

  let autoShowCtrl=null;
  async function refreshShows(fromBoundary=false,background=false) {
    if((busy&&!fromBoundary)||pendingMonth()||endedGame()||turnCtrl?.signal.aborted||(background&&(busy||autoShowCtrl)))return;
    if(!apiReady()){if(!fromBoundary)toast('先連接 AI 才能安排綜藝');return;}
    const ownLock=!busy&&!background;if(ownLock)lock(true,'judge');
    const ctrl=background?new AbortController():null;if(ctrl)autoShowCtrl=ctrl;
    try{
      let plans=[];G.mutate((s,w)=>{plans=W.showPlans(s,w);},'show-plans');
      if(!plans.length){if(!fromBoundary)toast('目前沒有待安排的節目');return;}
      const g=game(), candidates=W.showCandidates(g.state,g.world);
      const res=await mainChat([
        {role:'system',content:'你是架空娛樂圈綜藝製作人。依各節目特色、候選人的綜藝能力、人氣、口碑與已記錄表現，選常駐及飛行嘉賓；可以沒有玩家團入選、只選部分或選全團。已確定的季內 cast 不得更改，原樣回傳，不選 excluded，guest 不與 cast 重疊，每期至少一位 guest。候選 ID 包含團體與個別成員，整團入選不得再選其個別成員；團體數值不是個人能力，未有個人紀錄時依角色定位及背景評估，不捏造數值。每集生成新任務。只回 JSON {"episodes":[{"episodeId":"原 ID","cast":["候選 ID"],"guests":["候選 ID"],"task":"本集玩法","slot":"上午/下午/晚上","pay":整數10000至500000,"grade":"S/A/B/C/D"}]}。不決定尾款。'},
        {role:'user',content:JSON.stringify({plans,candidates,world:SM.Worldbook.worldSetting(g,{publicOnly:true})})}
      ],{target:'judge',...(ctrl?{signal:ctrl.signal}:{})});
      const raw=SM.State.extractJson(res.text), reply=raw&&JSON.parse(raw);
      if(!Array.isArray(reply?.episodes))throw Error('AI 未提供節目名單');
      const live=game();
      if(live.id!==g.id||endedGame()||ctrl?.signal.aborted)return;
      if(background&&(busy||live.turns.at(-1)?.id!==g.turns.at(-1)?.id||JSON.stringify(live.state)!==JSON.stringify(g.state)||JSON.stringify(live.world.綜藝檔案)!==JSON.stringify(g.world.綜藝檔案)||JSON.stringify(live.world.通告)!==JSON.stringify(g.world.通告)))return;
      let count=0;G.mutate((s,w)=>{
        for(const plan of plans){const row=reply.episodes.find(x=>x?.episodeId===plan.episodeId);if(row&&W.planShow(s,w,plan,row).ok)count++;}
      },'show-invitations');
      if(count!==plans.length)toast('部分綜藝名單未通過驗證，下回合可再安排。');
      else if(!fromBoundary)toast('綜藝錄製及邀約已安排');
    }catch(e){if(!ctrl?.signal.aborted)toast(turnCtrl?.signal.aborted?'已停止綜藝安排，未套用名單。':'綜藝安排未完成：'+errorText(e));}
    finally{if(ctrl&&autoShowCtrl===ctrl)autoShowCtrl=null;if(ownLock)lock(false);if(!busy)renderAll();}
  }
  async function finishBoundary(adv) {
    if (!adv || adv.ok === false || ['pending','invalid','duplicate'].includes(adv.status)) { toast(resultMessage(adv)); return; }
    if (adv.monthEnded) await doMonthEnd(adv);
    if(pendingMonth()||turnCtrl?.signal.aborted)return;
    if(endedGame()||adv.yearEnded||adv.gameEnded){
      let report=yearReport();
      if(!report||!report.ending){
        let result;G.mutate((s,w)=>{result=W.yearEnd(s,w,s.世界.年,game().setup);},'year-end');
        report=result?.report;
        if(!report){toast(resultMessage(result));return;}
      }
      await generateEnding();
      if(report.formal)await showCeremony(yearReport());
      showAnnual();
    } // 一般回合的綜藝安排在解鎖後進行，不能拖住下一個玩家操作。
  }
  const yearReport = () => { const g = game(); return (g.world.年報 || []).slice(-1)[0] || null; };
  async function generateEnding() {
    const g=game(), report=yearReport();
    if(!endedGame()||!report?.ending||report.ending.status==='done'||!apiReady()||turnCtrl?.signal.aborted)return;
    // 寫結局可能要等一陣子：在月報視窗說明，也可以先看典禮，故事之後再生成
    const tip=document.createElement('div');tip.className='turn-tools';tip.id='ending-wait';
    tip.innerHTML='<span>AI 正在寫結局故事，寫好就開始頒獎。</span><button class="mbtn" type="button">不等了，先看頒獎</button>';
    tip.querySelector('button').onclick=e=>{e.target.disabled=true;stopRequest();};
    $('#rp-label').after(tip);
    try{
      const prose=await SM.Annual.generate(g.id,report,mainChat,turnCtrl?.signal);
      if(G.currentId()!==g.id||!endedGame())return;
      G.mutate((s,w)=>{const r=w.年報?.find(x=>x.y===report.y&&x.ending?.id===report.ending.id);if(r&&r.ending.status!=='done'){r.ending.text=prose;r.ending.status='done';}},'ending');
    }catch(e){toast('結局故事尚未生成，可在年度報告重試：'+errorText(e));}
    finally{tip.remove();}
  }
  function annualHTML(h) {
    const g = game(), s = g.state, reports = (g.world.月報 || []), yr = yearReport();
    const awards = yr?.awards?.length ? '<div><b>年度頒獎</b><ul class="award-list">'+yr.awards.map(a=>'<li class="'+(a.won?'won':'')+'">'+esc(a.title)+'：'+esc(a.winner)+(a.won?' 🏆':'')+'</li>').join('')+'</ul>'+
      '<div class="legend">'+esc(yr.works || '')+'</div><div class="legend">缺少評選紀錄：'+esc((yr.skipped||[]).join('、')||'無')+'</div><button class="mbtn ghost" data-ending-replay type="button">重看頒獎典禮</button></div>' : '';
    const ending=yr?.ending?'<h3>'+esc(yr.ending.title)+'</h3><div class="legend">'+(yr.formal?'年度排名：'+esc(W.rankText(yr.rank)):'提前破產，未舉行年度頒獎')+'</div>'+
      (reports.at(-1)?.loan?.扣款後<0?'<p class="legend">'+loanText(reports.at(-1).loan)+'</p>':'')+
      (yr.ending.text?'<div style="white-space:pre-wrap">'+esc(yr.ending.text)+'</div>':'<p>結局類型已確定，AI 故事尚未生成。</p><button class="mbtn" data-ending-generate type="button">生成結局故事</button>'):'';
    return '<'+h+(h==='h2'?' id="rp-title"':'')+'>年度結算</'+h+'><div class="legend">本局'+(endedGame()?'已結束':'還沒結束')+'。'+(yr?.calendar?'這一年用的是'+esc(yr.calendar)+'。':'')+'</div>'+awards+ending+
      '<div>團體：'+esc(s.團體.團名)+'　粉絲：'+fmt(s.團體.粉絲)+'　人氣：'+esc(s.團體.人氣)+'　口碑：'+esc(s.團體.口碑)+'　公司資金：$'+fmt(s.公司.資金)+'</div>'+
      '<div class="legend">已記錄月報：'+reports.length+' 份；完整內容見過往月報。</div>';
  }
  function bindEnding(root) {
    const replay=root.querySelector('[data-ending-replay]');
    if(replay)replay.onclick=async()=>{if(busy||pendingMonth())return;lock(true);try{$('#reportpop').hidden=true;await showCeremony(yearReport());showAnnual();}finally{lock(false);}};
    const generate=root.querySelector('[data-ending-generate]');
    if(generate)generate.onclick=async()=>{if(busy||pendingMonth())return;if(!apiReady()){toast('先連接 AI');return;}generate.textContent='生成結局中…';lock(true);try{await generateEnding();showAnnual();}finally{lock(false);renderAll();}};
  }
  function showAnnual() {
    $('#rp-label').textContent = '年度結算';
    $('#rp-body').innerHTML = annualHTML('h2');
    $('#rp-redo').hidden = true;
    $('#rp-close').disabled = false;
    $('#rp-close').textContent = '關閉年度報告';
    $('#reportpop').hidden = false; $('#rp-close').focus();
    bindEnding($('#rp-body'));
  }

  // ---------- 年末頒獎典禮（動畫） ----------
  function showCeremony(report) {
    if (!report || !Array.isArray(report.awards) || !report.awards.length) return Promise.resolve();
    const g = game(), s = g.state;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const wonList = report.awards.filter(a => a.won);
    const slides = [
      { html: '<div class="cer-intro"><div class="cer-kicker">STAR MAKER AWARDS</div><h2>'+esc(W.yearText(report.y))+'<br>年度頒獎典禮</h2><p>'+esc(s.團體.團名)+' 的第一年</p></div>' },
      { html: '<div class="cer-recap"><h3>這一年的成績</h3><div class="cer-stats">'+
          [['粉絲', report.fans], ['人氣', report.popularity], ['口碑', report.reputation], ['全年收入', report.totalIncome], ['公司資金', report.funds]]
            .map(([k,v]) => '<div class="cer-stat"><span>'+esc(k)+'</span><b data-count="'+(+v||0)+'">0</b></div>').join('')+
          '</div><p class="cer-note">共 '+report.months.length+' 份月報</p></div>' },
      ...report.awards.map(a => ({ award: a, html:
        '<div class="cer-award'+(a.grand?' grand':'')+'"><div class="cer-kicker">'+(a.grand?'最後一個獎':'獎項')+'</div><h3>'+esc(a.title)+'</h3><p class="cer-basis">'+esc(a.basis)+'</p>'+
        '<div class="cer-label">入圍名單</div><ol class="cer-noms">'+[...a.nominees].sort((x,y)=>x.name.localeCompare(y.name,'zh-Hant')).map((n,i)=>'<li style="--i:'+i+'" class="'+(n.me?'me':'')+(n.name===a.winner?' winner':'')+'"><b>'+esc(n.name)+'</b><small>'+esc(n.company)+'</small></li>').join('')+'</ol>'+
        '<div class="cer-result" aria-live="polite"></div></div>' })),
      { html: '<div class="cer-end"><h3>'+(wonList.length ? '今年拿下 '+wonList.length+' 座獎' : '今年沒有得獎')+'</h3>'+
          (wonList.length ? '<ul>'+wonList.map(a=>'<li>🏆 '+esc(a.title)+'</li>').join('')+'</ul>' : '<p>明年再接再厲。</p>')+
          '<p class="cer-note">'+esc(report.works || '')+'</p></div>' }
    ];
    return new Promise(resolve => {
      const box = document.createElement('div');
      box.className = 'ceremony'; box.setAttribute('role','dialog'); box.setAttribute('aria-modal','true'); box.setAttribute('aria-label','年度頒獎典禮');
      box.innerHTML = '<div class="cer-lights" aria-hidden="true"></div><div class="cer-card"><div class="cer-stage"></div><div class="cer-actions"><button class="mbtn ghost" type="button" data-cer="skip">跳到最後</button><button class="mbtn" type="button" data-cer="next">下一個</button></div></div>';
      document.body.appendChild(box);
      const stage = box.querySelector('.cer-stage'), next = box.querySelector('[data-cer="next"]'), skip = box.querySelector('[data-cer="skip"]');
      let i = -1, timer = null;
      const count = () => stage.querySelectorAll('[data-count]').forEach(el => {
        const end = +el.dataset.count, t0 = performance.now(), dur = reduce ? 0 : 1200;
        const step = t => { const p = dur ? Math.min(1, (t - t0) / dur) : 1; el.textContent = fmt(Math.round(end * (1 - Math.pow(1 - p, 3)))); if (p < 1) requestAnimationFrame(step); };
        requestAnimationFrame(step);
      });
      const confetti = () => {
        if (reduce) return;
        const wrap = document.createElement('div'); wrap.className = 'cer-confetti'; wrap.setAttribute('aria-hidden','true');
        wrap.innerHTML = Array.from({length: 40}, (_, k) => '<i style="--x:'+(Math.random()*100)+'%;--d:'+(Math.random()*0.6)+'s;--r:'+(Math.random()*360)+'deg;--h:'+(k*37%360)+'"></i>').join('');
        box.appendChild(wrap); setTimeout(() => wrap.remove(), 2600);
      };
      const reveal = slide => {
        const el = stage.querySelector('.cer-award'); if (!el) return;
        el.classList.add('revealed');
        stage.querySelector('.cer-result').innerHTML = slide.award.won ? '<span class="cer-win">🏆 '+esc(slide.award.winner)+' 得獎！</span>' : '得獎的是 <b>'+esc(slide.award.winner)+'</b>';
        if (slide.award.won) confetti();
        next.textContent = i === slides.length - 2 ? '看總結' : '下一個'; next.disabled = false; next.focus();
      };
      const show = n => {
        clearTimeout(timer); i = n; const slide = slides[i];
        stage.innerHTML = slide.html; stage.classList.remove('in'); void stage.offsetWidth; stage.classList.add('in');
        const last = i === slides.length - 1;
        next.textContent = last ? '看年度報告' : '下一個'; skip.hidden = last;
        if (slide.html.includes('data-count')) count();
        if (slide.award) { next.disabled = true; next.textContent = '揭曉得獎者'; slide.revealed = false; timer = setTimeout(() => { next.disabled = false; next.focus(); }, reduce ? 0 : 500 + slide.award.nominees.length * 220); }
        else { next.disabled = false; next.focus(); }
      };
      const close = () => { clearTimeout(timer); box.remove(); document.removeEventListener('keydown', key, true); resolve(); };
      const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
      document.addEventListener('keydown', key, true);
      next.onclick = () => {
        if (next.disabled) return;
        const slide = slides[i];
        if (slide.award && !slide.revealed) { slide.revealed = true; next.disabled = true; stage.querySelector('.cer-result').innerHTML = '<span class="cer-drum">得獎的是……</span>'; timer = setTimeout(() => reveal(slide), reduce ? 0 : 1400); return; }
        if (i >= slides.length - 1) close(); else show(i + 1);
      };
      skip.onclick = () => show(slides.length - 1);
      show(0);
    });
  }

  // ---------- 月底結算 ----------
  function monthWorkHTML(r){
    if(!r.monthWork)return '';
    if (W.monthPending(r) && !monthRunning) return '<div class="panel month-work" style="padding:10px"><b>'+(r.monthWork.error?'AI 失敗：'+esc(r.monthWork.error):'月報還沒完成')+'</b><div class="legend">請按「重新生成」，整份月報會重寫一次。</div></div>';
    const note = '正式數值已結算，不會因為重新生成而改變。';
    return '<div class="panel month-work" style="padding:10px"><b>月底後續處理</b><div class="legend">'+note+'</div>'+
      W.MONTH_TASKS.map(k=>'<div class="legend">'+esc(monthLabels[k])+'：'+(r.monthWork.tasks[k]==='done'?'已完成':r.monthWork.tasks[k]==='skipped'?'不適用':monthRunning&&monthStage===k?'處理中':'待完成')+'</div>').join('')+
      (r.monthWork.rivalDraft?.length?'<div class="legend">對手團已驗證：'+r.monthWork.rivalDraft.length+'／'+game().world.對手.length+'</div>':'')+(r.monthWork.error?'<div class="legend">'+esc(r.monthWork.error)+'</div>':'')+'</div>';
  }
  // 月報一行一行浮現：每一行記住輪到它的時間，重畫時接著播；之後才寫好的內容排在後面浮現
  let monthAdvice='',revealKey='',revealNext=0, revealingMonth=null;
  const revealAt=new Map();
  const adviceRunning=r=>monthRunning&&monthStage==='advice'&&r.monthWork?.tasks?.advice==='pending';
  function revealReport(r){
    const key=G.currentId()+':'+r.y+':'+r.m,now=performance.now();
    if(key!==revealKey){revealKey=key;revealAt.clear();revealNext=now;}
    $('#rp-body').querySelectorAll('h2,h3,li,p,.rep-kpis>div,.advice,.month-work').forEach(el=>{
      const id=el.matches('.advice')?'advice':el.matches('.month-work')?'work':el.tagName+el.textContent;
      if(!revealAt.has(id)){revealNext=Math.max(now,revealNext+220);revealAt.set(id,revealNext);}
      const wait=revealAt.get(id)-now;
      if(wait>-450){el.classList.add('rp-line');el.style.animationDelay=Math.round(wait)+'ms';}
    });
    // 快速回覆時，最後幾行可能還沒浮現。只等這次畫面的實際動畫，重畫或關閉也能結束等待。
    revealingMonth = null;
    if (monthRunning || W.monthPending(r)) return;
    const lines = $('#rp-body').getAnimations?.({subtree:true})?.filter(a => a.animationName === 'rp-line');
    if (!lines?.length) return;
    revealingMonth = lines;
    Promise.allSettled(lines.map(a => a.finished)).then(() => {
      if (revealingMonth !== lines) return;
      revealingMonth = null;
      syncMonthActions(pendingMonth());
    });
  }
  function renderMonthBody(r, running = monthRunning) {
    const label = $('#rp-label');
    if (monthRedo && running) label.textContent = '月報重新生成中';
    else if (!W.monthPending(r)) label.textContent = '月底結算完成';
    else if (running) label.textContent = '正式結算完成・月底後續處理';
    else label.textContent = r.monthWork.error ? 'AI 失敗' : '月報還沒完成';
    $('#rp-body').innerHTML = reportHTML(r, 'h2');
    const redo = $('#rp-redo');
    if (r.monthWork?.redoBase && canRedoMonth(r, game().world)) redo.dataset.redoMonth = r.y+'-'+r.m;
    else delete redo.dataset.redoMonth;
    redo.hidden = !W.monthPending(r) && (endedGame() || !redo.dataset.redoMonth);
  }
  function refreshMonthUI(r){
    if(r&&!$('#reportpop').hidden&&$('#rp-title')?.textContent===W.ymText(r.y,r.m)+' 月報'){
      renderMonthBody(r);
      revealReport(r);
    }
    syncStopControl();
  }
  async function doMonthEnd(boundary={}){
    const ownLock=!busy;if(ownLock)lock(true,'judge');
    try {
    const month=Number.isInteger(boundary.endedMonth)?boundary.endedMonth:(st().世界.月===1?12:st().世界.月-1);
    const yEnded=Number.isInteger(boundary.endedYear)?boundary.endedYear:(month===12?st().世界.年-1:st().世界.年);
    let r=game().world.月報.find(x=>x.y===yEnded&&x.m===month),created=false;
    if(!r){
      G.mutate((s,w)=>{
        r=W.monthEnd(s,w,month,yEnded);
        if(r&&Array.isArray(r.ev)&&r.m===month){
          const broke=s.公司.資金<0; // 還款後破產：不等 AI 寫月報，直接進結局
          W.initMonthWork(r,{final:broke||!!boundary.gameEnded||s.世界.已結束===true,aiGigs:S.get('compare.gigSource')==='ai',memory:!broke&&!!+S.get('memory.summaryEvery')});
          r.adv=W.fallbackAdvice(r);r.advBy='程式';created=true;
        }
      },'month-settlement');
      if(!created){toast(resultMessage(r));return false;}
      if(!boundary.gameEnded&&!endedGame())note('── 進入 '+W.ymText(st().世界.年,st().世界.月)+'。');
    }
    if(!W.monthPending(r)){if(created&&SM.Phone.recordMonth(r.y,r.m)&&!turnCtrl?.signal.aborted)SM.Phone.sendProactive();return true;}
    showReport(r,true);
    return await processMonth(r.y,r.m);
    } finally {if(ownLock){lock(false);renderAll();}}
  }
  async function requestMonthAdvice(r, onText) {
    const g = game();
    const data = {
      團名: g.state.團體.團名, 名次: W.rankText(r.rank), 名次變化: r.rd, 粉絲: r.fans, 粉絲變化: r.fd,
      本月收入: r.inc, 口碑: r.rep, 本月大事: r.ev,
      本月正式經營紀錄: SM.Memory.operationsText(g, {y:r.y, m:r.m}, true),
      下個月回歸的對手團: r.comeback || [], 壓力最高: r.tired
    };
    const messages = [
      { role: 'system', content: '根據本月經營數據與市場動態，簡要分析團體表現，必要時提出建議。語氣客觀精簡，限 30～50 字。' },
      { role: 'user', content: JSON.stringify(data) }
    ];
    const res = await mainChat(messages, { target: 'judge', monthly: true, action: '月底：經營建議', onText });
    const advice = typeof res.text === 'string' ? res.text.trim() : '';
    if (!advice || /^(`{3}|[\[{])/.test(advice)) throw Error('AI 經營建議格式無效');
    return advice;
  }
  // 只重刷本次月報中的 AI 結果。新一回合開始後，不能回頭改動已影響遊戲的排名。
  let monthRedo = null;
  function canRedoMonth(r, world) {
    const base = r.monthWork?.redoBase, last = world.月報.at(-1);
    return base && last?.y === r.y && last.m === r.m && !W.monthPending(r) && !endedGame()
      && base.turn === (G.lastTurnInfo()?.id || '') && Array.isArray(base.teams) && Array.isArray(base.newsIds);
  }
  function redoButton(r) {
    if (!r.monthWork?.redoBase || !canRedoMonth(r, game().world)) return '';
    return `<div class="turn-tools"><button type="button" class="mbtn ghost" data-redo-month="${esc(r.y+'-'+r.m)}" ${busy?'disabled':''}>重新生成</button></div>`;
  }
  async function redoMonth(e) {
    const key = e.target.closest('[data-redo-month]')?.dataset.redoMonth;
    if (!key || busy || monthRunning || revealingMonth || pendingMonth()) return;
    const w = game().world, r = w.月報.at(-1);
    if (!r || key !== r.y+'-'+r.m || !canRedoMonth(r,w)) return;
    if (!apiReady()) { toast('請先連接 AI，再重新生成月報。'); return; }
    // 先在副本上整份重寫，全部成功才換掉原本那份。
    const copy = U.clone(r), work = copy.monthWork;
    for (const key of ['advice', 'rivals', 'gigs']) if (work.tasks[key] === 'done') work.tasks[key] = 'pending';
    delete work.rivalDraft; delete work.redoDraft;
    delete copy.rivals;
    monthRedo = { 月報:[copy], 對手:U.clone(work.redoBase.teams) };
    lock(true,'judge');
    try {
      showReport(copy, true);
      await processMonth(r.y,r.m,monthRedo);
    } finally { lock(false); renderAll(); }
  }
  $('#rp-redo').onclick = e => pendingMonth() ? resumeMonth() : redoMonth(e);
  $('#reportlist').addEventListener('click', redoMonth);
  async function processMonth(yEnded,month,redo=null){
    const reportGameId=G.currentId(),signal=turnCtrl?.signal;
    const live=()=>G.currentId()===reportGameId ? game().world.月報.find(x=>x.y===yEnded&&x.m===month) : null;
    const read=()=>redo ? (redo===monthRedo && G.currentId()===reportGameId ? redo.月報[0] : null) : live();
    monthRunning=true;
    try{
      const done=await W.runMonthTasks({read,signal,onStep:key=>{monthStage=key;refreshMonthUI(read());},run:async(key,r)=>{
        if(key==='memory'&&!+S.get('memory.summaryEvery'))return stored=>{stored.memoryDisabled=true;};
        if(!apiReady())throw Error('請先連接 AI，再重新生成月報。');
        if(key==='advice'){
          monthAdvice='';refreshMonthUI(read());
          const advice = await requestMonthAdvice(r, text => {
            const now=String(text||'').trim();
            if(signal?.aborted||/^[`\[{]/.test(now))return;
            monthAdvice=now;
            const box=$('#rp-body [data-advice-live]');if(box)box.textContent=now||'AI 正在寫…';
          });
          return stored=>{stored.adv=advice;stored.advBy='AI';};
        }
        if(key==='rivals'){
          const g = game(), w0 = g.world;
          // 重刷只取原先那批消息，且從首次判定前的數值重新計算，避免邊界值及漲跌重複累加。
          const original = redo && new Set(r.monthWork.redoBase.newsIds);
          if (redo) w0.對手已結算 = (w0.對手已結算 || []).filter(id => !original.has(id));
          const settled = new Set(w0.對手已結算 || []);
          const news = W.rivalNews(g).filter(item => original ? original.has(item.id) : !settled.has(item.id));
          const teams = redo ? redo.對手 : w0.對手, names = teams.map(row=>row[0]);
          // 每次最多四團；草稿隨月報保存，全部驗證成功才一次套用排名數值。
          let draft=(r.monthWork.rivalDraft||[]).filter(x=>names.includes(x.group));
          for(let i=0;i<teams.length;i+=4){
            if(signal?.aborted)throw new SM.API.ApiError('ABORTED');
            const batch=teams.slice(i,i+4),wanted=batch.map(row=>row[0]).filter(n=>!draft.some(x=>x.group===n));
            if(!wanted.length)continue;
            const evidence = wanted.map(name => ({ ...W.rivalEvidence(news, name), 上個月的炎上: W.lastTrouble(w0, name, yEnded, month), 網友反應: SM.Phone.publicReaction(w0, name, yEnded, month) }));
            const res=await mainChat([
              {role:'system',content:'你是偶像產業數據分析師，只根據給定團體數值、本月回歸和公開消息決定增減；業內消息（未公開）只供理解背景，業內消息不計分，不得據此調整粉絲、人氣或口碑，不得在理由中透露。每個指定團體恰好一筆，公開消息總數為零時按無公開消息小幅變動。消息前面括號是外界反應：好、普通、小炎上、中炎上、大炎上，後續跟原本那件事算同一件。上個月的炎上已經扣過分，不重複扣；但風波可能還沒過，這個月的好消息或日常消息效果會不會打折、要不要繼續掉，由你依炎上程度和網友反應判斷。網友反應是這個月提到那一團的熱門貼文和回覆，只用來看大家買不買單，不是新事件；同一則可能也提到別團，只看跟那一團有關的部分；空的就照消息判斷。只回JSON {"rivals":[{"group":"團名","fans":整數增減,"popularity":整數增減,"reputation":整數增減,"reason":"不超過40字"}]}。粉絲最多±30%，人氣口碑最多±10。不需要長篇推理。'},
              {role:'user',content:JSON.stringify({月份:W.ymText(yEnded,month),團體:batch.filter(row=>wanted.includes(row[0])).map(([name,fans,company,popularity,reputation])=>({團名:name,公司:company,粉絲:fans,人氣:popularity,口碑:reputation,本月回歸:(r.nowBack||[]).includes(name)})),消息:evidence})}
            ],{target:'judge',monthly:true,action:'月底：對手團 '+(i+1)+'–'+Math.min(i+4,teams.length)});
            const raw=SM.State.extractJson(res.text),data=raw?JSON.parse(raw):null;
            if(!Array.isArray(data?.rivals)||data.rivals.length!==wanted.length||new Set(data.rivals.map(x=>x?.group)).size!==wanted.length||!data.rivals.every(x=>x&&wanted.includes(x.group)&&['fans','popularity','reputation'].every(k=>Number.isFinite(x[k]))))throw Error('AI 給的對手團數據不完整');
            if(signal?.aborted||!read())throw new SM.API.ApiError('ABORTED');
            draft=[...draft,...data.rivals.map(x=>({group:x.group,fans:x.fans,popularity:x.popularity,reputation:x.reputation,reason:String(x.reason||'').slice(0,120)}))];
            if (redo) r.monthWork.rivalDraft = draft;
            else G.mutate((s,w)=>{const stored=w.月報.find(x=>x.y===yEnded&&x.m===month);stored.monthWork.rivalDraft=U.clone(draft);},'month-progress');
            refreshMonthUI(read());
          }
          return (stored,w)=>{
            if (!redo) {
              const newsIds = news.map(n=>n.id);
              stored.monthWork.redoBase = { teams:U.clone(w.對手), newsIds, turn:G.lastTurnInfo()?.id || '' };
              w.對手已結算 = [...new Set([...(w.對手已結算||[]), ...newsIds])];
            }
            stored.rivals = W.rivalMonth(w,draft);
            delete stored.monthWork.rivalDraft;
          };
        }
        if(key==='gigs'){
          const apply=await genGigs(true,true);if(typeof apply!=='function')throw Error('新月份通告未完成');
          return redo ? ()=>{redo.applyGigs=apply;} : (stored,w,s)=>apply(s,w);
        }
        if(key==='memory'){
          await SM.Memory.afterMonth(yEnded,month,{signal,monthly:true});
          return ()=>{};
        }
      },commit:(key,apply)=>{
        if(signal?.aborted||!read())return false;
        let ok;
        if (redo) ok = W.completeMonthTask(redo, yEnded, month, key, apply);
        else G.mutate((s,w)=>{ok=W.completeMonthTask(w,yEnded,month,key,(r,ww)=>apply(r,ww,s));},'month-progress');
        refreshMonthUI(read());return ok;
      }});
      if (done && redo) {
        const result = read();
        if (!result || !live()) return false;
        G.mutate((s,w)=>{
          const stored = w.月報.find(x=>x.y===yEnded && x.m===month);
          stored.adv = result.adv;
          stored.advBy = result.advBy;
          stored.rivals = result.rivals;
          delete stored.monthWork.redoDraft;
          w.對手 = redo.對手;
          redo.applyGigs?.(s,w);
        }, 'month-progress');
        monthRedo = null;
        toast('月報結果已更新');
      } else if (done && SM.Phone.recordMonth(yEnded,month)) SM.Phone.sendProactive();
      return done;
    }catch(err){
      if(!signal?.aborted&&read()){
        if (redo) {
          toast('AI 失敗，已保留原本的月報。' + errorText(err));
        } else {
          G.mutate((s,w)=>{const r=w.月報.find(x=>x.y===yEnded&&x.m===month);if(r?.monthWork)r.monthWork.error=errorText(err);},'month-progress');
          toast('AI 失敗：'+errorText(err));
        }
      }
      return false;
    }finally{
      monthRedo=null;monthStage=null;monthRunning=false;refreshMonthUI(live());
      if(live()&&S.get('save.autosave')){try{await SM.Save.saveSlot('auto');}catch(e){toast('月底進度自動存檔失敗，請手動存檔：'+errorText(e));}}
    }
  }
  async function resumeMonth(){
    if(busy)return;
    if(!pendingReport())return;
    if(!apiReady()){toast('請先連接 AI，再重新生成月報。');return;}
    G.mutate((s,w)=>{
      const stored=W.pendingMonth(w),work=stored.monthWork,base=work.redoBase;
      // 對手團已經算過分的話，先退回判定前的數值，才不會加兩次
      if(work.tasks.rivals==='done'&&base){
        w.對手=U.clone(base.teams);
        w.對手已結算=(w.對手已結算||[]).filter(id=>!base.newsIds.includes(id));
      }
      for(const key of ['advice','rivals','gigs'])if(work.tasks[key]==='done')work.tasks[key]='pending';
      work.error='';delete work.rivalDraft;delete work.redoBase;delete stored.rivals;
    },'month-progress');
    const r=pendingReport();
    lock(true,'judge');
    try{
      showReport(r,true);
      const done=await processMonth(r.y,r.m);
      if(done&&!turnCtrl?.signal.aborted&&endedGame())await finishBoundary({ok:true,gameEnded:true});
    }finally{lock(false);renderAll();}
  }
  const loanText = l => `本月還款 · $${fmt(l.合計)}（本金 $${fmt(l.本金)} ＋ 利息 $${fmt(l.利息)}）<br>` + (l.扣款後 < 0 ? `公司資金只剩 $${fmt(l.扣款前)}，還不出來，公司破產` : l.剩餘 ? `公司負債還剩 $${fmt(l.剩餘)}` : '公司負債已還清');
  const privateLoanText = l => l.欠繳
    ? `私人還款 · 應還 $${fmt(l.應還)}，存款不夠，連續 ${l.連續} 個月沒繳清<br>${l.已還 ? `先扣薪水或分紅 $${fmt(l.已還)}；` : ''}逾期加罰後欠 $${fmt(l.欠繳)}，銀行傳來催繳通知${l.口碑 ? `<br>討債的找上公司、被媒體爆出來，口碑 ${l.口碑}` : ''}`
    : `私人還款 · 已扣 $${fmt(l.已還)}<br>${l.剩餘 ? `私人負債還剩 $${fmt(l.剩餘)}` : '私人負債已還清'}`;
  function reportHTML(r, h) {
    const sign = v => num(v) > 0 ? '+' + fmt(v) : fmt(v);
    return `<${h} ${h === 'h2' ? 'id="rp-title"' : ''}>${W.ymText(r.y || 1, r.m)} 月報</${h}>
    <div class="rep-kpis">
      <div><span class="label">排名</span><b>${W.rankText(r.rank)}</b><span class="${r.rd == null ? (Number.isInteger(r.rank) ? 'up' : 'down') : r.rd >= 0 ? 'up' : 'down'}">${r.rd == null ? (Number.isInteger(r.rank) ? '新上榜' : Number.isInteger(r.prev) ? '跌出榜單' : '還沒上榜') : num(r.rd) > 0 ? '↑ ' + num(r.rd) : num(r.rd) < 0 ? '↓ ' + (-num(r.rd)) : '持平'}</span></div>
      <div><span class="label">粉絲</span><b>${fmt(r.fans)}</b><span class="${r.fd >= 0 ? 'up' : 'down'}">${sign(r.fd)}</span></div>
      <div><span class="label">本月收入</span><b>$${Math.round(num(r.inc) / 1000)}K</b></div>
      <div><span class="label">口碑</span><b>${num(r.rep)}</b><span class="${r.repd >= 0 ? 'up' : 'down'}">${sign(r.repd)}</span></div></div>
    ${r.loan ? `<p class="legend">${loanText(r.loan)}</p>` : ''}
    ${r.privateLoan ? `<p class="legend">${privateLoanText(r.privateLoan)}</p>` : ''}
    ${r.personalPay ? `<p class="legend">${r.personalPay.kind === 'dividend' ? '老闆分紅' : '經紀人薪資'} · ${r.personalPay.amount ? '私人帳戶入帳 $' + fmt(r.personalPay.amount) : '本月未分紅'}<br>${esc(W.payDetail(r.personalPay))}</p>` : ''}
    ${Array.isArray(r.comeback) ? `<div><h3>下個月回歸</h3><p class="legend" style="margin:6px 0 0">${r.comeback.length ? esc(r.comeback.join('、')) : '下個月沒有團體回歸'}</p></div>` : ''}
    ${Array.isArray(r.rivals) ? `<div><h3>其他團這個月</h3><ul style="line-height:1.8;margin:6px 0 0;padding-left:18px">${r.rivals.map(x => `<li>${esc(x.團)}：粉絲 ${sign(x.粉絲)}、人氣 ${sign(x.人氣)}、口碑 ${sign(x.口碑)}${x.原因 ? `（${esc(x.原因)}）` : ''}</li>`).join('') || '<li>沒有變化</li>'}</ul></div>`
      : r.monthWork?.tasks?.rivals === 'pending' ? `<div><h3>其他團這個月</h3><p class="legend" style="margin:6px 0 0">${monthRunning ? 'AI 整理中，寫好會出現在這裡。' : '還沒整理完，重新生成後會出現在這裡。'}</p></div>`
      : r.advBy ? '<div><h3>其他團這個月</h3><p class="legend" style="margin:6px 0 0">其他團的數據這個月沒有更新（沒有連上 AI，或 AI 沒有回覆）。</p></div>' : ''}
    <div><h3>本月大事</h3><ul style="line-height:1.8;margin:6px 0 0;padding-left:18px">${r.ev.map(e => `<li>${esc(e)}</li>`).join('') || '<li>這個月沒有特別的事</li>'}</ul></div>
    ${Array.isArray(r.rivalNews) ? `<div><h3>對手團動態</h3><ul style="line-height:1.8;margin:6px 0 0;padding-left:18px">${r.rivalNews.map(x => x.消息.length ? x.消息.map(n => `<li>${n.內容.includes(x.團) ? '' : `${esc(x.團)}：`}${esc(n.內容)}（${r.m}月${num(n.d)}日）</li>`).join('') : `<li>${esc(x.團)} 本月沒有公開動靜</li>`).join('')}</ul></div>` : ''}
    <div class="advice">${h === 'h2' && adviceRunning(r) ? `<b>AI 經營分析</b>　<span data-advice-live>${esc(monthAdvice || 'AI 正在寫…')}</span>` : `<b>${r.advBy === '程式' ? '經營分析（程式）' : 'AI 經營分析'}</b>　${r.adv ? esc(r.adv) : '分析中…'}`}</div>${monthWorkHTML(r)}${h === 'h2' ? '' : redoButton(r)}`;
  }
  function showReport(r, focus) {
    $('#rp-close').textContent = endedGame() ? '關閉月報' : '收下月報，進入下個月';
    renderMonthBody(r, busy);
    $('#reportpop').hidden = false;
    revealReport(r);
    syncStopControl();
    const overlay = $('#reportpop');
    overlay.scrollTop = 0;
    if (focus) (W.monthPending(r)&&!busy?$('#rp-redo'):overlay.querySelector('.popcard')).focus({preventScroll:true});
  }
  $('#rp-x').onclick = $('#rp-close').onclick = () => { $('#reportpop').hidden = true; };
  // 按視窗旁邊就收起來，月底工作照樣在背景跑。從視窗裡拖曳選字拉到外面不算
  let pressedOutside = false;
  $('#reportpop').addEventListener('pointerdown', e => { pressedOutside = e.target === e.currentTarget; });
  $('#reportpop').addEventListener('click', e => { if (pressedOutside && e.target === e.currentTarget) e.currentTarget.hidden = true; });

  // ---------- 子頁：藝人 ----------
  let detailName = null;
  function renderCards() {
    const s = st();
    $('#cards').innerHTML = Object.entries(s.成員).map(([n, m]) => `<button class="card panel" data-m="${esc(n)}"><div style="display:flex;gap:10px;align-items:center"><div class="avatar" style="background:${col(m.顏色)}">${m.頭像 ? `<img referrerpolicy="no-referrer" src="${esc(G.memberPhoto(m.頭像))}" alt="">` : esc(n.slice(-2, -1) || n[0])}</div><div><b>${esc(n)}</b><div class="legend card-where">${esc(W.locOf(s, n))}・${esc(W.actOf(s, n))}</div></div></div><span class="tag">${esc((m.定位 || [])[0] || '未定')}</span><div class="legend">「${esc(m.心聲 || '…')}」</div></button>`).join('');
  }
  function memberGigHTML(g,n){
    const rows=W.memberGigs(g.state,g.world,n);
    return rows.length?rows.map(a=>'<div class="legend" style="margin:4px 0">'+esc(W.gigWhen(g.state,a))+'｜<b>'+esc(a.name)+'</b>｜'+(a.status==='running'?'執行中':'已接取')+'</div>').join(''):'<div class="legend">目前沒有待執行通告。</div>';
  }
  // 能力：無條件捨去到兩位，還沒突破就不會先顯示下一級
  const skillText = v => String(Math.floor(num(v) * 100 + 1e-6) / 100);
  const skillHTML = m => Object.entries(m.技能).map(([k, v]) => { const g = W.gateOf(num(v));
    return `<span>${esc(k)}</span><div class="bar"><i style="width:${num(v)}%"></i></div><b>${W.levelOf(num(v))} ${skillText(v)}</b>${g ? `<small class="gate">正在突破，離 ${g.next} 還差 ${Math.ceil((g.goal - num(v)) * 100 - 1e-6) / 100}</small>` : ''}`; }).join('');
  function renderDetail() {
    const s = st(); if (!detailName || !s.成員[detailName]) detailName = Object.keys(s.成員)[0];
    const n = detailName, m = s.成員[n], di = W.dayIdx(s);
    $('#detail').innerHTML = `<div style="display:flex;flex-direction:column;gap:10px">
      <div class="portrait${m.頭像 ? ' has-img' : ''}" style="background:linear-gradient(160deg,${col(m.顏色)},#1b1838)">${m.頭像 ? `<img referrerpolicy="no-referrer" src="${esc(G.memberPhoto(m.頭像))}" alt="">` : ''}<span>${esc((m.定位 || []).join('・') || '未定')}</span><b class="pn">${esc(n)}</b></div>
      <label class="ctrl"><span class="label">主要定位</span><select id="possel">${[...new Set([...POS, ...(m.定位 || [])])].map(p => `<option ${p === (m.定位 || [])[0] ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
      <div class="thought">${esc(m.心聲 || '（還沒有心聲）')}</div></div>
      <div style="display:flex;flex-direction:column;gap:14px;min-width:0">
        <div><h3>能力</h3><div class="stats" style="margin-top:8px">${skillHTML(m)}</div></div>
        <div><h3>狀態</h3><div class="stats" style="margin-top:8px"><span>體力</span><div class="bar"><i style="width:${num(m.體力)}%"></i></div><b>${num(m.體力)}</b><span>壓力</span><div class="bar st"><i style="width:${Math.min(100, num(m.壓力))}%;background:var(--bad)"></i></div><b>${num(m.壓力)}</b><span>好感</span><div class="bar"><i class="${num(m.好感度) < 0 ? 'neg' : ''}" style="width:${Math.min(100, Math.abs(num(m.好感度)))}%"></i></div><b>${Math.round(num(m.好感度))}</b></div></div>
        ${m.人設 || m.關係 || (m.個性 || []).length ? `<div class="legend">${esc([m.人設, SM.State.relationLabel(m.關係), (m.個性 || []).join('、')].filter(Boolean).join('｜'))}</div>` : ''}
        <div><h3>已接取通告（日期及時段）</h3>${memberGigHTML(game(),n)}</div>
        <div><h3>這週行程</h3><div class="tablewrap" style="margin-top:8px"><table class="sched mini"><thead><tr><th></th>${W.DAYS.map((d, i) => `<th class="${i === di ? 'today' : ''}">${d}</th>`).join('')}</tr></thead><tbody>${W.SLOTS.map((t, k) => `<tr><td>${t}</td>${W.DAYS.map((_, i) => `<td class="${i === di ? 'today' : ''}">${esc(cellInfo(s, n, i, k, true).text)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><button class="mbtn ghost" type="button" id="editplan" style="margin-top:8px">改行程</button></div>
      </div>`;
    $('#possel').onchange = e => { if (busy || rejectEnded()) return; G.mutate(s2 => { const l = s2.成員[n].定位 || []; s2.成員[n].定位 = [e.target.value, ...l.filter(x => x !== e.target.value)]; }); renderAll(); toast(`${n} 的定位改為 ${e.target.value}`); };
    $('#editplan').onclick = () => { planWho = n; picked.clear(); $('#nav [data-view="schedule"]').click(); };
  }
  // ---------- 子頁：行程 ----------
  const dayResultHTML = d => d?.rows?.length ? `<h3>上一天的結果（${num(d.month)}月${num(d.date)}日）</h3>` + d.rows.map(r => `<div class="legend" style="margin:4px 0"><b>${esc(r.成員)}</b>｜${esc(r.行程)}｜${esc(r.結果)}</div>`).join('') : '';
  // 行程表：左邊選格子，右邊挑活動。planWeek：只改這週；不勾就是每週固定
  let planWho = '', planWeek = false, planSongId = '', songBy = ''; const picked = new Set();
  const ACT_GROUPS = [['培訓', 'train', ['舞蹈練習', '聲樂練習']], ['公司活動', 'work', ['創作', '直播', '公司會議']], ['作品製作', 'song', ['錄音']], ['休息', 'rest', ['休息', '自由活動']]];
  const ACT_EFFECT = { 舞蹈練習: '舞蹈', 聲樂練習: '歌唱', 錄音: '歌唱、歌曲進度', 創作: '創作、歌曲進度', 直播: '人氣', 公司會議: '不加能力', 休息: '壓力 ↓ 體力 ↑', 自由活動: '自己安排' };
  const groupOf = act => ACT_GROUPS.find(g => g[2].includes(act))?.[1] || 'rest';
  // 某一格現在的樣子：這週會顯示通告和已經過去的格子，每週固定只顯示固定行程
  function cellInfo(s, name, day, k, week) {
    const m = s.成員[name], d = W.dateOf(s), passed = week && W.cellPassed(s, day, k);
    const gig = week && d && W.weekGig(s, game().world, name, d.day - W.dayIdx(s) + day);
    if (gig) return { text: '通告', kind: 'gig', locked: true, passed, title: `${gig.name}（${gig.slot}）` };
    const act = week ? W.actAt(s, m, day, k) : W.planAct(m, day, k);
    const song = week && W.songOf(game().world, W.songAt(s, m, day, k));
    return { text: song ? `錄《${song.名}》` : act, kind: groupOf(act), locked: passed, passed, title: song ? `錄《${song.名}》` : '' };
  }
  function renderSched() {
    const s = st(), di = W.dayIdx(s), names = Object.keys(s.成員), all = !names.includes(planWho), who = all ? names : [planWho], m = s.成員[planWho];
    if (all) planWho = '';
    $('#plan-who').innerHTML = ['', ...names].map(n => `<button type="button" data-who="${esc(n)}" aria-pressed="${n === planWho}">${esc(n || '全團')}</button>`).join('');
    $('#plan-scope').innerHTML = [[false, '每週固定'], [true, '只改這週']].map(([v, t]) => `<button type="button" data-week="${v ? 1 : ''}" aria-pressed="${v === planWeek}">${t}</button>`).join('');
    const tired = who.map(n => ({ n, ...W.streakOf(s, game().world, n) })).filter(x => x.next);
    $('#plan-name').innerHTML = esc(all ? '全團一起排。大家不一樣的格子會寫「各自安排」。' : `${planWho}｜體力 ${num(m.體力)}　壓力 ${num(m.壓力)}`) + tired.map(x => `<br><b class="over">${esc(x.n)}已連續工作 ${x.days} 天，今天再工作壓力會多加 ${x.next}</b>`).join('');
    const info = (i, k) => { const list = who.map(n => cellInfo(s, n, i, k, planWeek)), open = list.filter(c => !c.locked);
      if (list.every(c => c.text === list[0].text)) return { ...list[0], locked: !open.length };
      return { text: '各自安排', kind: 'mixed', locked: !open.length, passed: list[0].passed, title: who.map((n, x) => `${n}：${list[x].text}`).join('、') }; };
    const cell = (i, k) => { const c = info(i, k), key = `${i}-${k}`; if (c.locked) picked.delete(key);
      return `<td class="${i === di ? 'today' : ''}"><button type="button" class="slot ${c.kind}${c.passed ? ' passed' : ''}" data-cell="${key}" aria-pressed="${picked.has(key)}" title="${esc(c.title)}"${c.locked ? ' data-locked="1" disabled' : ''}>${esc(c.text)}</button></td>`; };
    // 一天排了幾小時工作；全團看最多的那位
    const hours = i => Math.max(...who.map(n => W.SLOTS.reduce((sum, _, k) => { const c = cellInfo(s, n, i, k, planWeek); return sum + (['train', 'work', 'song'].includes(c.kind) ? W.SLOT_HOURS[k] : 0); }, 0)));
    $('#sched').innerHTML = `<thead><tr><th></th>${W.DAYS.map((d, i) => `<th class="${i === di ? 'today' : ''}"><button type="button" class="pickline" data-day="${i}">${d}</button></th>`).join('')}</tr></thead><tbody>${W.SLOTS.map((t, k) => `<tr><th><button type="button" class="pickline" data-slot="${k}">${t}<small>${W.SLOT_HOURS[k]} 小時</small></button></th>${W.DAYS.map((_, i) => cell(i, k)).join('')}</tr>`).join('')}
      <tr class="sum"><th>工作時數</th>${W.DAYS.map((_, i) => { const h = hours(i), o = W.overtimeOf(h), gig = info(i, 0).kind === 'gig'; return `<td class="${i === di ? 'today' : ''}">${gig ? '通告日' : h + ' 小時'}${o ? `<small class="over">壓力 +${o}</small>` : ''}</td>`; }).join('')}</tr></tbody>`;
    // 錄音要選一首 Demo 完成的歌，只排這一週
    const world = game().world, ready = (world.歌曲 || []).filter(x => who.some(n => !W.songIssue(world, x.id, n)));
    if (!ready.some(x => x.id === planSongId)) planSongId = ready.at(-1)?.id || '';
    const recordHTML = !ready.length ? '<p class="legend">還沒有可以錄的歌。先排創作，寫完 Demo 就能錄。</p>' : !planWeek ? '<p class="legend">錄音只排這一週，先切到「只改這週」。</p>'
      : `<select id="plan-song" aria-label="要錄哪一首歌">${ready.map(x => `<option value="${esc(x.id)}"${x.id === planSongId ? ' selected' : ''}>${esc(x.名)}</option>`).join('')}</select>`;
    $('#plan-acts').innerHTML = `<p class="legend">${picked.size ? `已選 ${picked.size} 格，挑一個活動` : '先點格子，可以選好幾格'}</p>` + ACT_GROUPS.map(([label, kind, acts]) => `<h4>${label}</h4>${kind === 'song' ? recordHTML : ''}${acts.map(a => `<button type="button" class="act ${kind}" data-act="${a}"${picked.size && (kind !== 'song' || (ready.length && planWeek)) ? '' : ' data-locked="1" disabled'}><b>${a}</b><small>${ACT_EFFECT[a]}</small></button>`).join('')}`).join('');
    $('#plan-copy').hidden = all;
    $('#sched-rule').textContent = '每過一個時段就照表結算，過去的不會再變。工作超過 6 小時壓力會增加，做越久效率越低。你沒去看，大家也會照做；去看的話，進步快慢看當天表現。連續工作 7 天以上，每天壓力會再多加一點，休息一天就重來。通告那天整天不排其他事。綜藝、拍攝、演出這些工作要接通告，或在劇情裡爭取。';
    renderSongs();
    $('#day-result').innerHTML = dayResultHTML(game().world.行程結算);
    $('#scheduled-gigs').innerHTML='<h3>正式通告行程（日期及時段）</h3>'+names.map(n=>'<div style="margin-top:10px"><b>'+esc(n)+'</b>'+memberGigHTML(game(),n)+'</div>').join('');
    const redraw = () => { renderSched(); syncWorkControls(); };
    const toggle = keys => { const open = keys.filter(k => !$(`#sched [data-cell="${k}"]`)?.dataset.locked), on = open.every(k => picked.has(k)); open.forEach(k => on ? picked.delete(k) : picked.add(k)); redraw(); };
    $$('#plan-who button').forEach(b => { b.onclick = () => { planWho = b.dataset.who; picked.clear(); redraw(); }; });
    $$('#plan-scope button').forEach(b => { b.onclick = () => { planWeek = !!b.dataset.week; picked.clear(); redraw(); }; });
    $$('#sched .slot').forEach(b => { b.onclick = () => toggle([b.dataset.cell]); });
    $$('#sched [data-day]').forEach(b => { b.onclick = () => toggle([0, 1, 2].map(k => `${b.dataset.day}-${k}`)); });
    $$('#sched [data-slot]').forEach(b => { b.onclick = () => toggle(W.DAYS.map((_, i) => `${i}-${b.dataset.slot}`)); });
    $$('#plan-acts [data-act]').forEach(b => { b.onclick = () => { if (busy || rejectEnded()) return; const act = b.dataset.act, cells = [...picked].map(k => k.split('-').map(Number)); picked.clear();
      if (act === '錄音') { const id = planSongId, names = who.filter(n => !W.songIssue(game().world, id, n)); G.mutate((s2, w) => names.forEach(n => W.planSong(s2, w, n, cells, id))); renderAll(); toast(`${names.join('、')} ${cells.length} 格 → 錄《${W.songOf(game().world, id)?.名}》`); return; }
      G.mutate(s2 => who.forEach(n => W.setPlan(s2, n, cells, act, planWeek))); renderAll(); toast(`${planWho || '全團'} ${cells.length} 格 → ${act}`); }; });
  }
  // 歌曲清單：還沒錄完的在上面，錄完的收起來
  function renderSongs() {
    const w = game().world, names = Object.keys(st().成員), all = [...(w.歌曲 || [])].reverse(), writers = [...new Set(all.map(x => x.作者))];
    if (!writers.includes(songBy)) songBy = '';
    const list = all.filter(x => !songBy || x.作者 === songBy), day = d => `${d.month}月${d.date}日`;
    const row = x => { const pct = Math.floor(x.完成 ? W.recorded(x) : x.進度), sung = W.recordQuality(x);
      return `<div class="song"><div class="songtop"><input type="text" maxlength="30" value="${esc(x.名)}" data-song-name="${esc(x.id)}" aria-label="歌名"><span class="tag">${W.songStatus(x)}</span></div>
        <div class="legend">${esc(x.作者)}${x.來源 === '外部' ? '提供' : '寫的'}${x.協作?.length ? `・和${esc(x.協作.join('、'))}一起` : ''}・${day(x.開始)}${x.來源 === '外部' ? '拿到' : '開始'}${x.完成 ? `・${day(x.完成)}寫完・作品 ${x.品質} 分` : ''}${sung ? `・演唱 ${sung.toFixed(1)} 分` : ''}${x.錄完 ? `・${day(x.錄完)}錄完・${esc(x.演唱.join('、'))}` : ''}</div>
        ${x.錄完 ? '' : `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${x.完成 ? '錄音' : '創作'}進度"><i style="width:${pct}%"></i></div><small>${x.完成 ? '錄音' : '創作'} ${pct}%</small>`}
        ${x.完成 && !x.錄完 ? `<div class="singers"><span class="legend">演唱</span>${[...new Set([...names, ...x.演唱])].map(n => { const r = x.錄音[n], on = x.演唱.includes(n); return `<button type="button" class="chip" data-singer="${esc(n)}" data-song="${esc(x.id)}" aria-pressed="${on}">${esc(n)}${r ? ` ${Math.floor(r.進度)}%` : ''}</button>`; }).join('')}${x.演唱.length && W.recorded(x) >= 100 ? `<button type="button" class="mbtn" data-song-done="${esc(x.id)}">確認完成</button>` : ''}</div>` : ''}<input type="text" class="songnote" maxlength="80" value="${esc(x.備註 || '')}" data-song-note="${esc(x.id)}" placeholder="備註：風格、用途、小故事" aria-label="備註"></div>`; };
    const open = list.filter(x => !x.錄完), done = list.filter(x => x.錄完), was = $('#songs details')?.open;
    $('#songs').innerHTML = `<div class="songhead"><h3>歌曲</h3>${writers.length > 1 && all.length > 6 ? `<select id="song-by" aria-label="看誰寫的歌"><option value="">全部</option>${writers.map(n => `<option${n === songBy ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>` : ''}</div>`
      + (open.map(row).join('') || `<p class="legend">${all.length ? '沒有進行中的歌。' : '還沒有歌。排創作就會開始寫第一首。'}</p>`)
      + (done.length ? `<details${was ? ' open' : ''}><summary>錄音完成的歌（${done.length} 首）</summary>${done.map(row).join('')}</details>` : '');
    if ($('#song-by')) $('#song-by').onchange = e => { songBy = e.target.value; renderSongs(); syncWorkControls(); };
    $$('#songs [data-song-name]').forEach(e => { e.onchange = () => { if (busy || rejectEnded()) return; G.mutate((s, w2) => W.renameSong(w2, e.dataset.songName, e.value)); renderAll(); }; });
    $$('#songs [data-song-note]').forEach(e => { e.onchange = () => { if (busy || rejectEnded()) return; G.mutate((s, w2) => W.noteSong(w2, e.dataset.songNote, e.value)); }; });
    $$('#songs [data-song-done]').forEach(b => { b.onclick = () => { if (busy || rejectEnded()) return; G.mutate((s, w2) => W.finishSong(s, w2, b.dataset.songDone)); renderAll(); }; });
    $$('#songs [data-singer]').forEach(b => { b.onclick = () => { if (busy || rejectEnded()) return; const n = b.dataset.singer, id = b.dataset.song, on = b.getAttribute('aria-pressed') !== 'true';
      G.mutate((s, w2) => { if (W.setSinger(w2, id, n, on) && !on) W.dropSong(s, n, id, -1, -1); }); renderAll(); }; });
    if ($('#plan-song')) $('#plan-song').onchange = e => { planSongId = e.target.value; };
  }
  $('#plan-clear').onclick = () => { if (busy || rejectEnded()) return;
    if (!window.confirm(planWeek ? '這週還沒過的格子都改成自由活動，確定嗎？' : '每週固定的行程全部改成自由活動，確定嗎？')) return;
    G.mutate(s => (planWho ? [planWho] : Object.keys(s.成員)).forEach(n => W.setPlan(s, n, W.DAYS.flatMap((_, i) => [0, 1, 2].map(k => [i, k])), '自由活動', planWeek))); picked.clear(); renderAll(); };
  $('#plan-copy').onclick = () => { if (busy || rejectEnded() || !planWho) return;
    if (!window.confirm(`全團都改成跟${planWho}一樣的行程，確定嗎？`)) return;
    G.mutate(s => { const from = U.clone(s.成員[planWho]), week = planWeek; Object.keys(s.成員).filter(n => n !== planWho).forEach(n => W.DAYS.forEach((_, i) => [0, 1, 2].forEach(k => W.setPlan(s, n, [[i, k]], week ? W.baseAt(s, from, i, k) : W.planAct(from, i, k), week)))); }); picked.clear(); renderAll(); toast(`全團已套用${planWho}的行程`); };
  function syncWorkControls() {
    const monthBlocked = pendingMonth();
    const stop = busy || endedGame() || monthBlocked;
    $$('#detail select,#detail #editplan,#v-schedule button,#v-schedule select,#v-schedule input,#giglist button,#giglist input,#gig-gen,#jumpend').forEach(e=>{e.disabled=stop;});
    $$('#giglist [data-date-disabled="true"],#v-schedule [data-locked]').forEach(e=>{e.disabled=true;});
    $$('.opt,.say input,#regen').forEach(e=>{e.disabled=stop;});
    $$('#detail select,#detail #editplan,#v-schedule button,#v-schedule select,#v-schedule input,#giglist button,#giglist input,#gig-gen,#jumpend,.opt,.say input,#regen').forEach(e=>busyTip(e,busy&&e.disabled));
    syncConflictControls(monthBlocked);
    syncStopControl(monthBlocked);
  }
  // 只恢復本次請求額外加上的鎖；保留原本不可用的控制項。
  // 設定齒輪、經紀人頭像與小手機入口不鎖：生成中也能打開；設定裡的讀檔、存檔、刪檔、匯入、清除與經紀人設定儲存按鈕照樣鎖住。
  const conflictSelector = '#map [data-loc],#map [data-loc-act],#map [data-map-buy],#contract-partners button,#log [data-branch],#log [data-del-floor],#delmode,#err-retry,#activity-retry,#err-api,#jumpyear,#speed,#mode,#manager-settings-form [type="submit"],.drawer [data-slot-load],.drawer [data-slot-save],.drawer [data-slot-del],.drawer #sm-import,.drawer #sm-clear-all, .drawer [data-test-jump],.drawer #sm-mem-run,.drawer [data-mem-save],.drawer #sm-summary-save,[data-ending-generate],[data-ending-replay]';
  function syncConflictControls(monthBlocked = pendingMonth()) {
    $$(conflictSelector).forEach(e => {
      const paused=monthBlocked&&!e.matches('.drawer [data-slot-load],.drawer [data-slot-save],.drawer [data-slot-del],.drawer #sm-import,.drawer #sm-clear-all');
      const blocked=busy||paused;
      if (blocked && !e.disabled) { e.dataset.smRequestLock = '1'; e.disabled = true; }
      else if (!blocked && e.dataset.smRequestLock) { delete e.dataset.smRequestLock; e.disabled = false; }
      busyTip(e, blocked && !!e.dataset.smRequestLock, paused && !busy);
    });
  }
  // 生成中被鎖住的按鈕：滑鼠移上去提示原因；解鎖時換回原本的提示
  const BUSY_TIP = '正文正在生成中，請耐心等候~';
  function busyTip(e, on, paused = false) {
    if (on) { if (e.dataset.smTip === undefined) e.dataset.smTip = e.getAttribute('title') ?? ''; e.title = monthRunning?'月底處理中，完成後即可操作。':paused?'月報還沒完成，請先重新生成月報。':BUSY_TIP; }
    else if (e.dataset.smTip !== undefined) { e.title = e.dataset.smTip; delete e.dataset.smTip; }
  }
  function linkedActivity(g,x) {
    if (x.id == null) return null;
    return Object.values(g.world.活動紀錄 || {}).find(a=>a && a.gigId === x.id && ['planned','running','settled','cancelled'].includes(a.status)) || null;
  }
  function gigStatus(g,x) {
    const a = linkedActivity(g,x);
    const record=g.world.通告紀錄?.[x.id];
    const fact=SM.Contracts.attendance(g.state,g.world,record);if(fact)return fact.status==='running'?'進行中':fact.type+(fact.status==='settled'?(g.world.事件紀錄?.[fact.eventId]?.automatic?'・逾期自動結算':'・危機已結算'):'・剩 '+SM.Contracts.crisisDaysLeft(g.state,g.world,record)+' 天可處理');
    if (a && a.status==='settled') return record?.payment?.tailPaid ? '已完成 '+(record.completion?.grade||'')+' 級，尾款已入帳' : '已完成，尾款尚未入帳';
    if (a && a.status==='cancelled') return record?.payment?.closed?'已取消／缺席，帳務已結算':'已取消，退款尚未處理';
    if (a && a.status==='running') return '進行中，尚未結算';
    return x.done || a ? ['已接取', x.done || '等候執行'].join('，') : '尚未接取';
  }
  const GIG_HOURS = 4; // 一場通告佔一個時段，約半天（暫定）
  function executeGig(gi, opts) {
    if (busy || rejectEnded()) return;
    const g=game(), x=g.world.通告[gi], a=x && linkedActivity(g,x);
    if (!activityReady() || !a || a.status!=='planned' || !Array.isArray(a.members) || !a.members.length || typeof a.type!=='string' || typeof a.officialShow!=='boolean') { toast('這個通告的資料不完整（可能是舊存檔接的），沒辦法執行。'); return; }
    const rec=g.world.通告紀錄?.[x.id];
    if (!SM.Contracts.controls(g.state,g.world,rec).execute) { toast('僅能在通告當天執行：' + W.gigWhen(g.state, x)); return; }
    if(W.SLOTS.indexOf(g.state.世界.時段)>W.SLOTS.indexOf(a.slot)&&!window.confirm('已經過了預定時段，現在執行會算遲到，尾款會被扣。確定要執行嗎？'))return;
    return startActivity({type:a.type,members:[...a.members],hours:GIG_HOURS,day:g.state.世界.年內日,slot:g.state.世界.時段,gigId:x.id,officialShow:a.officialShow}, opts);
  }
  // 危機處理沿用原通告區與劇情；不公開機率及骰點。
  const crisisActions={apology:'誠懇道歉（公關、口才）',schedule:'協商調整行程（企劃、談判）',compensate:'提出商務補償（談判、魅力）',evidence:'提供相關證明（公關、口才）',negotiate:'協商違約條款（談判、口才）',custom:'自行輸入',none:'不採取額外措施'};
  function contractResultHTML(e){
    if(e.type==='解除封殺')return '<b>經營結算</b><div>'+esc(e.member)+'：'+(e.passed?'協商成功，下次合作酬勞打8折':'協商未成功，原期限維持')+'</div>';
    return '<b>經營結算｜'+esc(e.type)+'</b>'+(e.name?'<div>通告：'+esc(e.name)+'</div>':'')+(Number.isFinite(e.fundsAfter)?'<div>公司資金 $'+fmt(e.fundsBefore)+' → $'+fmt(e.fundsAfter)+'</div>':'')+(e.originalMembers?.length?'<div>原合約成員：'+esc(e.originalMembers.join('、'))+'</div>':'')+'<div>'+esc((e.members||[]).join('、'))+'</div><div>處理結果：'+(e.action==='none'?'未進行額外檢定':e.passed?'成功':'未成功')+'｜退款 $'+fmt(e.refund||0)+'｜違約金 $'+fmt(e.penalty||0)+'</div><div>人氣扣除：'+(e.loss||0)+'｜合作方好感度 '+esc(e.favorBefore)+' → '+esc(e.favorAfter)+'</div><div>'+(e.closed?'合約已結束':'剩餘出席：'+esc((e.remaining||[]).join('、'))+'｜評級上限 '+esc(e.cap||'S'))+(e.rate?'｜尾款另扣 '+esc(e.rate)+'%':'')+'</div><div>負面新聞：'+(e.news?'已觸發':'未觸發')+'｜封殺：'+(e.blacklisted?.length?esc(e.blacklisted.join('、'))+'（'+e.duration+'天）':e.discounted?.length?'下次合作8折':'無')+'</div>';
  }
  function settlementHTML(j){
    const panel=html=>'<div class="panel legend" style="padding:10px">'+html+'</div>';
    let html=j.contract?panel(contractResultHTML(j.contract)):'';
    for(const e of j.settlements||[]){
      if(e.kind==='song'){html+=panel('<b>歌曲｜《'+esc(e.name)+'》</b><div>'+esc(e.text)+'</div>');continue;}
      if(['talk','working','offer','accepted','declined'].includes(e.kind)){html+=panel('<b>'+({talk:'洽談中',working:'進行中',offer:'談成新工作',accepted:'接下工作',declined:'已取消'}[e.failed?'':e.kind]||'還沒接成')+'｜'+esc(e.name)+'</b><div>'+[e.members.join('、'),e.type,e.when,e.pay==null?'':e.kind==='talk'?'對方開價 $'+fmt(e.pay):'酬勞 $'+fmt(e.pay)].filter(Boolean).map(esc).join('｜')+'</div>'+(e.kind==='offer'?'<div>'+esc(e.note||'要不要接由你決定，可以直接打字，或到「本月通告」按。')+'</div>':e.deposit?'<div>訂金 $'+fmt(e.deposit)+' 已入帳</div>':''));continue;}
      let body='<b>'+esc(e.kind==='activity'?'活動結算｜'+(e.name||e.type):'事件結算｜'+e.type)+'</b><div>'+esc((e.members||[e.member]).filter(Boolean).join('、'))+'｜已結算</div>';
      if(e.payment?.spot&&e.completion)body+='<div>完成評級 '+esc(e.completion.grade)+'｜'+(e.payment.total||e.payment.later?'收到 $'+fmt(e.payment.total)+(e.payment.later?'｜還有 $'+fmt(e.payment.later)+' 約 '+num(e.payment.dueDays)+' 天後付':''):'沒有酬勞')+'</div>';
      else if(e.payment?.tailPaid&&e.completion)body+='<div>完成評級 '+esc(e.completion.grade)+'｜尾款 $'+fmt(e.payment.tail)+'｜獎金 $'+fmt(e.payment.bonus)+'｜實收 $'+fmt(e.payment.total)+'</div>';
      for (const d of e.completion?.details || []) {
        if (d.fitBonus) body+='<div>'+esc(d.member)+'｜定位適配 +'+d.fitBonus+' 分（上限 10 分）</div>';
      }
      body+=(e.notes||[]).map(x=>'<div>'+esc(x)+'</div>').join('');
      if(e.refundStatus==='pending')body+='<div>退款尚待確認</div>';
      body+=(e.changes||[]).map(a=>'<div>'+esc(a.path)+'：'+esc(a.before)+' → '+esc(a.after)+'</div>').join('');
      body+=(e.warnings||[]).map(x=>'<div>'+esc(x)+'</div>').join('');
      html+=panel(body);
    }
    for(const e of j.incidents||[])html+=panel('<b>事件結果｜'+esc(e.type)+'</b><div>'+esc(e.member)+(e.title?'｜獲得稱號「'+esc(e.title)+'」':'')+'</div>');
    return html;
  }
  function crisisDialog(title,body,submit){
    const dlg=$('#contract-crisis'); if(!dlg)return;
    if(dlg.open)dlg.close();
    dlg.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><b>'+esc(title)+'</b><button type="button" class="mbtn ghost" data-crisis-close>關閉</button></div><form id="crisis-form" style="display:flex;flex-direction:column;gap:12px;margin-top:12px">'+body+'<button class="mbtn" type="submit">確認處理</button></form>';
    dlg.querySelector('[data-crisis-close]').onclick=()=>dlg.close();
    dlg.querySelector('form').onsubmit=e=>{e.preventDefault();if(busy||rejectEnded())return;submit(new FormData(e.currentTarget),dlg);};
    dlg.showModal();
  }
  function pendingGigEvent(gi,type) {
    if(busy||rejectEnded())return;
    const g=game(),x=g.world.通告[gi],a=x&&linkedActivity(g,x),gig=x&&g.world.通告紀錄?.[x.id];
    if(!a||!gig?.contract){toast('這筆通告沒有可處理的新合約；舊資料不補造帳務。');return;}
    const fact=SM.Contracts.attendance(g.state,g.world,gig),control=SM.Contracts.controls(g.state,g.world,gig);
    if(type==='取消'?!control.cancel:!control.crisis||fact?.type!==type){toast('目前不可處理這項事件');return;}
    const all=type!=='取消',affected=all?fact.members:a.members;
    const body='<div class="legend">'+esc(gig.n)+'｜'+esc(W.gigWhen(g.state,x))+'｜合約 $'+fmt(gig.contract.pay)+'｜訂金 $'+fmt(gig.payment.deposit)+'</div>'+(all?'<div class="legend">剩 '+SM.Contracts.crisisDaysLeft(g.state,g.world,gig)+' 天；逾期將以不處理自動結算。</div>':'')+
      '<fieldset style="min-width:0;border:0;padding:0"><legend>受影響成員</legend>'+affected.map(n=>'<label style="display:block;margin:5px 0"><input type="checkbox" name="members" value="'+esc(n)+'" checked'+(all?' disabled':'')+'>'+esc(n)+(gig.contract.required.includes(n)?'（指定成員）':'')+'</label>').join('')+'</fieldset>'+
      (type==='取消'?'<label>取消原因 <select name="cause"><option value="player">我方主動取消</option><option value="partner">合作方主動取消</option><option value="force">生病或不可抗力</option></select></label>':'')+
      '<label>事件經過／證明（可補充，特殊取消原因須填）<textarea name="facts" rows="3" style="display:block;width:100%;box-sizing:border-box"></textarea></label>'+
      '<fieldset style="min-width:0;border:0;padding:0"><legend>應對方式</legend>'+Object.entries(crisisActions).map(([k,v])=>'<label style="display:block;margin:5px 0"><input type="radio" name="action" value="'+k+'" '+(k==='apology'?'checked':'')+'>'+esc(v)+'</label>').join('')+'</fieldset>'+
      '<label>自訂行動（選自行輸入時填寫）<textarea name="custom" rows="2" style="display:block;width:100%;box-sizing:border-box"></textarea></label>'+
      '<div class="legend">'+(type==='取消'?'可能退款、支付違約金或調整合約；指定成員取消須合作方決定。':type==='遲到'?'評級最高B，尾款可能扣10～20%，有負面新聞風險。':'可能退款、賠償、人氣下降、負面新聞及封殺。')+'</div>';
    crisisDialog('通告危機處理｜'+type,body,(form,dlg)=>{
      const members=all?affected:form.getAll('members'),action=form.get('action'),cause=form.get('cause')||'player',facts=String(form.get('facts')||'').trim(),custom=String(form.get('custom')||'').trim();
      if(!members.length||(type==='取消'&&cause!=='player'&&!facts)||(action==='custom'&&!custom)){toast('請填寫成員、事件經過與應對方式');return;}
      if(cause==='partner'&&members.length!==a.members.length){toast('合作方取消需選全部成員');return;}
      dlg.close();closeSheet();return performCrisis({gigId:gig.id,type,members,cause,facts,action,custom});
    });
  }
  async function performCrisis(req){
    if(busy||rejectEnded())return;
    const g=game(),gig=g.world.通告紀錄?.[req.gigId];
    if(!gig?.contract)return;
    const fact=SM.Contracts.attendance(g.state,g.world,gig),baseAssessment=SM.Contracts.confirmedAssessment(g.state,g.world,req);
    if(!apiReady()&&!baseAssessment){activityFailure('此特殊原因或自訂應對須連接 AI 判定；可改用固定應對方式。');return;}
    showError(null);
    lock(true,'judge');
    let id=null,committed=false;
    try{
      const recent=g.turns.filter(t=>t.status==='done').slice(-12).map(t=>({input:t.input,narrative:t.narrative}));
      let a=baseAssessment,usedFallback=false;
      try {
      // 已知事實且玩家選定固定應對時，直接使用核心規則，不讓 AI 成為結算前置條件。
      if(!a){
      const res=await mainChat([{role:'system',content:'你是遊戲危機事實判定者，只輸出JSON。玩家敘述不等於已發生的事，依已保存劇情確認。不可自行計算金額、機率或成功結果。回覆 {confirmed:true或false,arrival:"lateWithinSlot或missedSlot",confirmedForce:布林,confirmedPartner:布林,evidence:"實際依據",apology:布林,replacement:布林,action:"apology/schedule/compensate/evidence/negotiate/none",modifier:整數-20到20,penaltyRate:整數20到30,lateRate:整數10到20,loss:整數1到3(缺席3到5)}。遲到／缺席若有正式 attendance 紀錄，以該事實為準，不可否定；玩家已在操作視窗確認我方主動取消（type=取消、cause=player）時，就是有效取消指令，confirmed=true，不要求劇情已先寫出取消。不可抗力或合作方主動取消需實際劇情證據，不得自行編造。自訂行動映射到合法類型；固定選項維持原選擇。replacement僅表示指定成員取消時合作方接受其餘人替代。apology僅在妥善道歉時為真。'},{role:'user',content:JSON.stringify({request:req,gig,date:W.dateOf(g.state),slot:g.state.世界.時段,attendance:fact,manager:g.state.經紀人,affected:Object.fromEntries(req.members.map(n=>{const {頭像,顏色,...member}=g.state.成員[n];return [n,member];})),recent})}],{target:'judge'});
      const raw=SM.State.extractJson(res.text);a=raw&&JSON.parse(raw);
      if(!U.isObj(a))throw Error('事件判定格式無效，沒有扣款或檢定');
      }
      } catch(e) {
        if(turnCtrl?.signal.aborted||!baseAssessment)throw e;
        a=baseAssessment;usedFallback=true;
      }
      // 玩家按下確認就是我方主動取消的授權；其他危機仍須事實判定。
      if(fact?.status==='pending'&&fact.type===req.type){a.confirmed=true;a.arrival=req.type==='遲到'?'lateWithinSlot':'missedSlot';}
      else if(!(req.type==='取消'&&req.cause==='player')&&a.confirmed!==true)throw Error('事件事實未確認，沒有扣款或檢定');
      if(G.currentId()!==g.id||endedGame())return;
      if(req.action!=='custom')a.action=req.action;
      if(req.type==='缺席'&&a.arrival!=='missedSlot')throw Error('尚未確認整個時段缺席');
      const live=game();const r=SM.Contracts.resolve(live.state,live.world,req,a);
      if(!resultOK(r))throw Error(resultMessage(r));
      id=G.startTurn(req.type+'「'+gig.n+'」：'+req.members.join('、')+'；'+(req.action==='custom'?req.custom:crisisActions[req.action]));
      await finishCrisisTurn(id,r,req.facts);
      committed=true;
      if(usedFallback||baseAssessment)toast('已依程式確認的事實與既有核心規則完成危機結算。');
    }catch(e){const last=G.lastTurnInfo();if(id&&last?.id===id&&last.status==='done'){toast('危機已結算，保留正式結果。');}else{if(id&&!committed&&last?.id===id)G.rollbackLastTurn();if(turnCtrl?.signal.aborted)toast('已停止，通告及款項未變更。');else activityFailure('危機未結算：'+errorText(e)+'。原通告及成員資料保留。',()=>performCrisis(req));}}
    finally{lock(false);renderAll();}
  }
  async function finishCrisisTurn(id,r,facts){
    const visible=SM.Contracts.publicResult(r.event);
    // 確認後先保存唯一結果；AI 失敗也不重新擲骰。
    const fallback='你完成了這次協商與事件處理。'+(visible.action==='none'?'未採取額外措施。':visible.passed?'處理成功。':'處理未成功。');
    const prior=game().turns.filter(t=>t.status==='done').at(-1)?.options||[];
    const judgment=G.completeTurn(id,{narrative:fallback,options:prior,contractResult:r,advanceHint:{noAdvance:true}});
    if(!resultOK(judgment))throw Error(resultMessage(judgment));
    showError(null);
    closeSheet();renderAll();lock(true,'narrator');
    const gameId=G.currentId();
    try{
      if(apiReady()){
        const res=await mainChat([{role:'system',content:'以繁體中文描寫此次危機處理。只寫正文，依已結算事實呈現對話、合作方態度與輿論，不變更任何結果、金額或新增醜聞，不提供機率、骰點，不推進時間。'},{role:'user',content:JSON.stringify({facts,result:visible,group:game().state.團體,manager:game().state.經紀人.姓名})}],{target:'narrator'});
        const prose=SM.Preset.parseNarrator(res.text).narrative;
        if(prose?.trim()&&G.currentId()===gameId)G.mutate((s,w,g)=>{const t=g.turns.find(x=>x.id===id);if(t)t.narrative=prose;},'contract-story');
      }
    }catch(e){toast(turnCtrl?.signal.aborted?'已停止後續敘事，正式結算結果保留。':'帳務已結算，AI 敘事未生成，保留正式結果。');}
    renderAll();if(endedGame())await finishBoundary({gameEnded:true,ok:true});
    else SM.Memory.afterTurn().catch(e=>toast('記憶整理未完成：'+errorText(e)));
  }
  function contractMeta(g,x){
    const rec=g.world.通告紀錄?.[x.id],key=rec?.partnerId||SM.Contracts.partnerKey(x),r=SM.Contracts.relation(g.world,key),c=rec?.contract,p=rec?.payment;
    const history=Object.values(g.world.事件紀錄||{}).filter(e=>e.gigId===x.id&&e.status==='settled'&&String(e.id).startsWith('contract:')).map(e=>'<div class="legend" style="margin-top:6px">'+contractResultHTML(SM.Contracts.publicResult(e))+'</div>').join('');
    return '<div class="legend">合作方：'+esc(x.partner||x.n)+'｜好感度 '+fmt(r.favor)+(c?'｜合約 $'+fmt(c.pay)+'｜已收訂金 $'+fmt(p?.deposit||0)+'｜'+(c.announced?'已官宣':'未官宣')+(c.required.length?'｜指定 '+esc(c.required.join('、')):''):'')+(p?.closed?'｜實收 $'+fmt(p.total||0)+(p.tailPaid?'｜尾款 $'+fmt(p.tail||0)+'｜獎金 $'+fmt(p.bonus||0):''):'')+'</div>'+history;
  }
  function renderPartnerRelations(g){
    const el=$('#contract-partners');if(!el)return;
    const d=W.dateOf(g.state),rows=[];
    for(const [key,r] of Object.entries(g.world.合作方關係||{})){
      const name=Object.values(g.world.通告紀錄||{}).find(x=>x.partnerId===key)?.partner||key.replace(/^partner:/,'');
      for(const [member,until] of Object.entries(r.blacklist||{}))if(d&&until.year===d.year&&until.day>d.day)rows.push({key,name,member,days:until.day-d.day,favor:r.favor});
    }
    el.innerHTML=rows.length?'<b>合作方暫停合作</b>'+rows.map((r,i)=>'<div class="legend">'+esc(r.name)+'｜'+esc(r.member)+'｜好感度 '+fmt(r.favor)+'｜剩餘 '+r.days+' 天 <button class="mbtn ghost" type="button" data-appeal="'+i+'">申請協商解除</button></div>').join(''):'';
    el.querySelectorAll('[data-appeal]').forEach(b=>b.onclick=()=>{
      const r=rows[+b.dataset.appeal];if(busy||rejectEnded())return;
      crisisDialog('申請協商解除','<div class="legend">'+esc(r.name)+'｜'+esc(r.member)+'</div><label>應對方式 <select name="action"><option value="apology">道歉</option><option value="negotiate">談判</option><option value="compensate">商務補償</option></select></label>',async(form,dlg)=>{
        dlg.close();closeSheet();lock(true,'judge');try{
          const gg=game(),res=SM.Contracts.appeal(gg.state,gg.world,r.key,r.member,form.get('action'));
          if(!resultOK(res)){toast(resultMessage(res));return;}
          const id=G.startTurn('協商解除'+r.member+'的合作方封殺');await finishCrisisTurn(id,res,'申請提前解除封殺');
        }catch(e){toast(errorText(e));}finally{lock(false);renderAll();}
      });
    });
  }
  // ---------- 子頁：通告 ----------
  function acceptedGigActions(g,x,gi){
    const rec=g.world.通告紀錄?.[x.id],c=SM.Contracts.controls(g.state,g.world,rec);
    if(c.status)return '<span class="tag">'+esc(gigStatus(g,x))+'</span>'+(c.crisis?'<button type="button" class="mbtn" data-gig-event="'+esc(c.status)+'" data-gi="'+gi+'">危機處理</button>':'');
    return '<button type="button" class="mbtn" data-gig-start="'+gi+'" data-date-disabled="'+(!c.execute)+'"'+(c.execute?'':' disabled')+'>執行</button><button type="button" class="mbtn ghost" data-gig-event="取消" data-gi="'+gi+'" data-date-disabled="'+(!c.cancel)+'"'+(c.cancel?'':' disabled')+'>取消</button>';
  }
  function renderGigs() {
    const g = game(), s = g.state, di = W.dayIdx(s), names = Object.keys(s.成員);
    const aiMode = S.get('compare.gigSource') === 'ai';
    const source = g.world.通告來源 === 'ai' ? '本月一般通告由 AI 依團體定位與人氣產生。'
      : g.world.首月通告失敗 ? 'AI 通告生成失敗，目前使用內建通告。' : '本月一般通告使用內建通告。';
    $('#gig-legend').textContent = (generatingGigs ? '正在依團體定位與人氣產生本月通告…' : source) + '成員定位符合通告需求時，本次個人合約評分加 0.3 分（最高 10 分）。';
    $('#gig-ai').innerHTML = aiMode ? '<div class="turn-tools" style="margin-bottom:8px"><button class="mbtn ghost" type="button" id="gig-gen">請 AI 重新產生本月通告</button></div>' : '';
    const gb = $('#gig-gen'); if (gb) gb.onclick = () => genGigs();
    renderPartnerRelations(g);
    $('#giglist').innerHTML = g.world.通告.map((x, gi) => `<div class="gig panel">
      <div><div style="display:flex;gap:10px;align-items:baseline"><span class="grade">${esc(x.g)}</span><b>${esc(x.n)}</b></div>
      <div class="meta"><span>${esc(x.type)}</span><span>酬勞 $${fmt(x.pay)}</span><span>適合定位：${esc(x.fit)}</span><span>時間：${esc(W.gigWhen(s, x))}</span>${!(x.done || linkedActivity(g,x))?`<span>${esc(gigStatus(g,x))}</span>`:''}${x.invitedMembers?`<span>邀請：${esc(x.invitedMembers.join('、'))}</span>`:''}</div>${x.task?`<div class="legend">本集：${esc(x.task)}</div>`:''}${contractMeta(g,x)}</div>
      <div class="acts">${x.done || linkedActivity(g,x) ? acceptedGigActions(g,x,gi) : `${x.invitedMembers ? '' : `<div class="gig-who" id="gm-${gi}" role="group" aria-label="派誰去，可以選好幾位">${names.map(n => { const must = x.requiredMembers?.includes(n); return `<label><input type="checkbox" value="${esc(n)}"${must ? ' checked disabled data-date-disabled="true"' : ''}>${esc(n)}（${esc((s.成員[n].定位 || [])[0] || '未定')}${SM.Contracts.matchesFit(s.成員[n],x) ? '・適配' : ''}${must ? '・指定' : ''}）</label>`; }).join('')}</div>`}
      ${W.gigPassed(s, x) ? '<span class="legend">時間已過</span>' : `<button class="mbtn" data-gig="${gi}">接取</button>`}`}</div></div>`).join('') || '<div class="legend">這個月沒有通告。</div>';
    $$('#giglist [data-gig-start]').forEach(b=>b.onclick=()=>executeGig(+b.dataset.gigStart));
    $$('#giglist [data-gig-event]').forEach(b=>b.onclick=()=>pendingGigEvent(+b.dataset.gi,b.dataset.gigEvent));
    $$('#giglist [data-gig]').forEach(b => { b.onclick = () => {
      if (busy || rejectEnded()) return;
      const gi = +b.dataset.gig, n = game().world.通告[gi]?.invitedMembers || $$('#gm-' + gi + ' input:checked').map(e => e.value); let dep = 0;
      if (!n.length) { toast('先勾選要派誰去，可以選好幾位'); return; }
      try {
        const g0=game(), r=W.acceptGig(g0.state,g0.world,gi,n);
        if (typeof r==='number' && Number.isFinite(r)) {
          dep=r; G.mutate((s,w)=>installResult(s,w,{ok:true,status:'ok',state:g0.state,world:g0.world}),'gig-accept');
        } else if (resultOK(r)) {
          G.mutate((s,w)=>installResult(s,w,r),'gig-accept');
          dep=Number.isFinite(r.deposit)?r.deposit:null;
        } else { toast(resultMessage(r)); return; }
      } catch(e) { toast(errorText(e)); return; }
      toast(dep==null?'已接取通告；訂金以核心帳務為準':'已接取通告，訂金 $'+fmt(dep)+' 已入帳'); renderAll();
    }; });
  }
  // AI 產生本月通告（做法二，暫定）：用判定模型回 JSON，程式檢查每一欄
  async function genGigs(fromBoundary = false, prepareOnly = false) {
    if ((busy && fromBoundary !== true) || turnCtrl?.signal.aborted || rejectEnded()) return;
    if (!apiReady()) { toast('要先連上 AI 才能產生通告'); return; }
    const ownLock = !busy, gameId = G.currentId();
    generatingGigs = true;
    if (ownLock) lock(true, 'judge');
    if (!$('#sheet').hidden && !$('#v-gigs').hidden) renderAll();
    if (ownLock) $('#judgepill').textContent = '正在產生本月通告…';
    const s = st(), limit = W.gigLimit(s);
    // 適合定位要跟成員的定位一字不差才會加分，所以只讓 AI 從這些裡面挑
    const fits = [...new Set([...POS, ...Object.values(s.成員).flatMap(m => m.定位 || [])])];
    const fitOf = text => { const v = String(text || ''); return fits.includes(v) ? v : fits.filter(p => v.includes(p)).sort((a, b) => v.indexOf(a) - v.indexOf(b) || b.length - a.length)[0] || '不限'; };
    try {
      const res = await mainChat([
        { role: 'system', content: `你是娛樂圈的通告企劃。依團體資料產生 ${limit.count} 個本月可以接的通告，規模要符合這個團現在的人氣。只輸出 JSON 陣列：[{"n":"通告名稱","type":"綜藝/代言/商演/音樂/電視劇/音樂劇/電影","g":"${limit.grades.join('/')} 其中一個","pay":酬勞整數（最高 ${limit.pay}）,"fit":"適合的定位，只能從 ${fits.join('/')} 挑一個，照抄不改字","week":本月第幾週（1～${W.WEEKS_PER_MONTH}）,"weekday":"${W.DAYS.join('/')} 其中一個","slot":"${W.SLOTS.join('/')} 其中一個"}]。每項另填 partner（穩定合作方名稱）、announced（已官宣布林）、private（私密布林）、strict（嚴苛布林）、requiredMembers（合約指定成員，零或一位）。依已有合作方好感度決定是否發出邀約；不要邀請仍被封殺的指定成員。日期要在今天（${W.timeText(s)}）之後。合作方要寫公司或單位名稱時，只能用：${[...new Set([...game().world.對手.map(row => row[2]).filter(Boolean), ...W.OUTSIDERS])].join('、')}。` },
        { role: 'user', content: JSON.stringify({ ...(prepareOnly?{}:{世界設定:SM.Worldbook.worldSetting(game(), { publicOnly: true })}), 劇情近況: prepareOnly?SM.Memory.operationsText(game(),null,true):SM.Worldbook.storyRecent(game(),true), 團名: s.團體.團名, 定位: s.團體.定位, 粉絲: s.團體.粉絲, 人氣: s.團體.人氣, 口碑: s.團體.口碑, 合作方紀錄: prepareOnly?Object.entries(game().world.合作方關係||{}).map(([id,v])=>({id,favor:v.favor,blacklist:Object.fromEntries(Object.entries(v.blacklist||{}).filter(([n,x])=>x.year===W.dateOf(s).year&&x.day>W.dateOf(s).day)),discount:v.discount})).filter(x=>Object.keys(x.blacklist).length||Object.keys(x.discount||{}).length||x.favor!==50).slice(-30):game().world.合作方關係||{}, 成員定位: Object.fromEntries(Object.entries(s.成員).map(([n, m]) => [n, m.定位])) }) }
      ], { target: 'judge', monthly:prepareOnly, action:prepareOnly?'月底：新通告':'生成通告' });
      const raw = res.text.match(/\[[\s\S]*\]/);
      const list = raw ? JSON.parse(raw[0]) : null;
      if (!Array.isArray(list)) throw new Error('AI 回的不是通告清單');
      const gigs = list.slice(0, 6).filter(x => U.isObj(x) && W.GIG_ACT[x.type]).map(x => ({
        n: String(x.n || '未命名通告').slice(0, 40), type: String(x.type || '其他').slice(0, 10),
        g: limit.grades.includes(x.g) ? x.g : limit.grades[0], pay: U.clamp(Math.round(+x.pay || 50000), 10000, limit.pay),
        fit: fitOf(x.fit), act: W.GIG_ACT[x.type], done: '',
        partner: String(x.partner||x.n||'').slice(0,80), announced:x.announced===true, private:x.private===true&&x.announced!==true, strict:x.strict===true, requiredMembers:Array.isArray(x.requiredMembers)?[...new Set(x.requiredMembers.filter(n=>Object.hasOwn(s.成員,n)))].slice(0,1):[],
        week: Math.trunc(+x.week) || null, weekday: W.DAYS.includes(x.weekday) ? x.weekday : null, slot: W.SLOTS.includes(x.slot) ? x.slot : null
      }));
      const offers = gigs.filter(x=>!W.PROGRAMS.some(p=>x.n.includes(p.name))).slice(0, limit.count);
      if (!offers.length) throw new Error('AI 沒有產生任何通告');
      // Do not replace accepted / linked gigs: preserve their payment and event identity.
      if (endedGame()) return;
      if (G.currentId() !== gameId) return 'stopped';
      const apply=(s2,w)=>{
        const kept=w.通告.filter(x=>x.done || (x.programId&&!W.gigPassed(s2,x)) || (x.id!=null && Object.values(w.活動紀錄||{}).some(a=>a.gigId===x.id)));
        w.通告=[...kept,...offers];
        W.fixGigDates(s2,w);
        w.通告來源='ai';
        delete w.首月通告失敗;
      };
      if(prepareOnly)return apply;
      G.mutate(apply);toast('AI 產生了 '+offers.length+' 個通告');
      return 'ok';
    } catch (e) {
      if (prepareOnly) throw e;
      if (turnCtrl?.signal.aborted || G.currentId() !== gameId) return 'stopped';
      toast('產生通告失敗：' + (e.title || e.message));
      return 'failed';
    } finally { generatingGigs = false; if (ownLock) lock(false); renderAll(); }
  }
  // ---------- 子頁：排行、月報 ----------
  const fans = n => num(n) >= 10000 ? `${+(num(n) / 10000).toFixed(1)} 萬` : fmt(n);
  function renderRank() {
    const s = st(), w = game().world, R = W.ranking(s, w), max = Math.max(...R.map(r => r.score), 1);
    $('#ranklist').innerHTML = R.map((r, i) => `<div class="rrow ${r.me ? 'me' : ''}${r.unranked ? ' off' : ''}"><span>${r.unranked ? '—' : '#' + (i + 1)}</span><span>${esc(r.name)}${r.me ? '（你）' : ''}${r.company ? `<small>${esc(r.company)}</small>` : ''}${r.unranked ? `<small>未上榜，影響力還差 ${fmt(r.gap)}</small>` : ''}</span><div class="bar"><i style="width:${Math.round(num(r.score) / max * 100)}%"></i></div><span>${fmt(r.score)}<small>粉絲 ${fans(r.fans)}</small></span></div>`).join('')
      + '<div class="legend" style="margin-top:6px">偶像團體排行榜，依影響力排名，月底結算時更新。影響力＝粉絲 ÷ 100 ＋ 人氣 × 20 ＋ 口碑 × 10，計算後四捨五入。對手團的粉絲、人氣與口碑會依每月表現動態變化，超過榜上最後一團的影響力即可上榜。</div>';
    const news = W.rivalNews(game()).slice(-30).reverse();
    $('#ranklist').insertAdjacentHTML('beforeend', '<h3 style="margin:16px 0 6px">其他團消息紀錄</h3>' + (news.length
      ? `<ul class="rival-news">${news.map(n => `<li><b>${esc(n.團)}</b><span class="rtag${n.公開 ? ' pub' : ''}">${n.公開 ? '公開' : '業內'}</span><span>${esc(n.內容)}</span><small>${esc([n.來源, n.日期].filter(Boolean).join(' · '))}</small></li>`).join('')}</ul>`
      : '<p class="legend">還沒有其他團的消息。劇情或小手機出現其他團的消息時會記在這裡。</p>')
      + '<p class="legend">只有公開消息會影響其他團的成績；業內消息只是背景。小手機刪掉的貼文不會記。</p>');
  }
  // 公司帳務：現在有多少錢、這個月收了多少、還有哪些沒收到
  function renderMoney() {
    const s = st(), w = game().world, owed = [...(w.待收款 || [])].sort((a, b) => a.day - b.day);
    const row = (name, value) => `<div class="moneyrow"><span>${name}</span><b>${value}</b></div>`, cash = n => (n < 0 ? '-$' : '$') + fmt(Math.abs(n));
    $('#company-money').innerHTML = '<h3>公司帳務</h3>' + row('公司資金', cash(s.公司.資金)) + row('本月工作收入', cash(w.本月收入 || 0)) + row('待收款', cash(owed.reduce((sum, x) => sum + x.amount, 0)))
      + (owed.length ? `<ul>${owed.map(x => `<li><span>${esc(W.dueText(s, x))}　${esc(x.n)}</span><b>$${fmt(x.amount)}</b></li>`).join('')}</ul><p class="legend">日子到了，當天結束時自動入帳。年底還沒到期的，會在最後一天一起結清。</p>` : '');
  }
  function renderReports() {
    renderMoney();
    const list = [...game().world.月報].reverse();
    $('#reportlist').innerHTML = list.map((r, i) => `<details class="report panel" ${i === 0 ? 'open' : ''}><summary style="cursor:pointer;font-weight:700">${W.ymText(r.y || 1, r.m)}　排名 ${W.rankText(r.rank)}　粉絲 ${fmt(r.fans)}</summary>${reportHTML(r, 'h3')}</details>`).join('') || '<div class="legend">還沒有月報。跑到月底就會產生第一份。</div>';
  }

  function renderAll() {
    const previous=renderSnapshot;renderSnapshot=previous||G.view();
    try {
      renderTop(); renderSide(); renderStatus(); renderMap(); renderWho(); renderLog(); setOpts(); renderJudge();
      if (!$('#sheet').hidden) {
        const view=$$('#sheet .view').find(v=>!v.hidden)?.id;
        if(view==='v-artists'){renderCards();renderDetail();}
        else if(view==='v-schedule')renderSched();
        else if(view==='v-gigs')renderGigs();
        else if(view==='v-rank')renderRank();
        else if(view==='v-report')renderReports();
      }
      $('#annual-report').hidden = !endedGame();
      if (endedGame()) {$('#annual-report').innerHTML = annualHTML('h3');bindEnding($('#annual-report'));}
      syncWorkControls();
    }finally{renderSnapshot=previous;}
  }

  // ---------- 事件 ----------
  G.onChange(({ type }) => {
    if (['new','load','rollback','branch','turn'].includes(type)) monthRedo = null;
    if (type === 'bank') { renderTop(); renderMap(); }
    if (type === 'phone') {renderTop();if(endedGame()&&!busy&&!pendingMonth()){renderAll();showAnnual();}}
  });
  const managerDialog = $('#manager-settings');
  const managerDescription = $('#manager-description');
  let managerEditingGame;
  $('#mgr-avatar').onclick = () => {
    const g = game();
    managerEditingGame = g.id;
    managerDescription.value = SM.State.managerDescription(g.setup);
    $('[data-manager-status]', managerDialog).textContent = busy ? '正文正在生成中，目前可先查看，等這回合結束後才能儲存。' : '';
    managerDialog.showModal();
  };
  $('[data-manager-cancel]', managerDialog).onclick = () => managerDialog.close();
  $('#manager-settings-form').onsubmit = event => {
    event.preventDefault();
    if (busy || pendingMonth() || endedGame() || G.currentId() !== managerEditingGame || G.lastTurnInfo()?.status === 'pending') {
      $('[data-manager-status]', managerDialog).textContent = '目前無法儲存，請等回合結束後再編輯。';
      return;
    }
    G.mutate((state, world, g) => {
      const setup = g.setup ||= {};
      setup.personaDescription = managerDescription.value;
    }, 'profile');
    managerDialog.close();
    toast('已儲存你的設定');
  };
  function closeSheet() {
    $('#sheet').hidden = true;
    $$('#nav button').forEach(x => x.removeAttribute('aria-current'));
    $('#main-brand').setAttribute('aria-label', 'STAR MAKER，回首頁');
  }
  $('#main-brand').onclick = async () => {
    if (!$('#sheet').hidden) { closeSheet(); return; }
    if (busy) { toast(monthRunning ? '請等月底處理完成後再回首頁。' : '等這回合結束，或先停止生成，再回首頁。'); return; }
    if (S.get('save.autosave')) {
      try { await SM.Save.saveSlot('auto'); }
      catch (e) { toast('自動存檔失敗，請重試。'); return; }
    }
    location.href = 'index.html';
  };
  $('#closesheet').onclick = closeSheet;
  $('#nav').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.getAttribute('aria-current') === 'true') { closeSheet(); return; }
    $$('#nav button').forEach(x => x.removeAttribute('aria-current')); b.setAttribute('aria-current', 'true');
    $$('#sheet .view').forEach(v => { v.hidden = true; }); $('#v-' + b.dataset.view).hidden = false; $('#sheet').hidden = false; $('#sheet').scrollTop = 0;
    $('#main-brand').setAttribute('aria-label', 'STAR MAKER，回主劇情');
    renderAll();
  });
  $('#cards').addEventListener('click', e => { const c = e.target.closest('[data-m]'); if (!c) return; detailName = c.dataset.m; renderDetail(); syncWorkControls(); $('#detail').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
  $('#map').addEventListener('click', e => { 
    const hit = key => e.target.closest(`[data-${key}]`);
    const view = (zone, place = '') => { mapView = { zone, place }; renderMap(); };
    if (hit('zone')) return view(hit('zone').dataset.zone);
    if (hit('map-back')) return view(mapView.place ? mapView.zone : '');
    if (hit('map-open')) return view(mapView.zone, hit('map-open').dataset.mapOpen);
    if (busy || pendingMonth()) return;
    if (hit('map-buy')) {
      const gift = SM.Phone.gifts.find(item => item.id === hit('map-buy').dataset.mapBuy), mall = mapView.place;
      if (!gift || !SM.Phone.buyGift(gift.id)) { toast('目前無法購買，請確認公司資金及回合狀態。'); return; }
      toast(`已購入${gift.name}，可以從小手機送給團員`);
      goTo(mall, `買${gift.name}`);
      return;
    }
    if (hit('loc-act')) return goTo(hit('loc-act').dataset.locAct, hit('loc-act').dataset.actName);
    if (hit('loc')) goTo(hit('loc').dataset.loc);
  });
  $('#map').addEventListener('submit', e => {
    const form = e.target.closest('[data-bank-form]');
    if (!form) return;
    e.preventDefault();
    if (busy || pendingMonth()) return;
    const place = mapView.place, result = SM.BankUI.submit(form);
    if (!result) return;
    toast(result.text);
    if (result.ok) goTo(place, result.act);
  });
  $('#memlist').addEventListener('click', e => { const m = e.target.closest('[data-focus]'); if (m) pickFocus(m.dataset.focus); });
  $('#alsohere').addEventListener('click', e => { const m = e.target.closest('[data-focus]'); if (m) pickFocus(m.dataset.focus); });
  $('#say').addEventListener('submit', e => { e.preventDefault(); if (busy) { stopRequest(); return; } if (rejectEnded()) return; const v = $('#sayinput').value.trim(); if (!v) return; $('#sayinput').value = ''; const moveTo = takePendingMove(v); runTurn(v, moveTo ? { moveTo, noAdvance: v === `前往${W.placeLabel(game().setup, moveTo)}` } : undefined); });
  $('#sheet-stop').onclick = stopRequest;
  for(const id of ['#month-resume','#sheet-month-resume'])$(id).onclick=resumeMonth;
  $('#regen').onclick = () => { closeSayMenu(); regen(); };
  const moreLog = () => { if (G.turnCount() <= logShown) return; logShown += LOG_PAGE; renderLog(true); };
  $('#log').addEventListener('click', e => {
    if (e.target.closest('[data-log-more]')) moreLog();
    const br = e.target.closest('[data-branch]');
    if (br) switchBranch(+br.dataset.branch);
    const del = e.target.closest('[data-del-floor]');
    if (del) SM.UI.confirmBtn(del, '再按一次確定刪除（不能復原）', () => deleteFrom(+del.dataset.delFloor));
  });
  function switchBranch(step) {
    if (busy || rejectEnded()) return;
    const last = game().turns.at(-1);
    if (!last || last.status !== 'done') return;
    const total = Array.isArray(last.branches) ? last.branches.length : 1, k = (Array.isArray(last.branches) ? last.branch : 0) + step;
    if (k >= total) { regen(); return; }
    if (k < 0 || !G.switchBranch(k)) return;
    renderAll();
  }
  $('#delmode').onclick = () => { if (busy || pendingMonth()) return; delMode = !delMode; closeSayMenu(); renderLog(); };
  // 輸入框左邊的 ⋮：重寫、刪除樓層收在這裡（跟酒館一樣）
  const closeSayMenu = () => { $('#saymenu-pop').hidden = true; $('#saymenu').setAttribute('aria-expanded', 'false'); };
  $('#saymenu').onclick = e => {
    e.stopPropagation();
    syncTurnTools();
    const pop = $('#saymenu-pop'); pop.hidden = !pop.hidden; $('#saymenu').setAttribute('aria-expanded', String(!pop.hidden));
  };
  document.addEventListener('click', e => { if (!e.target.closest('.say-more')) closeSayMenu(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSayMenu(); });
  // 刪掉第 n 層（從 0 算）和之後的全部：一層一層退回，數值、世界、小手機、記憶都回到那一層開始前
  function deleteFrom(n) {
    if (busy || rejectEnded()) return;
    const count = G.turnCount() - n;
    if (count <= 0) return;
    for (let i = 0; i < count; i++) G.rollbackLastTurn();
    delMode = false;
    logShown = Math.max(logShown, LOG_PAGE);
    renderAll();
    toast(`已刪除 ${count} 層`);
  }
  $('#log').addEventListener('scroll', () => { if ($('#log').scrollTop < 40 && $('#log [data-log-more]')) moreLog(); });
  // ⚙：直接開半版設定（已選定）；頂部小彈窗保留在程式裡，暫時不用
  $('#setbtn').onclick = () => { SM.UI.openDrawer(); };
  // 只監聽會動態插入受控按鈕的容器。文字串流與一般段落不重掃按鈕。
  {
    let queued = false;
    const controls = new MutationObserver(records => {
      if (queued || (!busy && !pendingMonth())) return;
      const added = records.some(r => Array.from(r.addedNodes).some(node =>
        node.nodeType === 1 && (node.matches(conflictSelector) || node.querySelector(conflictSelector))));
      if (!added) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        const pending = pendingMonth();
        if (busy || pending) syncConflictControls(pending);
      });
    });
    $$('.drawer,#turn-error,#map,#log,#contract-partners,#annual-report,#rp-body,#manager-settings-form')
      .forEach(root => controls.observe(root, { childList: true, subtree: true }));
  }

  $('#openfull').onclick = () => { $('#setpop').hidden = true; SM.UI.openDrawer(); };
  $('#speed').onchange = () => { S.set('story.speed', $('#speed').value); toast('推進速度：' + $('#speed').selectedOptions[0].text); };
  $('#mode').onchange = () => {
    if ($('#mode').value === '自訂') return;
    S.set('story.mode', $('#mode').value); $('#mode-custom').hidden = true; // 切換模式會把人稱、視角、轉述、搶話換回那組預設
    toast($('#mode').value === 'RP' ? 'RP 模式：第二人稱、限制視角、不轉述、不搶話' : '小說模式：第三人稱、全知視角、轉述、半搶話');
  };
  // 測試用：把時間撥到某個月的最後一天晚上（正式月曆跳到月底那天；舊的 4 週月曆跳到第 4 週週日）
  function jumpTo(s, month) {
    const w = s.世界, months = Array.isArray(w.月日配置) && w.月日配置.length === 12 ? w.月日配置 : null;
    w.月 = month; w.時段 = W.SLOTS[W.SLOTS.length - 1];
    if (months) {
      w.日 = months[month - 1];
      w.年內日 = months.slice(0, month).reduce((a, b) => a + b, 0);
      w.週 = 1 + Math.floor((w.年內日 - 1) / 7); w.星期 = W.DAYS[(w.年內日 - 1) % 7];
    } else { w.週 = W.WEEKS_PER_MONTH; w.星期 = W.DAYS[6]; }
  }
  $('#jumpend').onclick = async () => {
    if (busy || rejectEnded()) return;
    $('#setpop').hidden = true;
    let adv;
    G.mutate(s => jumpTo(s, s.世界.月));
    G.mutate((s,w) => { adv = W.endDay(s,w); });
    lock(true);
    try { await finishBoundary(adv); }
    catch(e) { toast('月底結算待處理：' + errorText(e)); }
    finally { lock(false); renderAll(); }
  };
  $('#jumpyear').onclick = async () => {
    if (busy || rejectEnded()) return;
    $('#setpop').hidden = true;
    let adv;
    G.mutate((s, w) => { jumpTo(s, 12); w.測試跳年底 = true; });
    G.mutate((s,w) => { adv = W.endDay(s,w); });
    lock(true);
    try { await finishBoundary(adv); }
    catch(e) { toast('年底結算待處理：' + errorText(e)); }
    finally { lock(false); renderAll(); }
  };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeSheet(); $('#setpop').hidden = true; $('#reportpop').hidden = true; } });
  S.onChange(({ path }) => { if (path.startsWith('compare') || path.startsWith('story') || path === '*') renderAll(); if (path.startsWith('api') && lastError && apiReady()) showError(null); });

  // ---------- 開始 ----------
  applySkin();
  // 上次 AI 寫到一半就關掉或重新整理：那一回合沒完成，退回並把打的字放回輸入框
  let interrupted = false; // 上次第一幕寫到一半被重新整理：這次不要自動再送一次（避免重燒額度），讓玩家自己按
  {
    const last = game().turns.at(-1);
    if (last && last.status === 'pending') {
      interrupted = true;
      const text = last.hideInput ? '' : last.input;
      G.rollbackLastTurn();
      if (text) $('#sayinput').value = text;
      toast('上次的回合沒有寫完，已退回，可以再送出一次');
    }
  }
  if(!endedGame()&&SM.Contracts.pendingCrises(st(),game().world).length&&!pendingMonth())G.mutate((s,w)=>{SM.Contracts.markMissed(s,w);const r=SM.Contracts.settleExpired(s,w);if(!r.ok)toast(r.error);});
  // 若上一局已跨月卻在正式月報提交前關閉，先補正式結算，不自動發出 AI 請求。
  {const d=st().世界.最近結束月份;if(d&&!game().world.月報.some(r=>r.y===d.year&&r.m===d.month))G.mutate((s,w)=>{const r=W.monthEnd(s,w,d.month,d.year);if(r&&Array.isArray(r.ev)){W.initMonthWork(r,{final:s.公司.資金<0||s.世界.已結束===true,aiGigs:S.get('compare.gigSource')==='ai',memory:s.公司.資金>=0&&!!+S.get('memory.summaryEvery')});r.adv=W.fallbackAdvice(r);r.advBy='程式';}},'month-recover');}
  const pending = pendingReport();
  const opening = !pending && !endedGame() && !G.turnCount();
  if (opening) {
    // 開場日期只記一次：第一幕沒寫完就重新整理，不要每次多一行
    if (!(game().world.記事 || []).some(n => n.at === 0 && n.text === W.timeText(st()))) note(W.timeText(st()));
  }
  if (endedGame() && !pending && !yearReport()?.ending) G.mutate((s,w,g)=>W.yearEnd(s,w,s.世界.年,g.setup),'ending-migrate');
  renderAll();
  if (pending) showReport(pending,false);
  if (opening) {
    if (apiReady()) { if (!interrupted) openingTurn(); }
    else showError(new SM.API.ApiError(S.getApiKey() ? 'NO_MODEL' : 'MISSING_KEY'), openingTurn);
  }
  // 不在載入既有劇情時發出阻塞性綜藝請求；下一回合結算或手動安排時處理。
  window.SM_MAIN = { runTurn, endDay, goTo, regen, doMonthEnd, resumeMonth, genGigs, refreshShows, renderAll, pendingPlace: () => pendingMove?.name || '', busy: () => busy }; // 給測試用
})();
