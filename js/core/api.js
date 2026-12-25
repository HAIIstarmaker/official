/* API 連線：常用服務＋自訂 OpenAI 相容。
   - 連線（connect）：用金鑰拉模型清單，成功就記住，之後選模型不用再輸入金鑰
   - 測試連線（test）：用選好的模型送一句很短的話，量回應時間
   - 錯誤分類（classify）：每個錯誤都有代碼、中文說明、處理建議，並寫進錯誤紀錄（金鑰會遮掉）
   金鑰只從 SM.Settings.getApiKey() 拿，程式碼裡不會出現任何金鑰。 */
(function () {
  'use strict';
  const SM = window.SM;
  const U = SM.util;
  const LOG_KEY = 'starmaker.errorlog.v1';
  const LOG_MAX = 100;

  // kind：openai = OpenAI 相容格式；anthropic = Claude 原生格式
  const PROVIDERS = {
    openai:     { label: 'OpenAI', kind: 'openai', baseUrl: 'https://api.openai.com/v1', keyHint: 'sk-…', site: 'https://platform.openai.com/api-keys' },
    anthropic:  { label: 'Claude（Anthropic）', kind: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', keyHint: 'sk-ant-…', site: 'https://console.anthropic.com/settings/keys' },
    gemini:     { label: 'Google AI Studio', kind: 'openai', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', keyHint: 'AIza…', site: 'https://aistudio.google.com/apikey' },
    deepseek:   { label: 'DeepSeek', kind: 'openai', baseUrl: 'https://api.deepseek.com/v1', keyHint: 'sk-…', site: 'https://platform.deepseek.com/api_keys' },
    openrouter: { label: 'OpenRouter', kind: 'openai', baseUrl: 'https://openrouter.ai/api/v1', keyHint: 'sk-or-…', site: 'https://openrouter.ai/keys' },
    vertex:     { label: 'Google Vertex AI（服務帳戶 JSON）', kind: 'openai', baseUrl: '', keyHint: '載入服務帳戶 JSON 檔', site: 'https://console.cloud.google.com/iam-admin/serviceaccounts', jsonKey: true },
    custom:     { label: '自訂（OpenAI 相容）', kind: 'openai', baseUrl: '', keyHint: '依服務而定', site: '' }
  };

  // ---------- 錯誤分類 ----------
  const ERR = {
    MISSING_KEY:     { title: '沒有填金鑰', hint: '請在「AI 連線」填入 API 金鑰。', retry: false },
    INVALID_URL:     { title: 'API 網址格式不對', hint: '網址要用 http:// 或 https:// 開頭，例如 https://example.com/v1。', retry: false },
    NO_MODEL:        { title: '還沒選模型', hint: '先按「連線」拉取模型清單，再選一個模型。', retry: false },
    OFFLINE:         { title: '你目前沒有網路', hint: '確認 Wi-Fi 或網路線，連上後再試一次。', retry: false },
    REGION_BLOCKED:  { title: '這個服務不支援你所在的地區', hint: '服務限制了地區。可以換一個服務（例如 OpenRouter），或確認服務的地區政策。', retry: false },
    NETWORK:         { title: '連不到伺服器', hint: '可能原因：網址打錯、沒有網路、或這個服務不允許網頁直接連線（CORS）。確認網址；若是自訂服務，請確認它允許瀏覽器連線。', retry: true },
    TIMEOUT:         { title: '等太久沒有回應', hint: '伺服器太慢或模型太大。寫正文的主 API 固定最多等 15 分鐘；填表、記憶、小手機可以到 ⚙ → 預設（進階）→ 生成參數把「其他 API 逾時秒數」調高，或換一個比較快的模型。', retry: true },
    AUTH:            { title: '金鑰錯誤或沒有權限', hint: '確認金鑰有沒有貼完整、是否已過期，以及是否選對服務。', retry: false },
    QUOTA:           { title: '額度或餘額不足', hint: '到服務的網站確認帳戶餘額與用量限制。', retry: false },
    RATE_LIMIT:      { title: '請求太頻繁', hint: '服務暫時限制了次數，請稍等一下再試。', retry: true },
    MODEL_NOT_FOUND: { title: '找不到這個模型', hint: '這個模型名稱不存在或你的帳號不能用。重新按「連線」拉取清單再選一次。', retry: false },
    NOT_FOUND:       { title: '找不到 API 路徑', hint: '網址可能少了 /v1 或多打了字。OpenAI 相容服務的網址通常以 /v1 結尾。', retry: false },
    CONTEXT_LENGTH:  { title: '內容太長', hint: '送出的內容超過模型上限。可以到「預設」的「歷史回合」減少原文回合數，或調低世界書字數上限。', retry: false },
    BAD_REQUEST:     { title: '請求被拒絕', hint: '服務不接受這次的參數。看下方伺服器訊息；常見原因是模型不支援某個參數。', retry: false },
    CONTENT_FILTER:  { title: '內容被服務擋下', hint: '這次的內容觸發了服務的安全過濾。換個說法或重新生成。', retry: false },
    SERVER:          { title: '服務端出錯', hint: '對方伺服器暫時有問題，稍後再試。', retry: true },
    BAD_RESPONSE:    { title: '回應格式看不懂', hint: '伺服器回了不是預期的格式。若是自訂服務，確認它真的是 OpenAI 相容。', retry: false },
    EMPTY_RESPONSE:  { title: 'AI 回了空白', hint: '請重新生成；若一直發生，換一個模型試試。', retry: true },
    OUT_OF_TOKENS:   { title: 'AI 想太久，回覆長度用光了，正文沒寫出來', hint: '思考型模型（例如 Gemini）的思考也算在「回覆長度上限」裡，這次全被思考用掉了。到 ⚙ → AI 連線把「回覆長度上限」調高（建議 32000 以上）再按「再試一次」；或換一個不會想太久的模型。', retry: false },
    ABORTED:         { title: '已取消', hint: '', retry: false },
    APP:             { title: '網頁程式出錯', hint: '這是網頁本身的問題，不是你的操作。請把連線紀錄複製給開發者。', retry: false },
    UNKNOWN:         { title: '未知錯誤', hint: '請把錯誤紀錄複製給開發者。', retry: false }
  };

  class ApiError extends Error {
    constructor(code, detail = '', extra = {}) {
      super((ERR[code] || ERR.UNKNOWN).title);
      this.name = 'ApiError';
      this.code = ERR[code] ? code : 'UNKNOWN';
      this.title = ERR[this.code].title;
      this.hint = ERR[this.code].hint;
      this.retryable = ERR[this.code].retry && !(extra.status >= 400);
      this.detail = String(detail || '').slice(0, 600);
      Object.assign(this, extra);
    }
  }

  // 依 HTTP 狀態與伺服器訊息分類
  function classifyHttp(status, bodyText) {
    let msg = bodyText || '';
    try { const j = JSON.parse(bodyText); msg = (j.error && (j.error.message || j.error.type || JSON.stringify(j.error))) || j.message || j.detail || bodyText; if (Array.isArray(j) && j[0] && j[0].error) msg = j[0].error.message; } catch (e) { /* 不是 JSON */ }
    msg = String(msg);
    const low = msg.toLowerCase();
    const has = (...words) => words.some(w => low.includes(w));
    if (has('unsupported_country', 'country, region', 'region, or territory', 'location is not supported', 'not available in your country', 'not supported in your region')) return ['REGION_BLOCKED', msg];
    if (status === 401 || status === 403) {
      if (has('quota', 'billing', 'balance', 'credit')) return ['QUOTA', msg];
      return ['AUTH', msg];
    }
    if (status === 402) return ['QUOTA', msg];
    if (status === 429) {
      // 沒餘額、當天用完的，等多久都不會過；每分鐘次數滿了（Gemini 的訊息也會寫 quota）等一下就好
      if (/insufficient|per ?day|daily|limit: 0\b/i.test(bodyText)) return ['QUOTA', msg];
      if (/per ?minute|(re)?try (again )?in|retryDelay/i.test(bodyText)) return ['RATE_LIMIT', msg];
      return has('quota', 'billing', 'credit', 'balance') ? ['QUOTA', msg] : ['RATE_LIMIT', msg];
    }
    if (status === 404) return has('model') ? ['MODEL_NOT_FOUND', msg] : ['NOT_FOUND', msg];
    if (status === 408 || status === 504 || status === 524) return ['TIMEOUT', msg];
    if (status === 413) return ['CONTEXT_LENGTH', msg];
    if (status === 400 || status === 422) {
      if (has('context length', 'context_length', 'maximum context', 'context window', 'prompt is too long', 'input is too long', 'too many tokens', 'reduce the length', 'exceeds the maximum number of tokens')) return ['CONTEXT_LENGTH', msg];
      if (has('credit balance', 'insufficient_quota', 'insufficient balance')) return ['QUOTA', msg];
      if (has('model') && has('not found', 'does not exist', 'invalid model', 'unknown model', 'not exist')) return ['MODEL_NOT_FOUND', msg];
      if (has('api key', 'api_key', 'invalid key', 'authentication')) return ['AUTH', msg];
      if (has('safety', 'content filter', 'content_filter', 'blocked')) return ['CONTENT_FILTER', msg];
      return ['BAD_REQUEST', msg];
    }
    if (status === 529 || status >= 500) return ['SERVER', msg];
    return ['UNKNOWN', `HTTP ${status} ${msg}`];
  }

  // 伺服器說要等多久：先看 Retry-After，沒有就從訊息裡找（「retry in 32.5s」「"retryDelay": "32s"」）
  function retryAfter(res, text) {
    const ra = Number(res.headers.get('retry-after'));
    if (Number.isFinite(ra) && ra > 0) return ra * 1000;
    const m = String(text || '').match(/(?:try (?:again )?in|retryDelay"?\s*:\s*"?)\s*([\d.]+)\s*(ms|s|m)/i);
    return m && +m[1] > 0 ? Math.ceil(+m[1] * { ms: 1, s: 1000, m: 60000 }[m[2].toLowerCase()]) : null;
  }

  // ---------- 錯誤紀錄 ----------
  function redact(s) {
    let out = String(s || '');
    // 服務帳戶 JSON：整段私鑰、Google 權杖都遮掉
    out = out.replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[私鑰已遮蔽]')
      .replace(/("private_key(_id)?"\s*:\s*")[^"]*"/g, '$1[已遮蔽]"')
      .replace(/(ya29\.[A-Za-z0-9_-]{4})[A-Za-z0-9._-]{8,}/g, '$1…')
      .replace(/(eyJ[A-Za-z0-9_-]{6})[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '$1…');
    SM.Settings.allApiKeys().forEach(key => { if (key && key.length > 6) out = out.split(key).join('[金鑰已遮蔽]'); });
    return out.replace(/(sk-[A-Za-z0-9_-]{4})[A-Za-z0-9_-]{8,}/g, '$1…').replace(/(AIza[0-9A-Za-z_-]{4})[0-9A-Za-z_-]{10,}/g, '$1…');
  }
  const Log = {
    list: () => U.store.get(LOG_KEY, []) || [],
    add(entry) {
      const list = Log.list();
      list.unshift({ time: new Date().toISOString(), ...entry, detail: redact(entry.detail) });
      U.store.set(LOG_KEY, list.slice(0, LOG_MAX));
      bus.emit('log', entry);
    },
    clear() { U.store.set(LOG_KEY, []); bus.emit('log', null); },
    // 依代碼統計次數，方便看哪種錯誤最多、要先改哪裡
    stats() { const s = {}; Log.list().forEach(e => { if (e.ok === false) s[e.code] = (s[e.code] || 0) + 1; }); return s; },
    exportText() { return Log.list().map(e => `${e.time}\t${e.ok === false ? '✗' : '✓'}\t${e.action}\t${e.provider || ''}\t${e.model || ''}\t${e.code || ''}\t${e.status || ''}\t${e.ms != null ? e.ms + 'ms' : ''}\t${e.detail || ''}`).join('\n'); }
  };

  // ---------- 連線設定 ----------
  // conf(role)：這個功能用哪一組連線、哪個模型；conf(null, 組id)：指定某一組（拉模型清單用）
  const ROLE_LABEL = { narrator: '主 API', judge: '填表 API', memory: '記憶 API', phone: '小手機 API' };
  function conf(role = 'narrator', profileId) {
    const api = SM.Settings.get('api');
    const r = profileId ? { profile: SM.Settings.profile(profileId) || SM.Settings.mainProfile(), model: '' } : SM.Settings.resolveRole(role);
    const prof = r.profile;
    const p = PROVIDERS[prof.provider] || PROVIDERS.custom;
    return { ...api, profileId: prof.id, profileName: prof.name, provider: prof.provider, models: prof.models, connectedAt: prof.connectedAt, model: r.model, p, kind: p.kind, location: prof.location || 'global', baseUrl: prof.provider === 'vertex' ? (SM.Vertex ? SM.Vertex.baseUrl(SM.Settings.getApiKey(prof.id), prof.location) : '') : normalizeUrl(prof.provider === 'custom' ? prof.baseUrl : (prof.baseUrl || p.baseUrl)), key: SM.Settings.getApiKey(prof.id) };
  }
  const logProv = c => `${c.profileName}・${c.provider}`;
  // 玩家常把完整端點貼進來（…/v1/chat/completions），這裡自動修成基底網址
  function normalizeUrl(url) {
    return String(url || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/\/(chat\/completions|completions|models|messages)$/i, '').replace(/\/+$/, '');
  }
  function checkConf(c, model) {
    if (c.provider === 'vertex') {
      if (!c.key) throw new ApiError('MISSING_KEY', '還沒載入服務帳戶 JSON');
      if (!SM.Vertex || !SM.Vertex.parse(c.key)) throw new ApiError('AUTH', '載入的不是有效的 Google 服務帳戶 JSON（要有 type、project_id、client_email、private_key）');
    }
    if (!c.baseUrl || !/^https?:\/\/[^\s/]+/i.test(c.baseUrl)) throw new ApiError('INVALID_URL', c.baseUrl);
    if (!c.key) throw new ApiError('MISSING_KEY');
    if (model !== undefined && !String(model || '').trim()) throw new ApiError('NO_MODEL');
  }
  function headers(c) {
    if (c.kind === 'anthropic') return { 'content-type': 'application/json', 'x-api-key': c.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };
    const h = { 'content-type': 'application/json', authorization: 'Bearer ' + (c.authToken || c.key) };
    if (c.provider === 'openrouter') h['X-Title'] = 'STAR MAKER';
    return h;
  }

  // Vertex：先用服務帳戶換存取權杖（快取一小時），其他服務直接用金鑰
  async function auth(c, signal) {
    if (c.provider !== 'vertex') return c;
    c.authToken = await SM.Vertex.token(c.key, { signal });
    return c;
  }

  // 一次 HTTP 請求：處理逾時、取消、網路錯誤與 HTTP 錯誤分類
  async function request(url, opt, timeoutSec, signal) {
    const ctrl = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, Math.max(5, timeoutSec || 60) * 1000);
    const onAbort = () => ctrl.abort();
    if (signal) { if (signal.aborted) ctrl.abort(); else signal.addEventListener('abort', onAbort); }
    let res, text;
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new ApiError('OFFLINE');
      res = await fetch(url, { ...opt, signal: ctrl.signal });
      text = await res.text(); // 逾時也包含讀取內容的時間
    } catch (e) {
      if (e instanceof ApiError) throw e;
      if (timedOut) throw new ApiError('TIMEOUT', `${timeoutSec} 秒內沒有回應`);
      if (signal && signal.aborted) throw new ApiError('ABORTED');
      if (res) throw new ApiError('NETWORK', '讀取回應時連線中斷：' + (e && e.message));
      throw new ApiError('NETWORK', e && e.message);
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
    }
    if (!res.ok) {
      const [code, msg] = classifyHttp(res.status, text);
      throw new ApiError(code, msg, { status: res.status, retryAfterMs: retryAfter(res, text) });
    }
    try { return { json: JSON.parse(text), status: res.status }; }
    catch (e) { throw new ApiError('BAD_RESPONSE', text.slice(0, 300), { status: res.status }); }
  }

  // 串流請求：一邊收一邊把文字交給 onText（累積到目前的全文）。
  // 逾時改成「多久沒收到新東西」；伺服器不支援串流、直接回 JSON 時，照一般回應處理。
  async function requestStream(url, opt, timeoutSec, signal, onEvent) {
    const ctrl = new AbortController();
    let timedOut = false, timer;
    const arm = () => { clearTimeout(timer); timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, Math.max(5, timeoutSec || 60) * 1000); };
    const onAbort = () => ctrl.abort();
    if (signal) { if (signal.aborted) ctrl.abort(); else signal.addEventListener('abort', onAbort); }
    arm();
    try {
      if (signal?.aborted) throw new ApiError('ABORTED');
      if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new ApiError('OFFLINE');
      let res;
      try { res = await fetch(url, { ...opt, signal: ctrl.signal }); }
      catch (e) { if (e instanceof ApiError) throw e; if (timedOut) throw new ApiError('TIMEOUT', `${timeoutSec} 秒內沒有回應`); if (signal && signal.aborted) throw new ApiError('ABORTED'); throw new ApiError('NETWORK', e && e.message); }
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        const [code, msg] = classifyHttp(res.status, text);
        throw new ApiError(code, msg, { status: res.status, retryAfterMs: retryAfter(res, text) });
      }
      const type = res.headers.get('content-type') || '';
      if (!res.body || !/event-stream/i.test(type)) {
        const text = await res.text();
        try { return { json: JSON.parse(text) }; } catch (e) { throw new ApiError('BAD_RESPONSE', text.slice(0, 300), { status: res.status }); }
      }
      const reader = res.body.getReader(), dec = new TextDecoder();
      let buf = '';
      for (;;) {
        let chunk;
        try { chunk = await reader.read(); }
        catch (e) { if (timedOut) throw new ApiError('TIMEOUT', `${timeoutSec} 秒沒有收到新內容`); if (signal && signal.aborted) throw new ApiError('ABORTED'); throw new ApiError('NETWORK', '串流中斷：' + (e && e.message)); }
        if (signal?.aborted) throw new ApiError('ABORTED');
        if (chunk.done) break;
        arm();
        buf += dec.decode(chunk.value, { stream: true });
        let nl;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).replace(/\r$/, ''); buf = buf.slice(nl + 1);
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (!data || data === '[DONE]') continue;
          let ev; try { ev = JSON.parse(data); } catch (e) { continue; }
          if (signal?.aborted) throw new ApiError('ABORTED');
          onEvent(ev);
        }
      }
      return { streamed: true };
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  }

  function pause(ms, signal) {
    return new Promise((resolve, reject) => {
      const abort = () => { clearTimeout(timer); reject(new ApiError('ABORTED')); };
      const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, ms);
      if (signal?.aborted) abort(); else signal?.addEventListener('abort', abort, { once: true });
    });
  }

  // 防 429：遇到「請求太頻繁」就打開，所有 AI 請求先排隊等，等完加上預設的「防 429 擾動」自動再送；有一個送成功就關掉
  const guard = { on: false, until: 0, waits: [5000, 10000, 20000, 30000], max: 60000 }; // 伺服器要等超過 max 就不等，直接報錯
  async function through429(fn, action, signal) {
    for (let n = 0; ; n++) {
      while (guard.until > Date.now()) await pause(guard.until - Date.now(), signal);
      try { const value = await fn(); guard.on = false; guard.until = 0; return value; }
      catch (e) {
        if (e?.code !== 'RATE_LIMIT') throw e;
        e.attempts = n + 1;
        if (n >= guard.waits.length || e.retryAfterMs > guard.max || signal?.aborted) { guard.on = false; guard.until = 0; throw e; }
        const wait = Math.max(guard.waits[n], e.retryAfterMs || 0);
        guard.on = true; guard.until = Math.max(guard.until, Date.now() + wait);
        bus.emit('wait', { action, wait });
      }
    }
  }

  // 可重試的錯誤自動重試（指數退避，尊重 Retry-After）
  async function withRetry(fn, retries, signal, onRetry) {
    let attempt = 0;
    for (;;) {
      if (signal?.aborted) throw new ApiError('ABORTED');
      try { const value = await fn(attempt); if (signal?.aborted) throw new ApiError('ABORTED'); return value; }
      catch (e) {
        const err = e instanceof ApiError ? e : new ApiError('UNKNOWN', e && e.message);
        if (!err.retryable || attempt >= retries || (signal && signal.aborted)) { err.attempts = attempt + 1; throw err; }
        const wait = err.retryAfterMs || Math.min(8000, 800 * 2 ** attempt) + Math.random() * 300;
        if (onRetry) onRetry({ attempt: attempt + 1, wait, error: err });
        await new Promise((resolve, reject) => {
          let timer;
          const cleanup = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); };
          const abort = () => { cleanup(); reject(new ApiError('ABORTED')); };
          if (signal?.aborted) { abort(); return; }
          signal?.addEventListener('abort', abort, {once:true});
          timer = setTimeout(() => { cleanup(); resolve(); }, wait);
        });
        attempt++;
      }
    }
  }

  // ---------- 拉模型清單 ----------
  async function listModels(opts = {}) {
    const c = conf(null, opts.profileId);
    const t0 = performance.now();
    try {
      checkConf(c);
      if (c.provider === 'vertex') {
        // Vertex 的 OpenAI 相容端點沒有模型清單：換得到權杖就算連上，給建議模型（也可以手動輸入別的）
        await auth(c, opts.signal);
        const models = SM.Vertex.MODELS.slice();
        const ms = Math.round(performance.now() - t0);
        Log.add({ ok: true, action: '連線（Vertex 換權杖）', provider: logProv(c), ms, detail: `專案 ${SM.Vertex.describe(c.key).projectId}，地區 ${SM.Vertex.cleanLoc(c.location)}` });
        return { models, ms };
      }
      const { json } = await request(c.baseUrl + '/models' + (c.kind === 'anthropic' ? '?limit=1000' : ''), { method: 'GET', headers: headers(c) }, c.timeoutSec, opts.signal);
      const arr = Array.isArray(json.data) ? json.data : Array.isArray(json.models) ? json.models : Array.isArray(json) ? json : null;
      if (!arr) throw new ApiError('BAD_RESPONSE', '模型清單裡沒有 data 陣列');
      const models = arr.map(m => (typeof m === 'string' ? m : m.id || m.name || '')).map(s => s.replace(/^models\//, '')).filter(Boolean).sort();
      const ms = Math.round(performance.now() - t0);
      Log.add({ ok: true, action: '連線（拉模型清單）', provider: logProv(c), ms, detail: `${models.length} 個模型` });
      return { models, ms };
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError('UNKNOWN', e.message);
      Log.add({ ok: false, action: '連線（拉模型清單）', provider: logProv(c), code: err.code, status: err.status, ms: Math.round(performance.now() - t0), detail: err.detail });
      throw err;
    }
  }

  // ---------- 送出對話 ----------
  function toAnthropic(messages, model, maxTokens, temperature) {
    const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
    const msgs = [];
    messages.filter(m => m.role !== 'system').forEach(m => {
      const last = msgs[msgs.length - 1];
      if (last && last.role === m.role) last.content += '\n\n' + m.content; else msgs.push({ role: m.role, content: m.content });
    });
    if (!msgs.length || msgs[0].role !== 'user') msgs.unshift({ role: 'user', content: '（開始）' });
    const body = { model, max_tokens: maxTokens, messages: msgs, temperature: Math.min(1, temperature) };
    if (system) body.system = system;
    return body;
  }

  // 寫正文（每種連線都一樣）：照酒館的轉法，開頭的 system 不動，後面的 system 改成 user。
  // 不然 Claude、Gemini 會把思考步驟併到最前面的系統指示，離這回合輸入太遠，常常不照寫。
  function toStory(messages) {
    const lead = messages.findIndex(m => m.role !== 'system'), out = [];
    messages.forEach((m, i) => {
      const role = m.role === 'system' && lead >= 0 && i > lead ? 'user' : m.role, last = out[out.length - 1];
      if (last && last.role === role) last.content += '\n\n' + m.content; else out.push({ role, content: m.content });
    });
    const last = out[out.length - 1];
    if (last?.role === 'user' && /<thinking>/i.test(last.content)) last.content += '\n\n回覆的第一行必須是 <thinking>：把上面每一項的想法用繁體中文實際寫出來，寫完 </thinking> 再寫正文，不要只在內部想。';
    return out;
  }

  // 有些新模型不收 max_tokens 或 temperature；碰到時自動改參數重送一次，並記住這個模型的習慣
  const compat = {};
  function adaptParams(err, model) {
    if (!err || err.code !== 'BAD_REQUEST') return false;
    const low = String(err.detail || '').toLowerCase();
    const c = compat[model] = compat[model] || {};
    if (!c.maxCompletion && low.includes('max_completion_tokens')) { c.maxCompletion = true; return true; }
    if (!c.noTemperature && low.includes('temperature') && /(unsupported|not support|only the default|does not support)/.test(low)) { c.noTemperature = true; return true; }
    // 不認得「思考程度」參數的模型：拿掉重送，之後這個模型就不再帶
    if (!c.noReasoning && low.includes('reasoning')) { c.noReasoning = true; return true; }
    return false;
  }

  // chat(messages, { target:'narrator'|'judge'|'memory'|'phone', model, temperature, maxTokens, signal, onRetry })
  async function chat(messages, opts = {}) {
    const target = ROLE_LABEL[opts.target] ? opts.target : 'narrator';
    const c = conf(target);
    // 主 API（寫正文）：思考型模型（例如 Gemini）一次可能要想 10 分鐘，所以等久一點，而且失敗不自動重試（重試會重燒額度，玩家自己按「再試一次」）
    if (target === 'narrator') c.timeoutSec = Math.max(c.timeoutSec || 60, 900); // 主 API 固定等 15 分鐘
    // 月底批次與記憶可用較長等待，維持玩家設定的輸出上限。
    if(opts.monthly)c.timeoutSec=Math.max(c.timeoutSec||60,240);
    const model = opts.model || c.model;
    const temperature = opts.temperature ?? (target === 'judge' || target === 'memory' ? c.judgeTemperature : c.temperature);
    const maxTokens = c.maxTokens; // 所有角色與子任務共用玩家設定
    if (target === 'narrator') messages = toStory(messages);
    // 服務另外送來的思考：多半是英文摘要，不拿來當「思考過程」，只看 AI 自己寫的 <thinking>。
    // DeepSeek 送的是完整思考、又常不寫標籤，所以沒有 <thinking> 時才拿來用。
    const ownThinking = (text, reasoning) => target !== 'narrator' || (/deepseek/i.test(model || '') && !/<thinking>/i.test(text)) ? reasoning : '';
    const t0 = performance.now();
    const action = opts.action || ROLE_LABEL[target];
    const stream = (typeof opts.onText === 'function'||opts.monthly===true) && c.stream !== false && !(compat[model] || {}).noStream;
    // 填表、記憶、小手機只要短短的結果：請模型把思考降到低（寫正文的主 API 不動）
    const lowThinking = body => { if (target !== 'narrator' && !(compat[model] || {}).noReasoning) body.reasoning_effort = 'low'; };
    const onceStream = async () => {
      let text = '', reasoning = '', finish = null, usage = null, errMsg = null;
      const emit = () => { if (opts.signal?.aborted) return; try { opts.onText?.(text, ownThinking(text, reasoning)); } catch (e) { /* 畫面出錯不影響連線 */ } };
      let body, url;
      if (c.kind === 'anthropic') { url = c.baseUrl + '/messages'; body = { ...toAnthropic(messages, model, maxTokens, temperature), stream: true }; }
      else {
        const cp = compat[model] || {};
        url = c.baseUrl + '/chat/completions'; body = { model, messages, stream: true };
        if (!cp.noTemperature) body.temperature = temperature;
        body[cp.maxCompletion ? 'max_completion_tokens' : 'max_tokens'] = maxTokens;
        lowThinking(body);
      }
      opts.onText?.('');
      if (opts.signal?.aborted) throw new ApiError('ABORTED');
      const r = await requestStream(url, { method: 'POST', headers: headers(c), body: JSON.stringify(body) }, c.timeoutSec, opts.signal, ev => {
        if (c.kind === 'anthropic') {
          if (ev.type === 'content_block_delta' && ev.delta && typeof ev.delta.text === 'string') { text += ev.delta.text; emit(); }
          else if (ev.type === 'content_block_delta' && ev.delta && typeof ev.delta.thinking === 'string') { reasoning += ev.delta.thinking; emit(); }
          else if (ev.type === 'message_delta' && ev.delta) { finish = ev.delta.stop_reason || finish; usage = ev.usage || usage; }
          else if (ev.type === 'error') errMsg = JSON.stringify(ev.error || ev);
        } else {
          if (ev.error) { errMsg = JSON.stringify(ev); return; }
          const ch = Array.isArray(ev.choices) ? ev.choices[0] : null;
          if (ch && ch.delta && typeof ch.delta.content === 'string') { text += ch.delta.content; emit(); }
          // 思考型模型另外送的思考內容（不同服務欄位名不同）
          const think = ch && ch.delta && (ch.delta.reasoning_content ?? ch.delta.reasoning);
          if (typeof think === 'string' && think) { reasoning += think; emit(); }
          if (ch && ch.finish_reason) finish = ch.finish_reason;
          if (ev.usage) usage = ev.usage;
        }
      });
      if (!r.streamed) return parseFull(r.json);
      if (errMsg) { const [code, msg] = classifyHttp(400, errMsg); throw new ApiError(code, msg); }
      if (finish === 'content_filter' || finish === 'refusal') throw new ApiError('CONTENT_FILTER', 'finish_reason: ' + finish);
      if (!text.trim()) throw finish === 'length' || finish === 'max_tokens' ? new ApiError('OUT_OF_TOKENS', `finish_reason: ${finish}；這次的回覆長度上限 ${maxTokens} tokens`) : new ApiError('EMPTY_RESPONSE', `finish_reason: ${finish}`);
      return { text, reasoning, finish, truncated: finish === 'length' || finish === 'max_tokens', usage, streamed: true };
    };
    // 不是串流時的完整回應（也給「伺服器沒照串流回」時用）
    const parseFull = json => {
      if (c.kind === 'anthropic') {
        if (!Array.isArray(json.content)) throw new ApiError('BAD_RESPONSE', '回應裡沒有 content');
        const text = json.content.filter(b => b.type === 'text').map(b => b.text).join('');
        if (json.stop_reason === 'refusal') throw new ApiError('CONTENT_FILTER', 'stop_reason: refusal');
        if (!text.trim()) throw json.stop_reason === 'max_tokens' ? new ApiError('OUT_OF_TOKENS', `stop_reason: max_tokens；這次的回覆長度上限 ${maxTokens} tokens`) : new ApiError('EMPTY_RESPONSE', `stop_reason: ${json.stop_reason}`);
        return { text, reasoning: json.content.filter(b => b.type === 'thinking').map(b => b.thinking || '').join(''), finish: json.stop_reason, truncated: json.stop_reason === 'max_tokens', usage: json.usage || null };
      }
      if (json.error) { const [code, msg] = classifyHttp(400, JSON.stringify(json)); throw new ApiError(code, msg); }
      const ch = Array.isArray(json.choices) ? json.choices[0] : null;
      if (!ch || !ch.message) throw new ApiError('BAD_RESPONSE', '回應裡沒有 choices[0].message');
      const text = typeof ch.message.content === 'string' ? ch.message.content : Array.isArray(ch.message.content) ? ch.message.content.map(p => p.text || '').join('') : '';
      if (ch.finish_reason === 'content_filter') throw new ApiError('CONTENT_FILTER', 'finish_reason: content_filter');
      if (!text.trim()) throw ch.finish_reason === 'length' ? new ApiError('OUT_OF_TOKENS', `finish_reason: length；這次的回覆長度上限 ${maxTokens} tokens`) : new ApiError('EMPTY_RESPONSE', `finish_reason: ${ch.finish_reason}`);
      return { text, reasoning: String(ch.message.reasoning_content ?? ch.message.reasoning ?? ''), finish: ch.finish_reason, truncated: ch.finish_reason === 'length', usage: json.usage || null };
    };
    const once = async () => {
      if (stream) {
        try { return await onceStream(); }
        catch (e) {
          // 服務不接受 stream 參數：記住，改用一般模式
          if (e instanceof ApiError && e.code === 'BAD_REQUEST' && /stream/i.test(e.detail || '')) { (compat[model] = compat[model] || {}).noStream = true; }
          else throw e;
        }
      }
      if (c.kind === 'anthropic') {
        const { json } = await request(c.baseUrl + '/messages', { method: 'POST', headers: headers(c), body: JSON.stringify(toAnthropic(messages, model, maxTokens, temperature)) }, c.timeoutSec, opts.signal);
        if (!Array.isArray(json.content)) throw new ApiError('BAD_RESPONSE', '回應裡沒有 content');
        const text = json.content.filter(b => b.type === 'text').map(b => b.text).join('');
        if (json.stop_reason === 'refusal') throw new ApiError('CONTENT_FILTER', 'stop_reason: refusal');
        if (!text.trim()) throw json.stop_reason === 'max_tokens' ? new ApiError('OUT_OF_TOKENS', `stop_reason: max_tokens；這次的回覆長度上限 ${maxTokens} tokens`) : new ApiError('EMPTY_RESPONSE', `stop_reason: ${json.stop_reason}`);
        return { text, reasoning: json.content.filter(b => b.type === 'thinking').map(b => b.thinking || '').join(''), finish: json.stop_reason, truncated: json.stop_reason === 'max_tokens', usage: json.usage || null };
      }
      const cp = compat[model] || {};
      const body = { model, messages };
      if (!cp.noTemperature) body.temperature = temperature;
      body[cp.maxCompletion ? 'max_completion_tokens' : 'max_tokens'] = maxTokens;
      lowThinking(body);
      const { json } = await request(c.baseUrl + '/chat/completions', { method: 'POST', headers: headers(c), body: JSON.stringify(body) }, c.timeoutSec, opts.signal);
      if (json.error) { const [code, msg] = classifyHttp(400, JSON.stringify(json)); throw new ApiError(code, msg); }
      const ch = Array.isArray(json.choices) ? json.choices[0] : null;
      if (!ch || !ch.message) throw new ApiError('BAD_RESPONSE', '回應裡沒有 choices[0].message');
      const text = typeof ch.message.content === 'string' ? ch.message.content : Array.isArray(ch.message.content) ? ch.message.content.map(p => p.text || '').join('') : '';
      if (ch.finish_reason === 'content_filter') throw new ApiError('CONTENT_FILTER', 'finish_reason: content_filter');
      if (!text.trim()) throw ch.finish_reason === 'length' ? new ApiError('OUT_OF_TOKENS', `finish_reason: length；這次的回覆長度上限 ${maxTokens} tokens`) : new ApiError('EMPTY_RESPONSE', `finish_reason: ${ch.finish_reason}`);
      return { text, reasoning: String(ch.message.reasoning_content ?? ch.message.reasoning ?? ''), finish: ch.finish_reason, truncated: ch.finish_reason === 'length', usage: json.usage || null };
    };
    try {
      checkConf(c, model || '');
      await auth(c, opts.signal);
      const plain = messages;
      const send = () => { const extra = guard.on && SM.Preset?.text429?.(); messages = extra ? plain.map((m, i) => i ? m : { ...m, content: extra + '\n\n' + m.content }) : plain; return withRetry(async () => {
        try { return await once(); }
        catch (e) { if (opts.signal?.aborted) throw new ApiError('ABORTED'); if (adaptParams(e, model)) return await once(); throw e; }
      }, opts.retries ?? (target === 'narrator'||opts.monthly ? 0 : c.retries), opts.signal, opts.onRetry); };
      const raw = await (opts.retries === 0 ? send() : through429(send, action, opts.signal)); // 測試連線不等，馬上報結果
      const result = { ...raw, reasoning: ownThinking(raw.text, raw.reasoning) };
      const ms = Math.round(performance.now() - t0);
      Log.add({ ok: true, action, provider: logProv(c), model, ms, detail: `${result.text.length} 字，結束原因 ${result.finish}${result.truncated ? '（被長度上限截斷）' : ''}${result.streamed ? '，串流' : ''}，${raw.reasoning ? `模型另外送了思考 ${raw.reasoning.length} 字${result.reasoning ? '' : '（不顯示）'}` : '模型沒有另外送思考'}，正文裡${/<(thinking|think)>/i.test(result.text) ? '有' : '沒有'} <thinking>` });
      return { ...result, ms, model };
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError('UNKNOWN', e.message);
      Log.add({ ok: false, action, provider: logProv(c), model, code: err.code, status: err.status, ms: Math.round(performance.now() - t0), detail: `${err.detail}${err.attempts > 1 ? `（共試 ${err.attempts} 次）` : ''}` });
      throw err;
    }
  }

  // 測試連線：送一句很短的話
  async function test(target = 'narrator', opts = {}) {
    const r = await chat([{ role: 'user', content: '請只回覆「OK」兩個字母。' }], { target, maxTokens: 200, temperature: 0, retries: 0, action: `測試連線（${ROLE_LABEL[target] || target}）`, ...opts });
    return { ok: true, ms: r.ms, model: r.model, reply: r.text.trim().slice(0, 40) };
  }

  // 網頁本身的程式錯誤也記下來，方便之後改進
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('error', e => { try { Log.add({ ok: false, action: '網頁程式錯誤', code: 'APP', detail: `${e.message} @ ${String(e.filename || '').split('/').pop()}:${e.lineno}` }); } catch (x) { /* 忽略 */ } });
    window.addEventListener('unhandledrejection', e => { try { const r = e.reason; if (r && r.name === 'ApiError') return; Log.add({ ok: false, action: '網頁程式錯誤', code: 'APP', detail: String((r && r.message) || r) }); } catch (x) { /* 忽略 */ } });
  }

  const bus = U.emitter();
  SM.API = { PROVIDERS, ROLE_LABEL, ERR, ApiError, classifyHttp, normalizeUrl, conf, listModels, chat, test, Log, redact, guard, onLog: fn => bus.on('log', fn), onWait: fn => bus.on('wait', fn) };
})();
