/* 世界書讀取（仿酒館 World Info）
   - 藍燈（constant: true）：每回合都放
   - 綠燈（constant: false）：掃描最近 scanDepth 則訊息（含本回合玩家輸入），有出現關鍵字才放
   - position：'before' 放在預設的「世界書（前）」位置／'after' 放在「世界書（後）」／'depth' 插進歷史回合，從最後往前數 depth 則
   - order：小的先放；超過字數上限時，先保留藍燈，再依 order 由小到大保留，放不下的捨棄
   - route：'agency'（在盛景娛樂上班）或 'bankrupt'（接手家裡快倒閉的公司），只在那條公司路線才放；不寫就兩條都放
   - hidden: true：照常送給 AI，但不會出現在設定的清單、試試看、prompt 預覽和匯出檔
   - 關鍵字不分大小寫；寫成 /正則/旗標 可以用正規表示式
   先不做：次要關鍵字（AND／NOT）、機率觸發、遞迴觸發（已和使用者確認） */
(function () {
  'use strict';
  const SM = window.SM;
  const U = SM.util;
  const CUSTOM_KEY = 'starmaker.worldbook.custom.v1';

  // 舊版世界書沒有市場條目，匯出檔也不包含隱藏條目。讀取時只補缺少的項目。
  function data() {
    const base = window.STARMAKER_WORLDBOOK || { entries: [] }, custom = U.store.get(CUSTOM_KEY, null);
    if (!custom) return base;
    const ids = new Set(custom.entries.map(e => e.id));
    return { ...custom, entries: [...custom.entries, ...(base.entries || []).filter(e => (e.hidden || e.market) && !ids.has(e.id))] };
  }
  const routeMatch = (e, route) => !e.route || [].concat(e.route).includes(route);
  // 「經紀公司・練習室」只算練習室，不會順便觸發「經紀公司」的條目；寫全名當關鍵字也能命中
  const ROOMS = ['經紀公司・練習室', '經紀公司・錄音室'];
  function textMatcher(text) {
    const rooms = ROOMS.filter(name => text.includes(name));
    const plain = rooms.reduce((all, name) => all.replaceAll(name, name.split('・')[1]), text);
    return f => f(plain) || rooms.some(name => f(name) && !f('經紀公司'));
  }

  function presetTeam(setup) {
    if (setup?.team) return setup.team;
    if (setup?.group?.name === 'Prism-Pulse（光稜節拍）') return 'boy';
    if (setup?.group?.name === 'Lumière（微光）') return 'girl';
    return null;
  }
  // 預設團條目：開局選哪一團就只送那一團的完整設定。
  // 沒選的預設團用對手版（otherTeam，綠燈）：排行榜上有這團、而且不是玩家帶的團才可以用。
  // 自己組的團有成員跟那一團的人同名（或名字裡包含）時也不送，免得別人的設定混到玩家的成員身上。
  const OTHER_GROUPS = { boy: 'Prism-Pulse（光稜節拍）', girl: 'Lumière（微光）' };
  function sameNameAsOwn(group, game) {
    if (['boy', 'girl'].includes(presetTeam(game?.setup))) return false;
    const own = Object.keys(game?.state?.成員 || {});
    return (SM.World?.RIVAL_MEMBERS?.[group] || []).some(name => own.some(mine => mine.includes(name)));
  }
  function otherOK(e, game) {
    if (!e.otherTeam) return true;
    const group = OTHER_GROUPS[e.otherTeam];
    return e.otherTeam !== presetTeam(game?.setup) && (game?.world?.對手 || []).some(r => Array.isArray(r) && r[0] === group) && !sameNameAsOwn(group, game);
  }
  // 公司與團體：照本局排行榜列出每家公司旗下的團（玩家帶的團也列進去）
  function companyGroups(setup, world, state) {
    const AG = SM.World?.AGENCY || '盛景娛樂（GRANDVIEW）', own = state?.團體?.團名 || setup?.group?.name || '';
    const map = new Map([[AG, []]]);
    const route = SM.State?.routeOf ? SM.State.routeOf(setup) : 'agency';
    if (own && route !== 'bankrupt') map.get(AG).push(`${own}（玩家帶的團）`);
    for (const r of world?.對手 || []) if (Array.isArray(r) && r[0]) { const c = String(r[2] || '其他'); if (!map.has(c)) map.set(c, []); map.get(c).push(r[0]); }
    const lines = [...map].filter(([, g]) => g.length).map(([c, g]) => `・${c}：${g.join('、')}`);
    if (own && route === 'bankrupt') lines.unshift(`・玩家自家經紀公司：${own}（玩家帶的團）`);
    return lines.join('\n');
  }
  const entryTeam = e => e.id?.startsWith?.('wb_prism_') ? 'boy' : e.id?.startsWith?.('wb_lumiere_') ? 'girl' : null;

  // 套上設定分頁裡的修改（開關、藍綠燈、關鍵字）
  function resolveEntries(d, overrides) {
    const ov = overrides || {};
    return (d && d.entries ? d.entries : []).map(e => {
      const o = ov[e.id] || {};
      const teamScope = entryTeam(e);
      return {
        ...U.clone(e),
        teamScope,
        enabled: o.enabled ?? (e.enabled !== false),
        constant: teamScope ? false : o.constant ?? !!e.constant,
        keys: o.keys ?? (e.keys || []),
        position: ['before', 'after', 'depth'].includes(e.position) ? e.position : 'before',
        depth: Number.isFinite(e.depth) ? e.depth : 4,
        order: Number.isFinite(e.order) ? e.order : 100,
        edited: o.constant != null || o.keys != null
      };
    });
  }

  const matcherCache = new Map();
  function keyMatcher(key) {
    const k=String(key||'').trim();
    if(matcherCache.has(k))return matcherCache.get(k);
    const f=compileMatcher(k);
    if(matcherCache.size>=1024)matcherCache.clear();
    matcherCache.set(k,f);return f;
  }
  function compileMatcher(key) {
    const k = String(key || '').trim();
    if (!k) return null;
    const m = k.match(/^\/(.+)\/([a-z]*)$/i);
    if (m) {
      // g／y 旗標會讓 test() 記住上次位置，造成一次有一次沒有，所以拿掉
      const flags = [...new Set((m[2] + 'i').replace(/[gy]/g, '').split(''))].join('');
      try { const re = new RegExp(m[1], flags); return t => re.test(t); } catch (e) { return null; }
    }
    const low = k.toLowerCase();
    return t => t.toLowerCase().includes(low);
  }

  // ctx：{ messages:[字串…（舊→新，最後一則是本回合玩家輸入）], scanDepth, budgetChars, overrides, worldbookData }
  function scan(ctx) {
    const cfg = SM.Settings ? SM.Settings.get('worldbook') : {};
    const scanDepth = Math.max(1, Math.round(+(ctx.scanDepth ?? cfg.scanDepth ?? 2)) || 1); // 至少看這回合的輸入
    const budget = Math.max(0, ctx.budgetChars ?? cfg.budgetChars ?? 100000);
    const entries = resolveEntries(ctx.worldbookData || data(), ctx.overrides ?? cfg.overrides);
    const recent = (ctx.messages || []).slice(-scanDepth);
    const text = recent.join('\n'), hits = textMatcher(text), route = ctx.route || 'agency';
    const activated = [], skipped = [];
    entries.forEach(e => {
      const team = e.teamScope;
      if (e.market && e.market !== ctx.market) return skipped.push({ id: e.id, name: e.name, why: '不屬於這局的娛樂市場' });
      if (team && team !== ctx.team) return skipped.push({ id: e.id, name: e.name, why: '這局沒有選擇此預設團' });
      if (e.otherTeam && !(ctx.otherTeams || []).includes(e.otherTeam)) return skipped.push({ id: e.id, name: e.name, why: '這局排行榜上沒有這個預設團、它是玩家帶的團，或玩家的成員跟它的人同名' });
      if (!routeMatch(e, route)) return skipped.push({ id: e.id, name: e.name, why: '不屬於這局的公司路線' });
      if (!e.enabled) return skipped.push({ id: e.id, name: e.name, why: '已關閉' });
      if (!String(e.content || '').trim()) return skipped.push({ id: e.id, name: e.name, why: '內容是空的' });
      if (e.constant) return activated.push({ e, why: '藍燈（常駐）' });
      const bad = e.keys.filter(k => String(k || '').trim() && !keyMatcher(k));
      const hit = e.keys.find(k => { const f = keyMatcher(k); return f && hits(f); });
      if (hit) activated.push({ e, why: `綠燈：最近 ${scanDepth} 則訊息出現「${hit}」` });
      else skipped.push({ id: e.id, name: e.name, why: (e.keys.length ? `最近 ${scanDepth} 則訊息沒有出現關鍵字` : '綠燈但沒有設定關鍵字') + (bad.length ? `；這些關鍵字寫法有誤：${bad.join('、')}` : '') });
    });
    // 字數上限：藍燈優先，再依 order
    activated.sort((a, b) => (b.e.constant - a.e.constant) || (a.e.order - b.e.order));
    let used = 0;
    const kept = [];
    activated.forEach(a => {
      const len = String(a.e.content).length;
      if (used + len > budget) { skipped.push({ id: a.e.id, name: a.e.name, why: `超過字數上限 ${budget}（已用 ${used}，這條 ${len} 字）` }); return; }
      used += len; kept.push(a);
    });
    kept.sort((a, b) => a.e.order - b.e.order);
    const pack = a => ({ id: a.e.id, name: a.e.name, content: a.e.content, role: ['system', 'user', 'assistant'].includes(a.e.role) ? a.e.role : 'system', depth: a.e.depth });
    return {
      before: kept.filter(a => a.e.position === 'before').map(pack),
      after: kept.filter(a => a.e.position === 'after').map(pack),
      depth: kept.filter(a => a.e.position === 'depth').map(pack),
      activated: kept.map(a => ({ id: a.e.id, name: a.e.name, why: a.why, chars: String(a.e.content).length })),
      skipped, usedChars: used, budget, scanDepth, scannedText: text
    };
  }

  // 由遊戲紀錄整理出要掃描的訊息
  function messagesFromGame(turns, input) {
    const msgs = [];
    (turns || []).forEach(t => { if (t.input) msgs.push(t.input); if (t.narrative) msgs.push(t.narrative); });
    if (input) msgs.push(input);
    return msgs;
  }
  // 開局頁提供即時草稿；預覽不可讀上一局存檔或記憶。
  function previewGame(){
    const setup=window.SM_OPENING_DRAFT?.();
    return setup ? {setup,state:SM.State.createInitialState(setup),world:{對手:[]},turns:[],summary:'',memory:SM.Memory?.blank() || {}} : (SM.Game?.has()?SM.Game.view():null);
  }
  function scanForPreview(input) {
    const g = previewGame();
    return withoutHidden(scan({ team: presetTeam(g?.setup), market: g?.setup?.market, otherTeams: ['boy', 'girl'].filter(t => otherOK({ otherTeam: t }, g)), route: SM.State.routeOf(g?.setup), messages: messagesFromGame(g ? g.turns : [], input || '') }));
  }

  // 給玩家看的結果要拿掉隱藏條目
  function withoutHidden(res) {
    const hidden = new Set(data().entries.filter(e => e.hidden === true).map(e => e.id)), show = list => list.filter(e => !hidden.has(e.id));
    const activated = show(res.activated);
    return { ...res, before: show(res.before), after: show(res.after), depth: show(res.depth), skipped: show(res.skipped), activated,
      usedChars: activated.reduce((sum, e) => sum + e.chars, 0) };
  }

  // ---------- 給正文以外的 AI：世界設定與劇情近況 ----------
  const NARRATOR_ONLY = new Set(['wb_player_group', 'wb_npc_rule', 'wb_market_korea', 'wb_market_china', 'wb_market_japan']);
  const PRIVATE_ONLY = new Set(['wb_manager_abilities']);
  function worldSetting(game, { publicOnly = false, relevantText, preview = false, lights = false } = {}) {
    if (!game) return '';
    const setup = game.setup || {}, team = presetTeam(setup), route = SM.State.routeOf(setup);
    const agency = SM.World?.AGENCY && (game.world?.對手 || []).filter(row => Array.isArray(row) && row[2] === SM.World.AGENCY).map(row => row[0]).join('、');
    const st = game.state || {};
    const fill = text => String(text).replace(/\{\{(?:經紀人|user)\}\}/g, st.經紀人?.姓名 || setup.manager?.name || '經紀人')
      .replace(/\{\{團名\}\}/g, st.團體?.團名 || '').replace(/\{\{團員\}\}/g, Object.keys(st.成員 || {}).join('、'))
      .replace(/\{\{盛景的團\}\}/g, agency || '').replace(/\{\{公司與團體\}\}/g, companyGroups(setup, game.world, st));
    const cfg = SM.Settings ? SM.Settings.get('worldbook') : {};
    const hits=typeof relevantText==='string'?textMatcher(relevantText):null;
    // lights：跟寫正文共用藍綠燈（小手機用）——藍燈一律送，綠燈要在 relevantText 裡提到關鍵字才送
    const lit=e=>!lights || !hits || e.constant || e.keys.some(k=>{const f=keyMatcher(k);return f&&hits(f);});
    const relevant=e=>lit(e) && (!hits || !e.teamScope || e.teamScope===team || e.constant || e.hidden || /_(group|team)$/.test(e.id) || e.keys.some(k=>{const f=keyMatcher(k);return f&&hits(f);}));
    const ownNames=Object.keys(st.成員||{}).join('、');
    const identity=`【本局旗下團體】${st.團體?.團名||setup.group?.name||''}；成員：${ownNames}。設定不是已發生的劇情。`;
    return identity+'\n'+resolveEntries(data(), cfg.overrides).filter(e => e.enabled && (!preview||!e.hidden) && relevant(e) && String(e.content || '').trim() && routeMatch(e, route)
      && (!e.market || e.market === setup.market) && !NARRATOR_ONLY.has(e.id) && !(publicOnly && (PRIVATE_ONLY.has(e.id) || e.hidden)) && (!e.teamScope || e.teamScope === team) && otherOK(e, game))
      .sort((a, b) => a.order - b.order)
      .map(e => `【${e.name}】${fill(e.content)}`).join('\n');
  }
  // 劇情近況：記憶模組的摘要，加上最近兩回合正文的開頭
  function storyRecent(game, compact=false, text='') {
    if (!game) return '';
    const context = SM.Memory?.contextText?.(game, { text }) || '';
    const memory = compact && context ? SM.Memory.boundedLines(context.split('\n'),3600) : context;
    const recent = (game.turns || []).filter(t => t.status === 'done' && t.narrative).slice(-2)
      .map(t => `玩家：${String(t.input || '').slice(0, 120)}\n正文：${String(t.narrative).slice(0, 600)}`).join('\n');
    return [memory, recent && `【最近兩回合】\n${recent}`].filter(Boolean).join('\n');
  }

  function validate(obj) {
    const errs = [];
    if (!U.isObj(obj) || !Array.isArray(obj.entries)) return ['世界書檔要有 entries 陣列'];
    const ids = new Set();
    obj.entries.forEach((e, i) => {
      const at = `第 ${i + 1} 條`;
      if (!U.isObj(e)) return errs.push(`${at}不是物件`);
      if (!e.id) errs.push(`${at}缺少 id`); else if (ids.has(e.id)) errs.push(`${at}的 id「${e.id}」重複`); else ids.add(e.id);
      if (typeof e.content !== 'string') errs.push(`${at}缺少 content`);
      if (e.keys && !Array.isArray(e.keys)) errs.push(`${at}的 keys 要是陣列`);
      if (e.market && !['korea', 'china', 'japan'].includes(e.market)) errs.push(`${at}的 market 要是 korea、china 或 japan`);
      if (e.route && [].concat(e.route).some(r => !['agency', 'bankrupt'].includes(r))) errs.push(`${at}的 route 要是 agency 或 bankrupt`);
      if (e.position && !['before', 'after', 'depth'].includes(e.position)) errs.push(`${at}的 position 要是 before／after／depth`);
    });
    return errs;
  }

  SM.Worldbook = {
    data, resolveEntries, companyGroups, scan, scanForPreview, messagesFromGame, validate, keyMatcher, worldSetting, storyRecent,
    setCustom(obj) { const errs = validate(obj); if (errs.length) { const e = new Error(errs.join('；')); e.list = errs; throw e; } U.store.set(CUSTOM_KEY, obj); },
    clearCustom() { U.store.remove(CUSTOM_KEY); },
    isCustom: () => !!U.store.get(CUSTOM_KEY, null)
  };

  // 估算 tokens（中日韓字大約 1 字 1 token，其他大約 4 個字元 1 token）
  function estimateTokens(messages) {
    let n = 0;
    for (const m of messages) { const t = String(m.content || ''); const cjk = (t.match(/[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/g) || []).length; n += cjk + Math.ceil((t.length - cjk) / 4) + 4; }
    return n;
  }
  // 自定義團：text 裡出現名字的成員，整理出個性和人設（兩樣都沒填就不列）
  function customProfiles(state, text) {
    const rows = Object.entries(state.成員 || {}).filter(([name]) => text.includes(name)).map(([name, m]) => {
      const detail = [m.個性?.length ? '個性：' + m.個性.join('、') : '', m.人設 ? '人設：' + m.人設 : ''].filter(Boolean).join('；');
      return detail && `${name}（${detail}）`;
    }).filter(Boolean);
    return rows.length ? '【成員設定】' + rows.join('、') : '';
  }
  // 組一回合要送的 prompt（之後主畫面直接呼叫這個）
  SM.Prompt = {
    estimateTokens,
    // preview：畫面上的預覽，不顯示隱藏條目
    compose(target, input, currentNarrative, { preview = false, moveFrom = '' } = {}) {
      const g = preview ? previewGame() : (SM.Game.has() ? SM.Game.view() : null);
      // 最近幾回合送原文（還沒記成小摘要的也送），更早的交給記憶
      const turns = g ? (SM.Memory ? SM.Memory.historyTurns(g) : g.turns.filter(t => t.status === 'done').slice(-SM.Settings.get('memory.recentTurns'))) : [];
      const st0 = g ? g.state : null;
      const scene = st0 && st0.世界 && SM.World ? `目前地點：${st0.世界.目前地點}；在場：${(SM.World.presentForPrompt ? SM.World.presentForPrompt(g) : SM.World.membersAt(st0, st0.世界.目前地點)).join('、')}` : '';
      // 目前地點和在場成員也算進掃描，讓地點、人物的綠燈條目自動觸發
      const setup = g?.setup || window.STAR_MAKER_SETUP || {};
      const team = presetTeam(setup);
      const opening = target === 'narrator' && st0 && String(input).startsWith('（開場：');
      const names = opening ? Object.keys(st0.成員 || {}) : [];
      // 預設團用全員姓名觸發角色條目。自定義團直接讀選角資料，避免把原團關係一起帶入。
      const preset = team === 'boy' || team === 'girl';
      const roster = preset && names.length ? [st0.團體.團名, ...names].join('、') : '';
      const full = scan({ team, market: setup.market, otherTeams: ['boy', 'girl'].filter(t => otherOK({ otherTeam: t }, g)), route: SM.State.routeOf(setup), messages: messagesFromGame(turns, [input, scene, roster].filter(Boolean).join('\n')) });
      if (names.length) {
        const kind = preset ? (team === 'boy' ? '預設男團' : '預設女團') : '自定義團體';
        const profiles = names.map(name => {
          const m = st0.成員[name];
          const detail = [m.性別, m.年齡 && m.年齡 + ' 歲', m.定位?.join('、'), m.個性?.join('、'), m.人設, !preset && m.關係 ? '與經紀人的關係：' + m.關係 : ''].filter(Boolean).join('；');
          return detail ? name + '（' + detail + '）' : name;
        });
        input += '\n【本局經紀人帶領的團體】' + kind + '「' + st0.團體.團名 + '」\n全團共 ' + names.length + ' 人：' + profiles.join('、');
      }
      // 自定義團沒有角色條目：開場之後，在場或被提到的成員由程式補上個性和人設。預設團照舊用綠燈條目。
      const profileText = !preset && !opening && st0 ? customProfiles(st0, target === 'judge' ? [input, currentNarrative, scene].filter(Boolean).join('\n') : full.scannedText) : '';
      const wb = preview ? withoutHidden(full) : full;
      const state=g?.state||SM.State.createInitialState(setup),world=g?.world||{};
      const summary=g?(SM.Memory?SM.Memory.contextText(g,{text:input}):g.summary):'';
      const worldText=target==='judge'&&g?[worldSetting(g,{preview,lights:true,relevantText:[input,currentNarrative,scene].filter(Boolean).join('\n')}),profileText].filter(Boolean).join('\n'):'';
      const worldbook=target==='narrator'&&profileText?{...wb,before:[...wb.before,{id:'custom_profiles',name:'自定義成員設定',content:profileText,role:'system'}]}:wb;
      const context={sourceGame:g,target,state,setup,world,worldText,summary,input,currentNarrative,worldbook,moveFrom};
      const buildWith = ts => SM.Preset.build({ ...context, turns: ts });
      let res = buildWith(turns), tokens = estimateTokens(res.messages);
      // 輸入上限（跟酒館的上下文長度一樣）：超過就從最舊的歷史回合拿掉，至少留最近一回合
      const limit = +SM.Settings.get('api.contextTokens') || 0;
      if (limit && ['narrator','judge'].includes(target)) {
        let ts = turns, cut = 0;
        while (ts.length > 1 && tokens > limit) { ts = ts.slice(1); cut++; res = buildWith(ts); tokens = estimateTokens(res.messages); }
        if (cut) res.warnings.push(`超過輸入上限 ${limit} tokens，拿掉最舊的 ${cut} 回合歷史`);
        if (tokens > limit) res.warnings.push(`就算只留最近一回合，還是超過輸入上限 ${limit} tokens（預設、世界書或記憶太長）`);
      }
      res.tokens = tokens;
      res.worldbook = wb;
      return res;
    }
  };
})();
