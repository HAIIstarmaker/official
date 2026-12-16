/* STAR MAKER 共用小工具。所有模組都掛在 window.SM 底下（一般 .js，雙擊就能開，不需要安裝）。 */
(function () {
  'use strict';
  const SM = (window.SM = window.SM || {});

  const U = {};
  U.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  U.uid = (p = 'id') => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  U.clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  U.pick = arr => arr[Math.floor(Math.random() * arr.length)];
  U.pickSome = (arr, min, max) => {
    const n = min + Math.floor(Math.random() * (max - min + 1));
    return [...arr].sort(() => Math.random() - 0.5).slice(0, n);
  };
  U.rand = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
  U.isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

  // 深層合併：預設值 + 使用者存過的值（使用者的值優先；預設值有、存檔沒有的欄位會補上）
  U.merge = (base, over) => {
    if (!U.isObj(base) || !U.isObj(over)) return over === undefined ? U.clone(base) : U.clone(over);
    const out = U.clone(base);
    for (const k of Object.keys(over)) out[k] = k in base ? U.merge(base[k], over[k]) : U.clone(over[k]);
    return out;
  };

  // 路徑工具：'成員.季白.壓力' 這種寫法
  U.getPath = (obj, path) => String(path).split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
  U.setPath = (obj, path, value) => {
    const ks = String(path).split('.');
    if (ks.some(k => k === '__proto__' || k === 'constructor' || k === 'prototype')) return; // 防止改到物件原型
    const last = ks.pop();
    let o = obj;
    for (const k of ks) { if (o[k] === null || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }
    o[last] = value;
  };

  // localStorage 包一層：瀏覽器關掉儲存（無痕、容量滿）時不會讓整個網頁壞掉
  U.store = {
    get(key, fallback = null) {
      try { const raw = localStorage.getItem(key); return raw == null ? fallback : JSON.parse(raw); }
      catch (e) { console.warn('[STAR MAKER] 讀取儲存失敗', key, e); return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); return true; }
      catch (e) { console.warn('[STAR MAKER] 寫入儲存失敗', key, e); return false; }
    },
    remove(key) { try { localStorage.removeItem(key); } catch (e) { /* 忽略 */ } }
  };

  // 簡單的事件
  U.emitter = () => {
    const map = {};
    return {
      on(evt, fn) { (map[evt] = map[evt] || []).push(fn); return () => { map[evt] = map[evt].filter(f => f !== fn); }; },
      emit(evt, data) { (map[evt] || []).forEach(fn => { try { fn(data); } catch (e) { console.error(e); } }); }
    };
  };

  // 下載文字檔（存檔用）
  U.download = (filename, text, mime = 'application/json') => {
    const blob = new Blob([text], { type: mime + ';charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  U.readFile = file => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error || new Error('讀檔失敗'));
    r.readAsText(file, 'utf-8');
  });

  // 固定規格共用；不快取玩家上傳的檔案或遊戲狀態。
  const photoLimits = {
    member: [10, 512, 300], avatar: [10, 320, 150], wallpaper: [15, 1100, 1024]
  };
  function checkPixels(w, h) {
    if (!w || !h) throw Error('無法辨識圖片尺寸。');
    if (w * h > 25000000) throw Error('圖片超過 2500 萬像素，請先縮小。');
  }
  // 常用格式先從檔頭讀取尺寸，避免解碼超大點陣圖。解碼後仍再次驗證。
  async function checkPhotoHeader(file) {
    const v = new DataView(await file.slice(0, 262144).arrayBuffer());
    if (v.byteLength < 12) throw Error('圖片不完整。');
    const signature = v.getUint32(0);
    if (signature === 0x89504e47 && v.byteLength >= 24) return checkPixels(v.getUint32(16), v.getUint32(20));
    if (signature >>> 8 === 0x474946) return checkPixels(v.getUint16(6,true), v.getUint16(8,true));
    if (v.getUint32(8) === 0x57454250 && v.byteLength >= 30) {
      const kind = v.getUint32(12);
      if (kind === 0x56503858) return checkPixels(1+(v.getUint32(23,true) >>> 8), 1+(v.getUint32(26,true) >>> 8));
      if (kind === 0x56503820) return checkPixels(v.getUint16(26,true)&16383, v.getUint16(28,true)&16383);
      if (kind === 0x5650384c) {
        const dims = v.getUint32(21,true);
        return checkPixels(1+(dims&16383), 1+((dims>>>14)&16383));
      }
    }
    if (v.getUint16(0) === 0xffd8) {
      for (let i=2; i+9<=v.byteLength && v.getUint8(i)===255;) {
        const tag = v.getUint8(i+1);
        if (tag === 255) { i++; continue; }
        if (tag >= 0xc0 && tag <= 0xcf && ![0xc4,0xc8,0xcc].includes(tag))
          return checkPixels(v.getUint16(i+7), v.getUint16(i+5));
        if (tag === 0xda || tag === 0xd9) break;
        i += 2 + v.getUint16(i+2);
      }
    }
  }
  U.compressPhoto = async (file, kind) => {
    const [mb, longest, kb] = photoLimits[kind];
    if (file.size > mb * 1024 * 1024) throw Error('原圖不可超過 ' + mb + ' MB。');
    if (kind === 'member' ? !/^image\/(jpeg|png|webp)$/i.test(file.type) : file.type && !file.type.startsWith('image/'))
      throw Error('圖片格式不支援，請選擇 JPG、PNG 或 WebP。');
    await checkPhotoHeader(file);
    const img = new Image(), canvas = document.createElement('canvas');
    const url = URL.createObjectURL(file);
    let timer;
    try {
      img.src = url;
      await Promise.race([img.decode().catch(() => { throw Error('圖片無法解碼，請換一張圖片。'); }),
        new Promise((_, reject) => { timer = setTimeout(() => reject(Error('圖片載入逾時。')), 15000); })]);
      const w = img.naturalWidth, h = img.naturalHeight;
      checkPixels(w,h);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw Error('無法處理圖片，請稍後再試。');
      // 沿用原本的尺寸與 JPEG 品質，只編碼一次。超限時保留原有圖片。
      const scale = Math.min(1, longest / Math.max(w, h));
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82));
      if (!blob?.size || blob.type !== 'image/jpeg') throw Error('圖片轉換失敗。');
      if (blob.size > kb * 1024) {
        const limit = kb === 1024 ? '1 MB' : kb + ' KB';
        throw Error('圖片轉換後超過 ' + limit + '，請換一張圖片。已保留原有圖片。');
      }
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reader.onabort = () => reject(Error('圖片讀取失敗。'));
        reader.readAsDataURL(blob);
      });
    } finally {
      clearTimeout(timer);
      img.removeAttribute('src');
      canvas.width = canvas.height = 0;
      URL.revokeObjectURL(url);
    }
  };

  SM.util = U;
})();
