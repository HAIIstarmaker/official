/* 圖片清單：照 Cicily 在「圖片/圖片」裡分好的資料夾。
   要加圖：把圖放進對應的資料夾，再更新下方的編號與副檔名。
   直接點兩下開網頁時，瀏覽器不能自己讀資料夾，所以要寫在這裡。 */
const numberedPortraits = (folder, name, lastJpeg, total = lastJpeg) =>
  Array.from({ length: total }, (_, i) => `${folder}/${name}-${i + 1}.${i < lastJpeg ? 'jpeg' : 'png'}`);
const managerPortraits = numberedPortraits('user圖', '經紀人', 14, 17);

window.SM_IMAGES = {
  base: '圖片/圖片/',
  supervisor: 'NPC/老闆.jpeg',
  // user圖：經紀人（玩家）頭像，開場「你是誰」的頭像輪播
  // 7、11～14 是前五張的重複版本。預設照片排第一，左側接輪播末端的自訂卡。
  // 19～25 是 12/14 整理進來的新圖（原本是 0_0 (15) 這類原始檔名）
  user: [...[2, 16, 6, 3, 9, 17, 5, 15, 10, 4, 1, 8].map(number => managerPortraits[number - 1]), 'user圖/經紀人-18.jpeg',
    ...[19, 20, 21, 22, 23, 24].map(number => `user圖/經紀人-${number}.jpeg`), 'user圖/經紀人-25.png'],
  // 女偶像／男偶像：團員可以選的頭像
  female: [...numberedPortraits('女偶像', '女偶像', 27, 28), '女偶像/女偶像-29.jpeg'],
  male: [...numberedPortraits('男偶像', '男偶像', 10), '男偶像/男偶像-11.jpeg', '男偶像/男偶像-12.jpeg'].filter(path => path !== '男偶像/男偶像-6.jpeg'),
  map: { 上午: '地圖/上午.jpeg', 下午: '地圖/下午.jpeg', 傍晚: '地圖/傍晚.jpeg', 深夜: '地圖/深夜.jpeg' },
  presetMale: ['預設團/季白.png', '預設團/言澈.png', '預設團/向陽.png', '預設團/程燁.png'],
  // 預設團：隊長林敘的角色圖＋林敘的兩張 CG（結局畫面還沒做，先記在這裡）
  captain: '預設團/林敘-頭像.jpg',
  lumiere: {
    夏梨: '預設團/夏梨.png',
    以岑: '預設團/以岑.png',
    安若: '預設團/安若.png',
    予晴: '預設團/予晴.png'
  },
  endings: [
    { who: '林敘', name: '戀人未滿線CG', file: '預設團/林敘-戀人未滿線CG.jpeg' },
    { who: '林敘', name: '聖誕CG', file: '預設團/林敘-聖誕CG.png' }
  ]
};
// 網頁顯示用「小圖」：圖片/小圖/ 裡同樣的資料夾和檔名，後面多加 .webp（例如 夏梨.png.webp；尺寸不變，檔案小很多）。
// 地圖和 CG 是整個畫面的大圖，直接用原圖保留畫質。原圖都還在 圖片/圖片/。
// 加新圖：原圖放進 圖片/圖片/ 的資料夾、更新上面的清單，再跑一次轉小圖（README 有寫）。
window.SM_IMAGES.smallBase = '圖片/小圖/';
// 林敘新版頭像原圖只有約 69 KB，直接使用原檔。
window.SM_IMAGES.keepFull = p => p === window.SM_IMAGES.captain || p.startsWith('地圖/') || /CG/.test(p);
// 把清單裡的路徑轉成網頁能用的網址（檔名有空白、括號也沒關係）
window.SM_IMAGES.url = p => {
  if (!p) return '';
  const I = window.SM_IMAGES, full = I.keepFull(p);
  const path = full ? I.base + p : I.smallBase + p + '.webp';
  return path.split('/').filter(Boolean).map(encodeURIComponent).join('/');
};
// 舊存檔記的是原圖網址：換成小圖網址（地圖、CG 照舊用原圖）
window.SM_IMAGES.toSmall = value => {
  let raw = String(value || ''); try { raw = decodeURIComponent(raw); } catch (e) { return value; }
  const I = window.SM_IMAGES;
  if (/^圖片\/(?:圖片\/預設團\/林敘-頭像\.(?:png|jpeg)|小圖\/預設團\/林敘-頭像\.(?:png|jpeg)\.webp)$/.test(raw)) return I.url(I.captain);
  return raw.startsWith(I.base) && !I.keepFull(raw.slice(I.base.length)) ? I.url(raw.slice(I.base.length)) : value;
};
window.SM_IMAGES.restorePortrait = value => value === window.SM_IMAGES.url('男偶像/男偶像-6.jpeg') ||
  value === window.SM_IMAGES.base + '男偶像/男偶像-6.jpeg' || String(value || '').endsWith(encodeURIComponent('男偶像-6.jpeg')) ? window.SM_IMAGES.url('user圖/經紀人-18.jpeg') : window.SM_IMAGES.toSmall(value);
