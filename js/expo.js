/* 展覽連線：玩家沒填金鑰時，自動走中間站（部署/worker.js）。
   這個檔案是公開的，只能放中間站網址，不能放金鑰。url 留空或過了 until 就關閉。 */
(function () {
  'use strict';
  const EXPO = { url: 'https://haiistarmakerspeacial.haiistarmakerexpo.workers.dev', model: 'gemini-4-hydrogen', until: '2026-12-26T23:59:00+08:00' };
  const S = window.SM.Settings, NAME = '展覽連線';
  let mine = S.profiles().find(p => p.name === NAME);
  if (!EXPO.url || Date.now() > Date.parse(EXPO.until)) {
    if (mine) { if (S.profiles().length === 1) S.addProfile(); S.removeProfile(mine.id); }
    return;
  }
  // 玩家填過自己的金鑰就照玩家的
  if (S.profiles().some(p => p.name !== NAME && S.getApiKey(p.id))) return;
  const id = mine ? mine.id : S.addProfile({ name: NAME });
  S.updateProfile(id, { provider: 'custom' });
  S.updateProfile(id, { baseUrl: EXPO.url.replace(/\/+$/, '') + '/v1', models: [EXPO.model], defaultModel: EXPO.model, connectedAt: mine?.connectedAt || new Date().toISOString() });
  if (!S.getApiKey(id)) S.setApiKey('guest', id); // 不是金鑰，只是讓遊戲知道可以連線
  window.SM.Expo = { on: true }; // 首頁用來顯示展覽公告
  if (S.get('api.main') !== id) S.set('api.main', id);
  if (S.get('api.narratorModel') !== EXPO.model) S.set('api.narratorModel', EXPO.model);
})();
