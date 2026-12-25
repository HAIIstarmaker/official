/* 設定：設定分頁裡所有欄位的預設值與存取。
   「故事怎麼寫」(story) 只記錄玩家的選擇，不是預設；預設條目靠條件去讀這裡的值。

   AI 連線可以存好幾組（profiles），每組有自己的服務、網址、模型清單和金鑰。
   - 主 API（寫故事）用 api.main 那一組，模型是 api.narratorModel
   - 填表 API、記憶 API、小手機 API（api.roles）預設跟隨主 API，也可以各自選別組、別的模型
   金鑰不放在設定裡，另外存（見 KEY_APIKEYS），存檔、匯出都不會帶到。 */
(function () {
  'use strict';
  const SM = window.SM;
  const U = SM.util;
  const KEY = 'starmaker.settings.v1';
  const KEY_APIKEYS = 'starmaker.apikeys.v1'; // { 組的id: 金鑰 }；「不記住金鑰」時只放在這次開啟的分頁
  const KEY_APIKEY_OLD = 'starmaker.apikey.v1'; // 舊版只有一組金鑰

  const ROLES = ['judge', 'memory', 'phone'];
  // 敘事模式＝一組預設值；切換模式就把這四項換成那組
  const NARRATION = {
    person: ['user第一人稱', 'user第二人稱', '第三人稱', 'char第一人稱＋user第二人稱', 'char第一人稱＋user第三人稱'],
    pov: ['限制視角', 'char視角', '全知視角'],
    retell: ['不轉述', '半轉述', '轉述'],
    speakFor: ['不搶話', '半搶話', '搶話']
  };
  const MODE_PRESETS = {
    RP: { person: 'user第二人稱', pov: '限制視角', retell: '不轉述', speakFor: '不搶話' },
    小說: { person: '第三人稱', pov: '全知視角', retell: '轉述', speakFor: '半搶話' }
  };
  const newProfile = (id, name) => ({ id, name, provider: 'openai', baseUrl: '', models: [], defaultModel: '', connectedAt: '' });
  const modelOf = p => p.defaultModel || p.models[0] || '';

  const DEFAULTS = {
    api: {
      profiles: [newProfile('p1', '第 1 組')],
      main: 'p1',              // 主 API 用哪一組
      narratorModel: '',       // 主 API 的模型
      // profile 空白跟隨主 API；model 空白沿用所選組的預設模型
      roles: { judge: { profile: '', model: '' }, memory: { profile: '', model: '' }, phone: { profile: '', model: '' } },
      rememberKey: true,       // 關掉時，金鑰只存在這個分頁，關掉就忘
      temperature: 0.9,
      judgeTemperature: 0.3,
      contextTokens: 128000,   // 輸入上限（酒館的「上下文長度」）：送出的提示詞超過就從最舊的歷史回合開始拿掉
      maxTokens: 15000,        // 輸出上限（酒館的「回覆長度」）
      timeoutSec: 60,          // 填表、記憶、小手機的等待上限（主 API 固定等 15 分鐘）
      retries: 2,
      stream: true             // 邊生成邊顯示（服務不支援時自動改回一般模式）
    },
    story: {
      interactionStyle: '溫馨治癒風',
      mode: 'RP',              // RP／小說：選了就套用下面四項的預設值（MODE_PRESETS），之後可以各自調
      person: 'user第二人稱',  // 五種人稱，見 NARRATION.person；視角管鏡頭跟著誰，人稱只管怎麼稱呼
      pov: '限制視角',         // 限制視角／char視角／全知視角（敘事鏡頭跟著誰）
      retell: '不轉述',        // 不轉述／半轉述／轉述（玩家輸入要不要寫進正文）
      speakFor: '不搶話',      // 不搶話／半搶話／搶話（AI 能替 user 寫多少）
      speed: '標準',           // 細膩／標準／快速
      emotion: '中',           // 低／中／高
      romance: true,           // 旗下藝人攻略開關（暫定預設：開）
      affinityPace: '自然升溫', // 攻略難度：細水長流／自然升溫／甜寵模式
      typing: true,            // 打字效果
      phoneCanon: true         // 小手機影響正文劇情：關掉時正文 AI 看不到小手機內容，記憶也不從小手機整理關係
    },
    memory: { recentTurns: 6, summaryEvery: 1, mergeL2: 12, mergeL3: 6, mergeL4: 3, knows: true },
    worldbook: { scanDepth: 2, budgetChars: 100000, version: 2, overrides: {} },
    display: { skin: 'a', pal: 1, fontSize: 16, lineHeight: 1.9, reduceMotion: false },
    // 已選定：選項全部由 AI 產生、通告每月由 AI 產生（舊的 demo 做法只留給測試用）
    compare: { optionsSource: 'ai', gigSource: 'ai' },
    save: { autosave: true },
    preset: { overrides: {}, showAdvanced: false }  // { 條目id: { enabled, order, content } }；預設先藏起「預設（進階）」區塊
  };

  // 舊版設定（只有一組連線）轉成多組的格式；也順手修掉壞掉的資料
  function migrateApi(api) {
    const old = ['provider', 'baseUrl', 'models', 'connectedAt'].some(k => k in api);
    if (old && !(Array.isArray(api.profiles) && api.profiles.length && api.profiles[0].id === 'p1' && api.profiles[0].connectedAt)) {
      api.profiles = [{ id: 'p1', name: '第 1 組', provider: api.provider || 'openai', baseUrl: api.baseUrl || '', models: Array.isArray(api.models) ? api.models : [], connectedAt: api.connectedAt || '' }];
      api.main = 'p1';
    }
    if ('judgeModel' in api) { api.roles.judge.model = api.roles.judge.model || api.judgeModel || ''; }
    ['provider', 'baseUrl', 'models', 'connectedAt', 'judgeModel'].forEach(k => { Reflect.deleteProperty(api, k); });
    if (!Array.isArray(api.profiles) || !api.profiles.length) api.profiles = [newProfile('p1', '第 1 組')];
    api.profiles = api.profiles.filter(p => p && p.id).map(p => ({ ...newProfile(p.id, p.name || '未命名'), ...p, models: Array.isArray(p.models) ? p.models : [] }));
    if (!api.profiles.some(p => p.id === api.main)) api.main = api.profiles[0].id;
    ROLES.forEach(r => { const x = api.roles[r] = U.isObj(api.roles[r]) ? api.roles[r] : { profile: '', model: '' }; if (x.profile && !api.profiles.some(p => p.id === x.profile)) { x.profile = ''; x.model = ''; } });
    return api;
  }
  function build(obj) {
    const s = U.merge(DEFAULTS, obj || {});
    // 舊設定存的是舊預設 4000；玩家自己改過的數字照舊
    if (U.isObj(obj?.worldbook) && !obj.worldbook.version && s.worldbook.budgetChars === 4000) s.worldbook.budgetChars = DEFAULTS.worldbook.budgetChars;
    s.worldbook.version = DEFAULTS.worldbook.version;
    // 回覆長度的舊預設（1500、12000）換成現在的預設；玩家自己調過的不動
    if (U.isObj(obj?.api) && !obj.api.tokensVersion && s.api.maxTokens === 1500) s.api.maxTokens = DEFAULTS.api.maxTokens;
    if (U.isObj(obj?.api) && !(obj.api.tokensVersion >= 3) && s.api.maxTokens === 12000) s.api.maxTokens = DEFAULTS.api.maxTokens;
    s.api.tokensVersion = 3;
    for (const key of ['mergeL2','mergeL3','mergeL4']) {
      const n = s.memory[key];
      if (!Number.isInteger(n) || n < 2 || n > 24) s.memory[key] = DEFAULTS.memory[key];
    }
    delete s.memory.detail; // 舊版的摘要長度選項已停用
    // 攻略難度：早期本機測試版的兩個選項換成新名稱，認不得的值回到預設
    s.story.affinityPace = ({ 慢熱拉扯: '細水長流', 標準甜文: '自然升溫' })[s.story.affinityPace] || s.story.affinityPace;
    if (!['細水長流', '自然升溫', '甜寵模式'].includes(s.story.affinityPace)) s.story.affinityPace = DEFAULTS.story.affinityPace;
    // 敘事細項：舊設定只有 mode，照 mode 補上那組預設值；認不得的值也回到那組
    if (!MODE_PRESETS[s.story.mode]) s.story.mode = DEFAULTS.story.mode;
    const hadNarration = U.isObj(obj?.story) && Object.keys(NARRATION).some(k => k in obj.story);
    // 12/24 人稱從三種改成五種：舊的第一、第二人稱對應到 user 第一、第二人稱
    s.story.person = ({ 第一人稱: 'user第一人稱', 第二人稱: 'user第二人稱' })[s.story.person] || s.story.person;
    for (const k of Object.keys(NARRATION)) {
      if (!hadNarration || !NARRATION[k].includes(s.story[k])) s.story[k] = MODE_PRESETS[s.story.mode][k];
    }
    s.compare = { ...DEFAULTS.compare }; // 已選定的做法，舊設定存的選擇不再沿用
    migrateApi(s.api);
    const main = s.api.profiles.find(p => p.id === s.api.main);
    // 舊版只記得目前主 API 的模型。
    if (s.api.narratorModel) main.defaultModel = s.api.narratorModel;
    else s.api.narratorModel = main.defaultModel;
    // 舊設定只存目前選用的模型，先歸到當時使用的金鑰組。
    for (const role of ROLES) {
      const r = s.api.roles[role];
      const p = s.api.profiles.find(x => x.id === (r.profile || s.api.main));
      if (r.model) (p.roleModels ||= {})[role] = r.model;
    }
    return s;
  }

  const bus = U.emitter();
  let current = build(U.store.get(KEY, {}) || {});

  // ---------- 金鑰 ----------
  function readMap(store) { try { const v = JSON.parse(store.getItem(KEY_APIKEYS) || '{}'); return U.isObj(v) ? v : {}; } catch (e) { return {}; } }
  function allKeys() {
    try { return { ...(current.api.rememberKey ? readMap(localStorage) : {}), ...readMap(sessionStorage) }; } catch (e) { return {}; }
  }
  function writeAll(map) {
    try {
      const clean = {}; Object.entries(map).forEach(([k, v]) => { if (v) clean[k] = v; });
      sessionStorage.setItem(KEY_APIKEYS, JSON.stringify(clean));
      if (current.api.rememberKey && Object.keys(clean).length) localStorage.setItem(KEY_APIKEYS, JSON.stringify(clean));
      else localStorage.removeItem(KEY_APIKEYS);
      localStorage.removeItem(KEY_APIKEY_OLD); sessionStorage.removeItem(KEY_APIKEY_OLD);
    } catch (e) { /* 忽略 */ }
  }
  // 舊版的單一金鑰搬到第 1 組
  try {
    const oldKey = sessionStorage.getItem(KEY_APIKEY_OLD) || localStorage.getItem(KEY_APIKEY_OLD);
    if (oldKey) { const m = allKeys(); if (!m.p1) m.p1 = oldKey; writeAll(m); }
  } catch (e) { /* 忽略 */ }

  const save = () => U.store.set(KEY, current);
  const findProfile = id => current.api.profiles.find(p => p.id === id);
  function restoreRoleModels() {
    for (const role of ROLES) {
      const r = current.api.roles[role];
      r.model = findProfile(r.profile || current.api.main)?.roleModels?.[role] || '';
    }
  }

  SM.Settings = {
    DEFAULTS, ROLES, NARRATION, MODE_PRESETS,
    // 四項細項有沒有被玩家調過（跟目前模式的預設不同）
    modeAdjusted() { const p = MODE_PRESETS[current.story.mode]; return !!p && Object.keys(p).some(k => current.story[k] !== p[k]); },
    get(path) { return path ? U.clone(U.getPath(current, path)) : U.clone(current); },
    set(path, value) {
      // 舊寫法相容：api.provider 等欄位改到主 API 那一組
      const m = /^api\.(provider|baseUrl|models|connectedAt)$/.exec(path);
      if (m) return this.updateProfile(current.api.main, { [m[1]]: value });
      if (path === 'api.judgeModel') path = 'api.roles.judge.model';
      U.setPath(current, path, value);
      // 切換敘事模式：四項細項一起換成那組預設
      if (path === 'story.mode' && MODE_PRESETS[value]) Object.assign(current.story, MODE_PRESETS[value]);
      if (path === 'api.main' || path === 'api.profiles') {
        migrateApi(current.api);
        current.api.narratorModel = modelOf(findProfile(current.api.main));
        restoreRoleModels();
      }
      const match = /^api\.roles\.(judge|memory|phone)(?:\.(profile|model))?$/.exec(path);
      if (match) {
        const role = match[1], r = current.api.roles[role];
        const p = findProfile(r.profile || current.api.main);
        if (p && (match[2] === 'model' || (!match[2] && r.model))) {
          (p.roleModels ||= {})[role] = r.model || '';
        }
        restoreRoleModels();
      }
      if (path === 'api.narratorModel') findProfile(current.api.main).defaultModel = value;
      save();
      if (path === 'api.rememberKey') writeAll(allKeys());
      bus.emit('change', { path, value });
    },
    replaceAll(obj) {
      current = build(obj);
      save();
      bus.emit('change', { path: '*', value: null });
    },
    reset() { this.replaceAll({}); },

    // ---------- 連線組 ----------
    profiles: () => U.clone(current.api.profiles),
    profile: id => U.clone(findProfile(id) || null),
    mainProfile: () => U.clone(findProfile(current.api.main)),
    profileModel: id => id === current.api.main ? current.api.narratorModel : modelOf(findProfile(id)),
    addProfile(patch = {}) {
      let n = current.api.profiles.length + 1, id;
      do { id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); } while (findProfile(id));
      while (current.api.profiles.some(p => p.name === `第 ${n} 組`)) n++;
      current.api.profiles.push({ ...newProfile(id, `第 ${n} 組`), ...patch, id });
      save(); bus.emit('change', { path: 'api.profiles', value: null });
      return id;
    },
    updateProfile(id, patch) {
      const p = findProfile(id); if (!p) return;
      const provChanged = 'provider' in patch && patch.provider !== p.provider;
      Object.assign(p, patch, { id });
      if (provChanged) {
        // 換服務：舊的模型清單和選好的模型都不能用了
        Object.assign(p, { models: [], defaultModel: '', roleModels: {}, connectedAt: '' });
        if (id === current.api.main) current.api.narratorModel = '';
        restoreRoleModels();
      }
      save(); bus.emit('change', { path: 'api.profiles', value: null });
    },
    removeProfile(id) {
      if (current.api.profiles.length <= 1 || !findProfile(id)) return false;
      const wasMain = current.api.main === id;
      current.api.profiles = current.api.profiles.filter(p => p.id !== id);
      if (wasMain) { current.api.main = current.api.profiles[0].id; current.api.narratorModel = modelOf(current.api.profiles[0]); }
      ROLES.forEach(r => { if (current.api.roles[r].profile === id) current.api.roles[r] = { profile: '', model: '' }; });
      restoreRoleModels();
      const keys = allKeys(); Reflect.deleteProperty(keys, id); writeAll(keys);
      save(); bus.emit('change', { path: 'api.profiles', value: null });
      return true;
    },
    // 某個功能實際用哪一組、哪個模型（role：narrator 主 API／judge 填表／memory 記憶／phone 小手機）
    resolveRole(role) {
      const api = current.api;
      const main = findProfile(api.main);
      if (!role || role === 'narrator') return { profile: U.clone(main), model: api.narratorModel || '', follow: false };
      const r = api.roles[role] || { profile: '', model: '' };
      const p = (r.profile && findProfile(r.profile)) || main;
      const follow = p.id === main.id && !r.profile;
      return { profile: U.clone(p), model: r.model || SM.Settings.profileModel(p.id), follow };
    },

    // ---------- 金鑰（不給 id 就是主 API 那一組） ----------
    getApiKey(id) { return allKeys()[id || current.api.main] || ''; },
    setApiKey(key, id) {
      const map = allKeys(); map[id || current.api.main] = String(key || '').trim(); writeAll(map);
      bus.emit('change', { path: 'api.key', value: '***' });
    },
    allApiKeys: () => Object.values(allKeys()).filter(Boolean),
    onChange: fn => bus.on('change', fn),
    applyKeyFile
  };

  // ---------- 金鑰檔（金鑰.local.js）：打開遊戲時自動建立／更新連線組 ----------
  // 以「名字」對應：同名的組就更新，沒有就新增。金鑰空白不會蓋掉畫面上填的金鑰。
  const KNOWN = ['openai', 'anthropic', 'gemini', 'vertex', 'deepseek', 'openrouter', 'custom'];
  function applyKeyFile(list) {
    if (!Array.isArray(list)) return { applied: 0, warnings: [] };
    const warnings = [];
    let applied = 0;
    list.forEach((it, i) => {
      if (!U.isObj(it) || !String(it.name || '').trim()) { warnings.push(`金鑰檔第 ${i + 1} 組沒有 name，略過`); return; }
      const name = String(it.name).trim().slice(0, 20);
      const provider = KNOWN.includes(it.provider) ? it.provider : (it.provider ? (warnings.push(`「${name}」的 provider「${it.provider}」不認得，改用 custom`), 'custom') : null);
      let p = current.api.profiles.find(x => x.name === name);
      let created = false;
      if (!p) {
        // 第一次用金鑰檔：沒動過的「第 1 組」直接拿來用，不要多一組空的
        const blank = current.api.profiles.length === 1 && current.api.profiles[0].name === '第 1 組' && !current.api.profiles[0].connectedAt && !readKeyOf(current.api.profiles[0].id);
        if (blank && !applied) { p = current.api.profiles[0]; p.name = name; }
        else { const id = SM.Settings.addProfile({ name }); p = findProfile(id); }
        created = true;
      }
      const patch = {};
      if (provider && provider !== p.provider) patch.provider = provider;
      if (typeof it.baseUrl === 'string' && it.baseUrl.trim() && it.baseUrl.trim() !== p.baseUrl) patch.baseUrl = it.baseUrl.trim();
      if (typeof it.location === 'string' && it.location.trim() && it.location.trim() !== p.location) patch.location = it.location.trim();
      if (Object.keys(patch).length) SM.Settings.updateProfile(p.id, patch);
      p = findProfile(p.id); p.fromFile = true;
      // Vertex：key 可以直接放整個服務帳戶 JSON（物件或字串）
      const key = (U.isObj(it.key) ? JSON.stringify(it.key) : String(it.key || '')).trim();
      if (key && key !== readKeyOf(p.id)) { const m = allKeys(); m[p.id] = key; writeAll(m); }
      if (created && it.main) current.api.main = p.id;
      const model = String(it.model || '').trim();
      if (model && !p.defaultModel) p.defaultModel = model;
      if (current.api.main === p.id) current.api.narratorModel = modelOf(p);
      if (model && !p.models.includes(model)) p.models = [...p.models, model];
      applied++;
    });
    save(); bus.emit('change', { path: 'api.profiles', value: null });
    return { applied, warnings };
  }
  function readKeyOf(id) { return allKeys()[id] || ''; }
  if (Array.isArray(window.SM_KEYS)) {
    try { const r = applyKeyFile(window.SM_KEYS); if (r.warnings.length) console.warn('金鑰檔：' + r.warnings.join('；')); }
    catch (e) { console.warn('金鑰檔讀取失敗：' + e.message); }
  }
})();
