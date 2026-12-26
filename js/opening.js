/* 開場：封面＋介紹＋開局設定。選項資料在 js/opening-data.js。 */
(function () {
  'use strict';
  const SM = window.SM, U = SM.util, D = window.STARMAKER_OPENING, S = SM.Settings;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = U.esc;
  const MAX_MEMBERS = 5;
  const PERSONAL = ['顏值', '演技', '口才', '魅力', '體力'];
  const BUSINESS = ['識人', '企劃', '談判', '公關'];

  // ---------- 開局資料 ----------
  const setup = {
    manager: { name: '', avatar: D.avatars[0].url, gender: '', age: 28, savings: '', identity: '', home: '', reason: '', gift: '', body: [], face: [], looks: [], outfit: [], traits: [], flaws: [], item: '',
      personal: { 顏值: 72, 演技: 55, 口才: 80, 魅力: 76, 體力: 85 }, business: { 識人: 78, 企劃: 82, 談判: 70, 公關: 68 } },
    group: { ...U.clone(D.teams.boy.group), status: '', vibe: '' },
    company: { name: '', scale: '', background: '' },
    members: D.defaultMembers.map(makeMember),
    team: 'boy', // 預設男團／預設女團／自定義
    market: 'korea' // 娛樂圈版本預設韓娛，玩家可以改選中娛或日娛
  };
  const customOpts = {};
  // 團員的自訂選項跟著「那位團員」走，不跟著排第幾個走（移除團員後才不會錯位）
  const optKey = path => { const m = path.match(/^members\.(\d+)\.(.+)$/); return m && setup.members[+m[1]] ? `m:${setup.members[+m[1]]._id}:${m[2]}` : path; };
  let step = 1;

  // 路徑讀寫：story.* 直接讀寫設定（故事怎麼寫是玩家開關，存在設定裡）
  const get = path => (path.startsWith('story.') ? S.get(path) : U.getPath(setup, path));
  const set = (path, v) => (path.startsWith('story.') ? S.set(path, v) : U.setPath(setup, path, v));

  // ---------- 欄位定義 ----------
  const fieldDefs = {};   // 選項欄位
  const textFields = {};  // 文字欄位及其選用的隨機函式
  let expandedField = null;

  function layoutChoiceRows(field) {
    const chips = $('.foldable-chips', field);
    if (!chips.clientWidth) return;
    const items = Array.from(chips.children);
    items.forEach(item => { item.hidden = false; });
    const rowTops = [...new Set(items.map(item => item.getBoundingClientRect().top))];
    const expanded = field === expandedField;
    if (!expanded && rowTops.length > 3) {
      const topOfFourthRow = rowTops[3];
      // 先量完再隱藏，避免重排後取到不同的列位置。
      const overflow = items.filter(item => item.getBoundingClientRect().top >= topOfFourthRow);
      overflow.forEach(item => { item.hidden = true; });
    }
  }

  function setExpandedField(field) {
    const previous = expandedField;
    expandedField = field;
    if (previous && previous !== field) layoutChoiceRows(previous);
    if (field) layoutChoiceRows(field);
  }

  function refreshChoiceRows() {
    $$('.foldable-chips').forEach(chips => layoutChoiceRows(chips.closest('[data-field]')));
  }

  addEventListener('resize', refreshChoiceRows);
  document.fonts?.ready.then(refreshChoiceRows);
  // 隨機／清空：自己的圖示（流星＝隨機抽一個，圈叉＝清空），不用骰子和掃把
  const toolsHtml = (canRandomize = true) => (canRandomize ? '<button type="button" class="icon-btn" data-act="dice" title="隨機" aria-label="隨機"><i class="ico ico-rand"></i></button>' : '') + '<button type="button" class="icon-btn" data-act="clear" title="清空" aria-label="清空"><i class="ico ico-clear"></i></button>';
  function fieldHtml(path, def, cls = 'field') {
    const showTools = !def.required && def.key !== 'gender' && def.key !== 'age';
    return `<div class="${cls}" data-field="${path}"><div class="field-head"><span class="field-name">${esc(def.name)}${def.key === 'age' ? '' : `<small>${def.hint ? esc(def.hint) : def.multi ? '可複選' : '單選'}</small>`}</span>${showTools ? `<span class="field-tools">${toolsHtml()}</span>` : ''}</div>${def.key === 'age'
      ? `<label class="age-row"><input type="number" class="text-in num-in" min="1" step="1" inputmode="numeric" aria-label="${esc(def.name)}">歲</label>`
      : path.startsWith('manager.') || path.startsWith('group.')
        ? '<div class="chips foldable-chips"></div>'
        : '<div class="chips"></div>'}</div>`;
  }
  function renderAge(fieldEl) {
    const path = fieldEl.dataset.field, input = $('.num-in', fieldEl);
    input.value = get(path) ?? '';
    input.onbeforeinput = e => {
      if (e.data && /\D/.test(e.data)) e.preventDefault();
    };
    input.oninput = () => {
      if (!input.validity.valid || (input.value && !/^\d+$/.test(input.value))) {
        input.value = get(path) ?? '';
        return;
      }
      set(path, input.value === '' ? '' : input.valueAsNumber);
    };
  }
  function renderChips(fieldEl) {
    const path = fieldEl.dataset.field, def = fieldDefs[path], val = get(path);
    if (def.key === 'age') return renderAge(fieldEl);
    const selected = def.multi ? (val || []) : (val === '' || val == null ? [] : [val]);
    const extra = [...(customOpts[optKey(path)] || [])];
    selected.forEach(v => { if (!def.opts.includes(v) && !extra.includes(v)) extra.push(v); });
    const all = [...def.opts, ...extra.filter(o => !def.opts.includes(o))];
    $('.chips', fieldEl).innerHTML = all.map(o => {
      const on = def.multi ? selected.includes(o) : val === o;
      return `<button type="button" class="chip${def.opts.includes(o) ? '' : ' custom'}" aria-pressed="${on}" data-opt='${esc(JSON.stringify(o))}'>${esc(def.labels ? def.labels[String(o)] ?? o : o)}</button>`;
    }).join('') + (def.noCustom ? '' : '<input class="custom-in" maxlength="24" placeholder="自己打，按 Enter">');
    if ($('.foldable-chips', fieldEl)) layoutChoiceRows(fieldEl);
    if (path === 'group.status') refreshFame();
  }
  function mountFields(container, prefix, defs) {
    container.innerHTML = defs.map(d => { fieldDefs[`${prefix}.${d.key}`] = d; return fieldHtml(`${prefix}.${d.key}`, d); }).join('');
    $$('[data-field]', container).forEach(renderChips);
  }
  // 身材、外貌、外型印象隨機時，避開彼此矛盾的選項（也看另外兩欄已經選了什麼）
  const LOOK_KEYS = ['body', 'face', 'looks'];
  const looksClash = (a, b) => D.looksClash.some(sides => {
    const x = sides.findIndex(side => side.includes(a)), y = sides.findIndex(side => side.includes(b));
    return x >= 0 && y >= 0 && x !== y;
  });
  function pickLooks(def) {
    const others = LOOK_KEYS.filter(key => key !== def.key).flatMap(key => setup.manager[key] || []), picked = [];
    const count = U.rand(1, 3);
    for (const opt of U.pickSome(def.opts, def.opts.length, def.opts.length)) {
      if (picked.length >= count) break;
      if (![...others, ...picked].some(other => looksClash(opt, other))) picked.push(opt);
    }
    return picked;
  }
  function fieldTool(fieldEl, act) {
    const path = fieldEl.dataset.field;
    if (fieldDefs[path]) {
      const def = fieldDefs[path];
      if (path.endsWith('.positions') && act === 'dice') {
        const m = fromField(fieldEl);
        set(path, U.pickSome(def.opts.filter(r => positionAllowed(m,r)), 1, 3));
      } else if (def.key === 'age') set(path, act === 'dice' ? U.rand(...def.diceRange) : '');
      else if (act === 'dice' && path.startsWith('manager.') && LOOK_KEYS.includes(def.key)) set(path, pickLooks(def));
      else if (act === 'dice' && path === 'manager.identity') {
        const next = U.pick(def.opts);
        if (get(path) !== next && isBankruptIdentity(next)) confirmRoute(next, () => { set(path, next); renderChips(fieldEl); });
        else set(path, next);
      }
      else if (act === 'dice') set(path, def.multi ? U.pickSome(def.opts, 1, Math.min(3, def.opts.length)) : U.pick(def.opts));
      else if (!def.required) set(path, def.multi ? [] : '');
      renderChips(fieldEl);
    } else if (Object.hasOwn(textFields, path)) {
      const randomize = textFields[path];
      if (act === 'dice' && !randomize) return;
      const v = act === 'dice' ? randomize() : '';
      set(path, v);
      const input = $('input.text-in', fieldEl); if (input) input.value = v;
      if (path === 'manager.name') clearManagerNote();
    } else if (path === 'manager.avatar') {
      if (act === 'dice') { avIndex = U.rand(0, D.avatars.length - 1); setup.manager.avatar = D.avatars[avIndex].url; }
      else { setup.manager.avatar = ''; avCustom = ''; avIndex = avList().length - 1; }
      renderAvatars();
    }
    if (path.startsWith('members.') && path.endsWith('.gender')) { syncMemberPhoto(fromField(fieldEl)); renderMembers(); return; }
    if (path.startsWith('members.') || path === 'group.name') refreshRoster();
    fieldEl.classList.remove('flash'); void fieldEl.offsetWidth; fieldEl.classList.add('flash');
  }

  // 全頁共用的點擊／Enter
  function expandChoicesAt(target) {
    const field = target.closest('[data-field]');
    const next = field && $('.foldable-chips', field) ? field : null;
    if (next !== expandedField) setExpandedField(next);
  }
  document.addEventListener('focusin', e => {
    if (e.target.matches(':focus-visible')) expandChoicesAt(e.target);
  });
  document.addEventListener('click', e => {
    expandChoicesAt(e.target);
    const chip = e.target.closest('[data-field] .chip');
    if (chip) {
      const fieldEl = chip.closest('[data-field]'), path = fieldEl.dataset.field, def = fieldDefs[path];
      const opt = JSON.parse(chip.dataset.opt);
      if (path.endsWith('.positions') && !positionAllowed(fromField(fieldEl), opt)) return SM.UI.toast('隊長、忙內各限一位，單人無忙內。', true);
      if (path === 'manager.identity' && get(path) !== opt && isBankruptIdentity(opt)) { confirmRoute(opt, () => { set(path, opt); renderChips(fieldEl); }); return; }
      if (def.multi) { const l = [...(get(path) || [])]; const i = l.indexOf(opt); i >= 0 ? l.splice(i, 1) : l.push(opt); set(path, l); }
      else set(path, get(path) === opt && !def.required ? '' : opt);
      renderChips(fieldEl);
      if (path.startsWith('members.') && path.endsWith('.gender')) { syncMemberPhoto(fromField(fieldEl)); renderMembers(); return; }
      if (path.startsWith('members.')) refreshRoster();
      return;
    }
    const tool = e.target.closest('.icon-btn[data-act]');
    if (tool) fieldTool(tool.closest('[data-field]'), tool.dataset.act);
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !e.target.classList.contains('custom-in') || e.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    let text = e.target.value.trim(); if (!text) return;
    const fieldEl = e.target.closest('[data-field]'), path = fieldEl.dataset.field, def = fieldDefs[path];
    if (path.endsWith('.positions')) text = unique.find(r => norm(r) === norm(text)) || text;
    if (path.endsWith('.positions') && !positionAllowed(fromField(fieldEl), text)) return SM.UI.toast('隊長、忙內各限一位，單人無忙內。', true);
    (customOpts[optKey(path)] = customOpts[optKey(path)] || []).push(text);
    if (def.multi) { const l = [...(get(path) || [])]; if (!l.includes(text)) l.push(text); set(path, l); } else set(path, text);
    renderChips(fieldEl);
    if (path.startsWith('members.')) refreshRoster();
    const again = $('.custom-in', fieldEl); if (again) again.focus();
  });
  $$('[data-bulk]').forEach(b => b.addEventListener('click', () => {
    const stepEl = b.closest('.step');
    $$('[data-field]', stepEl).forEach(f => fieldTool(f, b.dataset.bulk));
  }));

  // ---------- 文字欄位 ----------
  function bindText(id, path, randomFn = null) {
    const el = document.getElementById(id);
    textFields[path] = randomFn;
    el.value = get(path);
    el.addEventListener('input', () => set(path, el.value));
    $('.field-tools', el.closest('[data-field]')).innerHTML = toolsHtml(Boolean(randomFn));
  }

  // ---------- 頭像（照原本開場的 3D 輪播：左右切換，最後一張是自訂卡） ----------
  let avCustom = '';   // 玩家貼的圖片網址
  const avList = () => [...D.avatars.map(a => ({ type: 'image', ...a })), avCustom ? { type: 'image', label: '自訂頭像', url: avCustom, custom: true } : { type: 'frosted', label: '自訂頭像' }];
  let avIndex = Math.max(0, D.avatars.findIndex(a => a.url === setup.manager.avatar));
  // 經紀人和自訂團員共用同一種輪播
  const cardsHtml = (list, fallback) => list.map((a, i) => a.type === 'frosted'
    ? `<div class="carousel-card card-frosted" data-i="${i}" role="button" tabindex="-1" aria-label="自訂頭像"><div class="frosted-icon">✧</div><div class="frosted-text">自訂頭像</div><div class="frosted-sub">在下方放圖</div></div>`
    : `<div class="carousel-card" data-i="${i}" role="button" tabindex="-1" aria-label="${esc(a.label || fallback)}"><img referrerpolicy="no-referrer" data-avatar-src="${esc(a.url)}" decoding="async" alt="${esc(a.label || fallback)}">${a.label ? `<div class="card-tag">${esc(a.label)}</div>` : ''}</div>`).join('');
  function placeCards(deck, index) {
    const cards = $$('.carousel-card', deck), total = cards.length;
    cards.forEach((card, i) => {
      const diff = (i - index + total) % total;
      card.classList.remove('state-center', 'state-left', 'state-right', 'state-hidden');
      card.classList.add(diff === 0 ? 'state-center' : diff === 1 ? 'state-right' : diff === total - 1 ? 'state-left' : 'state-hidden');
      const img = card.querySelector('img[data-avatar-src]');
      if (img && (diff === 0 || diff === 1 || diff === total - 1)) { img.src = img.dataset.avatarSrc; delete img.dataset.avatarSrc; }
    });
  }
  const brokenCard = img => { const ph = document.createElement('div'); ph.className = 'ph'; ph.textContent = '✧'; img.replaceWith(ph); };
  function renderAvatars() {
    if (setup.manager.avatar && !D.avatars.some(a => a.url === setup.manager.avatar)) avCustom = setup.manager.avatar;
    const list = avList(), deck = $('#carouselDeck');
    deck.innerHTML = cardsHtml(list, '經紀人頭像');
    $$('img', deck).forEach(img => img.addEventListener('error', () => brokenCard(img)));
    placeAvatars();
  }
  function placeAvatars() {
    const list = avList(), total = list.length;
    avIndex = (avIndex + total) % total;
    placeCards($('#carouselDeck'), avIndex);
    const cur = list[avIndex];
    setup.manager.avatar = cur.type === 'image' ? cur.url : '';
    $('#avatar-now').textContent = cur.type === 'image' ? (cur.custom ? '目前：自訂頭像' : '') : '目前：沒有頭像（可以在下面貼網址）';
  }
  const rotate = d => { avIndex += d; placeAvatars(); };
  $('#av-prev').addEventListener('click', () => rotate(-1));
  $('#av-next').addEventListener('click', () => rotate(1));
  $('#carouselDeck').addEventListener('click', e => { const c = e.target.closest('.carousel-card'); if (c) { avIndex = +c.dataset.i; placeAvatars(); } });
  $('.carousel-stage').addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { e.preventDefault(); rotate(-1); } if (e.key === 'ArrowRight') { e.preventDefault(); rotate(1); } });
  { // 手機左右滑
    let x0 = null;
    $('.carousel-stage').addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    $('.carousel-stage').addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) rotate(dx < 0 ? 1 : -1); x0 = null; });
  }
  $('#avatar-apply').addEventListener('click', () => {
    const inp = $('#avatar-url'), url = inp.value.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) { SM.UI.toast('網址要用 http:// 或 https:// 開頭', true); return; }
    avCustom = url; avIndex = avList().length - 1; inp.value = ''; renderAvatars();
  });
  $('[data-field="manager.avatar"] .field-tools').innerHTML = toolsHtml();

  // ---------- 擲骰（經紀人能力，範圍沿用舊版 60～99） ----------
  function renderStats(type) {
    const keys = type === 'personal' ? PERSONAL : BUSINESS;
    $(`#stats-${type}`).innerHTML = keys.map(k => `<button type="button" class="stat" data-reroll="${k}" title="只重擲這一項"><div class="k">${k}</div><div class="v" data-k="${k}">${setup.manager[type][k]}</div></button>`).join('');
    $(`#remain-${type}`).textContent = '點單項可以只重擲那一項';
  }
  // 擲骰不限次數（12/10 Cicily）；keys 傳一項就只重擲那一項
  function rollStats(type, only) {
    const keys = only ? [only] : (type === 'personal' ? PERSONAL : BUSINESS);
    const box = $(`#stats-${type}`);
    if (box.dataset.busy) return;
    box.dataset.busy = '1'; $(`#roll-${type}`).disabled = true;
    let n = 0;
    const t = setInterval(() => {
      keys.forEach(k => { const el = $(`#stats-${type} .v[data-k="${k}"]`); el.textContent = U.rand(55, 99); el.classList.add('rolling'); });
      if (++n >= 10) { clearInterval(t); keys.forEach(k => { setup.manager[type][k] = U.rand(60, 99); }); delete box.dataset.busy; $(`#roll-${type}`).disabled = false; renderStats(type); }
    }, 35);
  }
  ['personal', 'business'].forEach(type => $(`#stats-${type}`).addEventListener('click', e => { const b = e.target.closest('[data-reroll]'); if (b) rollStats(type, b.dataset.reroll); }));
  $('#roll-personal').addEventListener('click', () => rollStats('personal'));
  $('#roll-business').addEventListener('click', () => rollStats('business'));

  // ---------- 團員 ----------
  function makeMember(m) { return { ...U.clone(m), _id: U.uid('m') }; }
  const folded = new Set();
  const norm = value => String(value || '').normalize('NFKC').replace(/[\s\u200B-\u200D\uFEFF]/g, '').toLowerCase();
  const rivals = SM.World.RIVAL_MEMBERS;
  const reserved = new Set([...Object.values(rivals).flat(), ...D.npcs.map(n => n.name), '主管', '經紀人'].map(norm));
  const groupKeys = [...Object.keys(rivals), 'Prism-Pulse', '光稜節拍', 'Lumière', 'Lumiere', '微光'].map(norm);
  const takenGroup = name => groupKeys.includes(norm(name));
  const randomGroup = () => U.pick(D.names.group.filter(n => !takenGroup(n)));
  const portraits = window.SM_IMAGES;
  const malePhotos = portraits ? portraits.male.map((p, i) => ({ src: portraits.url(p), label: '男偶像 ' + (i + 1) })) : [];
  const femalePhotos = portraits ? portraits.female.map((p, i) => ({ src: portraits.url(p), label: '女偶像 ' + (i + 1) })) : [];
  const allPhotos = [...malePhotos, ...femalePhotos];
  const photos = allPhotos.map(x => x.src);
  function photoChoices(m) {
    if (m?.gender === '男') return malePhotos;
    if (m?.gender === '女') return femalePhotos;
    return allPhotos;
  }
  function syncMemberPhoto(m) {
    if (!m || !photos.includes(m.avatar)) return;
    const allowed = photoChoices(m).map(x => x.src);
    if (!allowed.includes(m.avatar)) m.avatar = U.pick(allowed) || '';
  }
  const stats = Object.keys(D.initialRanges);
  const unique = ['隊長', '忙內'];
  const MEMBER_AGE = [18, 25];
  const basics = [
    { key: 'gender', name: '性別', opts: ['男', '女', '不說'], noCustom: true },
    { key: 'age', name: '年齡', diceRange: MEMBER_AGE }
  ];
  const fields = [
    { key: 'positions', name: '個人定位', opts: D.positions, multi: true },
    { key: 'hook', name: '人設賣點', opts: D.memberHooks },
    { key: 'traits', name: '個性', opts: D.memberTraits, multi: true },
    { key: 'relation', name: '跟你的關係', opts: D.memberRelations,
      labels: Object.fromEntries(D.memberRelations.map(value => [value, SM.State.relationLabel(value)])) }
  ];
  const pending = new Map();
  const photoDrafts = new WeakMap(); // 打到一半的圖片網址，套用成功才換頭像
  const ownPhotos = new WeakMap(); // 玩家自己的圖，轉去看別張再轉回來還在
  function photoCards(m) {
    if (m.avatar && !photos.includes(m.avatar)) ownPhotos.set(m, m.avatar);
    const own = ownPhotos.get(m);
    return [...photoChoices(m).map(x => ({ type: 'image', url: x.src, label: x.label })), own ? { type: 'image', label: '自訂頭像', url: own } : { type: 'frosted' }];
  }
  function placePhoto(stage, m, index) {
    const list = photoCards(m), total = list.length;
    if (index == null) index = list.findIndex(x => x.url && x.url === m.avatar);
    else { index = (index + total) % total; pending.delete(m); m.avatar = list[index].url || ''; feedback(); }
    if (index < 0) index = total - 1;
    stage.dataset.at = index;
    placeCards(stage, index);
    stage.parentElement.querySelector('[data-photo-own]').hidden = index !== total - 1; // 轉到最後一張才需要貼網址、上傳
  }
  const otherNames = (others) => new Set([...reserved, norm(setup.manager.name), norm(SM.State.safeName(setup.manager.name)), ...others.map(m => norm(SM.State.safeName(m.name)))]);
  function randomName(others) {
    const used = otherNames(others);
    return U.pick(D.names.member.filter(n => !used.has(norm(n))));
  }
  function rollValues(keys, range) {
    return Object.fromEntries(keys.map(k => [k, U.rand(...range(k))]));
  }
  function fresh(others) {
    const gender = U.pick(['男', '女']), youngest = +others.find(x => x.positions.includes('忙內'))?.age || 0; // 已經有忙內的話，新抽的人不會比他小
    const age = U.rand(U.clamp(youngest, ...MEMBER_AGE), MEMBER_AGE[1]);
    return makeMember({ name: randomName(others), avatar: U.pick(photoChoices({ gender }))?.src || '', gender, age,
      skills: rollValues(D.skills, () => D.skillRange), ...rollValues(stats, k => D.initialRanges[k]),
      positions: [], traits: U.pickSome(D.memberTraits, 1, 3), hook: U.pick(D.memberHooks), relation: U.pick(D.memberRelations) });
  }
  function positionAllowed(m, value) {
    const role = unique.find(k => norm(k) === norm(value));
    if (!role) return true;
    return !(role === '忙內' && setup.members.length === 1) &&
      !setup.members.some(x => x !== m && x.positions.includes(role));
  }
  const specialties = { 主唱: '歌唱', 舞擔: '舞蹈', 門面: '魅力' };
  function assignRoles(targets) {
    const all = setup.members;
    targets.forEach(m => { m.positions = []; });
    const free = role => !all.some(m => m.positions.includes(role));
    const best = key => targets.reduce((a,b) => a.skills[key] >= b.skills[key] ? a : b);
    if (all.length > 1 && free('隊長')) U.pick(targets).positions.push('隊長');
    if (all.length > 1 && free('忙內')) {
      const candidates = targets.filter(m => !m.positions.includes('隊長') && all.every(x => !+x.age || +x.age >= +m.age)); // 忙內是年紀最小的
      if (candidates.length) U.pick(candidates).positions.push('忙內');
    }
    for (const [role, key] of Object.entries(specialties)) {
      if (free(role) && (targets.length > 1 || role === '主唱')) best(key).positions.push(role);
    }
    for (const m of targets) {
      if (!m.positions.some(r => !unique.includes(r))) {
        const options = targets.length > 1 ? ['副唱', 'Rapper'] : [...Object.keys(specialties), '副唱', 'Rapper'];
        m.positions.push(U.pick(options.filter(r => !specialties[r] || m.skills[specialties[r]] >= 70)));
      }
    }
  }
  function rosterIssues() {
    if (setup.team !== 'custom') return [];
    const errors = [];
    const used = otherNames([]);
    setup.members.forEach((m, i) => {
      const name = norm(SM.State.safeName(m.name));
      const label = '第 ' + (i + 1) + ' 位團員';
      if (!name) errors.push(label + '請填寫姓名');
      else if (used.has(name) || Object.hasOwn(Object.prototype, SM.State.safeName(m.name))) errors.push(label + '姓名重複或已保留，請換名');
      used.add(name);
      if (m.positions.some(r => !positionAllowed(m, r))) errors.push(label + '的隊長或忙內定位衝突');
      if (pending.has(m)) errors.push(label + '頭像處理中');
    });
    return errors;
  }
  function feedback() {
    const errors = rosterIssues(), notes = [];
    if (setup.team === 'custom') {
      if (setup.members.length > 1 && !setup.members.some(m => m.positions.includes('隊長'))) notes.push('尚未指定隊長，可繼續。');
    }
    $('#member-note').textContent = [...errors, ...notes].join('。');
    $('#group-note').textContent = setup.team === 'custom' && takenGroup(setup.group.name) ? '與競爭團體同名，請更換團名。' : '';
  }
  // 接手倒閉公司路線要自己取公司名，沒填不能建立
  const companyMissing = () => SM.State.routeOf({ manager: setup.manager }) === 'bankrupt' && !setup.company.name.trim();
  // 只在建立時要求名字，切換步驟時保留整份開局草稿。
  const managerMissing = () => !setup.manager.name.trim();
  function clearManagerNote() {
    if (managerMissing()) return;
    $('#mgr-note').textContent = '';
    $('#mgr-name').removeAttribute('aria-invalid');
  }
  function checkCreation() {
    if (!managerMissing()) return checkStep(LAST);
    $('#steps').hidden = $('#footer').hidden = false;
    goStep(1);
    $('#mgr-note').textContent = '請先填名字，或按右邊的隨機。';
    $('#mgr-name').setAttribute('aria-invalid', 'true');
    $('#mgr-name').focus();
    SM.UI.toast('還沒填經紀人名字，填好才能建立。', true);
    return false;
  }
  function checkStep(n) {
    feedback();
    const custom = setup.team === 'custom';
    const badGroup = custom && n > 3 && takenGroup(setup.group.name);
    const target = badGroup ? 3 : custom && n > 4 && rosterIssues().length ? 4 : 0;
    if (!badGroup && n > 3 && companyMissing()) {
      if (step !== 3) goStep(3, true);
      $('#company-note').textContent = '請先填公司名稱，或按右邊的隨機。';
      $('#company-name').setAttribute('aria-invalid', 'true');
      $('#company-name').focus();
      SM.UI.toast('還沒填公司名稱，填好才能建立。', true);
      return false;
    }
    if (!target) return true;
    if (step !== target) goStep(target, true);
    SM.UI.toast($(target === 3 ? '#group-note' : '#member-note').textContent, true);
    return false;
  }
  function rollButton(key, label) {
    return `<button type="button" class="icon-btn" data-roll="${key}" title="隨機${label}" aria-label="隨機${label}"><i class="ico ico-rand"></i></button>`;
  }
  function memberDetail(label, value) {
    return `<div class="member-detail"><strong>${esc(label)}</strong><div>${esc(value)}</div></div>`;
  }

  function portrait(m, i, custom) {
    if (custom) return `<div class="sub-field"><div class="field-head"><strong class="field-name">頭像<small>最後一張放自己的圖</small></strong>${rollButton('avatar', '頭像')}</div>
      <div class="carousel-stage" data-photo-stage tabindex="0" aria-label="第 ${i + 1} 位團員頭像輪播，可用左右鍵切換">
        <button class="carousel-nav-btn nav-prev" type="button" data-photo-turn="-1" aria-label="上一張">‹</button>
        <div class="carousel-deck">${cardsHtml(photoCards(m), '團員頭像')}</div>
        <button class="carousel-nav-btn nav-next" type="button" data-photo-turn="1" aria-label="下一張">›</button>
      </div>
      <div class="url-row portrait-row" data-photo-own hidden><input class="text-in" type="url" placeholder="貼上圖片網址（https://…）" aria-label="頭像網址" value="${esc(photoDrafts.get(m) || '')}">
        <button class="btn btn-sm" type="button" data-roll="url">套用</button>
        <label class="btn btn-sm">上傳圖片<input hidden data-upload type="file" accept="image/png,image/jpeg,image/webp"></label></div></div>`;
    return m.avatar
      ? `<img referrerpolicy="no-referrer" class="portrait-tile fixed-value" src="${esc(m.avatar)}" alt="${esc(m.name)}的頭像" loading="lazy">`
      : '<span class="portrait-tile">無</span>';
  }

  function skillRow(m, k, custom) {
    const score = m.skills[k], label = esc(k);
    const [min, max] = D.skillRange;
    const control = custom
      ? `<input type="range" data-skill="${label}" aria-label="${label}" min="${min}" max="${max}" value="${score}">
        <input type="number" inputmode="numeric" class="text-in num-in" data-score="${label}" aria-label="${label}（數字）" min="${min}" max="${max}" value="${score}">${rollButton(k,k)}`
      : `<span class="skill-track" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${score}" style="--score:${score}%"></span><span class="num">${score}</span>`;
    return `<div class="skill-row"><span>${label}</span>${control}</div>`;
  }
  // 新人團、糊團的成員人氣有上限；抽到的數字留著，改選別的狀態會恢復
  function fameCap() { return (setup.team === 'custom' && D.fameCaps[setup.group.status]) || null; }
  function fameOf(m) { return Math.min(m.人氣, fameCap()?.max ?? 100); }
  function fameText(m) { const cap = fameCap(); return `人氣 ${fameOf(m)} / 100${cap ? `（${cap.label}最高 ${cap.max}）` : ''}`; }
  // 數值下面的說明直接讀預設裡「人氣程度」「好感程度」的分段，改預設檔這裡就跟著變
  function levelRules(id) {
    const entry = (window.STARMAKER_PRESET?.entries || []).find(x => x.id === id);
    return [...(entry?.content || '').matchAll(/^(-?\d+)～(-?\d+)：(.+)$/gm)].map(([, low, high, text]) => ({ low: +low, high: +high, text }));
  }
  const fameRules = levelRules('n_popularity'), affinityRules = levelRules('n_affinity');
  const ruleOf = (rules, value) => rules.find(r => value >= r.low && value <= r.high)?.text || '';
  function levelHtml(m) {
    const rows = [['好感', ruleOf(affinityRules, m.好感度 ?? SM.State.initialAffinity(m.traits))], ['人氣', ruleOf(fameRules, fameOf(m))]];
    return rows.filter(([, text]) => text).map(([name, text]) => `<div>${name}：${esc(text)}</div>`).join('');
  }
  function refreshLevels() {
    $$('#members [data-levels]').forEach((el, i) => { if (setup.members[i]) el.innerHTML = levelHtml(setup.members[i]); });
  }
  function refreshFame() {
    $$('#members [data-fame]').forEach((el, i) => { if (setup.members[i]) el.textContent = fameText(setup.members[i]); });
    refreshLevels();
    const note = $('#fame-note'), cap = fameCap();
    if (note) { note.hidden = !cap; note.textContent = cap ? `選這個，每位成員的開局人氣最高 ${cap.max}，超過的會自動降到 ${cap.max}。` : ''; }
  }
  const radar = i => `<canvas class="radar" data-i="${i}" aria-hidden="true"></canvas>`;

  function renderMembers() {
    const custom = setup.team === 'custom';
    $('#members').innerHTML = setup.members.map((m, i) => `<article data-index="${i}" class="member${custom ? ' editor' : ''}${folded.has(m._id) ? ' collapsed' : ''}">
      <div class="member-top"><span class="idx">#${i + 1}</span>
        ${custom ? `<input class="text-in" data-name maxlength="20" aria-label="第 ${i+1} 位團員姓名" placeholder="團員姓名" value="${esc(m.name)}"><span class="field-name" aria-hidden="true">*</span>
        ${rollButton('name','姓名')}<button class="btn btn-sm" type="button" data-roll="member" title="整個人重新隨機產生">隨機成員</button>` : `<strong class="member-name">${esc(m.name)}</strong>`}
        ${custom && setup.members.length > 1 ? `<button class="btn btn-sm" type="button" data-remove="${i}">移除</button>` : ''}
        <button class="btn btn-sm" type="button" data-fold="${i}" aria-expanded="${!folded.has(m._id)}">${folded.has(m._id) ? '展開' : '收合'}</button>
      </div>
      <div class="member-sum">${esc(m.positions.join('、'))} · ${esc(m.hook)}</div>
      ${custom ? '<div class="member-basics"></div>' : ''}
      <div class="member-body">
        ${portrait(m, i, custom)}
        ${custom ? '' : radar(i)}
        <div class="skill-bars">${custom ? '<button class="btn btn-sm" type="button" data-roll="skills">全部能力隨機</button>' : ''}${D.skills.map(k => skillRow(m,k,custom)).join('')}</div>
      </div>
      <div class="member-details">
        ${custom ? '' : `
        ${memberDetail('個人定位', m.positions.join('、'))}
        ${memberDetail('個性', m.traits.join('、'))}
        ${memberDetail('人設賣點', m.hook)}
        ${m.relation ? memberDetail('跟你的關係', SM.State.relationLabel(m.relation)) : ''}`}
      </div>
      <div class="mini-stats">${custom
        ? `<label class="stat-pill">初始好感 <input type="number" class="text-in stat-num" data-affinity-in min="0" max="100" inputmode="numeric" aria-label="第 ${i + 1} 位團員初始好感" placeholder="${SM.State.initialAffinity(m.traits)}" value="${Number.isFinite(m.好感度) ? m.好感度 : SM.State.initialAffinity(m.traits)}"> / 100</label><span><span data-fame>${esc(fameText(m))}</span>${rollButton('人氣','人氣')}</span>`
        : `<span>好感 ${m.好感度} / 100</span><span>人氣 ${m.人氣} / 100</span>`}</div>
      <div class="note level-note" data-levels>${levelHtml(m)}</div>
      </article>`).join('');
    $('#add-member').hidden = !custom || setup.members.length >= MAX_MEMBERS;
    if (custom) $$('.member', roster).forEach((el,i) => {
      placePhoto($('[data-photo-stage]', el), setup.members[i]);
      mountFields($('.member-basics', el), 'members.' + i, basics);
      const details = $('.member-details', el);
      mountFields(details, 'members.' + i, fields);
      details.insertAdjacentHTML('beforeend', radar(i));
    });
    feedback();
    requestAnimationFrame(drawAllRadars);
}
  const roster = $('#members');
  const fromField = el => setup.members[Number(el.closest('[data-index]').dataset.index)];
  function refreshRoster() {
    feedback();
    refreshLevels();
    $$('[data-affinity-in]', roster).forEach(el => {
      const m = fromField(el), def = SM.State.initialAffinity(m.traits);
      el.placeholder = String(def);
      if (m.好感度 == null && document.activeElement !== el) el.value = String(def);
    });
    $$('.member-sum', roster).forEach((el, i) => {
      const m = setup.members[i];
      el.textContent = m.positions.join('、') + ' · ' + m.hook;
    });
  }
  function syncAffinity(el, commit = false) {
    const m = fromField(el);
    if (el.value === '') {
      delete m.好感度;
      refreshLevels();
      if (commit) el.value = String(SM.State.initialAffinity(m.traits));
      return;
    }
    if (!commit && !el.validity.valid) return;
    const v = U.clamp(Math.round(el.valueAsNumber), 0, 100);
    if (!Number.isFinite(v)) return;
    m.好感度 = v;
    refreshLevels();
    if (commit) el.value = String(v);
  }
  function syncSkill(el, commit = false) {
    const m = fromField(el), row = el.closest('.skill-row');
    const slider = $('[data-skill]', row), number = $('[data-score]', row);
    const key = slider.dataset.skill;
    // 輸入第一位數時暫不修正，離開欄位才限制範圍。清空則保留原分數。
    if (!commit && !el.validity.valid) return;
    if (!commit && el.value === '') return;
    const score = el.value === '' ? m.skills[key] : U.clamp(Math.round(el.valueAsNumber), ...D.skillRange);
    m.skills[key] = score;
    slider.value = score;
    if (el === slider || commit) number.value = score;
    drawRadar(setup.members.indexOf(m));
    feedback();
  }
  roster.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing && e.target.matches('[data-score],[data-affinity-in]')) e.target.blur();
  });
  roster.addEventListener('focusout', e => {
    if (e.target.matches('[data-score]')) syncSkill(e.target, true);
    if (e.target.matches('[data-affinity-in]')) syncAffinity(e.target, true);
  });
  roster.addEventListener('input', e => {
    const el = e.target, m = fromField(el);
    if (el.matches('.portrait-row input[type=url]')) photoDrafts.set(m, el.value);
    if (el.matches('[data-name]')) m.name = el.value;
    else if (el.matches('[data-skill],[data-score]')) return syncSkill(el);
    else if (el.matches('[data-affinity-in]')) return syncAffinity(el);
    else return;
    feedback();
  });
  roster.addEventListener('change', e => {
    const el = e.target, m = fromField(el);
    if (el.matches('[data-name]')) {
      el.value = m.name = SM.State.safeName(el.value);
      feedback();
    }
    if (el.matches('[data-upload]') && el.files[0]) loadPhoto(m, el.files[0]);
  });
  async function loadPhoto(m, source) {
    const token = {};
    pending.set(m, token);
    feedback();
    let timer;
    try {
      if (source instanceof File) {
        const data = await U.compressPhoto(source, 'member');
        if (pending.get(m) === token) {
          m.avatar = data;
        }
        return;
      }
      if (!/^https:\/\/[^\s'()"<>\\]+$/i.test(source)) throw Error('請輸入 HTTPS 圖片網址');
      const url = source;
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = url;
      await Promise.race([img.decode(), new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('圖片載入逾時，已保留原頭像')), 15000);
      })]);
      if (pending.get(m) !== token) return;
      m.avatar = url;
      photoDrafts.delete(m);
    } catch (err) {
      if (pending.get(m) === token) SM.UI.toast(err.name === 'Error' ? err.message : '無法讀取圖片，已保留原頭像', true);
    } finally {
      clearTimeout(timer);
      if (pending.get(m) === token) {
        pending.delete(m);
        if (setup.members.includes(m)) renderMembers();
      }
    }
  }
  roster.addEventListener('error', e => {
    if (e.target.matches('.portrait-tile')) e.target.replaceWith('圖片無法載入');
    if (e.target.matches('.carousel-card img')) brokenCard(e.target);
  }, true);
  const turnPhoto = (stage, d) => placePhoto(stage, fromField(stage), +stage.dataset.at + d);
  roster.addEventListener('click', e => {
    const stage = e.target.closest('[data-photo-stage]'), turn = e.target.closest('[data-photo-turn]'), card = e.target.closest('.carousel-card');
    if (turn) turnPhoto(stage, +turn.dataset.photoTurn);
    else if (stage && card && card.dataset.i !== stage.dataset.at) placePhoto(stage, fromField(stage), +card.dataset.i);
  });
  roster.addEventListener('keydown', e => {
    const stage = e.target.closest('[data-photo-stage]'), d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (stage && d) { e.preventDefault(); turnPhoto(stage, d); }
  });
  { // 手機左右滑
    let from = null;
    roster.addEventListener('touchstart', e => { const stage = e.target.closest('[data-photo-stage]'); from = stage && { stage, x: e.touches[0].clientX }; }, { passive: true });
    roster.addEventListener('touchend', e => { if (!from) return; const dx = e.changedTouches[0].clientX - from.x; if (Math.abs(dx) > 40) turnPhoto(from.stage, dx < 0 ? 1 : -1); from = null; });
  }
  roster.addEventListener('click', event => {
    const b = event.target.closest('[data-roll]');
    if (!b || setup.team !== 'custom') return;
    const m = fromField(b), others = setup.members.filter(x => x !== m);
    const key = b.dataset.roll;
    if (key === 'member') {
      if (!confirm('重新生成這位團員？姓名、頭像與設定都會被取代。')) return;
      const next = fresh(others);
      setup.members[setup.members.indexOf(m)] = next;
      assignRoles([next]);
    } else if (key === 'avatar') {
      pending.delete(m);
      const pool = photoChoices(m).map(x => x.src);
      const other = pool.filter(src => src !== m.avatar);
      m.avatar = U.pick(other.length ? other : pool) || '';
    } else if (key === 'url') {
      return loadPhoto(m, b.closest('.portrait-row').querySelector('input[type=url]').value.trim());
    } else if (key === 'name') m.name = randomName(others);
    else if (key === 'skills') m.skills = rollValues(D.skills, () => D.skillRange);
    else if (D.skills.includes(key)) m.skills[key] = U.rand(...D.skillRange);
    else if (key === '人氣') m[key] = U.rand(D.initialRanges[key][0], fameCap()?.max ?? D.initialRanges[key][1]);
    renderMembers();
  });
  $('#members').addEventListener('click', event => {
    const fold = event.target.closest('[data-fold]');
    if (fold) {
      const index = Number(fold.dataset.fold);
      const id = setup.members[index]._id;
      const collapsed = fold.closest('.member').classList.toggle('collapsed');
      if (collapsed) folded.add(id); else folded.delete(id);
      fold.setAttribute('aria-expanded', String(!collapsed));
      fold.textContent = collapsed ? '展開' : '收合';
      if (!collapsed) drawRadar(index);
      return;
    }
    const button = event.target.closest('[data-remove]');
    if (setup.team !== 'custom' || !button || setup.members.length <= 1) return;
    setup.members.splice(Number(button.dataset.remove), 1);
    if (setup.members.length === 1) setup.members[0].positions = setup.members[0].positions.filter(r => r !== '忙內');
    renderMembers();
  });
  let customMembers = null, customGroup, previousGroup;
  let lastGroup = D.teams.boy.group; // 最後一次套用的預設團名、路線
  function renderTeam() {
    $('[data-step="3"] .bulk').hidden = setup.team !== 'custom'; // 預設團的團名、路線是固定搭配，不給一鍵隨機或清空
    $('#team-pick').innerHTML = Object.entries(D.teams).map(([k, t]) => `<button type="button" class="chip" data-team="${k}" aria-pressed="${setup.team === k}">${esc(t.label)}</button>`).join('');
    $('#team-note').textContent = setup.team === 'custom'
      ? '建立 1～5 位團員。六項能力可直接輸入、拖曳或隨機（40～99）。'
      : '預設團的四位成員與角色資料已固定。到上一頁選「自定義」可自行組隊。';
  }
  $('#team-pick').addEventListener('click', e => {
    const b = e.target.closest('[data-team]'); if (!b) return;
    const k = b.dataset.team;
    if (k === setup.team) return;
    if (setup.team === 'custom') {
      customMembers = setup.members;
      customGroup = setup.group;
      setup.group = previousGroup;
    }
    const prev = lastGroup;
    setup.team = k;
    if (k === 'custom') {
      previousGroup = setup.group;
      setup.group = customGroup || U.clone(previousGroup);
      if (!customGroup && takenGroup(setup.group.name)) setup.group.name = randomGroup();
      $$('#group-fields [data-field]').forEach(renderChips);
      setup.members = customMembers || [fresh([])];
      if (!customMembers) assignRoles(setup.members);
    } else setup.members = D[D.teams[k].members].map(makeMember);
    $('#group-name').value = setup.group.name;
    // 各欄位分別判斷是否仍使用上一個預設值。
    const next = D.teams[k].group;
    if (next) {
      if (setup.group.name === prev.name) setup.group.name = next.name;
      if (setup.group.concept === prev.concept) setup.group.concept = next.concept;
      if (JSON.stringify(setup.group.keywords) === JSON.stringify(prev.keywords)) setup.group.keywords = [...next.keywords];
      lastGroup = next;
      $('#group-name').value = setup.group.name;
      $$('#group-fields [data-field]').forEach(renderChips);
    }
    renderTeam(); renderMembers(); refreshFame(); renderCharIntro();
  });
  renderTeam();

  $('#add-member').addEventListener('click', () => {
    if (setup.team !== 'custom' || setup.members.length >= MAX_MEMBERS) return;
    const next = fresh(setup.members);
    setup.members.push(next);
    assignRoles([next]);
    renderMembers();
  });
  function drawAllRadars() { setup.members.forEach((_, i) => drawRadar(i)); }
  function drawRadar(i) {
    const c = $(`.radar[data-i="${i}"]`);
    if (!c || !c.clientWidth) return;
    const css = getComputedStyle(document.documentElement);
    const accent = css.getPropertyValue('--accent').trim() || '#8fd3ff', muted = css.getPropertyValue('--muted').trim() || '#a9a6d6';
    const s = c.clientWidth, dpr = window.devicePixelRatio || 1;
    c.width = s * dpr; c.height = s * dpr;
    const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, s, s);
    const vals = setup.members[i].skills, keys = D.skills, n = keys.length, cx = s / 2, cy = s / 2, R = s / 2 - 30;
    const ang = k => k * 2 * Math.PI / n - Math.PI / 2;
    ctx.strokeStyle = 'rgba(150,160,220,.28)'; ctx.lineWidth = 1;
    for (let l = 1; l <= 4; l++) { ctx.beginPath(); for (let k = 0; k < n; k++) { const r = R * l / 4; ctx[k ? 'lineTo' : 'moveTo'](cx + r * Math.cos(ang(k)), cy + r * Math.sin(ang(k))); } ctx.closePath(); ctx.stroke(); }
    ctx.font = '11px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    keys.forEach((key, k) => {
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + R * Math.cos(ang(k)), cy + R * Math.sin(ang(k))); ctx.stroke();
      const lx = cx + (R + 16) * Math.cos(ang(k)), ly = cy + (R + 12) * Math.sin(ang(k));
      ctx.fillStyle = muted; ctx.fillText(key, lx, ly);
    });
    ctx.beginPath();
    keys.forEach((key, k) => { const r = R * U.clamp(vals[key], 0, 100) / 100; ctx[k ? 'lineTo' : 'moveTo'](cx + r * Math.cos(ang(k)), cy + r * Math.sin(ang(k))); });
    ctx.closePath(); ctx.globalAlpha = .3; ctx.fillStyle = accent; ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = accent; ctx.lineWidth = 2; ctx.stroke();
  }

  // ---------- 故事怎麼寫（直接連到設定） ----------
  const STORY_FIELDS = [
    { key: 'emotion', name: '情感濃度', hint: '沙盒模擬用，越高越容易發生意料之外的戀愛關係', required: true, noCustom: true, opts: ['低', '中', '高'], labels: { 低: '低（都給我守豆德）', 中: '中（正常戀愛發展）', 高: '高（我嗑的cp是真的嗎）' } },
    { key: 'affinityPace', name: '攻略難度', hint: '好感累積的快慢，團員和其他角色都適用', required: true, noCustom: true, opts: ['細水長流', '自然升溫', '甜寵模式'] },
    { key: 'romance', name: '旗下藝人攻略開關', hint: '開：藝人可以發展感情線；關：只維持工作關係', required: true, noCustom: true, opts: [true, false], labels: { true: '開', false: '關' } },
    { key: 'speed', name: '推進速度', hint: '單選', required: true, noCustom: true, opts: ['細膩', '標準', '快速'] },
    { key: 'mode', name: '敘事模式', hint: '選了會套用那組預設，細項在 ⚙ → 預設（進階）裡調', required: true, noCustom: true, opts: ['RP', '小說'], labels: { RP: 'RP（第二人稱、不搶話，一來一回）', 小說: '小說（第三人稱、全知，描寫較多）' } },
  ];
  function renderStory() { mountFields($('#story-fields'), 'story', STORY_FIELDS); }
  S.onChange(({ path }) => { if ((path.startsWith('story') || path === '*') && step === 5) renderStory(); });

  // ---------- 由選項拼出經紀人背景 ----------
  function buildBio() {
    return SM.State.managerBio(setup.manager);
  }

  // ---------- 確認頁 ----------
  const route = () => SM.State.routeOf({ manager: setup.manager });
  const agency = D.gameSettings.company;
  const companyDetails = () => {
    const { name = '', scale = '', background = '' } = route() === 'agency' ? agency : setup.company;
    return { name: name.trim(), scale: scale.trim(), background: background.trim() };
  };
  // 經紀人自己的存款：玩家填，沒填就用手機錢包的預設
  function savings() {
    const value = String(setup.manager.savings ?? '').trim(), amount = Math.round(Number(value));
    return value && Number.isSafeInteger(amount) ? U.clamp(amount, 0, 999999999) : null;
  }
  function renderCompany() {
    const fixed = route() === 'agency';
    $('#company-fields').hidden = fixed; $('#company-fixed').hidden = !fixed;
    $('#company-fixed .company-text').textContent = `${agency.name}：${agency.background}`;
  }
  function renderSummary() {
    const g = setup.group, company = companyDetails();
    const rows = [
      ['經紀人', setup.manager.name.trim() || '（未命名）'],
      ['團名', g.name || '（未命名）'],
      ['公司名稱', company.name || '（未設定）'],
      ['公司規模', company.scale || '（未設定）'],
      ['公司背景', company.background || '（未設定）'],
      ['你的存款', savings() == null ? '（沒填，$10,000）' : '$' + savings().toLocaleString('en-US')],
      ['路線', [g.concept, g.status, g.vibe].filter(Boolean).join('／') || '（未選）'],
      ['風格', g.keywords.join('、') || '（未選）'],
      ['團員', setup.members.map(m => {
        const detail = [m.gender, m.age && m.age + ' 歲', m.hook, SM.State.relationLabel(m.relation)].filter(Boolean).join('，');
        return (m.name || '（未命名）') + (detail ? '（' + detail + '）' : '');
      }).join('、')]
    ];
    $('#summary').innerHTML = rows.map(([k, v]) => `<div class="sum-row"><span class="k">${k}</span><span>${esc(v)}</span></div>`).join('');
    const warns = [];
    if (!g.name.trim()) warns.push('團名是空的（會先叫「未命名團體」）');
    const blank = setup.members.filter(m => !m.name.trim()).length;
    if (blank) warns.push(`有 ${blank} 位團員沒有名字（會先叫「團員1」這樣的名字）`);
    const names = setup.members.map(m => m.name.trim()).filter(Boolean);
    const dup = names.filter((n, i) => names.indexOf(n) !== i);
    if (dup.length) warns.push(`團員名字重複：${[...new Set(dup)].join('、')}`);
    if (names.some(n => n.includes('.'))) warns.push('名字裡的「.」會換成「・」');
    $('#summary').insertAdjacentHTML('beforeend', warns.length ? `<div class="err-box" style="border-color:var(--warn);background:transparent"><b style="color:var(--warn)">開始前看一下</b><div>${warns.map(esc).join('<br>')}</div></div>` : '');
    const bio = buildBio();
    $('#bio-preview').textContent = bio ? `你的設定：${bio}` : '你的設定尚未填寫。';
  }
  // 準備頁的 AI 連線狀態（設定一改就跟著更新）
  function renderApiStatus() {
    const box = $('#api-status'); if (!box) return;
    const api = S.get('api'), mp = S.mainProfile(), ok = !!(mp.connectedAt && api.narratorModel && S.getApiKey());
    const prov = (SM.API.PROVIDERS[mp.provider] || {}).label || mp.provider;
    // 已經連好就不再問一次，只留故事怎麼寫
    const prep = box.closest('.step'), heads = $$('.prep-h', prep);
    heads[0].textContent = ok ? '故事怎麼寫' : '1. 故事怎麼寫';
    heads[1].hidden = box.hidden = ok;
    $('.step-head p', prep).textContent = ok ? '角色建好了。這些之後都能在右上角 ⚙ 改。' : '角色建好了。最後兩件事，之後都能在右上角 ⚙ 改。';
    box.innerHTML = ok
      ? `<div class="ok-box">已連上：${esc(mp.name)}・${esc(prov)}・${esc(api.narratorModel)}</div><button class="btn btn-sm" type="button" data-open-api style="margin-top:8px">更改</button>`
      : `<div class="err-box" style="border-color:var(--warn);background:transparent"><b style="color:var(--warn)">還沒連上 AI</b><div>這個遊戲用你自己的 AI 金鑰（OpenAI、Claude、Gemini、DeepSeek、OpenRouter 或其他相容服務）。金鑰只存在你的瀏覽器。</div><button class="btn btn-sm btn-primary" type="button" data-open-api style="margin-top:8px">設定 AI 連線</button></div>`;
    $('[data-open-api]', box).addEventListener('click', () => SM.UI.openDrawer('api'));
  }
  S.onChange(({ path }) => { if (path.startsWith('api') || path === '*') renderApiStatus(); });

  // ---------- 步驟切換 ----------
  const STEP_NAMES = ['你是誰', '本事', '團體', '團員', '確認'];
  const LAST = STEP_NAMES.length;
  function goStep(n, redirect = false) {
    if (!redirect && n > step && !checkStep(n)) return;
    feedback();
    if (n !== step && expandedField) setExpandedField(null);
    step = n;
    $$('#view-setup .step').forEach(s => { s.hidden = s.dataset.step !== String(n); });
    refreshChoiceRows();
    $('#steps').innerHTML = STEP_NAMES.map((name, i) => `<button type="button" class="step-dot${i + 1 < n ? ' done' : ''}" ${i + 1 === n ? 'aria-current="step"' : ''} data-go="${i + 1}"><span class="n">${i + 1}</span>${name}</button>`).join('');
    { const cur = $('#steps [aria-current]'), bar = $('#steps'); if (cur && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = cur.offsetLeft - (bar.clientWidth - cur.offsetWidth) / 2; } // 手機上目前步驟永遠看得到
    $('#btn-prev').style.visibility = n > 1 ? 'visible' : 'hidden';
    $('#btn-next').textContent = n === LAST ? '建立' : '下一步';
    if (n === 4) requestAnimationFrame(drawAllRadars);
    if (n === 3) renderCompany();
    if (n === LAST) renderSummary();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $('#steps').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) goStep(+b.dataset.go); });
  $('#btn-prev').addEventListener('click', () => step > 1 && goStep(step - 1));
  $('#btn-next').addEventListener('click', () => (step < LAST ? goStep(step + 1) : finish()));

  // ---------- 開始遊戲 ----------
  const marketChoices = $('#market-choices');
  function renderMarket() {
    const selected = SM.State.marketOf(setup.market);
    marketChoices.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.market === setup.market)));
    $('#market-hint').textContent = selected ? '' : '這個選擇會帶進故事開場和小手機。';
  }
  marketChoices.innerHTML = Object.entries(SM.State.MARKETS).map(([value, market]) =>
    `<button type="button" class="chip" data-market="${value}" aria-pressed="false">${esc(market.label)}</button>`).join('');
  marketChoices.addEventListener('click', event => {
    const choice = event.target.closest('[data-market]');
    if (!choice) return;
    setup.market = choice.dataset.market;
    renderMarket();
  });

  function openingDraft() {
    const data = U.clone(setup);
    data.members = data.members.map(({ _id, ...rest }) => {
      if (data.team === 'custom') {
        rest.name = SM.State.safeName(rest.name);
        rest.好感度 = rest.好感度 ?? SM.State.initialAffinity(rest.traits);
        rest.人氣 = fameOf(rest);
      }
      return rest;
    });
    data.companyRoute = route();
    data.manager.savings = savings() ?? '';
    data.company = companyDetails();
    data.managerBio = buildBio();
    return data;
  }
  window.SM_OPENING_DRAFT=openingDraft;
  function finish(){
    if (!checkCreation()) return;
    window.STAR_MAKER_SETUP=openingDraft();
    showPrep();
  }
  // 建完角色 → 開始前的準備（故事怎麼寫＋AI 連線）
  function showPrep() {
    $('#footer').hidden = true; $('#steps').hidden = true;
    $$('#view-setup .step').forEach(s => { s.hidden = s.dataset.step !== 'prep'; });
    renderStory(); renderApiStatus(); renderMarket();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  // 選到接手倒閉公司的身份時立刻提示：確認才選上，取消就維持原本的選擇
  const isBankruptIdentity = identity => SM.State.routeOf({ manager: { identity } }) === 'bankrupt';
  function confirmRoute(identity, accept) {
    noticeBox(`<h2 id="notice-h">這條路線沒有新手引導</h2>
      <p>你選的身分是「${esc(identity)}」。</p>
      <p>公司開局欠 100 萬，資金低於 0 就破產，遊戲結束。公司名稱必填。</p>`, accept);
  }
  // 從頭開始設定時，先列出必填必選
  function startNotice() {
    noticeBox(`<h2 id="notice-h">必填必選</h2>
      <ul><li>玩家名字</li><li>要帶的團（預設男團／預設女團／自定義）</li></ul><p>其他選填，可空白</p>`);
  }
  // 開局頁還留著上次填的內容：問要保留還是清空。保留的人已經看過必填必選，不再列一次。
  // 清空是重新載入這一頁，存檔、自己存的內容和 AI 設定都不會動到。
  const FRESH = 'starmaker.openFresh';
  const filledState = () => JSON.stringify([setup, customMembers, customGroup, customOpts]);
  let blankState;
  function leftoverNotice() {
    noticeBox('<h2 id="notice-h">檢測到上次填的紀錄，要保留還是清空？</h2>', () => {
      try { sessionStorage.setItem(FRESH, '1'); } catch (e) { /* 存不了就回到首頁，一樣是清空的 */ }
      location.reload();
    }, { back: '保留', ok: '清空' });
  }
  // 有 accept 才有兩個按鈕；沒有就只有「知道了」
  function noticeBox(html, accept, { back: backText = '取消', ok: okText = '確認', done } = {}) {
    const box = document.createElement('div'), back = document.activeElement;
    box.className = 'welcome-scrim';
    box.innerHTML = `<div class="welcome panel" role="${accept ? 'alertdialog' : 'dialog'}" aria-modal="true" aria-labelledby="notice-h">${html}
      <div class="actions">${accept ? `<button class="btn" type="button" data-notice="back">${backText}</button>` : ''}<button class="btn btn-primary" type="button" data-notice="ok">${accept ? okText : '知道了'}</button></div></div>`;
    document.body.appendChild(box);
    const close = () => { box.remove(); if (back?.isConnected) back.focus({ preventScroll: true }); done?.(); };
    box.addEventListener('click', e => { const b = e.target.closest('[data-notice]'); if (!b) return; close(); if (b.dataset.notice !== 'back') accept?.(); });
    box.addEventListener('keydown', e => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') { e.preventDefault(); const list = $$('[data-notice]', box); list[(list.indexOf(document.activeElement) + 1) % list.length].focus(); }
    });
    $('[data-notice="ok"]', box).focus();
  }
  // 確認最後的開局選項後才取代上一局的自動存檔。
  const goMain = () => {
    if (!SM.State.marketOf(setup.market)) {
      $('#market-hint').textContent = '請先選擇韓娛、中娛或日娛。';
      marketChoices.querySelector('button').focus();
      return;
    }
    startGame();
  };
  const startGame = async () => {
    if (!checkCreation()) return;
    try {
      const { id } = SM.Game.newGame(openingDraft());
      await SM.Save.saveSlot('auto');
      location.href = 'main.html#new-' + encodeURIComponent(id);
    } catch (e) { SM.UI.toast('開局存檔失敗，可以再試一次。', true); }
  };
  $('#btn-play').addEventListener('click', goMain);
  $('#btn-back-edit').addEventListener('click', () => { $('#steps').hidden = false; $('#footer').hidden = false; goStep(LAST); });
  function showDone() {
    const g = SM.Game.get();
    $('#view-cover').hidden = true; $('#view-setup').hidden = false; $('#footer').hidden = true;
    $$('#view-setup .step').forEach(s => { s.hidden = s.dataset.step !== 'done'; });
    $('#steps').hidden = true;
    $('#done-text').textContent = `${g.state.經紀人.姓名}，開始帶 ${g.state.團體.團名} 吧。`;
  }
  $('#btn-peek-prompt').addEventListener('click', () => SM.UI.openDrawer('preset', { preview: true }));
  $('#btn-restart').addEventListener('click', () => { $('#steps').hidden = false; $('#footer').hidden = false; goStep(1); });
  // 讀進來的遊戲先寫進自動存檔（主畫面從自動存檔開），寫完再換頁
  document.addEventListener('sm:gameloaded', () => { SM.Save.saveSlot('auto').catch(e => console.warn('[STAR MAKER] 自動存檔失敗', e)).finally(() => { location.href = 'main.html'; }); });

  // ---------- 封面 ----------
  const tabs = $$('.tab');
  const selectTab = t => {
    tabs.forEach(x => { x.setAttribute('aria-selected', String(x === t)); x.tabIndex = x === t ? 0 : -1; });
    $$('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== t.dataset.tab; });
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectTab(t));
    t.addEventListener('keydown', e => { // 左右鍵切換分頁
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault(); const n = tabs[(i + d + tabs.length) % tabs.length]; selectTab(n); n.focus();
    });
  });
  selectTab(tabs[0]);
  $('#char-card').addEventListener('error', e => {
    if (e.target.matches('.char-avatar img')) e.target.replaceWith('？');
  }, true);
  function renderCharIntro() {
    const presetCard = (label, m) => ({ name: m.name || '？', avatar: m.avatar, meta: label + ' · ' + (m.positions.join('、') || '未定'), tags: [m.hook, ...m.traits, SM.State.relationLabel(m.relation)].filter(Boolean), desc: '' });
    const people = [
      ...D.defaultMembers.map(m => presetCard('預設男團（Prism-Pulse）', m)),
      ...D.defaultGirls.map(m => presetCard('預設女團（Lumière）', m))
    ];
    $('#char-chips').innerHTML = people.map((p, i) => `<button class="chip" type="button" aria-pressed="${i === 0}" data-ci="${i}">${esc(p.name)}</button>`).join('');
    const show = i => {
      const p = people[i];
      $$('#char-chips .chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.ci === String(i))));
      const avatar = p.avatar ? `<img referrerpolicy="no-referrer" src="${esc(p.avatar)}" alt="">` : esc(p.name[0]);
      $('#char-card').innerHTML = `<div class="char-card"><div class="char-avatar">${avatar}</div><div><h3>${esc(p.name)}</h3><div class="meta">${esc(p.meta)}</div><div class="tagline">${p.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>${p.desc ? `<p class="note" style="margin:8px 0 0;font-size:14px">${esc(p.desc)}</p>` : ''}</div></div>`;
    };
    $('#char-chips').onclick = e => { const b = e.target.closest('[data-ci]'); if (b) show(+b.dataset.ci); };
    show(0);
  }
  $('#btn-start').addEventListener('click', () => { $('#view-cover').hidden = true; $('#view-setup').hidden = false; $('#footer').hidden = false; $('#steps').hidden = false; goStep(1); if (filledState() === blankState) startNotice(); else leftoverNotice(); });
  $('#btn-back-cover').addEventListener('click', () => { $('#view-setup').hidden = true; $('#footer').hidden = true; $('#view-cover').hidden = false; renderCharIntro(); window.scrollTo({ top: 0 }); });
  const auto = SM.Save.listSlots().find(s => s.slot === 'auto');
  if (auto && !auto.empty) {
    const btn = $('#btn-continue'); btn.hidden = false; // 提示由首頁獨立區塊顯示，不以存檔名稱覆蓋
    btn.addEventListener('click', () => SM.Save.loadSlot('auto').then(() => document.dispatchEvent(new CustomEvent('sm:gameloaded')), e => SM.UI.toast('讀取失敗：' + e.message, true)));
  }

  // ---------- 首頁提示：每次打開或重新整理都跳（展覽時同一台電腦會換人用） ----------
  let cleared = false; // 剛按了「清空」：直接回到開局頁，不再跳首頁提示
  try { cleared = sessionStorage.getItem(FRESH) === '1'; sessionStorage.removeItem(FRESH); } catch (e) { /* 讀不到就照一般流程 */ }
  const expo = !!SM.Expo?.on; // 展覽連線開著：先跳公告，也不用請玩家填金鑰
  function welcome() {
    const w = document.createElement('div');
    w.className = 'welcome-scrim';
    w.innerHTML = `<div class="welcome panel" role="dialog" aria-modal="true" aria-labelledby="welcome-h">
      <h2 id="welcome-h">第一次來嗎？</h2>
      <ol>
        <li>${expo ? '展覽期間不用填 API 金鑰，直接就能玩。' : '先填 API 金鑰，沒有 API 不能玩。OpenAI、Claude、Gemini 等都可以，金鑰只存在你的瀏覽器。'}</li>
        <li>按「開始設定」，建立你的經紀人和團。</li>
        <li>選故事怎麼寫，就可以開始玩。</li>
      </ol>
      <div class="actions"><button class="btn" type="button" data-w="ok">我先逛逛</button><button class="btn btn-primary" type="button" data-w="${expo ? 'start' : 'api'}">${expo ? '開始設定' : '設定 AI'}</button></div>
    </div>`;
    document.body.appendChild(w);
    const closeW = () => w.remove();
    w.addEventListener('click', e => {
      const b = e.target.closest('[data-w]');
      if (b) { closeW(); if (b.dataset.w === 'api') SM.UI.openDrawer('api'); else if (b.dataset.w === 'start') $('#btn-start').click(); else $('#btn-start').focus(); }
    });
    w.addEventListener('keydown', e => { if (e.key === 'Escape') closeW(); });
    setTimeout(() => $('.btn-primary', w).focus(), 60);
  }
  if (!cleared) {
    if (expo) noticeBox('<h2 id="notice-h">智慧人機互動期末展・限時大優惠</h2><p>展覽期間<b>免填 API 金鑰</b>，打開就能玩。用的是 Google 贈金，大家隨便用！</p><p>活動到 12 月 27 日晚上 11:59 為止。</p>', null, { done: welcome });
    else welcome();
  }

  // ---------- 星空 ----------
  (function starfield() {
    const c = $('#starfield'), ctx = c.getContext('2d');
    let w, h, stars = [], raf = 0, meteor = null, nextMeteor = 0;
    const colors = ['143,211,255', '201,162,255', '236,235,255'];
    const still = () => document.documentElement.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
    function resize() {
      const dpr = window.devicePixelRatio || 1;
      w = innerWidth; h = innerHeight; c.width = w * dpr; c.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = Array.from({ length: Math.round(Math.min(160, w * h / 9000)) }, () => ({ x: Math.random() * w, y: Math.random() * h, r: Math.random() * 1.6 + .3, v: Math.random() * .25 + .05, t: Math.random() * Math.PI * 2, c: U.pick(colors) }));
      draw();
    }
    function draw() {
      ctx.clearRect(0, 0, w, h);
      const move = !still();
      for (const s of stars) {
        if (move) { s.t += .02; s.y -= s.v; if (s.y < -4) { s.y = h + 4; s.x = Math.random() * w; } }
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fillStyle = `rgba(${s.c},${.35 + .45 * Math.sin(s.t)})`; ctx.fill();
      }
      // 偶爾一顆流星（大約每 6～14 秒）
      if (move) {
        const now = performance.now();
        if (!meteor && now > nextMeteor) { meteor = { x: Math.random() * w * .7 + w * .2, y: Math.random() * h * .35, life: 0 }; nextMeteor = now + 6000 + Math.random() * 8000; }
        if (meteor) {
          meteor.life += 1; const p = meteor.life / 55, x = meteor.x - p * w * .35, y = meteor.y + p * w * .18;
          const g = ctx.createLinearGradient(x, y, x + 90, y - 46);
          g.addColorStop(0, `rgba(236,235,255,${.9 * (1 - p)})`); g.addColorStop(1, 'rgba(201,162,255,0)');
          ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 90, y - 46); ctx.stroke();
          if (p >= 1) meteor = null;
        }
      }
      cancelAnimationFrame(raf);
      if (move && !document.hidden) raf = requestAnimationFrame(draw);
    }
    addEventListener('resize', resize);
    document.addEventListener('visibilitychange', draw);
    document.addEventListener('sm:display', () => { draw(); drawAllRadars(); });
    nextMeteor = performance.now() + 2500;
    resize();
  })();

  // ---------- 初始化 ----------
  bindText('mgr-name', 'manager.name', () => U.pick(D.names.manager));
  $('#mgr-name').addEventListener('input', clearManagerNote);
  bindText('group-name', 'group.name', () => setup.team === 'custom' ? randomGroup() : U.pick(D.names.group));
  $('#group-name').addEventListener('input', feedback);
  bindText('company-name', 'company.name', () => U.pick(D.names.company));
  bindText('company-scale', 'company.scale');
  const clearCompanyNote = () => { if (!companyMissing()) { $('#company-note').textContent = ''; $('#company-name').removeAttribute('aria-invalid'); } };
  $('#company-name').addEventListener('input', clearCompanyNote);
  $('[data-field="company.name"]').addEventListener('click', () => setTimeout(clearCompanyNote)); // 按隨機或清空
  bindText('company-background', 'company.background');
  bindText('mgr-savings', 'manager.savings');
  renderAvatars();
  mountFields($('#mgr-fields'), 'manager', D.manager);
  mountFields($('#group-fields'), 'group', D.group);
  $('[data-field="group.status"]').insertAdjacentHTML('beforeend', '<p class="note" id="fame-note" aria-live="polite" hidden></p>');
  refreshFame();
  renderStats('personal'); renderStats('business');
  renderMembers();
  renderCharIntro();
  addEventListener('resize', () => step === 4 && drawAllRadars());
  SM.UI.mountDrawer();
  window.STAR_MAKER_SETUP = window.STAR_MAKER_SETUP || { ...U.clone(setup), managerBio: '' };
  blankState = filledState();
  if (cleared) $('#btn-start').click();
})();
