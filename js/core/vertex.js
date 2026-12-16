/* Google Vertex AI（服務帳戶 JSON）
   你在瀏覽器裡載入服務帳戶 JSON，程式在你自己的瀏覽器用 WebCrypto 簽一張 JWT，
   去 Google 換一小時有效的存取權杖（access token），快過期時自動再換。
   JSON 跟其他金鑰存在同一個地方（只在你的瀏覽器）；換到的權杖只放在記憶體，關掉分頁就沒了。
   呼叫的是 Vertex 的 OpenAI 相容端點：…/v1/projects/{專案}/locations/{地區}/endpoints/openapi/chat/completions */
(function () {
  'use strict';
  const SM = window.SM = window.SM || {};

  const SCOPE = 'https://www.googleapis.com/auth/cloud-platform';
  const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';
  // 建議的模型（Vertex 的 OpenAI 相容端點不提供模型清單；要用別的直接手動輸入）
  const MODELS = ['google/gemini-3.5-flash', 'google/gemini-2.5-pro', 'google/gemini-2.5-flash'];

  // 解析服務帳戶 JSON；格式不對回傳 null
  function parse(text) {
    if (!text) return null;
    let j = text;
    if (typeof text === 'string') { try { j = JSON.parse(text); } catch (e) { return null; } }
    if (!j || typeof j !== 'object') return null;
    if (j.type && j.type !== 'service_account') return null;
    if (typeof j.private_key !== 'string' || !j.private_key.includes('PRIVATE KEY')) return null;
    if (typeof j.client_email !== 'string' || typeof j.project_id !== 'string' || !/^[a-z][a-z0-9-]{3,}$/.test(j.project_id)) return null;
    const tokenUri = typeof j.token_uri === 'string' && /^https:\/\/[a-z0-9.-]+\.googleapis\.com\//.test(j.token_uri) ? j.token_uri : DEFAULT_TOKEN_URI;
    return { projectId: j.project_id, email: j.client_email, privateKey: j.private_key, tokenUri };
  }
  // 給畫面看的摘要：不含私鑰
  function describe(text) { const k = parse(text); return k ? { projectId: k.projectId, email: k.email } : null; }

  const cleanLoc = loc => (/^[a-z0-9-]{2,40}$/.test(String(loc || '').trim()) ? String(loc).trim() : 'global');
  function baseUrl(text, location) {
    const k = parse(text); if (!k) return '';
    const loc = cleanLoc(location);
    const host = loc === 'global' ? 'aiplatform.googleapis.com' : `${loc}-aiplatform.googleapis.com`;
    return `https://${host}/v1/projects/${encodeURIComponent(k.projectId)}/locations/${loc}/endpoints/openapi`;
  }

  // ---------- JWT ----------
  const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64urlText = s => b64url(new TextEncoder().encode(s));
  function pemToDer(pem) {
    const body = pem.replace(/-----BEGIN [^-]+-----/, '').replace(/-----END [^-]+-----/, '').replace(/\\n/g, '').replace(/\s+/g, '');
    const bin = atob(body); const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }
  async function signJwt(k, now = Math.floor(Date.now() / 1000)) {
    const head = b64urlText(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claim = b64urlText(JSON.stringify({ iss: k.email, scope: SCOPE, aud: k.tokenUri, iat: now, exp: now + 3600 }));
    const key = await crypto.subtle.importKey('pkcs8', pemToDer(k.privateKey), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${head}.${claim}`));
    return `${head}.${claim}.${b64url(sig)}`;
  }

  // ---------- 換權杖（快取到快過期前 5 分鐘） ----------
  const cache = new Map(); // email → { token, exp, pending }
  function fail(code, detail) { const E = SM.API && SM.API.ApiError; return E ? new E(code, detail) : Object.assign(new Error(detail), { code }); }
  async function token(text, opts = {}) {
    const k = parse(text);
    if (!k) throw fail('AUTH', '金鑰不是有效的 Google 服務帳戶 JSON（要有 type、project_id、client_email、private_key）');
    const now = Date.now();
    const hit = cache.get(k.email);
    if (hit && hit.token && hit.exp - now > 5 * 60 * 1000) return hit.token;
    if (hit && hit.pending) return hit.pending;
    const pending = (async () => {
      let jwt;
      try { jwt = await signJwt(k); }
      catch (e) { throw fail('AUTH', '私鑰讀不出來，JSON 可能被改壞了（' + e.message + '）'); }
      let res;
      try {
        res = await fetch(k.tokenUri, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${jwt}`, signal: opts.signal });
      } catch (e) { throw fail('NETWORK', '連不到 Google 換權杖的網址：' + e.message); }
      let json = null; try { json = await res.json(); } catch (e) { /* 不是 JSON */ }
      if (!res.ok || !json || !json.access_token) {
        const why = json && (json.error_description || json.error) || `HTTP ${res.status}`;
        throw fail('AUTH', `Google 不接受這個服務帳戶：${why}`);
      }
      const t = { token: json.access_token, exp: Date.now() + (Number(json.expires_in) || 3600) * 1000 };
      cache.set(k.email, t);
      return t.token;
    })();
    cache.set(k.email, { ...(hit || {}), pending });
    try { return await pending; }
    finally { const c = cache.get(k.email); if (c && c.pending === pending) delete c.pending; if (c && !c.token) cache.delete(k.email); }
  }
  function forget(text) { const k = parse(text); if (k) cache.delete(k.email); else cache.clear(); }

  SM.Vertex = { MODELS, SCOPE, parse, describe, baseUrl, cleanLoc, signJwt, token, forget, _cache: cache };
})();
