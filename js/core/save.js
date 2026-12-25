/* 存檔：下載成檔案、從檔案讀回、瀏覽器自動存檔、3 個存檔欄位。
   存檔裡不會有 API 金鑰。 */
(function () {
  'use strict';
  const SM = window.SM;
  const U = SM.util;
  const PREFIX = 'starmaker.save.';
  const SLOTS = ['auto', '1', '2', '3'];
  const SLOT_NAMES = { auto: '自動存檔', 1: '存檔 1', 2: '存檔 2', 3: '存檔 3' };

  const SETTING_KEYS = ['story', 'memory', 'worldbook', 'preset'];
  const saveSettings = source => Object.fromEntries(SETTING_KEYS.filter(key => U.isObj(source[key])).map(key => [key, source[key]]));

  function build({ quick = false } = {}) {
    if (!SM.Game.has()) throw new Error('還沒有開始遊戲，沒有東西可以存');
    const game = SM.Game.get();
    const settings = SM.Settings.get();
    if (!quick) SM.World.migrate(game); // 遊戲讀進來時已經整理過；存欄位時不必每次重跑
    return {
      format: 'starmaker-save', version: 1, savedAt: new Date().toISOString(),
      title: `${(game.state.團體 || {}).團名 || 'STAR MAKER'}・${SM.World.timeText(game.state)}`,
      game,
      settings: saveSettings(settings)
    };
  }

  // 檢查存檔內容，回傳錯誤清單（空的代表沒問題）
  function validate(obj) {
    const errs = [];
    if (!U.isObj(obj)) return ['檔案內容不是 JSON 物件'];
    if (obj.format !== 'starmaker-save') errs.push('這不是 STAR MAKER 的存檔（format 不對）');
    if (!Number.isInteger(obj.version) || obj.version < 1) errs.push('缺少版本號');
    else if (obj.version > 1) errs.push(`存檔版本 ${obj.version} 比這個網頁新，請更新網頁`);
    const g = obj.game;
    if (!U.isObj(g) || g.format !== 'starmaker-game') errs.push('缺少遊戲資料');
    else {
      if (!U.isObj(g.state) || !U.isObj(g.state.世界) || !U.isObj(g.state.成員)) errs.push('遊戲狀態不完整');
      if (!Array.isArray(g.turns) || g.turns.some(turn => !U.isObj(turn?.snapshot) || !U.isObj(turn.snapshot.世界) || !U.isObj(turn.snapshot.成員) || Object.values(turn.snapshot.成員).some(member => !U.isObj(member)))) errs.push('回合紀錄不完整');
      if (U.isObj(g.state?.成員) && Object.values(g.state.成員).some(member => !U.isObj(member))) errs.push('成員資料不完整');
      const worldData = [g.world, ...(Array.isArray(g.turns) ? g.turns.map(turn => turn?.worldSnapshot) : [])];
      for (const world of worldData) {
        if (world == null) continue;
        if (!U.isObj(world) || ['通告', '月報', '年報', '對手', '本月事件'].some(key => world[key] != null && !Array.isArray(world[key])) ||
            ['通告', '月報', '年報'].some(key => Array.isArray(world[key]) && world[key].some(item => !U.isObj(item))) ||
            ['活動紀錄', '事件紀錄', '通告紀錄'].some(key => world[key] != null && (!U.isObj(world[key]) ||
              Object.values(world[key]).some(entry => !U.isObj(entry))))) errs.push('世界紀錄格式不完整');
        else if (SM.Bank && !SM.Bank.valid(world.銀行)) errs.push('銀行紀錄格式不完整');
      }
    }
    return errs;
  }

  function apply(obj) {
    const errs = validate(obj);
    if (errs.length) { const e = new Error(errs.join('；')); e.list = errs; throw e; }
    SM.Game.load(obj.game);
    if (U.isObj(obj.settings)) {
      const cur = SM.Settings.get();
      SM.Settings.replaceAll({ ...cur, ...saveSettings(obj.settings) });
    }
    return obj;
  }

  // ---------- 瀏覽器資料庫（IndexedDB） ----------
  // localStorage 只有大約 5MB，玩滿一年會塞爆，所以存檔放進 IndexedDB：
  //   slots 表：每個欄位一筆，放遊戲（不含回合）、設定、回合清單；很小，每次存檔都重寫
  //   turns 表：每一層樓一筆（欄位:回合id），寫好就不再動；每次存檔只寫最後幾層和還沒寫過的
  // 存檔摘要（時間、標題、回合數）另外放 localStorage，列清單時不用打開整份存檔。
  // 沒有 IndexedDB（例如測試環境）時照舊整份存在 localStorage。
  const DB_NAME = 'starmaker.save', INFO = 'starmaker.saveinfo.';
  const hasIDB = () => { try { return typeof indexedDB !== 'undefined' && !!indexedDB; } catch (e) { return false; } };
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => { const d = req.result; d.createObjectStore('slots'); d.createObjectStore('turns'); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { dbp = null; reject(req.error || new Error('瀏覽器資料庫打不開')); };
    });
    return dbp;
  }
  const done = tx => new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error || new Error('瀏覽器儲存空間已滿或被停用')); });
  const ask = req => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
  const pending = new Set(); // 還沒寫完的存檔（換頁前可以等它們）
  const written = {}; // 這次開網頁以來，每個欄位已經寫進資料庫的回合 { slot: { gameId, ids:Set } }
  SM.Game.onChange(({ type } = {}) => { if (type === 'load' || type === 'new') Object.keys(written).forEach(k => delete written[k]); });
  const infoOf = data => ({ savedAt: data.savedAt, title: data.title, turns: data.game?.turns?.length || 0 });

  async function idbSave(slot, data) {
    const d = await db();
    const turns = data.game.turns || [], ids = turns.map(t => t.id);
    const mark = written[slot]?.gameId === data.game.id ? written[slot] : (written[slot] = { gameId: data.game.id, ids: new Set() });
    const fresh = turns.filter((t, i) => i >= turns.length - 5 || !mark.ids.has(t.id)); // 最後幾層可能還在變（結算、退回），每次都重寫
    const tx = d.transaction(['slots', 'turns'], 'readwrite');
    const head = { ...data, game: { ...data.game, turns: undefined }, turnIds: ids };
    delete head.game.turns;
    tx.objectStore('slots').put(head, slot);
    for (const t of fresh) tx.objectStore('turns').put(t, slot + ':' + t.id);
    // 這個欄位不再用到的回合（退回、換了一局）刪掉
    const keep = new Set(ids.map(id => slot + ':' + id));
    const cur = tx.objectStore('turns').openKeyCursor(IDBKeyRange.bound(slot + ':', slot + ':\uffff'));
    cur.onsuccess = () => { const c = cur.result; if (!c) return; if (!keep.has(c.key)) tx.objectStore('turns').delete(c.key); c.continue(); };
    await done(tx);
    fresh.forEach(t => mark.ids.add(t.id));
    const liveIds=new Set(ids);
    [...mark.ids].forEach(id => { if (!liveIds.has(id)) mark.ids.delete(id); });
  }
  async function idbLoad(slot) {
    const d = await db();
    const head = await ask(d.transaction('slots').objectStore('slots').get(slot));
    if (!head) return null;
    const store = d.transaction('turns').objectStore('turns');
    const turns = await Promise.all((head.turnIds || []).map(id => ask(store.get(slot + ':' + id))));
    if (turns.some(t => !t)) throw new Error('存檔的回合紀錄不完整');
    const data = { ...head, game: { ...head.game, turns } };
    delete data.turnIds;
    return data;
  }
  async function idbDelete(slot) {
    const d = await db(), tx = d.transaction(['slots', 'turns'], 'readwrite');
    tx.objectStore('slots').delete(slot);
    tx.objectStore('turns').delete(IDBKeyRange.bound(slot + ':', slot + ':\uffff'));
    await done(tx);
    delete written[slot];
  }

  function stamp() {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
  }

  const Save = {
    SLOTS, SLOT_NAMES, build, validate,
    exportFile() {
      const data = build();
      const name = `STARMAKER_${(data.game.state.團體.團名 || '存檔').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 30)}_${stamp()}.json`;
      U.download(name, JSON.stringify(data, null, 2));
      return name;
    },
    importText(text) {
      let obj;
      try { obj = JSON.parse(String(text).replace(/^﻿/, '')); } catch (e) { throw new Error('檔案不是有效的 JSON：' + e.message); }
      return apply(obj);
    },
    async importFile(file) { return Save.importText(await U.readFile(file)); },
    // 等目前還在寫的存檔寫完（自動存檔的延遲也一起提前做掉）
    flush() {
      if (timer) { clearTimeout(timer); timer = null; Save.saveSlot('auto').catch(e => console.warn('[STAR MAKER] 自動存檔失敗', e)); }
      return Promise.allSettled([...pending]).then(() => true);
    },
    // 存檔、讀檔都回傳 Promise：要換頁前先 await，確定寫完再走
    saveSlot(slot) {
      try {
        slot = String(slot);
        if (!SLOTS.includes(slot)) throw new Error('沒有這個存檔欄位');
        const data = build({ quick: true });
        if (!hasIDB()) {
          if (!U.store.set(PREFIX + slot, data)) throw new Error('瀏覽器儲存空間已滿或被停用');
          U.store.set(INFO + slot, infoOf(data));
          return Promise.resolve(data);
        }
        const job = idbSave(slot, data).then(() => {
          U.store.set(INFO + slot, infoOf(data));
          U.store.remove(PREFIX + slot); // 舊版整份放在 localStorage 的存檔，搬過來之後清掉
          return data;
        });
        pending.add(job); job.finally(() => pending.delete(job)).catch(() => {});
        return job;
      } catch (e) { return Promise.reject(e); }
    },
    loadSlot(slot) {
      try {
        slot = String(slot);
        const old = () => { const data = U.store.get(PREFIX + slot, null); if (!data) throw new Error('這個欄位是空的'); return apply(data); };
        if (!hasIDB()) return Promise.resolve(old());
        return idbLoad(slot).then(data => (data ? apply(data) : old()));
      } catch (e) { return Promise.reject(e); }
    },
    deleteSlot(slot) {
      slot = String(slot);
      U.store.remove(PREFIX + slot); U.store.remove(INFO + slot);
      return hasIDB() ? idbDelete(slot).catch(e => console.warn('[STAR MAKER] 刪除存檔失敗', e)) : Promise.resolve();
    },
    // 列清單只讀摘要；舊版存檔還沒有摘要時，才去讀那份舊存檔
    listSlots() {
      return SLOTS.map(slot => {
        let d = U.store.get(INFO + slot, null);
        if (!d) { const old = U.store.get(PREFIX + slot, null); d = old && infoOf(old); }
        return { slot, name: SLOT_NAMES[slot], empty: !d, savedAt: d && d.savedAt, title: d && d.title, turns: d ? d.turns : 0 };
      });
    },
    // 清除這個網頁在瀏覽器裡的所有資料（設定、金鑰、存檔、錯誤紀錄）
    clearAll() {
      try {
        Object.keys(localStorage).filter(k => k.startsWith('starmaker.')).forEach(k => localStorage.removeItem(k));
        Object.keys(sessionStorage).filter(k => k.startsWith('starmaker.')).forEach(k => sessionStorage.removeItem(k));
        if (hasIDB()) indexedDB.deleteDatabase(DB_NAME); // 存檔
        indexedDB.deleteDatabase('starmaker.music'); // 玩家自己加的歌
      } catch (e) { /* 忽略 */ }
    }
  };

  // 自動存檔：遊戲有變化時存到 auto 欄位（稍微延遲，避免連續寫入）
  let timer = null;
  SM.Game.onChange(() => {
    if (!SM.Settings.get('save.autosave')) return;
    clearTimeout(timer);
    timer = setTimeout(() => { Save.saveSlot('auto').catch(e => console.warn('[STAR MAKER] 自動存檔失敗', e)); }, 400);
  });

  // 關掉或離開頁面時，還在等延遲的自動存檔馬上存（盡量，瀏覽器不保證寫得完）
  try { window.addEventListener('pagehide', () => { Save.flush(); }); } catch (e) { /* 測試環境沒有 window 事件 */ }
  SM.Save = Save;
})();