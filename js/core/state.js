/* 數值系統（取代酒館的 MVU）
   流程：判定 AI 回傳「變化量」JSON → parseJudgeOutput 解析 → applyChanges 逐條檢查、夾在範圍內 → 寫入遊戲狀態 → 留下紀錄。
   AI 不能直接改狀態，所有數值都要經過這裡，玩家用自由輸入也操控不了上限。
   ※ 下面的上下限、單次最大變化量都是「暫定」，等使用者定案再改。 */
(function () {
  'use strict';
  const SM = window.SM;
  const U = SM.util;

  // ---------- 欄位規則（* 代表任何一個名字，例如任何一位成員） ----------
  const RULES = [
    // 時間、地點、行程由程式管（照 demo：第幾週・星期・上午／下午／晚上），AI 不能直接改
    { path: '公司.資金', type: 'int', min: -99999999, max: 9999999999, maxStep: 100000 }, // AI 自己估的一回合最多 10 萬；玩家在劇情裡說定的大額照實際金額（World.settleFunds）
    { path: '團體.粉絲', type: 'int', min: 0, max: 999999999, maxStep: 40000 },
    { path: '團體.口碑', type: 'int', min: 0, max: 100, maxStep: 5 },
    { path: '經紀人.個人條件.*', type: 'int', min: 0, max: 100, maxStep: 5 },
    { path: '經紀人.經紀能力.*', type: 'int', min: 0, max: 100, maxStep: 5 },
    { path: '團體.人氣', type: 'int', min: 0, max: 100, maxStep: 5 },
    { path: '成員.*.體力', type: 'int', min: 0, max: 100, maxStep: 30 },
    { path: '成員.*.壓力', type: 'int', min: 0, max: 120, maxStep: 30 }, // 可以超過 100：每個人的臨界點不同（12/14 Cicily 決定）
    { path: '成員.*.好感度', type: 'int', min: -100, max: 100, maxStep: 10, decimals: 1, hint: '負的是反感' },
    // 團員以外的角色（周以安、劇情裡有名字的人）：第一次在場時建檔，規則跟團員一樣
    { path: '角色.*.好感度', type: 'int', min: -100, max: 100, maxStep: 10, decimals: 1, hint: '負的是反感' },
    { path: '角色.*.心聲', type: 'text', maxLen: 50 },
    { path: '成員.*.人氣', type: 'int', min: 0, max: 100, maxStep: 10 },
    { path: '成員.*.技能.*', type: 'int', min: 0, max: 100, maxStep: 5, keep: 4 }, // keep：保留每天練習累積的小數
    { path: '成員.*.心聲', type: 'text', maxLen: 50 },
    // 劇情把成員帶到別的地點時才填；時段一過，程式會清掉，回到照行程
    { path: '成員.*.臨時地點', type: 'enum', get values() { return Object.keys(SM.World?.LOC || {}); }, hint: '只有劇情讓成員去了行程以外的地方才填，時段一過會自動清掉' }
  ];
  const SKILLS = ['歌唱', '舞蹈', '表演', '魅力', '綜藝', '創作'];
  const MARKETS = Object.freeze({
    korea: Object.freeze({ label: '韓娛', feature: '付費粉絲聊天' }),
    china: Object.freeze({ label: '中娛', feature: '超話打卡、數據榜' }),
    japan: Object.freeze({ label: '日娛', feature: '粉絲俱樂部會員日記（ブログ）' })
  });
  const marketOf = value => Object.hasOwn(MARKETS, value) ? MARKETS[value] : null;
  const TRAINING = { 舞蹈練習: '舞蹈', 聲樂練習: '歌唱' };
  const SCORED_ACTIVITIES = { 綜藝錄影: ['綜藝'], 雜誌拍攝: ['魅力'], 參加節目: ['歌唱', '綜藝'], 演出: ['歌唱', '表演', '魅力'], 舞台演出: ['歌唱', '舞蹈', '表演', '魅力'], 戲劇: ['表演'], 宣傳: ['魅力'], 創作: ['創作'] };
  const PRACTICED = { ...TRAINING, 錄音: '歌唱' }; // 可以評分，沒評就照一般狀況算
  const SHOWS = ['參加節目', '演出', '舞台演出'];
  const ON_STAGE = ['演出', '舞台演出'];
  const HOURLY = ['舞蹈練習', '聲樂練習', '錄音', '綜藝錄影', '雜誌拍攝', '直播', '公司會議', '休息', '創作'];
  const inRange = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  const own = (obj, key) => obj && Object.prototype.hasOwnProperty.call(obj, key);
  function scoreDelta(score) {
    if (!inRange(score, 1, 10)) return null;
    if (score <= 3) return -2;
    if (score <= 5) return -1;
    if (score <= 7) return 0;
    return score === 10 ? 2 : 1;
  }

  function findRule(path) {
    const parts = String(path).split('.');
    return RULES.find(r => {
      const rp = r.path.split('.');
      return rp.length === parts.length && rp.every((p, i) => p === '*' || p === parts[i]);
    }) || null;
  }

  // 名字會變成路徑的一段：不能有「.」，也不能是程式保留字
  const RESERVED = ['__proto__', 'prototype', 'constructor'];
  function managerBio(manager = {}) {
    const fields = [
      ['性別', manager.gender], ['年齡', manager.age === '' || manager.age == null ? '' : `${manager.age} 歲`],
      ['入局身份', manager.identity], ['入行原因', manager.reason], ['金手指', manager.gift],
      ['住處', manager.home], ['身材', manager.body], ['外貌', manager.face], ['外型印象', manager.looks], ['穿搭風格', manager.outfit], ['個性', manager.traits], ['弱點', manager.flaws], ['隨身物品', manager.item]
    ];
    return fields.map(([label, value]) => [label, Array.isArray(value) ? value.join('、') : value])
      .filter(([, value]) => value && value !== '不說').map(([label, value]) => `${label}：${value}`).join('；');
  }
  // 公司路線：agency 在盛景娛樂上班；bankrupt 是接下家裡快倒閉的公司，自己當老闆
  const BANKRUPT_IDENTITY = '接下家裡快倒閉的經紀公司，帳上只剩一個團和一屁股債';
  const OLD_BANKRUPT_IDENTITY = '繼承倒閉經紀公司的富二代，帳上只剩一個團和一屁股債'; // 舊存檔用的文字，一樣走這條路線
  const routeOf = setup => ['agency', 'bankrupt'].includes(setup?.companyRoute) ? setup.companyRoute
    : [BANKRUPT_IDENTITY, OLD_BANKRUPT_IDENTITY].includes(setup?.manager?.identity) ? 'bankrupt' : 'agency';
  function managerDescription(setup = {}) {
    if (typeof setup.personaDescription === 'string') return setup.personaDescription;
    return setup.managerBio || managerBio(setup.manager);
  }

  // ---------- 團員以外的角色 ----------
  // NPC 名單：有專屬圖片、開局就建檔的角色。以後要加 NPC，在這裡多加一筆就好。
  const NPCS = Object.freeze([
    Object.freeze({ name: '周以安', 身分: '盛景娛樂・偶像部主管', avatar: 'NPC/老闆.jpeg', 好感度: 15 })
  ]);
  // 劇情裡第一次出現的其他角色，起始好感由判定 AI 看關係給，程式限制在這個範圍
  const ROLE_START = Object.freeze({ min: -10, max: 40, fallback: 0 });
  // 職稱、泛稱、代名詞不能當成角色名字（記憶整理也用同一份）
  const GENERIC_NAME = /^(?:經紀人|玩家|成員|團員|其他成員|全體成員|全員|隊長|隊友|主管|偶像部主管|上司|老闆|總裁|董事長|助理|導演|製作人|記者|工作人員|粉絲|路人|對方|大家|他們|她們|我|你|他|她|NPC|user)$/i;
  const validName = n => typeof n === 'string' && n.trim().length >= 2 && n.trim().length <= 12 && !/^__|[.]/.test(n.trim()) &&
    !RESERVED.includes(n.trim()) && !GENERIC_NAME.test(n.trim());
  // 開局建好 NPC 的檔案；舊存檔和舊回合的快照沒有「角色」，用到時補上
  function ensureRoles(state) {
    if (!U.isObj(state)) return state;
    if (!U.isObj(state.角色)) state.角色 = {};
    for (const npc of NPCS) {
      if (!own(state.成員, npc.name) && !own(state.角色, npc.name)) state.角色[npc.name] = { 好感度: npc.好感度, 身分: npc.身分 };
    }
    return state;
  }
  const npcOf = name => NPCS.find(npc => npc.name === name) || null;

  function safeName(name) {
    let n = String(name || '').trim().replace(/\./g, '・').slice(0, 20);
    if (RESERVED.includes(n)) n = n + '_';
    return n;
  }

  // 只在開局用個性估算好感。多選取平均，沒選或看不出親疏時保留距離。
  const traitAffinity = new Map([
    ['戒備', 10], ['疏離', 11], ['冷漠', 12], ['冷淡', 13], ['慢熱', 13], ['話少', 14],
    ['毒舌', 14], ['傲嬌', 15], ['內斂', 16], ['好勝', 16], ['獨立', 17], ['理性', 18],
    ['可靠', 19], ['溫柔', 22], ['隨和', 23], ['友善', 24], ['愛搞笑', 25],
    ['黏人', 26], ['愛撒嬌', 27], ['開朗', 28], ['熱情', 30], ['自來熟', 32]
  ]);
  function initialAffinity(traits) {
    const scores = (Array.isArray(traits) ? traits : []).map(t => traitAffinity.get(t)).filter(Number.isFinite);
    return scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 18;
  }

  // ---------- 由開場設定建立初始狀態 ----------
  const INITIAL_FUNDS = 350000;
  function createInitialState(setup) {
    const s = setup || {};
    const mgr = s.manager || {};
    const grp = s.group || {};
    const company = { 資金: INITIAL_FUNDS, 路線: routeOf(s) };
    for (const [source, target] of [['name', '名稱'], ['scale', '規模'], ['background', '背景']]) {
      if (typeof s.company?.[source] === 'string') company[target] = s.company[source];
    }
    const members = {};
    (s.members || []).forEach((m, i) => {
      let name = safeName(m.name) || `團員${i + 1}`;
      while (members[name]) name += '′'; // 名字重複時加記號，避免互相覆蓋
      const skills = {};
      SKILLS.forEach(k => { skills[k] = U.clamp(Math.round(+(m.skills || {})[k] || 0), 0, 100); });
      members[name] = {
        定位: [...(m.positions || [])],
        個性: [...(m.traits || [])],
        人設: m.hook || '',
        關係: m.relation || '',
        ...(m.gender ? { 性別: m.gender } : {}),
        ...(m.age ? { 年齡: m.age } : {}),
        體力: m.體力 ?? 80, 壓力: m.壓力 ?? 20, 好感度: m.好感度 ?? initialAffinity(m.traits), 人氣: m.人氣 ?? 20,
        技能: skills,
        心聲: '',
        臨時地點: '',
        // 自訂照片只存於本局 setup，回合快照與手機僅保存索引。
        頭像: s.team === 'custom' && /^(data:image\/jpeg;base64,|https:\/\/)/i.test(m.avatar) ? 'member-photo:' + i : m.avatar || '',
        ...(SM.World ? SM.World.defaultPlan(m.positions) : { 行程: [], 下午行程: [] }),
        顏色: SM.World ? SM.World.color(i) : '#8fd3ff'
      };
    });
    // 自訂團的開局人氣＝（最紅的成員＋全員平均）÷ 2，有一個明星就會帶紅整團；預設團固定 30
    const fame = Object.values(members).map(m => m.人氣);
    const groupFame = s.team === 'custom' && fame.length ? Math.round((Math.max(...fame) + fame.reduce((a, b) => a + b, 0) / fame.length) / 2) : 30;
    // 開局粉絲跟著團體人氣：人氣 30 是 8.5 萬，每高 30 變 6 倍。剛成團，所以比同人氣的對手團少
    const groupFans = Math.round(85 * 6 ** ((groupFame - 30) / 30)) * 1000;
    return {
      // 起始數字照 demo（暫定）
      世界: { 年: 1, 月: 1, 週: 1, 星期: '週一', 時段: '上午', 日: 1, 年內日: 1, 已結束: false, 目前地點: '經紀公司・辦公區', 目前活動: null },
      公司: company,
      經紀人: {
        姓名: mgr.name || '經紀人',
        稱號: [],
        ...(typeof mgr.gift === 'string' ? { 金手指: mgr.gift } : {}),
        個人條件: U.clone(mgr.personal || { 顏值: 70, 演技: 60, 口才: 70, 魅力: 70, 體力: 70 }),
        經紀能力: U.clone(mgr.business || { 識人: 70, 企劃: 70, 談判: 70, 公關: 70 })
      },
      團體: { 團名: grp.name || '未命名團體', 定位: grp.concept || '', 粉絲: groupFans, 人氣: groupFame, 口碑: 70 },
      成員: members,
      角色: ensureRoles({ 成員: members, 角色: {} }).角色
    };
  }

  // ---------- 解析判定 AI 的回覆 ----------
  // 暫定格式：{"changes":[{"path":"成員.季白.壓力","op":"add","value":-6,"reason":"..."}],"voices":{"季白":"..."}}
  function extractJson(text) {
    const t = String(text || '').replace(/^﻿/, '');
    const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const body = fence ? fence[1] : t;
    const start = body.indexOf('{');
    if (start < 0) return null;
    let depth = 0, inStr = false, escp = false;
    for (let i = start; i < body.length; i++) {
      const c = body[i];
      if (inStr) { if (escp) escp = false; else if (c === '\\') escp = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) return body.slice(start, i + 1);
    }
    return null;
  }
  function parseJudgeOutput(text) {
    // 判定會先寫 <thinking>，裡面可能有大括號，先拿掉再找 JSON
    const raw = extractJson(SM.Preset?.stripThinking ? SM.Preset.stripThinking(text) : String(text || '').replace(/<(thinking|think)>[\s\S]*?<\/\1>/gi, ''));
    if (!raw) return { ok: false, error: '回覆裡找不到 JSON' };
    let data;
    try { data = JSON.parse(raw); } catch (e) { return { ok: false, error: 'JSON 格式錯誤：' + e.message }; }
    if (!U.isObj(data)) return { ok: false, error: 'JSON 最外層不是物件' };
    const warnings = [];
    if (data.changes !== undefined && !Array.isArray(data.changes)) warnings.push('changes 不是陣列，已忽略');
    const changes = Array.isArray(data.changes) ? data.changes : [];
    // 心聲也轉成一般的變化，走同一套檢查
    if (U.isObj(data.voices)) Object.entries(data.voices).forEach(([name, v]) => changes.push({ path: `成員.${name}.心聲`, op: 'set', value: v, reason: '心聲', voice: true }));
    // 經過時間（暫定只收這三種；沒給就照推進速度）
    const TIMES = ['不變', '下一個時段', '隔天'];
    let time = null;
    if (data.time !== undefined) { if (TIMES.includes(data.time)) time = data.time; else warnings.push(`time 只能是 ${TIMES.join('／')}，已改用推進速度`); }
    const assessment = data.assessment;
    if (assessment !== undefined && (!U.isObj(assessment) ||
      (assessment.activityId !== undefined && typeof assessment.activityId !== 'string') ||
      (assessment.members !== undefined && !Array.isArray(assessment.members)) ||
      (assessment.events !== undefined && !Array.isArray(assessment.events)))) {
      return { ok: false, error: 'assessment 格式不正確', warnings };
    }
    return { ok: true, changes, time, assessment, roster: rosterOf(data), extra: data, warnings };
  }
  // 判定 AI 回報的在場角色、互動對象、新角色起始好感、加好友。名字先過濾，套用時再對照團員和角色。
  function rosterOf(data) {
    const name = v => typeof v === 'string' && validName(v) ? v.trim() : '';
    const text = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
    const present = Array.isArray(data.present) ? [...new Set(data.present.map(name).filter(Boolean))].slice(0, 12) : null;
    const newFavor = {};
    if (U.isObj(data.newFavor)) {
      for (const [k, v] of Object.entries(data.newFavor)) {
        const n = name(k), num = typeof v === 'number' ? v : Number(v);
        if (n && Number.isFinite(num)) newFavor[n] = U.clamp(Math.round(num), ROLE_START.min, ROLE_START.max);
      }
    }
    const addFriend = (Array.isArray(data.addFriend) ? data.addFriend : []).filter(U.isObj)
      .map(f => ({ name: name(f.name), nickName: text(f.nickName ?? f.nickname, 20), onlineStyle: text(f.onlineStyle, 120) }))
      .filter(f => f.name).slice(0, 5);
    return { present, focus: name(data.focus), newFavor, addFriend };
  }
  // 在場或加好友的新角色先建檔（好感用判定給的起始值），同一回合的好感變化才套得上
  // 判定直接改某個有名字角色的好感（例如手機好友）也先建檔，每個角色都有好感
  function withRoles(state, roster, changes = []) {
    const next = ensureRoles(U.clone(state));
    const manager = next.經紀人?.姓名;
    const changed = (Array.isArray(changes) ? changes : []).map(c => /^角色\.([^.]+)\.(?:好感度|心聲)$/.exec(typeof c?.path === 'string' ? c.path : '')?.[1]).filter(n => n && validName(n));
    for (const n of [...(roster?.present || []), ...(roster?.addFriend || []).map(f => f.name), ...changed]) {
      if (n === manager || own(next.成員, n) || own(next.角色, n)) continue;
      next.角色[n] = { 好感度: own(roster.newFavor, n) ? roster.newFavor[n] : ROLE_START.fallback };
    }
    return next;
  }
  // 每個有名字的角色都有心聲：團員存在團員底下，其他角色存在角色底下（還沒建檔的會先建檔）。
  // 「記者」「路人」這類稱呼不是名字，直接略過，不算被擋下。
  function routeVoices(state, changes) {
    const manager = state?.經紀人?.姓名;
    return (Array.isArray(changes) ? changes : []).flatMap(c => {
      if (!c?.voice) return [c];
      const name = /^成員\.(.+)\.心聲$/.exec(c.path)?.[1] || '';
      if (own(state?.成員, name)) return [c];
      if (!validName(name) || name === manager) return [];
      return [{ ...c, path: `角色.${name.trim()}.心聲` }];
    });
  }
  // 存在回合上的在場名單：只留團員和已建檔的角色
  function rosterRecord(state, roster) {
    const known = n => own(state.成員, n) || own(state.角色, n);
    const who = (roster.present || []).filter(known);
    return { loc: state.世界?.目前地點 || '', who, focus: who.includes(roster.focus) ? roster.focus : '' };
  }

  function checkWork(state, member, activityType) {
    const m = own(state?.成員, member) ? state.成員[member] : null;
    if (!m || !inRange(m.體力, 0, 100) || !inRange(m.壓力, 0, 120)) return { allowed: false, status: 'invalid', reason: '成員不存在或狀態無效' };
    if (state.世界?.已結束) return { allowed: false, status: 'ended', reason: '遊戲已結束' };
    if (activityType === '休息') return { allowed: true, status: 'rest', reason: '休息不受工作門檻限制' };
    if (m.體力 === 0 && !ON_STAGE.includes(activityType)) return { allowed: false, status: 'forced-rest', reason: '體力耗盡，須先休息' };
    // 壓力不擋工作：每個人扛壓的方式不同，由 AI 照個性和劇情演（12/14 Cicily 決定）
    if (m.體力 === 0) return { allowed: true, status: 'stage-collapse', reason: '可上台，但會在台上昏倒' };
    // 體力不到 10 還是可以上工，但表現會變差（由判定 AI 的評分反映）
    if (m.體力 < 10) return { allowed: true, status: 'low-stamina', reason: '體力不到 10：可以工作，但表現會明顯變差' };
    return { allowed: true, status: 'ready', reason: '' };
  }

  function settlementFailure(state, status, error) {
    return { ok: false, status, state, applied: [], rejected: [], warnings: status === 'pending' ? [error] : [], error };
  }

  // 僅接收本模組產生的差值，普通 AI changes 仍使用 applyChanges。
  function applySettlement(state, entries, scandal = false) {
    const next = U.clone(state), applied = [], protectedPaths = [];
    for (const { path, delta, reason } of entries) {
      const rule = findRule(path), before = U.getPath(state, path);
      if (!rule || !(rule.keep ? Number.isFinite(before) && before >= rule.min && before <= rule.max : inRange(before, rule.min, rule.max))) return settlementFailure(state, 'invalid', '結算欄位無效：' + path);
      if (!scandal && Math.abs(delta) > rule.maxStep) return settlementFailure(state, 'pending', '固定公式超過現有單回合上限：' + path);
      const after = U.clamp(rule.keep ? Math.round((before + delta) * 10000) / 10000 : before + delta, rule.min, rule.max);
      protectedPaths.push(path);
      if (after === before) continue;
      U.setPath(next, path, after);
      applied.push({ path, before, after, delta: rule.keep ? Math.round((after - before) * 10000) / 10000 : after - before, reason, note: Math.abs(after - before - delta) < 0.005 ? '' : '已限制於數值範圍' });
    }
    return { ok: true, status: 'ok', state: next, applied, protectedPaths, rejected: [], warnings: [] };
  }

  function calculateActivity(state, activity, assessment) {
    const fail = (status, error) => settlementFailure(state, status, error);
    if (!activity || typeof activity.id !== 'string' || !activity.id.trim()) return fail('invalid', '缺少程式建立的活動 ID');
    if (activity.status === 'settled') return fail('duplicate', '活動已結算');
    if (activity.status !== 'running') return fail('invalid', '活動尚未開始或已取消');
    const { type, hours, members, officialShow } = activity;
    const hourly = HOURLY.includes(type);
    const allowedSkills = own(SCORED_ACTIVITIES, type) ? SCORED_ACTIVITIES[type] : own(PRACTICED, type) ? [PRACTICED[type]] : [];
    if ((!hourly && !allowedSkills.length) || !Array.isArray(members) || !members.length ||
      members.some(name => typeof name !== 'string' || !own(state.成員, name) || RESERVED.includes(name) || name.includes('.')) ||
      new Set(members).size !== members.length || (officialShow !== undefined && typeof officialShow !== 'boolean')) return fail('invalid', '活動類型、正式通告或參與成員不正確');
    if (assessment?.activityId !== activity.id || !Array.isArray(assessment.members)) return fail('invalid', '判定未對應目前活動');
    if (typeof hours !== 'number' || !Number.isFinite(hours) || hours <= 0) return fail('invalid', '活動缺少有效時長');
    if (!Number.isInteger(hours * 2)) return fail('pending', '時間最小單位是半小時');
    if (officialShow && type === '休息') return fail('invalid', '休息不能是正式通告');
    const aiStamina = officialShow || SHOWS.includes(type);
    if (assessment.members.some(row => !U.isObj(row) || !members.includes(row.member)) ||
      new Set(assessment.members.map(row => row.member)).size !== assessment.members.length) return fail('invalid', '評分成員不在活動內或重複');

    const entries = [], collapses = [];
    const titles = Array.isArray(state.經紀人?.稱號) ? [...state.經紀人.稱號] : [];
    for (const member of members) {
      const work = checkWork(state, member, type);
      if (!work.allowed) return fail('invalid', member + '：' + work.reason);
      const row = assessment.members.find(item => item.member === member) || {};
      if (work.status === 'stage-collapse') {
        const title = typeof row.collapseTitle === 'string' ? row.collapseTitle.trim() : '';
        if (!title || title.length > 40 || /[\u0000-\u001f\u007f]/.test(title) || titles.includes(title)) {
          return fail('invalid', member + '在台上昏倒，需要 AI 提供一個新的玩家稱號');
        }
        titles.push(title);
        collapses.push({ type: '台上昏倒', member, activityId: activity.id, title });
      } else if (row.collapseTitle !== undefined) return fail('invalid', '只有體力 0 上台時可以授予昏倒稱號');
      if (row.scores !== undefined && !U.isObj(row.scores)) return fail('invalid', '技能評分格式無效');
      const scores = row.scores || {};
      const scoreEntries = Object.entries(scores);
      if (scoreEntries.some(([skill, score]) => !allowedSkills.includes(skill) || scoreDelta(score) === null)) return fail('invalid', '技能與活動不符，或分數超出 1～10');
      if (own(SCORED_ACTIVITIES, type) && !scoreEntries.length) return fail('invalid', member + '缺少相關技能評分');
      const liveScore = type === '直播' && !officialShow;
      if (liveScore ? scoreDelta(row.popularityScore) === null : row.popularityScore !== undefined) return fail('invalid', '一般直播人氣評分不適用或格式無效');
      if (aiStamina ? !inRange(row.staminaCost, 1, 10) : row.staminaCost !== undefined) return fail('invalid', 'AI 體力扣除不適用或超出 1～10');
      const stressMax = !officialShow && type === '公司會議' ? 10 : type === '綜藝錄影' || (!officialShow && type === '雜誌拍攝') ? 5 : 0;
      if (stressMax ? !inRange(row.activityStress, 1, stressMax) : row.activityStress !== undefined) return fail('invalid', '活動壓力不適用或超出範圍');
      if (officialShow ? !inRange(row.showStress, 1, 10) || !inRange(row.showPopularity, 1, 10) : row.showStress !== undefined || row.showPopularity !== undefined) return fail('invalid', '通告壓力或人氣不適用，或超出 1～10');

      const reason = `${type}（${hours} 小時）` + (typeof row.reason === 'string' ? '：' + row.reason.slice(0, 120) : '');
      const add = (field, delta) => entries.push({ path: `成員.${member}.${field}`, delta, reason });
      let stamina = aiStamina ? -row.staminaCost : hourly ? -Math.max(1, Math.round(hours)) : 0;
      let stress = row.activityStress || 0;
      // 能力不在這裡加：由 World 用同一條練習公式算，表現不好也不會倒退
      // 錄音、直播不再固定加壓力：壓力由判定 AI 依劇情和體力狀況另外調（12/14 Cicily 決定）
      if (type === '休息') { stamina = Math.round(hours); stress = -Math.round(hours); }
      if (stamina) add('體力', stamina);
      if (stress || officialShow) add('壓力', officialShow ? Math.min(10, stress + row.showStress) : stress);
      // 曝光評分 1～10 換成人氣 +1～3；評分原樣留給年度獎項
      if (officialShow && !activity.quiet) add('人氣', row.showPopularity <= 3 ? 1 : row.showPopularity <= 7 ? 2 : 3);
      if (liveScore) add('人氣', scoreDelta(row.popularityScore));
    }
    const result = applySettlement(state, entries);
    if (result.ok) {
      if (collapses.length) {
        const before = state.經紀人.稱號 || [];
        result.state.經紀人.稱號 = titles;
        result.applied.push({ path: '經紀人.稱號', before, after: titles, delta: null, reason: '體力 0 上台後昏倒', note: '' });
        result.incidents = collapses;
        for (const { member, title } of collapses) result.warnings.push(`${member}在台上昏倒。你獲得新稱號「${title}」。`);
      }
      for (const member of members) {
        if (state.成員[member].體力 > 0 && result.state.成員[member].體力 === 0) {
          result.warnings.push(`${member}體力用完了，要先休息才能做一般活動；硬要上台會昏倒。`);
        }
      }
    }
    return result;
  }

  // 事件由 World 確認並去重，AI 提供的候選事件不能直接送進此函式。
  function calculateEvent(state, event, assessment) {
    const fail = (status, error) => settlementFailure(state, status, error);
    if (state.世界?.已結束) return fail('invalid', '遊戲已結束');
    if (event?.status === 'settled') return fail('duplicate', '事件已結算');
    if (!['confirmed', 'registered'].includes(event?.status) || typeof event.id !== 'string' || !event.id.trim() ||
      typeof event.member !== 'string' || event.member.includes('.') || RESERVED.includes(event.member) ||
      !own(state.成員, event.member)) return fail('invalid', '未確認事件或成員不正確');
    if (!U.isObj(assessment) || assessment.type !== event.type || assessment.member !== event.member ||
      (assessment.id !== undefined && assessment.id !== event.id) ||
      (assessment.activityId !== undefined && assessment.activityId !== event.activityId)) return fail('invalid', '評估未對應已確認事件');
    const reason = event.type + (typeof assessment.reason === 'string' ? '：' + assessment.reason.slice(0, 120) : '');
    const path = `成員.${event.member}.`;
    switch (event.type) {
      case '醜聞':
      case '取消': {
        const scandal = event.type === '醜聞';
        if (!inRange(assessment.loss, scandal ? 5 : 1, scandal ? 30 : 3)) return fail('invalid', '人氣扣分超出事件範圍');
        return applySettlement(state, [{ path: path + '人氣', delta: -assessment.loss, reason }], scandal);
      }
      case '遲到':
      case '缺席':
      case '封殺':
      case '合作方封殺':
        return fail('pending', '事件風險或合作方封殺條件由 World 判定');
      default:
        return fail('invalid', '未知的事件類型');
    }
  }

  // 文字裡提到的金額：50萬、五十萬元、$500,000、30萬5千、三萬五
  function amountsIn(text) {
    const DIGIT = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }, UNIT = { 十: 10, 百: 100, 千: 1000 }, BIG = { 萬: 1e4, 億: 1e8 }, out = new Set();
    for (const [raw] of String(text || '').replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 65248)).matchAll(/(?:\d[\d,]*(?:\.\d+)?|[零〇一二兩三四五六七八九])?\s*[十百千萬億]?(?:\s*(?:\d[\d,]*(?:\.\d+)?|[零〇一二兩三四五六七八九十百千萬億]))*/g)) {
      if (!raw.trim()) continue;
      let total = 0, section = 0, num = null, last = 1;
      for (const [t] of raw.matchAll(/\d[\d,]*(?:\.\d+)?|[^\s]/g)) {
        if (BIG[t]) { total = BIG[t] === 1e8 ? (total + section + (num ?? 0)) * 1e8 : total + (section + (num ?? 0)) * 1e4; section = 0; num = null; last = BIG[t]; }
        else if (UNIT[t]) { section += (num ?? 1) * UNIT[t]; num = null; last = UNIT[t]; }
        else if (t in DIGIT) { num = DIGIT[t]; if (!num) last = 1; }
        else if (/^\d/.test(t)) { num = Number(t.replaceAll(',', '')); if (num > 9) last = 1; }
      }
      const sum = total + section + (num ?? 0) * (num && num < 10 && last >= 100 ? last / 10 : 1); // 「三萬五」是 35000
      if (sum > 0) out.add(Math.round(sum));
    }
    return out;
  }

  // ---------- 套用變化（核心：所有數值都從這裡進） ----------
  function applyChanges(state, changes, { protectedPaths = new Set(), numericDeltasOnly = false, exact = false } = {}) { // exact：金額已經核對過，不套單次上限
    const next = ensureRoles(U.clone(state));
    const applied = [], rejected = [];
    const MAX_CHANGES = 60; // 一回合最多看 60 條，防止 AI 灌爆（一條一條加到滿）
    const list = Array.isArray(changes) ? changes : [];
    if (list.length > MAX_CHANGES) rejected.push({ change: { path: `（第 ${MAX_CHANGES + 1} 條以後，共 ${list.length - MAX_CHANGES} 條）` }, why: `一回合最多 ${MAX_CHANGES} 條變化，其餘忽略` });
    const touched = {}; // 同一欄位一回合合計也不能超過單次上限
    list.slice(0, MAX_CHANGES).forEach(ch => {
      const reject = why => rejected.push({ change: ch, why });
      if (!U.isObj(ch) || typeof ch.path !== 'string') return reject('格式不對（缺少 path）');
      const path = ch.path.trim();
      if (protectedPaths.has(path)) return reject('此欄位由結構化結算處理');
      const rule = findRule(path);
      if (!rule) return reject('這個欄位不能由 AI 修改，或不存在');
      if (path.split('.').some(k => k === '__proto__' || k === 'constructor' || k === 'prototype')) return reject('不合法的欄位名稱');
      // 舊存檔的成員沒有臨時地點、角色還沒有心聲，都當成空的
      const before = U.getPath(next, path) ?? (/^(?:成員\.[^.]+\.臨時地點|角色\.[^.]+\.心聲)$/.test(path) && U.isObj(U.getPath(next, path.replace(/\.(?:臨時地點|心聲)$/, ''))) ? '' : undefined);
      if (before === undefined) return reject('狀態裡沒有這個欄位（例如成員名字打錯）');
      if (rule.type === 'int' ? typeof before !== 'number' : typeof before !== 'string') return reject('欄位型別不對');
      const op = ch.op === 'set' ? 'set' : ch.op === 'add' || ch.op === undefined ? 'add' : null;
      if (!op) return reject(`不認得的操作「${ch.op}」`);
      if (numericDeltasOnly && rule.type === 'int' && op !== 'add') return reject('填表 AI 的數值欄位只能回傳增減量');
      const reason = String(ch.reason || '').slice(0, 120);
      if (path === '公司.資金' && /經紀人.{0,6}(?:薪資|薪水|薪酬|月薪|底薪|抽成|業績獎金)|老闆.{0,5}分紅|分紅給老闆/.test(reason)) {
        return reject('經紀人薪資與老闆分紅由月底結算處理');
      }
      if (path === '公司.資金' && /貸款|借款|借貸|還款|還債|償還|債務|負債|欠款|利息|銀行.{0,6}(?:借|撥款|放款)/.test(reason)) {
        return reject('貸款、還款與利息由銀行結算處理');
      }
      let after, note = '';

      if (rule.type === 'int') {
        const v = typeof ch.value === 'number' ? ch.value : (typeof ch.value === 'string' && ch.value.trim() !== '' ? Number(ch.value) : NaN);
        if (!Number.isFinite(v)) return reject('數值欄位收到的不是數字');
        // decimals：好感可以有一位小數（其他數值照舊整數）
        const k = 10 ** (rule.decimals || 0), snap = x => Math.round(x * k) / k;
        const kept = 10 ** (rule.keep || rule.decimals || 0), store = x => Math.round(x * kept) / kept;
        let delta = op === 'add' ? snap(v) : snap(v) - before;
        if (rule.maxStep != null && !exact) {
          // 同一欄位這回合已經變了多少：合計不能超過單次上限（擋「拆成很多條小的加」）
          const used = touched[path] || 0;
          const room = delta >= 0 ? rule.maxStep - used : rule.maxStep + used;
          if (Math.abs(delta) > rule.maxStep) { note = `單次變化超過 ${rule.maxStep}，已限制`; delta = Math.sign(delta) * rule.maxStep; }
          if (Math.abs(delta) > Math.max(0, room)) { note = `這回合合計超過 ${rule.maxStep}，已限制`; delta = Math.sign(delta) * Math.max(0, room); }
        }
        after = store(before + delta);
        const clamped = U.clamp(after, rule.min, rule.max);
        if (clamped !== after) { note = (note ? note + '；' : '') + `超出範圍 ${rule.min}～${rule.max}，已限制`; after = clamped; }
        if (rule.maxStep != null) touched[path] = (touched[path] || 0) + after - before;
      } else if (rule.type === 'enum') {
        if (op !== 'set') return reject('這個欄位只能用 set');
        after = rule.values.includes(ch.value) ? ch.value : /\.臨時地點$/.test(path) ? SM.World?.placeOf?.(ch.value) : null;
        if (!after) return reject(`只能是：${rule.values.join('、')}`);
      } else { // text
        if (op !== 'set') return reject('文字欄位只能用 set');
        if (typeof ch.value !== 'string') return reject('文字欄位收到的不是文字');
        after = ch.value.slice(0, rule.maxLen);
        if (after.length < ch.value.length) note = `超過 ${rule.maxLen} 字，已截斷`;
      }
      if (after === before) { if (note) rejected.push({ change: ch, why: note }); return; }
      U.setPath(next, path, after);
      if (/\.臨時地點$/.test(path)) delete U.getPath(next, path.replace(/\.臨時地點$/, '')).臨時地點已過; // 重新移動就重新算時段
      applied.push({ path, before, after, delta: typeof after === 'number' ? Math.round((after - before) * 10000) / 10000 : null, reason, note });
    });
    return { state: next, applied, rejected };
  }

  // B 只在暫存副本上結算，成功後才一併提交數值與活動／事件紀錄。
  function settleTurn(state, world, activityId, events, parsed, numericDeltasOnly) {
    const fail = (status, error) => settlementFailure(state, status, error);
    if (!parsed.ok) return fail('invalid', parsed.error);
    const engine = SM.World;
    const assessment = parsed.assessment;
    if (activityId !== undefined && (typeof activityId !== 'string' || !activityId || assessment?.activityId !== activityId)) return fail('invalid', '判定缺少相符的活動 ID');
    if (activityId === undefined && (assessment?.activityId || state.世界?.目前活動?.status === 'running')) return fail('pending', '需要由活動流程提供程式建立的活動 ID');
    if (!Array.isArray(events)) return fail('invalid', '已確認事件清單格式無效');
    if (assessment?.events !== undefined && !Array.isArray(assessment.events)) return fail('invalid', '候選事件清單格式無效');
    if ((activityId !== undefined && typeof engine?.settleActivity !== 'function') ||
      (events.length && typeof engine?.settleEvent !== 'function')) return fail('pending', '等待 World 活動或事件結算接入');

    let nextState = U.clone(state), nextWorld = U.clone(world);
    const applied = [], rejected = [], warnings = [], incidents = [], settlements = [], protectedPaths = new Set();
    const accept = (result, paths) => {
      if (!result?.ok || result.status !== 'ok') return fail(result?.status === 'duplicate' ? 'duplicate' : result?.status === 'invalid' ? 'invalid' : 'pending', result?.error || 'World 結算尚未完成');
      if (!U.isObj(result.state) || !U.isObj(result.world) || !Array.isArray(result.applied)) return fail('invalid', 'World 結算回傳不完整');
      const owned = new Set([...paths, ...(result.protectedPaths || []), ...result.applied.map(ch => ch.path)]);
      if ([...owned].some(path => protectedPaths.has(path))) return fail('pending', '同回合的活動與事件變更同一欄位，疊加規則待定');
      owned.forEach(path => protectedPaths.add(path));
      nextState = result.state;
      nextWorld = result.world;
      applied.push(...result.applied);
      rejected.push(...(result.rejected || []));
      warnings.push(...(result.warnings || []));
      if (Array.isArray(result.incidents)) incidents.push(...result.incidents);
      if(result.event)settlements.push({kind:'event',id:result.event.id,type:result.event.type,member:result.event.member,status:result.event.status,refundStatus:result.event.refundStatus,changes:U.clone(result.applied),warnings:U.clone(result.warnings||[])});
      if(result.activity){const a=result.activity,gig=nextWorld.通告紀錄?.[a.gigId];settlements.push({kind:'activity',type:a.type,members:[...a.members],hours:a.hours,status:a.status,name:gig?.n,notes:a.notes,completion:U.clone(gig?.completion),payment:U.clone(gig?.payment),changes:U.clone(result.applied),warnings:U.clone(result.warnings||[])});}
      return null;
    };
    if (activityId !== undefined) {
      const activity = own(nextWorld?.活動紀錄, activityId) ? nextWorld.活動紀錄[activityId] : nextState.世界?.目前活動;
      if (activity?.id !== activityId || !Array.isArray(activity.members) || !Array.isArray(assessment.members)) return fail('invalid', '找不到相符的活動紀錄或評分資料');
      // 保護活動所用欄位，即使評分為 0 或數值已達上下限，applied 也可能沒有紀錄。
      const owned = activity.members.flatMap(member => {
        const row = (assessment.members || []).find(item => item?.member === member) || {};
        const fields = ['體力'];
        // 活動本身沒算壓力時（錄音、直播、6 小時內的練習等），壓力由判定 AI 的 changes 加減
        if (activity.officialShow || activity.type === '休息' || row.activityStress !== undefined) fields.push('壓力');
        if (activity.officialShow || activity.type === '直播') fields.push('人氣');
        const skill = own(PRACTICED, activity.type) ? PRACTICED[activity.type] : null;
        if (skill) fields.push('技能.' + skill);
        fields.push(...Object.keys(row.scores || {}).map(key => '技能.' + key));
        return fields.map(field => `成員.${member}.${field}`);
      });
      const failure = accept(engine.settleActivity(nextState, nextWorld, activityId, assessment), owned);
      if (failure) return failure;
    }
    const eventIds = new Set(), matched = new Set(), candidates = assessment?.events || [];
    for (const event of events) {
      if (typeof event?.id !== 'string' || !event.id.trim()) return fail('invalid', '事件缺少程式 ID');
      if (eventIds.has(event.id)) return fail('duplicate', '回合包含重複事件 ID');
      eventIds.add(event.id);
      const matches = candidates.filter(row => U.isObj(row) && row.type === event.type && row.member === event.member &&
        (row.id === undefined || row.id === event.id) && (row.activityId === undefined || row.activityId === event.activityId));
      if (matches.length !== 1 || matched.has(matches[0])) return fail('invalid', '判定未唯一對應事件 ' + event.id);
      matched.add(matches[0]);
      const field = ['醜聞', '取消'].includes(event.type) ? '人氣' : null;
      const failure = accept(engine.settleEvent(nextState, nextWorld, event, matches[0]), field ? [`成員.${event.member}.${field}`] : []);
      if (failure) return failure;
    }
    if (candidates.length > matched.size) warnings.push('尚未確認的候選事件未套用');
    const general = applyChanges(nextState, parsed.changes, { protectedPaths, numericDeltasOnly });
    return { ok: true, status: 'ok', state: general.state, world: nextWorld, applied: applied.concat(general.applied), rejected: rejected.concat(general.rejected), warnings, incidents, settlements };
  }

  // ---------- 遊戲紀錄：回合、快照、重新生成 ----------
  const bus = U.emitter();
  let game = null;

  const worldTable = world => { const copy = U.clone({ ...(world || {}), phone: undefined }); delete copy.phone; return copy; };
  // 樓層只留「怎麼退回去」：只有最後一層存完整世界副本，較早的樓層記下從下一層退回自己要改哪些地方。
  // 通告、月報這些紀錄大多只往後加，退回時截短就好，所以每層只多幾筆小紀錄，不再整包抄一份。
  const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  const plain = v => v && typeof v === 'object' && !Array.isArray(v);
  function worldDiff(from, to, path = [], ops = []) {
    if (same(from, to)) return ops;
    if (Array.isArray(from) && Array.isArray(to) && from.length >= to.length) {
      to.forEach((item, i) => worldDiff(from[i], item, [...path, i], ops));
      if (from.length > to.length) ops.push({ p: path, len: to.length });
    } else if (plain(from) && plain(to)) {
      for (const k of Object.keys(to)) Object.hasOwn(from, k) ? worldDiff(from[k], to[k], [...path, k], ops) : ops.push({ p: [...path, k], v: U.clone(to[k]) });
      for (const k of Object.keys(from)) if (!Object.hasOwn(to, k)) ops.push({ p: [...path, k], del: true });
    } else ops.push({ p: path, v: U.clone(to) });
    return ops;
  }
  function worldUndo(world, ops) {
    for (const op of ops || []) {
      if (!op.p.length) { if (!op.del && !Number.isInteger(op.len)) world = U.clone(op.v); continue; }
      let at = world;
      for (const k of op.p.slice(0, -1)) { if (at == null) break; at = at[k]; }
      if (at == null) continue;
      const key = op.p[op.p.length - 1];
      if (Number.isInteger(op.len)) { if (Array.isArray(at[key])) at[key].length = op.len; }
      else if (op.del) { if (Array.isArray(at)) at.splice(key, 1); else delete at[key]; }
      else at[key] = U.clone(op.v);
    }
    return world;
  }
  // ---------- 分支（像酒館左右滑換回覆）：只有最後一層能換 ----------
  // 每個版本記：這層的正文、選項、判定，和數值／世界／小手機／記憶從這層開始到這個版本結束改了什麼。
  // 目前顯示的版本就是遊戲現在的樣子，所以 branches[目前] 留空。
  // 每個版本保留自己的回合編號（小手機、記憶用它記哪一層改了什麼），換版本時一起換
  const TURN_SKIP = new Set(['at', 'input', 'snapshot', 'worldSnapshot', 'worldUndo', 'branches', 'branch']);
  const turnFields = t => Object.fromEntries(Object.entries(t).filter(([k]) => !TURN_SKIP.has(k)).map(([k, v]) => [k, U.clone(v)]));
  const capture = g => ({ state: U.clone(g.state), world: worldTable(g.world), phone: U.clone(g.world?.phone ?? null), memory: U.clone(g.memory ?? null) });
  const versionOps = (start, end) => ({ state: worldDiff(start.state, end.state), world: worldDiff(start.world, end.world), phone: worldDiff(start.phone, end.phone), memory: worldDiff(start.memory, end.memory) });
  // 把最後一層退回它開始前（不拿掉這一層）
  function toStart(g, t) {
    const phone = g.world?.phone;
    g.state = ensureRoles(U.clone(t.snapshot)); // 舊存檔的回合副本沒有「角色」，退回時補上
    g.world = worldTable(t.worldSnapshot);
    if (phone) { g.world.phone = phone; SM.Phone?.rollbackFloor?.(g.world, t.id); }
    if (SM.Memory) SM.Memory.rollback(g, t.id);
  }
  function applyVersion(g, t, v) {
    const phone = worldUndo(U.clone(g.world?.phone ?? null), v.ops.phone);
    g.state = worldUndo(g.state, v.ops.state);
    g.world = worldUndo(worldTable(g.world), v.ops.world);
    if (phone) g.world.phone = phone;
    if (v.ops.memory.length) g.memory = worldUndo(g.memory ?? null, v.ops.memory);
    for (const k of Object.keys(t)) if (!TURN_SKIP.has(k)) delete t[k];
    Object.assign(t, U.clone(v.turn));
  }

  // 新的一層開始前：上一層的完整副本換成「從現在退回它」的變更紀錄
  function compactLast(g) {
    const prev = g.turns.at(-1);
    if (!prev || !U.isObj(prev.worldSnapshot)) return;
    prev.worldUndo = worldDiff(worldTable(g.world), prev.worldSnapshot);
    delete prev.worldSnapshot;
  }
  // 舊存檔：每層都有完整副本，從前往後換成變更紀錄（每層跟下一層的副本比），只留最後一層
  function compactTurns(g) {
    const turns = g.turns || [];
    for (let i = 0; i < turns.length - 1; i++) {
      const t = turns[i], next = turns[i + 1];
      if (!U.isObj(t.worldSnapshot) || !U.isObj(next.worldSnapshot)) continue;
      t.worldUndo = worldDiff(next.worldSnapshot, t.worldSnapshot);
      delete t.worldSnapshot;
    }
  }
  // 危機只能調整事件相關成員的人氣，不能丟失任何成員或無關資料。
  function validContractResult(r,g){
    if(!r?.ok||r.status!=='ok'||!U.isObj(r.state)||!U.isObj(r.world)||!r.event||!Array.isArray(r.applied))return false;
    if(!Object.keys(g.state).every(k=>Object.hasOwn(r.state,k))||!Object.keys(g.world).every(k=>Object.hasOwn(r.world,k)))return false;
    if(!U.isObj(r.state.成員)||Object.keys(r.state.成員).length!==Object.keys(g.state.成員).length)return false;
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    if(!same(g.world.phone,r.world.phone)||!same(g.world.記事,r.world.記事))return false;
    return Object.entries(g.state.成員).every(([n,m])=>{
      const next=r.state.成員[n];if(!U.isObj(next))return false;
      return Object.keys(m).every(k=>Object.hasOwn(next,k)&&(k==='人氣'&&(r.event.members||[r.event.member]).includes(n)||same(m[k],next[k])));
    });
  }
  const Game = {
    newGame(setup) {
      game = { format: 'starmaker-game', version: 2, id: U.uid('game'), createdAt: new Date().toISOString(), setup: U.clone(setup || {}), state: createInitialState(setup), world: SM.World ? SM.World.initial(setup) : {}, turns: [], summary: '', summaryUpTo: 0, memory: SM.Memory?.blank() || {} };
      if (SM.World) game.world.通告 = SM.World.demoGigs(game.state); // 開局的通告照團體人氣給
      SM.Bank.open(game.world, setup); // 只有新開的破產路線有開局負債
      game.world.月初粉絲 = game.state.團體.粉絲; // 第一個月的月報從開局粉絲起算
      if (SM.World) { SM.World.migrate(game); SM.World.publishRivals(game.state, game.world); } // 對手團第一個月的動態開局就排好；新開的遊戲也補齊欄位（和讀檔後的形狀一致，通告也排好日期）
      bus.emit('change', { type: 'new' });
      return Game.get();
    },
    load(g) {
      if (!g || g.format !== 'starmaker-game') throw new Error('不是 STAR MAKER 的遊戲資料');
      game = U.clone(g);
      if (SM.World) SM.World.migrate(game); // 舊存檔（用「旬」的版本）補上新欄位
      ensureRoles(game.state);
      compactTurns(game);
      SM.World?.checkBankruptcy?.(game.state,game.world,game.setup);
      if (SM.Memory) SM.Memory.ensure(game);
      bus.emit('change', { type: 'load' });
    },
    get: () => U.clone(game),
    // 畫面和提示詞只讀當前劇情。存檔、記憶記錄與回溯仍使用完整資料。
    // Annual review needs dates, never rollback snapshots or other branches.
    annualView() {
      if (!game) return null;
      const turns = game.turns.filter(t => t.status === 'done').map(t => ({
        id: t.id, narrative: t.narrative, y: t.snapshot?.世界?.年, m: t.snapshot?.世界?.月
      }));
      return U.clone({ id: game.id, state: game.state, world: game.world, memory: game.memory, summary: game.summary, turns });
    },
    memberPhoto(value) {
      const ref = /^member-photo:(\d+)$/.exec(value);
      if (!ref) return value;
      const url = game?.setup?.members?.[Number(ref[1])]?.avatar || '';
      return /^data:image\/jpeg;base64,[\w+/=]+$/.test(url) || /^https:\/\/[^\s'()"<>\\]+$/i.test(url) ? url : '';
    },
    view() {
      if (!game) return null;
      const turns = game.turns.map(({ snapshot, worldSnapshot, worldUndo, ...turn }) => turn);
      return U.clone({ ...game, turns });
    },
    // 只傳回值，跨回合、讀檔、回退或非同步操作後重新查詢。
    currentId: () => game?.id,
    hasEnded: () => game?.state.世界.已結束 === true,
    hasPendingMonth: () => !!game && !!SM.World.pendingMonth(game.world),
    turnCount: () => game?.turns.length ?? 0,
    lastTurnInfo() {
      const t = game?.turns.at(-1);
      return t && { id: t.id, status: t.status, contractTurn: !!t.contractTurn };
    },
    hasCompletedTurn: () => !!game?.turns.some(t => t.status === 'done'),
    has: () => !!game,
    state: () => U.clone(game && game.state),

    // 一回合開始：先存快照，重新生成時退回這裡。小手機不放進快照（它自己記哪層樓改了什麼）
    startTurn(input) {
      if (!game) throw new Error('還沒開始遊戲');
      if (game.state.世界.已結束) throw new Error('遊戲已結束');
      compactLast(game);
      const branches = game.pendingBranches?.at === game.turns.length ? game.pendingBranches.list : null;
      delete game.pendingBranches;
      const turn = { id: U.uid('turn'), at: new Date().toISOString(), input: String(input || ''), snapshot: U.clone(game.state), worldSnapshot: worldTable(game.world), narrative: '', options: [], judge: null, status: 'pending' };
      if (branches) { turn.branches = [...branches, null]; turn.branch = branches.length; } // 重寫的新版本排在最後
      game.turns.push(turn);
      return turn.id;
    },
    // 一回合結束：放進正文與選項，套用判定結果
    completeTurn(turnId, { narrative = '', options = [], judgeText = null, changes = null, activityId, events = [], assessment, advanceHint, contractResult } = {}) {
      const turn = game.turns.find(t => t.id === turnId);
      if (!turn) throw new Error('找不到這個回合');
      if (turn.status === 'done') throw new Error('這個回合已經結算過了');
      let parsed = { ok: true, changes: changes || [], assessment };
      if (judgeText != null) parsed = parseJudgeOutput(judgeText);
      // 玩家打字去工作：劇情裡真的做了，就照正式活動結算；對不上就當一般劇情
      let story = null, storyWork = null, from = game, decisions = [], funds = [];
      if (parsed.ok && parsed.extra?.work && !contractResult && Array.isArray(events) && (activityId !== undefined || !parsed.assessment?.activityId) && SM.World?.readStoryWork) {
        let reads = (Array.isArray(parsed.extra.work) ? parsed.extra.work : [parsed.extra.work]).slice(0, 20).map(x => SM.World.readStoryWork(game.state, game.world, x)).filter(Boolean);
        // 正在跑的活動由 assessment 結算，這裡不重複算；其他工作照記
        const now = activityId === undefined ? null : game.world.活動紀錄?.[activityId];
        if (now) reads = reads.filter(x => !x.ok || !x.gigId || x.gigId !== now.gigId).map(x => x.ok && ['完成', '進行中'].includes(x.result) && !x.gigId && !x.talkId && x.members.some(n => now.members.includes(n)) ? { ok: false, reason: '看起來是正在跑的這個活動，不重複結算' } : x);
        // 同一份工作只記一次：做完的優先，不然用最後的狀態
        const key = x => x.gigId || x.talkId || x.name, same = (x, y) => x.ok && y.ok && key(x) && key(x) === key(y);
        reads = reads.filter((x, i) => !reads.some((y, j) => i !== j && same(x, y) && (x.result === '完成' ? y.result === '完成' && j < i : y.result === '完成' || j > i)));
        storyWork = (activityId === undefined && !events.length && reads.find(x => x.ok && x.result === '完成')) || null;
        decisions = reads.filter(x => x !== storyWork);
        if (storyWork?.ok && storyWork.result === '完成') {
          const begun = SM.World.startStoryWork(game.state, game.world, storyWork);
          if (begun.ok) { story = begun; from = begun; activityId = begun.activity.id; parsed.assessment = begun.assessment; } else storyWork = begun;
        }
      }
      // 公司收支最後才算（World.settleFunds）：同一份工作的錢只算一次，其他收入和花費照算
      const isFunds = c => typeof c?.path === 'string' && c.path.trim() === '公司.資金';
      if (parsed.ok && judgeText != null && !contractResult && Array.isArray(events) && !events.length && SM.World?.settleFunds) {
        funds = parsed.changes.filter(isFunds).slice(0, 20);
        parsed.changes = parsed.changes.filter(c => !isFunds(c));
      }
      const structured = !!contractResult || activityId !== undefined || !Array.isArray(events) || events.length > 0 || parsed.assessment?.activityId || game.state.世界?.目前活動?.status === 'running';
      const numericDeltasOnly = judgeText != null;
      if (parsed.ok) parsed.changes = routeVoices(game.state, parsed.changes);
      // 判定 AI 給的能力加分不直接加，換成加練時數（World.storyPractice）
      const isSkill = c => /^成員\.[^.]+\.技能\.[^.]+$/.test(typeof c?.path === 'string' ? c.path.trim() : '');
      const practice = numericDeltasOnly && parsed.ok && SM.World?.storyPractice ? parsed.changes.filter(isSkill).slice(0, 60) : [];
      if (practice.length) parsed.changes = parsed.changes.filter(c => !isSkill(c));
      const roster = parsed.ok && parsed.roster ? parsed.roster : null;
      let base = roster ? withRoles(from.state, roster, parsed.changes) : from.state;
      let result = contractResult || (structured ? settleTurn(base, from.world, activityId, events, parsed, numericDeltasOnly)
        : parsed.ok ? applyChanges(base, parsed.changes, { numericDeltasOnly }) : { state: base, applied: [], rejected: [] });
      if (story && !result.ok) { // 結算不成就退回一般劇情，不讓整回合失敗
        storyWork = { ok: false, reason: result.error }; story = null; activityId = undefined; delete parsed.assessment;
        base = roster ? withRoles(game.state, roster, parsed.changes) : game.state;
        result = { ...applyChanges(base, parsed.changes, { numericDeltasOnly }), world: U.clone(game.world), warnings: [] };
      }
      if(contractResult&&!validContractResult(contractResult,game))return {ok:false,status:'invalid',error:'危機結算資料不完整或已變更，保留原遊戲資料'};
      const warnings = [...(parsed.warnings || []), ...(result.warnings || [])];
      if (!structured && parsed.assessment?.events?.length) warnings.push('尚未確認的候選事件未套用');
      const judge = { ok: parsed.ok && result.ok !== false, error: result.error || parsed.error || null, warnings, applied: result.applied, rejected: result.rejected, time: parsed.time || null, raw: judgeText };
      if (structured) judge.status = result.status;
      if(contractResult?.event){judge.contract=SM.Contracts.publicResult(contractResult.event);turn.contractTurn=true;}
      if (result.incidents?.length) judge.incidents = result.incidents;
      if(result.settlements?.length)judge.settlements=U.clone(result.settlements);
      if (structured && !judge.ok) return U.clone(judge);

      turn.narrative = narrative;
      turn.options = options;
      game.state = result.state;
      // 判定回報的在場角色跟著這一回合存，重寫、換版本、讀檔都對得上
      if (roster?.present && !contractResult) turn.present = rosterRecord(game.state, roster);
      if (roster?.addFriend.length && !contractResult) turn.addFriend = U.clone(roster.addFriend);
      if (structured) game.world = result.world;
      if (parsed.ok && !contractResult && Array.isArray(parsed.extra?.songs) && SM.World?.storySongs) {
        const staminaSet = new Set(parsed.changes.map(c => /^成員\.([^.]+)\.體力$/.exec(c?.path || '')?.[1]).filter(Boolean));
        const sung = SM.World.storySongs(game.state, game.world, parsed.extra.songs, { activity: activityId === undefined ? null : game.world.活動紀錄?.[activityId], staminaSet });
        judge.applied = [...(judge.applied || []), ...sung.applied]; judge.rejected = [...(judge.rejected || []), ...sung.rejected];
        if (sung.notes.length) (judge.settlements ||= []).push(...sung.notes);
        for (let i = practice.length - 1; i >= 0; i--) { const [, n, , skill] = practice[i].path.trim().split('.'); if (sung.trained.has(`${n}.${skill}`)) practice.splice(i, 1); } // 寫歌、錄音已經練到的不再加一次
      }
      if (practice.length && judge.ok) {
        const extra = SM.World.storyPractice(game.state, game.world, practice, activityId === undefined ? null : game.world.活動紀錄?.[activityId]);
        judge.applied = [...(judge.applied || []), ...extra.applied]; judge.rejected = [...(judge.rejected || []), ...extra.rejected];
      }
      turn.judge = judge;
      // 判定 AI 回報的其他團消息，記進對手紀錄（撤回這回合時跟著世界資料一起退回）
      if (parsed.ok && Array.isArray(parsed.extra?.rivals) && SM.World?.addRivalNews) {
        const news = SM.World.addRivalNews(game.state, game.world, parsed.extra.rivals, turnId);
        if (news.length) judge.rivals = news.length;
      }
      if (story) { judge.work = '完成'; turn.storyWork = activityId; }
      const worked = [activityId];
      for (const d of decisions) {
        if (d.ok && d.result === '完成') { // 同一回合做完的另一份工作
          const begun = SM.World.startStoryWork(game.state, game.world, d), more = begun.ok ? settleTurn(begun.state, begun.world, begun.activity.id, [], { ok: true, changes: [], assessment: begun.assessment }, true) : begun;
          if (more.ok) {
            game.state = more.state; game.world = more.world; worked.push(begun.activity.id); judge.work ||= '完成'; turn.storyWork ||= begun.activity.id;
            judge.applied = [...(judge.applied || []), ...more.applied]; (judge.settlements ||= []).push(...U.clone(more.settlements || []));
          } else judge.rejected = [...(judge.rejected || []), { change: { path: '劇情裡的工作' }, why: (more.reason || more.error || '內容對不上') + '，這次只當劇情' }];
          continue;
        }
        const out = d.ok ? SM.World.storyDecision(game.state, game.world, d, turn.id) : d;
        if (out.ok) { judge.work ||= out.result || d.result; if (out.item) (judge.settlements ||= []).push(out.item); if (out.item?.deposit) judge.applied = [...(judge.applied || []), { path: '公司.資金', before: game.state.公司.資金 - out.item.deposit, after: game.state.公司.資金, delta: out.item.deposit, reason: `「${out.item.name}」訂金`, note: '' }]; }
        else judge.rejected = [...(judge.rejected || []), { change: { path: '劇情裡的工作' }, why: (out.reason || '內容對不上') + '，這次只當劇情' }];
      }
      if (storyWork && !storyWork.ok) judge.rejected = [...(judge.rejected || []), { change: { path: '劇情裡的工作' }, why: (storyWork.reason || storyWork.error || '內容對不上') + '，這次只當劇情' }];
      if (funds.length) {
        const gigs = worked.map(id => game.world.通告紀錄?.[game.world.活動紀錄?.[id]?.gigId]).filter(Boolean);
        const owned = [...gigs.map(gig => ({ name: gig.n, partner: gig.partner, members: gig.members, amounts: [gig.pay, gig.received, gig.payment?.tail, gig.contract?.pay] })),
          ...decisions.filter(d => d.ok && ['談成', '接下'].includes(d.result)).map(d => { const g = game.world.通告.find(x => x.id === d.gigId); return { name: d.name || g?.n, partner: d.partner || g?.partner, members: d.members, amounts: [d.pay, d.received, d.pay ? Math.round(d.pay * 0.3) : null] }; })];
        const told = game.turns.filter(t => t !== turn && t.status === 'done').at(-1)?.narrative || '';
        const money = SM.World.settleFunds(game.state, game.world, funds, owned, [turn.input, narrative, told].join('\n'));
        judge.applied = [...(judge.applied || []), ...money.applied]; judge.rejected = [...(judge.rejected || []), ...money.rejected];
      }
      SM.World?.growthTold?.(game.world, narrative);
      SM.World?.publishRivals?.(game.state, game.world);
      turn.status = 'done';
      SM.World?.checkBankruptcy?.(game.state,game.world,game.setup,advanceHint ? {...advanceHint,time:parsed.time}:null);
      bus.emit('change', { type: 'turn', turnId });
      return U.clone(turn.judge);
    },
    // 重新生成／刪最後一回合：數值退回這回合開始前，回傳當時的輸入
    rollbackLastTurn() {
      if (!game || !game.turns.length) return null;
      const t = game.turns.pop();
      game.state = ensureRoles(t.snapshot); // 舊存檔的回合副本沒有「角色」，退回時補上
      if (t.worldSnapshot) {
        // 小手機不在樓層副本裡：保留現在這一份，再照樓層變更紀錄退回這層樓動過的部分（舊存檔的副本還帶著小手機就照舊整包換回）
        const phone = game.world?.phone;
        game.world = t.worldSnapshot;
        if (!Object.hasOwn(t.worldSnapshot, 'phone') && phone) { game.world.phone = phone; SM.Phone?.rollbackFloor?.(game.world, t.id); }
      }
      // 退回後的最後一層：用剛退回的世界加上它的變更紀錄，重新做出它的完整副本
      const last = game.turns.at(-1);
      if (last && !U.isObj(last.worldSnapshot) && Array.isArray(last.worldUndo) && U.isObj(t.worldSnapshot)) {
        last.worldSnapshot = worldUndo(worldTable(t.worldSnapshot), last.worldUndo);
        delete last.worldUndo;
      }
      if (game.pendingBranches && game.pendingBranches.at > game.turns.length) delete game.pendingBranches;
      if (game.summaryUpTo > game.turns.length) game.summaryUpTo = game.turns.length;
      if (SM.Memory) SM.Memory.rollback(game, t.id); // 這回合記下的記憶一起退回
      bus.emit('change', { type: 'rollback' });
      return t.input;
    },
    // 重寫最後一層：舊版本留著可以左右換回來，然後照一般退回處理，回傳當時的輸入
    regenLastTurn() {
      const t = game?.turns.at(-1);
      if (!t || t.status !== 'done') return Game.rollbackLastTurn();
      const end = capture(game), turn = turnFields(t), list = Array.isArray(t.branches) ? [...t.branches] : [null];
      const at = game.turns.length - 1, current = Number.isInteger(t.branch) ? t.branch : 0;
      const input = Game.rollbackLastTurn();
      list[current] = { turn, ops: versionOps(capture(game), end) };
      game.pendingBranches = { at, list };
      return input;
    },
    // 換到最後一層的第 k 個版本
    switchBranch(k) {
      const t = game?.turns.at(-1);
      if (!t || t.status !== 'done' || !Array.isArray(t.branches) || k === t.branch || !t.branches[k]) return false;
      const end = capture(game), turn = turnFields(t);
      toStart(game, t);
      const start = capture(game);
      t.branches[t.branch] = { turn, ops: versionOps(start, end) };
      applyVersion(game, t, t.branches[k]);
      t.branches[k] = null; t.branch = k;
      bus.emit('change', { type: 'branch' });
      return true;
    },
    recentTurns(n) { return game ? U.clone(game.turns.filter(t => t.status === 'done').slice(-n)) : []; },
    // 程式自己改的東西（時間、地點、行程、通告、月報）：走這裡，畫面會一起更新
    mutate(fn, type = 'world') { if (!game) throw new Error('還沒開始遊戲'); fn(game.state, game.world, game); SM.World?.publishRivals?.(game.state, game.world); SM.World?.checkBankruptcy?.(game.state,game.world,game.setup); bus.emit('change', { type }); },
    setSummary(text, upTo) { game.summary = String(text || ''); game.summaryUpTo = upTo ?? game.turns.length; bus.emit('change', { type: 'summary' }); },
    onChange: fn => bus.on('change', fn)
  };

  SM.State = { RULES, SCORED_ACTIVITIES, NPCS, ROLE_START, validName, ensureRoles, npcOf, SKILLS, MARKETS, INITIAL_FUNDS, marketOf, routeOf, safeName, findRule, createInitialState, parseJudgeOutput, applyChanges, extractJson, amountsIn, scoreDelta, checkWork, calculateActivity, calculateEvent };
  SM.State.managerBio = managerBio;
  SM.State.initialAffinity = initialAffinity;
  // 舊存檔與 AI 仍用完整原文，畫面只顯示關係名稱。玩家自填的括號保留。
  SM.State.relationLabel = value => typeof value === 'string' && value.startsWith('曾經是你的粉絲（可能是學長姐、')
    ? '曾經是你的粉絲' : value;
  SM.State.managerDescription = managerDescription;
  SM.Game = Game;
})();
