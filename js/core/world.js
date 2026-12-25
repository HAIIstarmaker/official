/* 主畫面的「世界」：時間、地點、行程、通告、排行、月報。
   全部照 star-maker-demo.html 的做法搬過來；這些由程式管，AI 不能直接改。
   標「暫定」的數字都是 demo 裡的示範值，等你定案再改。 */
(function () {
  'use strict';
  const SM = window.SM;
  const U = SM.util;

  // ---------- 地點：地圖第一層放大區（機場單獨一個），點進去才有地點；經紀公司再往下有 3 個空間 ----------
  const OFFICE = '經紀公司・辦公區', DORM = '團體宿舍', HOME = '你的家', LUXURY = '高級住宅區';
  const ZONES = [
    { name: '演藝區', x: 27, y: 27, places: [
      { name: '經紀公司', rooms: [
        { name: OFFICE, actions: ['處理公事', '找主管'] },
        { name: '經紀公司・練習室', actions: ['盯練習', '陪練'] },
        { name: '經紀公司・錄音室', actions: ['跟錄音', '聽 demo'] }] },
      { name: '電視台', actions: ['跑通告', '拜訪節目組'] },
      { name: '攝影棚／影視片場', actions: ['探班拍攝', '參與試鏡'] },
      { name: '演出場館', actions: ['舞台演出', '粉絲活動'] }] },
    { name: '商業區', x: 62, y: 38, places: [
      { name: '商場／商業街', shop: true, actions: ['逛街散心'] },
      { name: '餐廳／私人會所', actions: ['商務飯局', '包廂聚餐'] },
      { name: '酒吧', actions: ['小酌放鬆', '打聽消息'] },
      { name: '學校', actions: ['處理請假與學業', '校園活動'] },
      { name: '河濱／公園', actions: ['散步降壓', '深夜透氣'] },
      { name: '飯店', actions: ['外勤入住', '出席晚宴'] }] },
    { name: '住宅區', x: 25, y: 74, places: [
      { name: HOME, actions: ['休息回精力', '私下會面'] },
      { name: DORM, actions: ['探視成員', '看管直播'] },
      { name: LUXURY, actions: ['拜訪業內人士', '私下會面'] }] },
    { name: '生活區', x: 73, y: 75, places: [
      { name: '醫院', actions: ['看診急診', '探病'] },
      { name: '美容中心', actions: ['皮膚管理', '上鏡急救', '醫美微調與整容'] },
      { name: '銀行', bank: true, actions: ['找行員諮詢'] }] },
    // 機場不屬於任何區，單獨放在地圖最外圍（市郊）
    { name: '機場', x: 89, y: 12, places: [{ name: '機場', actions: ['接送機', '外勤出發'] }] }
  ];
  // 玩家真的能待的地點（經紀公司拆成 3 個空間）→ 所在大區
  const LOC = Object.fromEntries(ZONES.flatMap(zone => zone.places.flatMap(place => place.rooms || [place]).map(place => [place.name, { zone: zone.name }])));
  // 舊存檔的地名
  const OLD_LOC = { 經紀公司: OFFICE, 練習室: '經紀公司・練習室', 錄音室: '經紀公司・錄音室', 攝影棚: '攝影棚／影視片場', 宿舍: DORM };
  // AI 常寫簡稱（餐廳、公園、電視臺）：對得到唯一一個地點就用正式名稱，對不到就原樣退回
  const plainPlace = t => t.replace(/[\s/／・·]/g, '').replace(/臺/g, '台');
  const SHORT_LOC = { ...OLD_LOC, 公司: OFFICE };
  function placeOf(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    const text = value.trim(), key = plainPlace(text);
    if (has(LOC, text)) return text;
    if (has(SHORT_LOC, text)) return SHORT_LOC[text];
    const same = Object.keys(LOC).filter(name => plainPlace(name) === key || name.split(/[／・]/).some(part => plainPlace(part) === key));
    return same.length === 1 ? same[0] : null;
  }
  // 這一局的地圖：接手倒閉公司線沒有主管；住在高級住宅區時，「你的家」併進去
  function mapFor(setup) {
    const zones = U.clone(ZONES), bankrupt = SM.State.routeOf(setup) === 'bankrupt';
    const livesInLuxury = /高級住宅/.test(setup?.manager?.home || '');
    for (const zone of zones) {
      for (const place of zone.places.flatMap(item => item.rooms || [item])) {
        place.label = place.name;
        if (bankrupt) place.actions = place.actions.filter(action => action !== '找主管');
      }
      if (!livesInLuxury) continue;
      const home = zone.places.find(place => place.name === HOME), luxury = zone.places.find(place => place.name === LUXURY);
      if (!home || !luxury) continue;
      luxury.label = `${LUXURY}（${HOME}）`;
      luxury.actions = [...new Set([...home.actions, ...luxury.actions])];
      zone.places = zone.places.filter(place => place !== home);
    }
    return zones;
  }
  const placeLabel = (setup, name) => mapFor(setup).flatMap(zone => zone.places).flatMap(place => place.rooms || [place]).find(place => place.name === name)?.label || name;
  // 行程 → 會出現在哪裡（demo 的對照表）
  const ACT = { 舞蹈練習: '經紀公司・練習室', 聲樂練習: '經紀公司・練習室', 錄音: '經紀公司・錄音室', 綜藝錄影: '電視台', 雜誌拍攝: '攝影棚／影視片場', 休息: DORM, 直播: DORM, 公司會議: OFFICE, 舞台演出: '演出場館',
    商演演出: '演出場館', 音樂劇演出: '演出場館', 電視劇拍攝: '攝影棚／影視片場', 電影拍攝: '攝影棚／影視片場' };
  // 創作：成員想在哪寫就在哪寫，不綁地圖上的地點（地圖上不顯示，實際在哪由劇情決定）
  const FREE_PLACE = '地點不固定';
  const FREE = '自由活動'; // 沒排事情：成員自己安排，地點不固定
  const ACTS = [...Object.keys(ACT), '創作', FREE];
  // 平常可以自己排的；錄音要選歌，其他工作要有通告
  const PLAN_ACTS = ['舞蹈練習', '聲樂練習', '創作', '直播', '公司會議', '休息', FREE];
  const OLD_ACT = { 錄音: '聲樂練習', 綜藝錄影: FREE, 雜誌拍攝: FREE, 舞台演出: FREE }; // 舊存檔排過的，讀的時候換掉
  const DAYS = ['週一', '週二', '週三', '週四', '週五', '週六', '週日'];
  const SLOTS = ['上午', '下午', '晚上'];
  const WEEKS_PER_MONTH = 4; // 暫定：demo 一個月 4 週
  const COLORS = ['#e0607e', '#5b7cfa', '#f2a33a', '#2fb39a', '#a26bff', '#e6794a'];
  // 內建通告庫（暫定）：每個月照團體人氣從裡面隨機抽幾個，不會全部放出來
  const GIGS = [
    { n: '《週末大挑戰》固定班底試錄', type: '綜藝', g: 'A', pay: 80000, fit: '綜藝', act: '綜藝錄影' },
    { n: '運動飲料「SPARK」平面廣告', type: '代言', g: 'B', pay: 150000, fit: '門面', act: '雜誌拍攝' },
    { n: '大學校慶商演（三首歌）', type: '商演', g: 'C', pay: 60000, fit: '主唱', act: '商演演出' },
    { n: '偶像劇 OST 試唱', type: '音樂', g: 'S', pay: 200000, fit: '主唱', act: '錄音' },
    { n: '校園電台訪談', type: '綜藝', g: 'C', pay: 30000, fit: '綜藝' },
    { n: '商圈週年慶開場表演', type: '商演', g: 'C', pay: 40000, fit: '舞擔' },
    { n: '夜市美食直播團客串', type: '綜藝', g: 'C', pay: 30000, fit: '綜藝' },
    { n: '獨立服飾品牌型錄', type: '代言', g: 'C', pay: 45000, fit: '門面' },
    { n: '網路短劇小配角', type: '電視劇', g: 'C', pay: 50000, fit: '演員' },
    { n: '地方音樂節暖場', type: '商演', g: 'C', pay: 50000, fit: '主唱' },
    { n: '手機遊戲主題曲合音', type: '音樂', g: 'C', pay: 40000, fit: '副唱' },
    { n: '平價保養品平面廣告', type: '代言', g: 'B', pay: 120000, fit: '門面' },
    { n: '網路綜藝單集來賓', type: '綜藝', g: 'B', pay: 90000, fit: '綜藝' },
    { n: '週末檔偶像劇配角', type: '電視劇', g: 'B', pay: 130000, fit: '演員' },
    { n: '城市跨年晚會表演', type: '商演', g: 'A', pay: 220000, fit: '舞擔' },
    { n: '運動品牌年度代言', type: '代言', g: 'A', pay: 280000, fit: '門面' },
    { n: '長青音樂劇客座演出', type: '音樂劇', g: 'A', pay: 200000, fit: '主唱' },
    { n: '賀歲電影第二男女主角', type: '電影', g: 'S', pay: 450000, fit: '演員' },
    { n: '國際精品品牌大使', type: '代言', g: 'S', pay: 500000, fit: '門面' }
  ];
  // 「本月通告」按了就能接，所以數量、等級、酬勞跟著團體人氣走：[人氣到多少以上, 一個月幾個, 最高等級, 酬勞上限, 固定綜藝同時最多邀幾集]。更大的工作要在劇情裡談
  const GIG_LIMIT = [[80, 4, 'S', 500000, 2], [60, 3, 'A', 300000, 1], [40, 3, 'B', 150000, 1], [0, 2, 'C', 60000, 0]], GIG_GRADES = ['S', 'A', 'B', 'C', 'D'];
  const gigLimit = st => { const [, count, top, pay, shows] = rowAt(GIG_LIMIT, +st.團體?.人氣 || 0); return { count, pay, shows, grades: GIG_GRADES.slice(GIG_GRADES.indexOf(top)) }; };
  // 排行榜排的是偶像團體，依影響力排名：[團名, 粉絲, 所屬公司, 人氣, 口碑]。公司名稱已定案；數字暫定
  const AGENCY = '盛景娛樂（GRANDVIEW）';
  const AGENCY_ROW = [12000000, AGENCY, 92, 85]; // 接手倒閉公司線裡，盛景的團也在榜上（暫定）
  const AGENCY_ROW_2 = [10000000, AGENCY, 90, 84]; // 富二代線＋自定義團：盛景的第二個團（暫定）
  const RIVALS = [['STARLIGHT', 9000000, 'AXIS', 90, 80], ['NOVA', 6000000, '引力娛樂（GRAVITY Ent.）', 85, 75],
    ['VELVET', 3500000, 'VERVE（VERVE Music）', 80, 70], ['AURORA', 2000000, '晴空娛樂（CLEARSKY Ent.）', 75, 72]];
  // 影響力（暫定）＝粉絲 ÷ 100 ＋ 人氣 × 20 ＋ 口碑 × 10
  const influence = (fans, popularity, reputation) => Math.round((+fans || 0) / 100 + (+popularity || 0) * 20 + (+reputation || 0) * 10);
  const PRESET_GROUPS = { boy: 'Prism-Pulse（光稜節拍）', girl: 'Lumière（微光）' };
  // 盛景的團就是預設團：接手倒閉公司線是玩家沒選的那一團；玩家自定義時兩團隨機挑一個
  function agencyGroup(setup) {
    const team = setup?.team || Object.keys(PRESET_GROUPS).find(key => PRESET_GROUPS[key] === setup?.group?.name);
    return team === 'boy' ? PRESET_GROUPS.girl : team === 'girl' ? PRESET_GROUPS.boy : U.pick(Object.values(PRESET_GROUPS));
  }
  // 盛景線：沒選的那個預設團在其他公司，一樣上排行榜（12/14 Cicily 決定兩團都要出現；公司照團體風格配，數字暫定）
  const PRESET_HOMES = { boy: '引力娛樂（GRAVITY Ent.）', girl: '晴空娛樂（CLEARSKY Ent.）' };
  // 富二代線：選預設團時，盛景是另一個預設團；選自定義團時，兩個預設團都在盛景（12/14 Cicily）
  function agencyRows(setup) {
    const team = setup?.team || Object.keys(PRESET_GROUPS).find(key => PRESET_GROUPS[key] === setup?.group?.name);
    if (team === 'boy' || team === 'girl') return [[agencyGroup(setup), ...AGENCY_ROW]];
    return [[PRESET_GROUPS.boy, ...AGENCY_ROW], [PRESET_GROUPS.girl, ...AGENCY_ROW_2]];
  }
  function otherPresetRow(setup) {
    const name = agencyGroup(setup), key = Object.keys(PRESET_GROUPS).find(k => PRESET_GROUPS[k] === name);
    return [name, 1500000, PRESET_HOMES[key], 72, 74];
  }
  // 盛景線：選預設團時，另一個預設團在別家；選自定義團時，兩個預設團都在各自的公司（12/14 Cicily）
  function otherPresetRows(setup) {
    const team = setup?.team || Object.keys(PRESET_GROUPS).find(key => PRESET_GROUPS[key] === setup?.group?.name);
    if (team === 'boy' || team === 'girl') return [otherPresetRow(setup)];
    return [[PRESET_GROUPS.boy, 1500000, PRESET_HOMES.boy, 72, 74], [PRESET_GROUPS.girl, 1300000, PRESET_HOMES.girl, 70, 73]];
  }
  // 今晚之前的存檔把團名換成了公司名，這裡換回來
  const COMPANY_TO_GROUP = Object.fromEntries(RIVALS.map(([group, , company]) => [company, group]));
  const RIVAL_ROW = Object.fromEntries(RIVALS.map(row => [row[0], row]));
  const COMEBACK_CHANCE = 0.3;
  const OUTSIDERS = ['北辰文投', '環城傳媒集團', '夜梟映像', '《MIRROR 鏡界》'];
  // 對手團每月動態：開局排 1 月，每月結算時排下個月，日子到了才公開（12/15 Cicily 決定機率和做法）
  const RIVAL_LEVELS = ['好', '普通', '小炎上', '中炎上', '大炎上'];
  const RIVAL_COUNT = [[0, 30], [1, 45], [2, 25]]; // 每團每月幾件事（%）
  const RIVAL_TONE = [['好', 60], ['小炎上', 25], ['中炎上', 10]]; // 每件事是好是壞（比例）；「好」包含普通的日常消息。大炎上只從劇情來，程式不抽
  const RIVAL_EVENTS = {
    好: ['的新舞台影片受到好評。', '的見面會門票售完。', '成員在綜藝的表現成為話題。', '成為新的品牌代言人。', '的舊歌重新受到關注。', '的現場演唱片段獲得稱讚。', '以團名捐款，獲得好評。', '登上雜誌封面。'],
    普通: ['公開練習室影片。', '出席品牌活動。', '舉辦粉絲見面會。', '更新團體自製綜藝。', '成員開了直播和粉絲聊天。', '出發前往海外行程。'],
    小炎上: ['的現場失誤被剪成影片流傳。', '的新造型引發批評。', '的活動臨時取消，粉絲不滿。', '的周邊定價過高，引發抱怨。', '的簽售會動線混亂，粉絲抱怨。'],
    中炎上: ['成員被拍到疑似與人同行，引發戀愛傳聞。', '成員的直播發言引發爭議。', '成員被指對工作人員態度不佳。', '的舞台被質疑對嘴。'],
    回歸: ['公開回歸預告。', '的新歌音源上線。', '開始打歌宣傳。']
  };
  // 推進速度（demo：細膩約 2 小時、標準半天、快速一天）
  const SPEED_LABEL = { 細膩: '細膩（約數小時）', 標準: '標準（約半天）', 快速: '快速（約一天）' };

  // 新開局的一週行程照定位排（暫定，開局後可以在「行程管理」改）；晚上都是自由活動
  const VOCAL = { // 主唱：聲樂為主
    上午: ['聲樂練習', '舞蹈練習', '聲樂練習', '舞蹈練習', '直播', '休息', '直播'],
    下午: [FREE, '聲樂練習', FREE, '聲樂練習', FREE, '休息', '舞蹈練習'] };
  const DEFAULT_PLANS = [ // [定位, 行程]
    [/舞/, { 上午: ['舞蹈練習', '舞蹈練習', '聲樂練習', '舞蹈練習', '直播', '舞蹈練習', '休息'],
      下午: ['聲樂練習', FREE, '舞蹈練習', FREE, '舞蹈練習', FREE, '休息'] }],
    [/rap|饒舌/i, { 上午: ['聲樂練習', '聲樂練習', '休息', '聲樂練習', '創作', '聲樂練習', '休息'],
      下午: [FREE, '創作', '休息', '舞蹈練習', FREE, '創作', '休息'] }],
    [/副唱|創作/, { 上午: ['聲樂練習', '舞蹈練習', '舞蹈練習', '聲樂練習', '創作', '直播', '休息'],
      下午: ['創作', FREE, '創作', FREE, '聲樂練習', FREE, '休息'] }],
    [/門面/, { 上午: ['舞蹈練習', '聲樂練習', '直播', '舞蹈練習', '聲樂練習', '直播', '休息'],
      下午: ['直播', FREE, '聲樂練習', FREE, '舞蹈練習', FREE, '休息'] }],
    [/唱/, VOCAL]
  ];
  // 有好幾個定位時看排最前面的專長，對不到就照主唱；隊長另外在週五上午開會
  function defaultPlan(value) {
    const roles = Array.isArray(value) ? value : [], planOf = role => DEFAULT_PLANS.find(([re]) => re.test(role))?.[1], plan = roles.map(planOf).find(Boolean) || VOCAL, morning = [...plan.上午];
    if (roles.includes('隊長')) morning[4] = '公司會議';
    return { 行程: morning, 下午行程: [...plan.下午] };
  }
  const color = i => COLORS[i % COLORS.length];

  function initial(setup) {
    const bankrupt = SM.State.routeOf(setup) === 'bankrupt';
    return {
      焦點: null,                 // 目前角色（地圖上點到的人）
      通告: demoGigs(),
      活動紀錄: {}, 事件紀錄: {}, 通告紀錄: {}, 年報: [], 綜藝檔案: {}, 年度對手表現: [],
      通告來源: 'demo',
      月報: [],
      歌曲: [],
      對手: [...(bankrupt ? agencyRows(setup) : otherPresetRows(setup)), ...U.clone(RIVALS)],
      月初粉絲: 85000, 月初口碑: 70, 上月名次: null, // null＝未上榜
      初始存款: Number.isSafeInteger(setup?.manager?.savings) ? setup.manager.savings : 10000,
      本月事件: [], 本月收入: 0, 月初資金: SM.State.INITIAL_FUNDS,
      對手紀錄: [], 對手已結算: [], // 劇情裡其他團的消息；月報已經算過的消息 id
      刻: 0
    };
  }

  // ---------- 時間 ----------
  const dayIdx = st => {
    const date = dateOf(st);
    return date ? (date.day - 1) % DAYS.length : Math.max(0, DAYS.indexOf(st.世界.星期));
  };
  // 12/10：Y1 顯示成「新源3056年」、M01 顯示成「一月」。紀年從 opening-data.js 的 gameSettings.calendar 讀，沒有就用 新源 3056。
  const CAL = () => { const c = ((window.STARMAKER_OPENING || {}).gameSettings || {}).calendar || {}; return { era: c.era || '新源', year: +c.year || 3056 }; };
  const MONTHS = Array.from({length:12},(_,i)=>`${i+1}月`);
  const OLD_MONTHS = ['一月','二月','三月','四月','五月','六月','七月','八月','九月','十月','十一月','十二月'];
  // 舊存檔的紀錄寫過英文月份，顯示時換成中文，不改存檔內容。
  const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const zhMonth = text => String(text ?? '').replace(/(年 (?:· )?)([A-Z][a-z]{2})(?![A-Za-z])/g, (all, year, month) => EN_MONTHS.includes(month) ? year + MONTHS[EN_MONTHS.indexOf(month)] : all).replace(/(年[\s·]*)(十二月|十一月|十月|[一二三四五六七八九]月)/g, (all, year, month)=>year+MONTHS[OLD_MONTHS.indexOf(month)]);
  const yearText = y => { const c = CAL(); return `${c.era}${c.year + (Math.max(1, +y || 1) - 1)}年`; };
  const monthText = m => MONTHS[((Math.trunc(+m) || 1) - 1) % 12] || MONTHS[0]; // 存檔月份格式不對時不把原字串畫上畫面
  const ymText = (y, m) => `${yearText(y)} ${monthText(m)}`;
  // 正式月曆顯示幾月幾日；舊的 4 週月曆存檔照舊顯示第幾週
  const dayText = w => validMonths(w.月日配置) && Number.isInteger(w.日) ? `${w.日}日` : `第${w.週}週`;
  const timeText = st => { const w = st.世界; return `${yearText(w.年)} · ${monthText(w.月)} · ${dayText(w)} ${w.星期} ${w.時段}`; };
  const sceneText = st => { const w = st.世界; return `${monthText(w.月)}${dayText(w)}・${w.星期}${w.時段}｜${w.目前地點}`; };

  const LEGACY_MONTHS = Array(12).fill(WEEKS_PER_MONTH * DAYS.length);
  const validMonths = months => Array.isArray(months) && months.length === 12 &&
    months.every(n => Number.isInteger(n) && n > 0) && months.reduce((sum, n) => sum + n, 0) === 365;
  const approvedMonths = () => {
    const months = window.STARMAKER_OPENING?.gameSettings?.calendar?.monthLengths;
    return validMonths(months) ? months : null;
  };
  const through = (months, month) => months.slice(0, month - 1).reduce((sum, n) => sum + n, 0);
  const legacyDay = w => (w.週 - 1) * DAYS.length + DAYS.indexOf(w.星期) + 1;
  const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj || {}, key);
  const warning = (w, message) => {
    const warnings = w.日期警告 || (w.日期警告 = []);
    if (!warnings.includes(message)) warnings.push(message);
  };

  function dateOf(st) {
    const w = st.世界;
    const configured = validMonths(w.月日配置) ? w.月日配置 : approvedMonths();
    const months = configured || LEGACY_MONTHS;
    // 28 日版的週／星期仍供舊的時間控制相容。
    const useLegacy = !validMonths(w.月日配置) && DAYS.includes(w.星期) && Number.isInteger(w.週) && w.週 > 0;
    const day = useLegacy ? legacyDay(w) : (w.日 ?? 1);
    if (!Number.isInteger(w.年) || w.年 < 1 || !Number.isInteger(w.月) ||
        !Number.isInteger(day) || day < 1 || day > months[w.月 - 1] || !months[w.月 - 1]) return null;
    return { year: w.年, month: w.月, date: day, day: through(months, w.月) + day, months, configured };
  }

  function writeDate(w, date) {
    w.月 = date.month;
    w.日 = date.date;
    w.年內日 = date.day;
    w.月日配置 = date.configured ? [...date.configured] : null;
    w.週 = date.configured ? 1 + Math.floor((date.day - 1) / 7) : 1 + Math.floor((date.date - 1) / 7);
    w.星期 = DAYS[(date.day - 1) % 7];
    if (w.已結束 == null) w.已結束 = false;
    if (w.目前活動 == null) w.目前活動 = null;
  }

  function boundary(st, label, details = {}) {
    return { ok: true, status: 'ok', label, monthEnded: false, yearEnded: false,
      endedMonth: null, endedYear: null, gameEnded: st.世界.已結束 === true, ...details };
  }

  // 劇情帶走的成員：判定 AI 設好臨時地點的那一回合，時間也會往前走，
  // 所以第一次推進時間只做記號（下一個時段他還在那裡），第二次才清掉、回到照行程。
  // 在醫院待過一個時段：清掉時體力回滿、壓力 -20
  const clearTempPlaces = st => Object.values(st.成員 || {}).forEach(m => {
    if (!m?.臨時地點) return;
    if (!m.臨時地點已過) { m.臨時地點已過 = true; return; }
    if (m.臨時地點 === '醫院') { m.體力 = 100; m.壓力 = Math.max(0, (+m.壓力 || 0) - 20); }
    m.臨時地點 = ''; delete m.臨時地點已過;
  });
  // 睡一晚：體力回滿，壓力隨機 -2～10
  const sleep = st => Object.values(st.成員 || {}).forEach(m => { if (!m) return; m.體力 = 100; m.壓力 = Math.max(0, (+m.壓力 || 0) - (2 + Math.floor(Math.random() * 9))); });
  // ---------- 行程表：上午、下午、晚上各結算一次（暫定數字，要調就改這幾行） ----------
  // 每種工作練到什麼能力；一場練到好幾項時，時數平均分
  const WORK_SKILLS = { 聲樂練習: ['歌唱'], 錄音: ['歌唱'], 舞蹈練習: ['舞蹈'], 綜藝錄影: ['綜藝'], 雜誌拍攝: ['魅力'], 創作: ['創作'], 舞台演出: ['歌唱', '舞蹈', '表演', '魅力'] };
  // 每練 1 小時加多少，現在能力越高加越少：[能力到多少以上, 每小時]
  const PRACTICE_GAIN = [[90, 0.01], [80, 0.02], [60, 0.05], [0, 0.1]];
  // 等級和突破瓶頸：[等級, 能力到多少以上, 這一級最後 1 分要多花幾倍力氣]
  const LEVELS = [['S', 90, 5], ['A', 80, 3], ['B', 60, 2.5], ['C', 0, 1.5]];
  // 一天練越久效率越低：[到第幾小時, 效率]。當天累積，上午下午不重算；超過 10 小時沒有效果
  const FATIGUE = [[4, 1], [6, 0.8], [8, 0.5], [10, 0.25]];
  const OVERTIME = [[8, 12], [6, 8]]; // 當天累積超過幾小時、壓力共加多少
  // 當天狀況的倍率：[到多少以上, 倍率, 原因]
  const STRESS_RATE = [[81, 0.4, '壓力大，做得不順'], [61, 0.7, '壓力有點大，不太專心'], [0, 1, '']];
  const STAMINA_RATE = [[30, 1, ''], [10, 0.7, '有點累，做得吃力'], [0, 0.4, '太累了，使不上力']];
  const FIT = { roles: { 歌唱: ['主唱', '副唱'], 舞蹈: ['舞擔'] }, rate: 1.2 }; // 練的剛好是自己的定位
  const REPEAT = { from: 3, rate: 0.7 }; // 連續練同一種能力，第幾天起打折
  const LUCK = [0.8, 1.2]; // 你沒去看
  const MARK_RATE = [[10, 1.5], [8, 1.3], [6, 1], [4, 0.7], [1, 0.3]]; // 你去看了：AI 給的 1～10 分換成倍率
  const STORY = { hours: 2, max: 4 }; // 劇情另外加練：AI 每給 1 分算幾小時、每人每天最多幾小時
  const LIVE_NEED = [[80, 160], [60, 80], [40, 40], [0, 20]]; // 沒去看的直播：[人氣到多少以上, 累積幾小時人氣 +1]
  // 寫歌、錄音：每小時進度 %，看創作／歌唱等級。瓶頸只影響能力，不拖慢作品
  const WRITE_RATE = { C: 2, B: 3.5, A: 5, S: 6.5 }, RECORD_RATE = { C: 6, B: 9, A: 12.5, S: 16 };
  // 作品和演唱的分數 = 1 + 能力 × skill + 當天表現（去看：評分每差 6 分一分加減 mark；沒去看：運氣 ±luck）− 壓力；每首歌另有開頭就決定的 ±song
  const QUALITY = { skill: 0.08, mark: 0.25, luck: 0.5, song: 1, stress: [[81, 2], [61, 1], [0, 0]] };
  const STREAK_STRESS = [[11, 8], [9, 6], [7, 4], [0, 0]]; // 連續工作到第幾天起，當天多加多少壓力
  const SLOT_HOURS = [3, 3, 3]; // 上午、下午、晚上一格各幾小時
  // 每週固定的行程：m.行程 是上午（沿用舊存檔的欄位），下午、晚上另外放，沒有就是自由活動。只改這週的放在 m.本週行程
  const PLAN = ['行程', '下午行程', '晚上行程'], weekOf = st => { const d = dateOf(st); return d ? d.year + '-' + Math.floor((d.day - 1) / 7) : ''; };
  const nowAct = act => has(OLD_ACT, act) ? OLD_ACT[act] : act;
  const planAct = (m, day, k) => nowAct(m?.[PLAN[k]]?.[day]) || (k ? FREE : '');
  // 錄音疊在行程上面（m.錄音安排，只排這一週）；拿掉之後，底下原本的安排就回來
  const songAt = (st, m, day, k) => (m?.錄音安排?.週 === weekOf(st) && m.錄音安排.格[`${day}-${k}`]) || '';
  const baseAt = (st, m, day, k) => (m?.本週行程?.週 === weekOf(st) && nowAct(m.本週行程.格[`${day}-${k}`])) || planAct(m, day, k);
  const actAt = (st, m, day, k) => songAt(st, m, day, k) ? '錄音' : baseAt(st, m, day, k);
  const cellPassed = (st, day, k) => day < dayIdx(st) || (day === dayIdx(st) && k < SLOTS.indexOf(st.世界.時段));
  // 排行程：cells 是 [[星期幾, 第幾格], ...]。改每週固定時，這週已經過去的格子保留原樣，下週才照新的；這週排好的錄音不動
  function setPlan(st, name, cells, act, weekOnly = false) {
    const m = st.成員[name], week = weekOf(st);
    if (!m || !PLAN_ACTS.includes(act)) return;
    if (m.本週行程?.週 !== week) m.本週行程 = { 週: week, 格: {} };
    const own = m.本週行程.格;
    for (const [day, k] of cells) {
      const key = `${day}-${k}`, passed = cellPassed(st, day, k);
      if (weekOnly) { if (!passed) { if (m.錄音安排?.週 === week) delete m.錄音安排.格[key]; if (planAct(m, day, k) === act) delete own[key]; else own[key] = act; } continue; }
      if (passed) own[key] ||= planAct(m, day, k); else delete own[key];
      (m[PLAN[k]] ||= Array(7).fill(FREE))[day] = act;
    }
  }
  // ---------- 歌曲：寫好 Demo → 選人錄音 → 錄完 ----------
  // { id, 名, 作者, 開始, 完成（Demo 完成日）, 進度, 分數（依進度累加）, 差異, 品質, 演唱, 錄音: { 成員: { 進度, 分數 } }, 錄完 }
  const songs = world => world?.歌曲 || [];
  const songOf = (world, id) => songs(world).find(x => x.id === id) || null;
  const songDay = st => { const d = dateOf(st); return { year: d.year, month: d.month, date: d.date, day: d.day }; };
  const songStatus = x => x.錄完 ? '錄音完成' : allSung(x) ? '待確認完成' : Object.keys(x.錄音).length ? '錄音中' : x.完成 ? 'Demo 完成' : '創作中';
  const allSung = x => x.演唱.length > 0 && x.演唱.every(n => (x.錄音[n]?.進度 || 0) >= 100);
  const recorded = x => x.演唱.length ? x.演唱.reduce((sum, n) => sum + (x.錄音[n]?.進度 || 0), 0) / x.演唱.length : 0;
  const recordQuality = x => { const rows = x.演唱.map(n => x.錄音[n]).filter(r => r?.進度 > 0); return rows.length ? rows.reduce((sum, r) => sum + r.分數 / r.進度, 0) / rows.length : null; };
  // 這個人現在能不能錄這首；不能就回傳原因
  function songIssue(world, id, name) {
    const x = songOf(world, id);
    return !x ? '找不到這首歌' : !x.完成 ? '這首還在寫，Demo 完成才能錄' : x.錄完 ? '這首已經錄完了' : (x.錄音[name]?.進度 || 0) >= 100 ? name + '的部分已經錄完了' : '';
  }
  // 演唱名單（這首歌預計誰唱）和這次誰進錄音室分開。確認完成之前都能改；拿掉的人錄過的紀錄留著，加回來就接著錄
  function setSinger(world, id, name, on) {
    const x = songOf(world, id);
    if (!x || x.錄完) return false;
    x.演唱 = on ? [...new Set([...x.演唱, name])] : x.演唱.filter(n => n !== name);
    return true;
  }
  // 名單上的人都錄好了，由玩家確認才算完成
  function finishSong(st, world, id) { const x = songOf(world, id); if (!x || x.錄完 || !allSung(x)) return false; x.錄完 = songDay(st); return true; }
  const noteSong = (world, id, text) => { const x = songOf(world, id); if (x) x.備註 = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 80); };
  function renameSong(world, id, name) { const x = songOf(world, id), text = String(name || '').replace(/[《》\s]+/g, ' ').trim().slice(0, 30); if (!x || !text) return false; if (x.名 !== text) x.舊名 = [...new Set([...(x.舊名 || []), x.名])].slice(-5); x.名 = text; delete x.暫名; return true; }
  // 把錄音排進這週：排進去的人自動加入演唱名單
  function planSong(st, world, name, cells, id) {
    const m = st.成員[name], week = weekOf(st);
    if (!m || songIssue(world, id, name)) return 0;
    const open = cells.filter(([day, k]) => !cellPassed(st, day, k));
    if (!open.length) return 0;
    if (m.錄音安排?.週 !== week) m.錄音安排 = { 週: week, 格: {} };
    for (const [day, k] of open) m.錄音安排.格[`${day}-${k}`] = id;
    setSinger(world, id, name, true);
    return open.length;
  }
  // 錄完（或從名單拿掉）之後，還沒到的錄音格拿掉；已經過去的留著當紀錄
  function dropSong(st, name, id, day, k) {
    const cells = st.成員[name]?.錄音安排?.格 || {};
    for (const [key, song] of Object.entries(cells)) { const [d, slot] = key.split('-').map(Number); if (song === id && (d > day || (d === day && slot > k))) delete cells[key]; }
  }
  // 當天表現換成分數。壓力大不管有沒有去看都一樣扣；AI 已經因為狀況差打低分時，只算扣比較多的那一個
  function partScore(skill, stress, mark, chance) {
    const down = rowAt(QUALITY.stress, stress)[1], show = mark ? (mark - 6) * QUALITY.mark : (chance * 2 - 1) * QUALITY.luck;
    return 1 + (+skill || 0) * QUALITY.skill + (mark && show < 0 ? Math.min(show, -down) : show - down);
  }
  function newSong(st, world, name, title = '') {
    const list = world.歌曲 ||= [], id = U.uid('song'), all = list.filter(x => x.作者 === name).length + 1;
    const song = { id, 名: title || `${name}的 Demo ${all}`, ...(title ? {} : { 暫名: true }), 作者: name, 開始: songDay(st), 完成: null, 進度: 0, 分數: 0, 差異: Math.round((luck(id) * 2 - 1) * QUALITY.song * 100) / 100, 品質: null, 演唱: [], 錄音: {}, 錄完: null };
    list.push(song); return song;
  }
  function finishDemo(st, song) { song.進度 = 100; song.完成 = songDay(st); song.品質 = U.clamp(Math.round(song.分數 / 100), 1, 10); }
  // 寫歌、錄音往前推一段。只有真的增加的進度才算進品質；回傳要顯示的話
  function songWork(st, world, name, act, { songId, effort, skill, tired, mark, chance, day, k }) {
    const m = st.成員[name], write = act === '創作';
    const mine = x => x && x.作者 === name && !x.完成, song = write ? [songOf(world, songId), ...[...songs(world)].reverse()].find(mine) || newSong(st, world, name) : songOf(world, songId); // 沒指定就接著寫最近那首
    if (!song || (!write && songIssue(world, songId, name))) return '';
    if (!write) setSinger(world, songId, name, true);
    const part = write ? song : song.錄音[name] ||= { 進度: 0, 分數: 0 }, rate = (write ? WRITE_RATE : RECORD_RATE)[levelOf(skill)];
    const pace = rowAt(STRESS_RATE, tired.壓力)[1] * rowAt(STAMINA_RATE, tired.體力)[1] * (mark ? rowAt(MARK_RATE, mark)[1] : LUCK[0] + (LUCK[1] - LUCK[0]) * chance);
    const add = Math.min(100 - part.進度, rate * effort * pace), score = U.clamp(partScore(skill, tired.壓力, mark, chance) + (write ? song.差異 : 0), 1, 10);
    part.進度 = Math.round((part.進度 + add) * 1000) / 1000; part.分數 = Math.round((part.分數 + add * score) * 1000) / 1000;
    if (part.進度 < 99.9995) return `《${song.名}》${write ? '寫' : '錄'}到 ${Math.floor(part.進度)}%`;
    part.進度 = 100;
    if (write) { finishDemo(st, song); return `《${song.名}》Demo 完成`; }
    dropSong(st, name, song.id, day, k);
    return `《${song.名}》自己的部分錄完了`;
  }
  // 給 AI 看的歌：正在寫、正在錄、最近完成和這次提到的。寫明做到哪裡
  function songBrief(st, world, text = '', withId = false) {
    const d = dateOf(st), near = x => x && d && x.year === d.year && d.day - x.day <= 2;
    const asked = /錄音|錄歌|歌曲|新歌|寫歌|作曲|Demo/i.test(text), all = songs(world), named = x => [x.名, ...(x.舊名 || [])].some(n => text.includes(n));
    const rows = all.filter(x => !x.完成 || near(x.完成) || near(x.錄完) || (!x.錄完 && Object.keys(x.錄音).length) || named(x));
    if (asked) rows.push(...all.filter(x => x.完成 && !x.錄完 && !rows.includes(x)).slice(-4));
    rows.sort((a, b) => named(a) - named(b)); // 超過 10 首時，留下講到的
    return rows.slice(-10).map(x => `《${x.名}》${withId ? `（ID ${x.id}${x.舊名?.length ? `，舊名 ${x.舊名.join('、')}` : ''}）` : ''}${x.作者}${x.來源 ? '提供' : '寫的'}${x.協作?.length ? `（和${x.協作.join('、')}一起）` : ''}${x.備註 ? `（${x.備註}）` : ''}，` + (x.錄完 ? `${x.演唱.join('、')}錄完，製作完成，還沒發行` : !x.完成 ? `還在寫（${Math.floor(x.進度)}%）` : allSung(x) ? `${x.演唱.join('、')}都錄好了，等經紀人確認定案，還沒完成也還沒發行` : Object.keys(x.錄音).length ? `錄音中（${x.演唱.map(n => `${n} ${Math.floor(x.錄音[n]?.進度 || 0)}%`).join('、')}）` : 'Demo 完成，還沒錄') + (near(x.錄完) || (!x.錄完 && near(x.完成)) ? '，這兩天剛完成' : ''));
  }
  const rowAt = (table, value) => table.find(r => (+value || 0) >= r[0]) || table.at(-1);
  const levelOf = v => LEVELS.find(l => v >= l[1])[0];
  const overtimeOf = h => (OVERTIME.find(r => h > r[0]) || [0, 0])[1];
  const effectiveHours = h => FATIGUE.reduce((sum, [to, rate], k) => sum + Math.max(0, Math.min(h, to) - (k ? FATIGUE[k - 1][0] : 0)) * rate, 0);
  // 正在突破的那 1 分：回傳 { 等級, 下一級, 倍數 }；不在瓶頸回傳 null
  function gateOf(v) {
    const k = LEVELS.findIndex(l => v >= l[1]), top = k ? LEVELS[k - 1][1] : 100;
    return v < 100 && v >= top - 1 ? { level: LEVELS[k][0], next: k ? LEVELS[k - 1][0] : '滿分', goal: top, times: LEVELS[k][2] } : null;
  }
  // 能力只從這裡增加：每跨過 1 分或一個門檻就重算剩下的時數，不能一口氣跳過瓶頸
  function grow(value, effort) {
    let v = +value || 0, left = effort;
    while (left > 1e-9 && v < 100) {
      const goal = Math.floor(v + 1e-9) + 1, rate = rowAt(PRACTICE_GAIN, v + 1e-9)[1] / (gateOf(goal - 1)?.times || 1), need = (goal - v) / rate;
      if (need <= left + 1e-9) { v = goal; left -= need; } else { v += rate * left; left = 0; }
    }
    return Math.min(100, Math.floor(v * 10000 + 1e-4) / 10000); // 無條件捨去，不會還沒突破就先跳級
  }
  // 同一局、同一天、同一個人的狀況固定：用存檔裡的種子算，重新整理、讀檔、重寫都不會重抽
  function luck(text) {
    let h = 2166136261;
    for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
    h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909);
    return ((h ^ h >>> 16) >>> 0) / 4294967296;
  }
  // 只告訴玩家影響最大的那個原因
  function condition(m, skill, days, key, mark) {
    const stress = rowAt(STRESS_RATE, m.壓力), stamina = rowAt(STAMINA_RATE, m.體力), parts = [[stress[1], stress[2]], [stamina[1], stamina[2]]];
    if (FIT.roles[skill]?.some(role => (m.定位 || []).includes(role))) parts.push([FIT.rate, '練的是自己的強項，進步比較快']);
    if (days >= REPEAT.from) parts.push([REPEAT.rate, `連續 ${days} 天練${skill}，進步變慢`]);
    const last = mark ? rowAt(MARK_RATE, mark)[1] : LUCK[0] + (LUCK[1] - LUCK[0]) * luck(key);
    parts.push([last, mark ? last > 1 ? '這次表現很好' : '這次表現不太好' : last > 1 ? '今天狀況很好' : '今天不太在狀況']);
    const top = parts.reduce((a, b) => Math.abs(Math.log(b[0])) > Math.abs(Math.log(a[0])) + 1e-9 ? b : a);
    return { rate: parts.reduce((all, p) => all * p[0], 1), why: Math.abs(top[0] - 1) < 0.07 ? '正常發揮' : top[1] };
  }
  // 今天每個人實際做了什麼：{ 時數（當天累積）, 加練, 完成（三個時段算過沒）, 紀錄 }
  function todayWork(st, world, name) {
    const date = dateOf(st);
    if (world.今日工作?.year !== date.year || world.今日工作.day !== date.day) world.今日工作 = { year: date.year, day: date.day, 成員: {} };
    return world.今日工作.成員[name] ||= { 時數: 0, 加練: 0, 完成: [false, false, false], 紀錄: [] };
  }
  // 這一格扣掉臨時工作之後還剩幾小時
  const slotLeft = (st, world, name, k) => { const d = dateOf(st), day = world?.今日工作, rec = d && day?.year === d.year && day.day === d.day ? day.成員[name] : null; return Math.max(0, SLOT_HOURS[k] - (rec?.占用?.[k] || 0)); };
  const gigToday = (st, world, name) => { const d = dateOf(st); return list(world, '活動紀錄').find(a => a.gigId && !a.spot && a.year === d.year && a.day === d.day && a.status !== 'cancelled' && !a.dateNeedsReview && a.members?.includes(name)); };
  // 做 hours 小時的工作：練習、去看、通告、劇情加練都走這裡，共用當天的時數、效率、超時壓力和瓶頸
  function doWork(st, world, name, act, hours, { skills = WORK_SKILLS[act] || [], marks = {}, watched = false, live = 1, songId = '', k = SLOTS.indexOf(st.世界.時段), tired = st.成員[name] } = {}) {
    const m = st.成員[name], rec = todayWork(st, world, name), date = dateOf(st), applied = [], from = rec.時數, to = from + hours;
    const effort = effectiveHours(to) - effectiveHours(from), song = act === '錄音' && songOf(world, songId), row = { 項目: song ? `錄《${song.名}》` : act, 時數: hours, 能力: {}, 原因: '', 壓力: 0, 備註: '' };
    rec.時數 = to;
    const change = (path, before, after, reason) => { if (after !== before) applied.push({ path: `成員.${name}.${path}`, before, after, delta: Math.round((after - before) * 10000) / 10000, reason, note: '' }); };
    const key = [world.練習種子, date.year, date.day, name].join('|'), streak = (world.連續練習 ||= {})[name] ||= {};
    if (act === '創作' || song) { // 進度看做之前的能力，和能力成長分開算
      const skill = act === '創作' ? '創作' : '歌唱';
      row.備註 = songWork(st, world, name, act, { songId, effort, skill: +m.技能?.[skill] || 0, tired, mark: marks[skill], chance: luck(key + '|歌'), day: dayIdx(st), k });
    }
    for (const skill of skills) {
      const s = streak[skill], days = s?.day === date.day && s.year === date.year ? s.天數 : s?.day === date.day - 1 && s.year === date.year ? s.天數 + 1 : 1;
      streak[skill] = { year: date.year, day: date.day, 天數: days };
      const today = condition(tired, skill, days, key, marks[skill]), before = +m.技能?.[skill] || 0, after = grow(before, effort / skills.length * today.rate);
      m.技能[skill] = after;
      row.能力[skill] = Math.round((after - before) * 10000) / 10000; row.原因 ||= before >= 100 ? '已經滿分' : today.why;
      change(`技能.${skill}`, before, after, `${act}（${hours} 小時）：${row.原因}`);
      if (levelOf(before) !== levelOf(after) || (before < 100 && after >= 100)) {
        const next = after >= 100 ? '滿分' : levelOf(after);
        (world.突破紀錄 ||= []).push({ 成員: name, 能力: skill, 從: levelOf(before), 到: next, year: date.year, day: date.day, 未提: true });
      }
    }
    const stress = overtimeOf(to) - overtimeOf(from);
    if (stress) { const before = +m.壓力 || 0; m.壓力 = Math.min(120, before + stress); row.壓力 = m.壓力 - before; change('壓力', before, m.壓力, `今天已經工作 ${to} 小時`); }
    if (act === '直播' && !watched) {
      const all = world.直播進度 ||= {}, need = rowAt(LIVE_NEED, m.人氣)[1];
      all[name] = (all[name] || 0) + effort * live;
      if (all[name] >= need && m.人氣 < 100) { all[name] -= need; m.人氣 += 1; row.備註 = '人氣 +1'; } else row.備註 = '人氣慢慢累積中';
    }
    rec.紀錄.push(row);
    return applied;
  }
  // 最近的突破，提供給敘事 AI 自然帶出來；正文寫到這個人之後就不再提
  const newGrowth = (st, world) => { const d = dateOf(st); return !d ? [] : (world?.突破紀錄 || []).filter(x => x.未提 && x.year === d.year && d.day - x.day <= 14); };
  function growthTold(world, narrative) { for (const x of world?.突破紀錄 || []) if (x.未提 && String(narrative).includes(x.成員)) delete x.未提; }
  // 結算某一格行程。做過、當天有通告、不在工作地點的，不算
  function settleSlot(st, world, k) {
    if (!world || !dateOf(st)) return;
    const day = dayIdx(st), now = SLOTS.indexOf(st.世界.時段);
    for (const [name, m] of Object.entries(st.成員 || {})) {
      const rec = todayWork(st, world, name);
      if (rec.完成[k]) continue;
      rec.完成[k] = true;
      const songId = songAt(st, m, day, k), song = songId && !songIssue(world, songId, name), act = song ? '錄音' : baseAt(st, m, day, k), skip = why => rec.紀錄.push({ 項目: act, 時數: 0, 能力: {}, 原因: '', 壓力: 0, 備註: why });
      const hours = slotLeft(st, world, name, k), whole = Math.round(hours); // 體力和壓力只算整數
      if (!act || !hours || gigToday(st, world, name)) continue;
      const busy = openTalks(world).find(t => t.開始時段 && t.year === dateOf(st).year && t.day === dateOf(st).day && k >= SLOTS.indexOf(t.開始時段) && t.members.includes(name));
      if (busy) { skip(`在做「${busy.n}」`); continue; } // 臨時工作還沒做完，時間在做完時一起算
      // 劇情把人帶走的那個時段還算有做，之後的時段才不算
      const away = m.臨時地點 && (m.臨時地點已過 || k > now) && m.臨時地點 !== ACT[act] && ((act !== '創作' && act !== FREE) || m.臨時地點 === '醫院');
      if (away) { skip(m.臨時地點 === '醫院' ? '在醫院，沒有做' : '人不在工作地點，沒有做'); continue; }
      if (act === FREE) { m.體力 = Math.min(100, (+m.體力 || 0) + Math.round(hours / 2)); continue; } // 壓力看劇情，程式不動
      if (act === '休息') {
        const before = +m.壓力 || 0;
        m.壓力 = Math.max(0, before - whole); m.體力 = Math.min(100, (+m.體力 || 0) + whole);
        rec.紀錄.push({ 項目: act, 時數: hours, 能力: {}, 原因: '', 壓力: m.壓力 - before, 備註: '' });
        continue;
      }
      if (+m.體力 === 0) { skip('體力用完，沒有做'); continue; } // 背景不會上台昏倒，要你去看才會發生
      const tired = { 體力: m.體力, 壓力: m.壓力, 定位: m.定位 }, from = rec.時數, practice = act === '舞蹈練習' || act === '聲樂練習';
      doWork(st, world, name, act, hours, { tired, k, songId: song ? songId : '' });
      const extra = practice ? Math.max(0, rec.時數 - 6) - Math.max(0, from - 6) : 0; // 沿用原公式：練習超過 6 小時多扣體力
      m.體力 = Math.max(0, Math.round(m.體力 - hours - extra));
      if (act === '直播') { // 你沒去看的直播：記下來，當天結束後小手機會多一則紀錄
        const list = world.背景直播 ||= [], date = dateOf(st); let row = list.find(x => x.year === date.year && x.day === date.day);
        if (!row) { list.push(row = { year: date.year, day: date.day, date: timeText(st), 成員: {} }); if (list.length > 3) list.shift(); }
        row.成員[name] = (row.成員[name] || 0) + hours;
      }
    }
  }
  // 行程管理頁「上一天的結果」：同一種工作不同時段合起來
  function closeDay(st, world) {
    if (!world || !dateOf(st)) return;
    SLOTS.forEach((_, k) => settleSlot(st, world, k));
    const date = dateOf(st), rows = [];
    for (const [name, m] of Object.entries(st.成員 || {})) {
      const rec = todayWork(st, world, name), days = (world.連續工作 ||= {}), last = days[name], gig = gigToday(st, world, name);
      if (rec.時數 > 0 || gig?.status === 'settled') { // 實際有工作的日子才算；休息一天就重來
        days[name] = { year: date.year, day: date.day, 天數: last?.year === date.year && last.day === date.day - 1 ? last.天數 + 1 : 1 };
        const more = rowAt(STREAK_STRESS, days[name].天數)[1], before = +m.壓力 || 0;
        if (more) { m.壓力 = Math.min(120, before + more); rec.紀錄.push({ 項目: '連續工作', 時數: 0, 能力: {}, 原因: '', 壓力: m.壓力 - before, 備註: `連續第 ${days[name].天數} 天` }); }
      }
      const merged = new Map();
      for (const r of todayWork(st, world, name).紀錄) {
        const m = merged.get(r.項目) || { ...r, 時數: 0, 能力: {}, 壓力: 0, 備註: '' };
        m.時數 += r.時數; m.壓力 += r.壓力; m.原因 ||= r.原因; m.備註 = r.備註 || m.備註;
        for (const [k, v] of Object.entries(r.能力)) m.能力[k] = (m.能力[k] || 0) + v;
        merged.set(r.項目, m);
      }
      if (gigToday(st, world, name) && !rec.紀錄.some(r => r.時數)) rows.push({ 成員: name, 行程: '通告', 結果: gigToday(st, world, name).status === 'settled' ? '已完成' : '沒有跑，照合約處理' });
      for (const r of merged.values()) {
        const gains = Object.entries(r.能力).map(([k, v]) => `${k} +${gainText(v)}`).join('、');
        rows.push({ 成員: name, 行程: r.時數 ? `${r.項目}・${r.時數} 小時` : r.項目,
          結果: [gains && `${gains}（${r.原因}）`, r.壓力 && `壓力 ${r.壓力 > 0 ? '+' : ''}${r.壓力}`, r.備註].filter(Boolean).join('，') || '順利完成' });
      }
    }
    world.行程結算 = { year: date.year, day: date.day, month: date.month, date: date.date, rows };
  }
  // 到昨天為止連續工作幾天；今天有工作的話，會多加多少壓力
  function streakOf(st, world, name) {
    const d = dateOf(st), last = world.連續工作?.[name], days = d && last?.year === d.year && last.day === d.day - 1 ? last.天數 : 0;
    return { days, next: rowAt(STREAK_STRESS, days + 1)[1] };
  }
  const gainText = v => v >= 0.01 || !v ? (Math.floor(v * 100 + 1e-6) / 100).toFixed(2) : v.toFixed(4);
  // 劇情裡 AI 給的能力加分：換成加練時數，和行程共用當天的量；不會倒退，也不重複加
  function storyPractice(st, world, changes, activity) {
    const applied = [], rejected = [], k = SLOTS.indexOf(st.世界.時段);
    for (const change of changes) {
      const [, name, , skill] = String(change.path).trim().split('.'), m = has(st.成員, name) && st.成員[name], reject = why => rejected.push({ change, why });
      const points = Number(change.value);
      if (!m || !has(m.技能, skill) || (change.op && change.op !== 'add') || !Number.isFinite(points)) { reject('能力欄位或增減量無效'); continue; }
      if (points <= 0) { if (points < 0) reject('一次失誤不會讓能力倒退'); continue; }
      const rec = todayWork(st, world, name), act = actAt(st, m, dayIdx(st), k);
      if (activity?.members?.includes(name)) { reject('已經算在這次工作裡'); continue; }
      if (!rec.完成[k] && !gigToday(st, world, name) && WORK_SKILLS[act]?.includes(skill)) { reject('這段時間的行程會算，不重複加'); continue; }
      const hours = Math.min(Math.round(points) * STORY.hours, STORY.max - rec.加練, 10 - rec.時數);
      if (hours <= 0) { reject('今天練夠了，再練沒有效果'); continue; }
      rec.加練 += hours;
      applied.push(...doWork(st, world, name, '加練', hours, { skills: [skill] }));
    }
    return { applied, rejected };
  }

  // ---------- 快捷按鈕（QR）：照今天的行程產生，不花 API ----------
  // 每種工作：[按鈕上的字, 送給 AI 的說法]。送出去的只寫「去看」，不寫成已經做完
  const QR_TEXT = { 舞蹈練習: [n => `陪${n}練舞`, '練舞'], 聲樂練習: [n => `陪${n}練唱`, '練唱'], 錄音: [n => `陪${n}錄音`, '錄音'], 綜藝錄影: [n => `陪${n}錄綜藝`, '錄綜藝'], 雜誌拍攝: [n => `探班${n}拍雜誌`, '拍雜誌'],
    直播: [n => `看${n}直播`, '直播'], 公司會議: [n => `和${n}開會`, '開會'], 舞台演出: [n => `看${n}演出`, '準備上台演出'], 創作: [n => `陪${n}創作`, '創作'] };
  // 今天還沒跑、現在還能執行的通告
  const waitingGigs = (st, world) => { const d = dateOf(st); return !d ? [] : list(world, '活動紀錄').filter(a => a.gigId && a.status === 'planned' && a.year === d.year && a.day === d.day && SM.Contracts?.controls(st, world, get(world, '通告紀錄', a.gigId)).execute); };
  function quickReplies(game) {
    const st = game?.state, world = game?.world || {}, date = st && dateOf(st);
    if (!date || st.世界.已結束) return [];
    const i = dayIdx(st), k = SLOTS.indexOf(st.世界.時段), out = [];
    // 今天的通告：時段到了才出現，晚上也有
    for (const a of waitingGigs(st, world)) {
      const gig = get(world, '通告紀錄', a.gigId), offer = (world.通告 || []).findIndex(x => x.id === a.gigId), names = a.members.join('、');
      if (offer < 0 || SLOTS.indexOf(a.slot) > SLOTS.indexOf(st.世界.時段)) continue;
      out.push({ kind: 'gig', gi: offer, members: [...a.members], act: gig.act, label: `陪${names}跑通告「${gig.n}」`, input: `我陪${names}去跑通告「${gig.n}」。` });
    }
    // 這個時段的行程：同一件工作的人合成一顆；做過的、休息和自由活動的、有通告的、被劇情帶去別處的不出現
    const activities = list(world, '活動紀錄').filter(a => !a.spot && a.year === date.year && a.day === date.day);
    const groups = new Map(), work = world.今日工作?.year === date.year && world.今日工作.day === date.day ? world.今日工作.成員 : {};
    for (const [name, m] of Object.entries(st.成員 || {})) {
      const songId = songAt(st, m, i, k), song = songId && !songIssue(world, songId, name) ? songOf(world, songId) : null, act = song ? '錄音' : baseAt(st, m, i, k), hours = slotLeft(st, world, name, k), key = (song ? songId : act) + '|' + hours;
      if (!hours || !has(QR_TEXT, act) || work[name]?.完成[k] || (+m.體力 === 0 && act !== '舞台演出')) continue;
      if (m.臨時地點 && m.臨時地點 !== ACT[act]) continue;
      if (activities.some(a => a.members?.includes(name) && (a.gigId ? a.status !== 'cancelled' : a.slot === st.世界.時段))) continue;
      if (!groups.has(key)) groups.set(key, { kind: 'work', act, hours, members: [], ...(song ? { songId, song: song.名 } : {}) });
      groups.get(key).members.push(name);
    }
    for (const g of groups.values()) {
      const names = g.members.join('、');
      out.push({ ...g, label: g.song ? `陪${names}錄《${g.song}》` : QR_TEXT[g.act][0](names), input: `我去${ACT[g.act] ? ACT[g.act].split('・').pop() : ''}看看${names}${g.song ? `錄《${g.song}》` : QR_TEXT[g.act][1]}的狀況。` });
    }
    return out;
  }
  // 劇情工作說好之後才付的錢：日子到了自動入帳，年底結清
  function collectDue(st, world, final) {
    const d = dateOf(st), due = (world?.待收款 || []).filter(x => final || x.year < d.year || x.day <= d.day);
    if (!due.length) return;
    for (const x of due) { st.公司.資金 += x.amount; world.本月收入 += x.amount; world.本月事件.push(`收到「${x.n}」的款項 $${x.amount}。`); }
    world.待收款 = world.待收款.filter(x => !due.includes(x));
  }
  // 待收款的日期：7月3日；超過今年就寫年底結清
  function dueText(st, x) {
    const months = dateOf(st).months, month = months.findIndex((n, i) => x.day <= through(months, i + 2));
    return month < 0 ? '年底結清' : `${month + 1}月${x.day - through(months, month + 1)}日`;
  }
  // 劇情裡提前收到清單上的錢：從待收款扣掉，不會到期再收一次
  function receiveDue(st, world, row, amount) {
    const got = Math.min(row.amount, Math.max(0, Math.round(amount))), before = st.公司.資金;
    row.amount -= got; st.公司.資金 += got; world.本月收入 += got; world.本月事件.push(`收到「${row.n}」的款項 $${got}。`);
    if (!row.amount) world.待收款 = world.待收款.filter(x => x !== row);
    return { path: '公司.資金', before, after: st.公司.資金, delta: got, reason: `「${row.n}」的待收款`, note: row.amount ? `還有 $${row.amount} 沒收` : '' };
  }
  const PAY_WORD = /酬勞|報酬|片酬|通告費|出場費|演出費|代言費|主持費|版稅|訂金|定金|頭款|尾款|餘款|工錢|薪酬/;
  // 劇情裡的公司收支：同一份工作的錢程式已經算過就不再加，其他收入和花費照算
  // owned：這回合由程式算錢的工作 [{ name, partner, members, amounts }]；text：玩家輸入和正文，用來核對大額
  function settleFunds(st, world, changes, owned, text) {
    const applied = [], rejected = [], squash = t => plainName(t).replace(/[，。、；：,.!！()（）-]/g, ''), said = SM.State.amountsIn(text);
    const about = (reason, x) => { const n = squash(x.name || x.n), p = squash(x.partner); return (n.length > 1 && reason.includes(n)) || (p.length > 1 && PAY_WORD.test(reason) && reason.includes(p)); };
    // 拿掉人名和常見字之後什麼都不剩，就只是在講這份工作的錢
    const bare = (reason, x) => { let rest = reason; for (const n of x.members || []) rest = rest.replaceAll(n, ''); return !rest.replace(new RegExp(PAY_WORD.source, 'g'), '').replace(/收入|收到|領到|拿到|支付|付款|付清|結清|入帳|匯款|匯入|工作|臨時|本次|這次|今天|當場|現場|通告|節目|公司|成員|完成|演出|錄影|綜藝|代言|商演|音樂|電視劇|電影|音樂劇|客串|合作方|對方|製作人|[的了和與及]/g, ''); };
    const run = (c, exact) => { const r = SM.State.applyChanges(st, [c], { numericDeltasOnly: true, exact }); Object.assign(st, r.state); applied.push(...r.applied); rejected.push(...r.rejected); };
    const small = [], rows = changes.map(c => ({ c, v: Number(c.value), reason: squash(String(c.reason || '')) }));
    for (const { c, v, reason } of rows.sort((a, b) => (b.v > 0) - (a.v > 0))) { // 先收再付
      if (c.op !== 'set' && v > 0) {
        if (owned.some(x => about(reason, x) || (PAY_WORD.test(reason) && x.amounts.includes(v) && !/昨天|前天|上次|上週|上個月|之前|先前|以前/.test(reason) && !(world.待收款 || []).some(d => about(reason, d))) || (PAY_WORD.test(reason) && bare(reason, x)))) { rejected.push({ change: c, why: '這份工作的錢由程式入帳，不重複加' }); continue; }
        const due = (world.待收款 || []).filter(x => about(reason, x)), same = due.length ? due : PAY_WORD.test(reason) ? (world.待收款 || []).filter(x => x.amount === v) : [];
        if (same.length) { applied.push(receiveDue(st, world, same.find(x => x.amount === v) || same[0], v)); continue; }
      }
      const exact = c.op !== 'set' && c.decided === true && Number.isFinite(v) && Math.abs(v) > 100000 && said.has(Math.abs(v));
      if (!exact) { small.push(c); continue; }
      if (v < 0 && st.公司.資金 + v < 0) { rejected.push({ change: c, why: `公司資金只有 $${st.公司.資金}，付不出來，這筆沒有扣` }); continue; }
      run(c, true);
    }
    if (small.length) { const r = SM.State.applyChanges(st, small, { numericDeltasOnly: true }); Object.assign(st, r.state); applied.push(...r.applied); rejected.push(...r.rejected); }
    return { applied, rejected };
  }
  function nextDate(st, label, world) {
    const w = st.世界;
    if (w.已結束) return boundary(st, '本年度已結束');
    const date = dateOf(st);
    if (!date) return boundary(st, label, fail('pending', '舊存檔的日期需要確認'));
    if (w.目前活動?.status === 'running') return boundary(st, label, fail('pending', '請先完成或撤回進行中的活動'));
    const monthEnded = date.date === date.months[date.month - 1];
    const yearEnded = monthEnded && date.month === 12;
    // 正式月曆還沒定：先用暫定月曆（一個月 4 週）走到年底，年底一樣可以結算、頒獎
    if (yearEnded && date.year !== 1) return boundary(st, label, fail('pending', '舊存檔已越過第一年，年度結算需確認'));
    closeDay(st, world);
    collectDue(st, world, yearEnded);
    clearTempPlaces(st);
    if (yearEnded) {
      writeDate(w, date);
      w.已結束 = true;
      w.時段 = SLOTS[SLOTS.length - 1];
    } else {
      writeDate(w, { ...date, month: monthEnded ? date.month + 1 : date.month,
        date: monthEnded ? 1 : date.date + 1, day: date.day + 1 });
      w.時段 = SLOTS[0];
      sleep(st);
    }
    if (monthEnded) w.最近結束月份 = { year: date.year, month: date.month };
    return boundary(st, label, { monthEnded, yearEnded,
      endedMonth: monthEnded ? date.month : null, endedYear: monthEnded ? date.year : null });
  }

  function nextDay(st, world) { return nextDate(st, '+1 天', world).monthEnded; }

  function nextSlot(st, world) {
    const w = st.世界;
    const i = SLOTS.indexOf(w.時段);
    if (i === SLOTS.length - 1) return nextDate(st, '+半天，進入隔天', world);
    if (i < 0) return boundary(st, '時間未變', fail('invalid', '目前時段無效'));
    settleSlot(st, world, i);
    w.時段 = SLOTS[i + 1];
    clearTempPlaces(st);
    return boundary(st, '+半天');
  }

  // judgeTime 優先；實際活動小時由活動紀錄提供，和時段推進分開。
  function advance(st, world, speed, judgeTime, afterGig = false) {
    if (pendingMonth(world))return boundary(st,'月底待處理',fail('pending','請先完成月底後續工作'));
    if (st.世界.已結束) return boundary(st, '本年度已結束');
    const date = dateOf(st);
    if (!date) return boundary(st, '時間未變', fail('pending', '舊存檔的日期需要確認'));
    if (st.世界.目前活動?.status === 'running') return boundary(st, '時間未變', fail('pending', '請先完成或撤回進行中的活動'));
    const expired=SM.Contracts?.settleExpired(st,world);if(expired&&!expired.ok)return boundary(st,'危機待結算',{...fail('pending',expired.error),contractDue:true});
    const tick = (world.刻 || 0) + 1;
    let outcome;
    const jumpDay=judgeTime==='隔天'||(judgeTime!=='下一個時段'&&judgeTime!=='不變'&&speed==='快速')||st.世界.時段==='晚上';
    const moving=judgeTime!=='不變'&&!(judgeTime!=='隔天'&&judgeTime!=='下一個時段'&&speed==='細膩'&&tick%2);
    // 今天還有通告沒跑：時間不會自己跳到隔天害人缺席。先停在下一場通告的時段，晚上就等玩家去跑或按「結束今天」
    const waiting=moving?waitingGigs(st,world):[],now=SLOTS.indexOf(st.世界.時段);
    if(waiting.length&&((afterGig&&waiting.some(a=>a.slot===st.世界.時段))||(jumpDay&&now===SLOTS.length-1)))return boundary(st,'今天還有通告沒跑，時間先停在'+st.世界.時段,{gigWait:true});
    if(waiting.length&&jumpDay){
      const later=waiting.map(a=>SLOTS.indexOf(a.slot)).filter(k=>k>now),to=later.length?Math.min(...later):now+1;
      let moved;while(SLOTS.indexOf(st.世界.時段)<to)moved=nextSlot(st,world);
      writeDate(st.世界,dateOf(st));world.刻=tick;
      return {...moved,label:'今天還有通告沒跑，先到'+st.世界.時段,gigWait:true};
    }
    if(moving&&jumpDay){
      const wait=prepareDayEnd(st,world);if(wait)return wait;
    }
    if (judgeTime === '不變') outcome = boundary(st, '不變');
    else if (judgeTime === '隔天' || (judgeTime !== '下一個時段' && speed === '快速')) outcome = nextDate(st, '+1 天', world);
    else if (judgeTime !== '下一個時段' && speed === '細膩' && tick % 2) outcome = boundary(st, '+2 小時');
    else outcome = nextSlot(st, world);
    if (outcome.ok) {
      if (!st.世界.已結束) writeDate(st.世界, dateOf(st));
      world.刻 = tick;
    }
    return outcome;
  }
  function prepareDayEnd(st,world){
    const d=dateOf(st);if(!world||!d||st.世界.已結束||st.世界.目前活動?.status==='running')return null;
    SM.Contracts?.markMissed(st,world,true);
    // 跨月保留完整期限；款項記在實際結算日所在月份。年底最後一天結清未決事件。
    const auto=SM.Contracts?.settleExpired(st,world,{closing:true,final:d.month===12&&d.date===d.months[11]});
    if(auto&&!auto.ok)return boundary(st,'危機待結算',{...fail('pending',auto.error),contractDue:true});
    return null;
  }
  function endDay(st,world) { if(pendingMonth(world))return boundary(st,'月底待處理',fail('pending','請先完成月底後續工作'));return prepareDayEnd(st,world)||nextDate(st,'結束今天',world); }

  // ---------- 地點與在場成員 ----------
  // 晚上：有通告或有排行程的成員看得到在哪；其他人行程結束，地點不固定（地圖不顯示，劇情可合理安排）
  const NIGHT_FREE = '晚上行程結束・地點不固定';
  const locOf = (st, name) => {
    const moved = st.成員?.[name]?.臨時地點;
    if (moved && has(LOC, moved)) return moved; // 劇情把他帶到這裡了
    const act = actOf(st, name);
    if (st.世界?.時段 === '晚上') {
      const date = dateOf(st);
      const gig = Object.values(st.世界.通告行程 || {}).find(x => date && !x.dateNeedsReview && x.year === date.year && x.day === date.day && (x.member === name || x.members?.includes(name)) && !!x);
      if (gig || act === FREE || !act) return gig?.slot === '晚上' ? ACT[gig.act] || DORM : NIGHT_FREE;
    }
    return act === '創作' || act === FREE ? FREE_PLACE : ACT[act] || DORM;
  };
  const membersAt = (st, loc) => Object.keys(st.成員 || {}).filter(n => locOf(st, n) === loc);
  // 現在誰在場（團員和其他角色同一份名單）：最新一回合判定記下的名單，地點還一樣就用它；
  // 換了地點、舊存檔或還沒有回合時，退回照行程算的團員。地圖和通告照舊用 membersAt。
  function presentNow(game) {
    const st = game?.state || {}, loc = st.世界?.目前地點 || '';
    const scheduled = membersAt(st, loc);
    const rec = (game?.turns || []).filter(t => t.status === 'done').at(-1)?.present;
    if (!rec || !Array.isArray(rec.who) || rec.loc !== loc) return { who: scheduled, focus: scheduled[0] || '', fromTurn: false, scheduled };
    const known = n => has(st.成員, n) || has(st.角色, n);
    const who = rec.who.filter(known);
    return { who, focus: who.includes(rec.focus) ? rec.focus : who[0] || '', fromTurn: true, scheduled };
  }
  // 給 AI 的在場名單：判定記下的角色，加上照行程應該在這裡的團員
  const presentForPrompt = game => { const p = presentNow(game); return [...new Set([...p.scheduled, ...p.who])]; };
  const actOf = (st, name) => {
    const member = has(st.成員, name) ? st.成員[name] : null;
    const date = dateOf(st);
    const assignment = Object.values(st.世界.通告行程 || {}).find(x => date && !x.dateNeedsReview && x.year === date.year && x.day === date.day && (x.member === name || x.members?.includes(name)));
    return assignment ? assignment.act : actAt(st, member, dayIdx(st), SLOTS.indexOf(st.世界.時段));
  };

  // ---------- 排行 ----------
  const myScore = st => influence(st.團體.粉絲, st.團體.人氣, st.團體.口碑);
  // 排行榜：分數超過榜上最後一團才上榜（暫定）。沒上榜時，自己那一行放最後並標 unranked
  function ranking(st, world) {
    const rows = world.對手.map(([name, fans, company, popularity, reputation]) => ({ name, fans, score: influence(fans, popularity, reputation), company: company || '', me: false })).sort((a, b) => b.score - a.score);
    const me = { name: st.團體.團名 || '你的團', fans: st.團體.粉絲, score: myScore(st), company: st.公司?.名稱 || '', me: true };
    const cutoff = rows.length ? rows[rows.length - 1].score : -Infinity;
    if (me.score <= cutoff) return [...rows, { ...me, unranked: true, gap: cutoff - me.score + 1 }];
    return [...rows, me].sort((a, b) => b.score - a.score);
  }
  const myRank = (st, world) => { const rows = ranking(st, world), i = rows.findIndex(r => r.me); return rows[i].unranked ? null : i + 1; };
  const rankText = rank => Number.isInteger(rank) ? '#' + rank : '未上榜';

  // ---------- 對手消息與每月變化 ----------
  const ymd = x => (x.y || 0) * 10000 + (x.m || 0) * 100 + (x.d || 0);
  const weighted = table => { let n = Math.random() * table.reduce((sum, [, w]) => sum + w, 0); for (const [value, w] of table) if ((n -= w) < 0) return value; return table.at(-1)[0]; };
  // 排一個月的對手動態。同一團一個月最多一件負面
  function planRivals(st, world, year, month, comeback = [], from = 2) {
    const date = dateOf(st), days = date?.months[month - 1];
    if (!days || !Array.isArray(world.對手)) return;
    const plan = (world.對手行程 ||= []), used = new Set();
    if (plan.some(x => x.y === year && x.m === month)) return;
    const news = rivalNews({ world }), before = month === 1 ? { y: year - 1, m: 12 } : { y: year, m: month - 1 };
    const draw = (name, level) => {
      const recent = new Set(plan.filter(x => x.團 === name).slice(-3).map(x => x.內容));
      const pool = (level === '好' ? [...RIVAL_EVENTS.好, ...RIVAL_EVENTS.普通] : RIVAL_EVENTS[level]).filter(t => !used.has(t) && !recent.has(`${name} ${t}`));
      if (!pool.length) return null;
      const text = U.pick(pool); used.add(text);
      return { 內容: `${name} ${text}`, 程度: level === '回歸' || RIVAL_EVENTS.普通.includes(text) ? '普通' : level }; // 回歸是既定行程，不算好消息，也不會因為炎上取消
    };
    for (const [name] of world.對手) {
      const back = comeback.includes(name), hurt = news.some(x => x.團 === name && x.公開 && x.程度 === '大炎上' && x.y === before.y && x.m === before.m);
      const count = Math.max(back ? 1 : 0, weighted(RIVAL_COUNT)), first = Math.min(days, Math.max(1, from));
      const slots = Array.from({ length: days - first + 1 }, (_, i) => first + i);
      let bad = false;
      for (let i = 0; i < count && slots.length; i++) {
        let level = back && i === 0 ? '回歸' : weighted(RIVAL_TONE);
        if (RIVAL_LEVELS.indexOf(level) >= 2 && bad) level = '好';
        if (level === '好' && hurt) level = '普通'; // 上個月大炎上：這個月不排好消息
        const event = draw(name, level);
        if (!event) continue;
        if (RIVAL_LEVELS.indexOf(event.程度) >= 2) bad = true;
        const d = slots.splice(Math.floor(Math.random() * slots.length), 1)[0];
        plan.push({ id: U.uid('plan'), 團: name, ...event, y: year, m: month, d, 狀態: '' });
      }
    }
  }
  // 日子到了才公開。出事之後（中、大炎上）原本排好的好消息取消；劇情和小手機發生的事優先
  function publishRivals(st, world, until) {
    const date = until || dateOf(st);
    if (!date || !Array.isArray(world?.對手) || !world.對手.length) return;
    if (!world.對手行程) { if (st.世界.已結束) return; planRivals(st, world, date.year, date.month, st.世界.本月回歸 || [], Math.max(2, date.date)); }
    const now = date.year * 10000 + date.month * 100 + date.date;
    const due = (world.對手行程 || []).filter(x => !x.狀態 && ymd(x) <= now).sort((a, b) => ymd(a) - ymd(b));
    for (const item of due) {
      const trouble = item.程度 === '好' && rivalNews({ world }).some(x => x.團 === item.團 && x.公開 && ['中炎上', '大炎上'].includes(x.程度) && x.y === item.y && x.m === item.m && ymd(x) <= ymd(item));
      item.狀態 = trouble ? '取消' : '公開';
    }
  }
  // 回歸延期（少數）：本月要回歸的團爆大炎上、又還沒開始打歌，20% 延一個月；劇情自己寫了延期就直接照辦（told）
  const DELAY_CHANCE = 0.2;
  function delayComeback(st, world, entry, told) {
    const date = dateOf(st), name = entry.團, list = st.世界.本月回歸;
    if (!date || !Array.isArray(list) || !list.includes(name)) return false;
    const isBack = x => x.團 === name && x.y === date.year && x.m === date.month && RIVAL_EVENTS.回歸.some(text => x.內容 === `${name} ${text}`);
    const started = (world.對手行程 || []).some(x => isBack(x) && x.狀態 === '公開' && !x.內容.includes('預告'));
    const delayed = (world.回歸延期 ||= []);
    if (!told && (started || delayed.some(x => x.團 === name) || Math.random() >= DELAY_CHANCE)) return false;
    st.世界.本月回歸 = list.filter(x => x !== name);
    for (const item of world.對手行程 || []) if (isBack(item) && !item.狀態) item.狀態 = '取消';
    // 延到隔年就當作今年不回歸
    world.回歸延期 = [...delayed.filter(x => x.團 !== name), { 團: name, y: date.year, m: date.month + 1 }];
    if (told) entry.延期 = true;
    else world.對手紀錄.push({ id: U.uid('rival'), 團: name, 內容: `${name} 宣布回歸延期。`, 公開: true, 來源: '市場消息', 日期: timeText(st), turnId: entry.turnId, y: date.year, m: date.month, d: date.date, 程度: '普通', about: entry.id, 延期: true });
    return true;
  }
  // 月報用：每團最多兩件，劇情發生的優先，再來是小手機，最後才是排好的
  function rivalMonthNews(world, year, month) {
    const rank = { 劇情: 0, 小手機: 1 }, rows = rivalNews({ world }).filter(x => x.公開 && x.y === year && x.m === month);
    return (world.對手 || []).map(([name]) => ({ 團: name, 消息: rows.filter(x => x.團 === name)
      .sort((a, b) => (b.延期 === true) - (a.延期 === true) || (rank[a.來源] ?? 2) - (rank[b.來源] ?? 2) || RIVAL_LEVELS.indexOf(b.程度) - RIVAL_LEVELS.indexOf(a.程度)).slice(0, 2)
      .sort((a, b) => ymd(a) - ymd(b) || !!a.about - !!b.about).map(x => ({ 內容: x.內容, d: x.d, 程度: x.程度 || '' })) }));
  }
  // 劇情裡的對手消息由判定 AI 回報（rivals 欄位）。公開的才影響成績，業內消息只當背景
  function addRivalNews(st, world, list, turnId = '') {
    if (!Array.isArray(list)) return [];
    const names = new Set(world.對手.map(row => row[0])), added = [];
    for (const item of list.slice(0, 5)) {
      const text = U.isObj(item) && typeof item.text === 'string' ? item.text.trim().slice(0, 200) : '';
      if (!text || !names.has(item.group)) continue;
      const entry = { id: U.uid('rival'), 團: item.group, 內容: text, 公開: item.public === true, 來源: '劇情', 日期: timeText(st), turnId };
      const day = dateOf(st);
      if (day) Object.assign(entry, { y: day.year, m: day.month, d: day.date });
      if (RIVAL_LEVELS.includes(item.level)) entry.程度 = item.level;
      // 同一個月只在第一次爆大炎上時抽一次延期
      const first = entry.程度 === '大炎上' && !(world.對手紀錄 || []).some(x => x.團 === entry.團 && x.公開 && x.程度 === '大炎上' && x.y === entry.y && x.m === entry.m);
      (world.對手紀錄 ||= []).push(entry); added.push(entry);
      if (entry.公開 && (item.delay === true || first)) delayComeback(st, world, entry, item.delay === true);
      recordRivalAward(world,entry,item,st.世界.年);
    }
    return added;
  }
  // 全部對手消息：劇情記下的，加上小手機公開內容提到的（刪掉的貼文不算）
  function rivalNews(game) {
    const planned = (game.world.對手行程 || []).filter(x => x.狀態 === '公開').map(({ 狀態, ...x }) => ({ ...x, 公開: true, 來源: '市場消息', 日期: `${yearText(x.y)} · ${monthText(x.m)} · ${x.d}日` }));
    return [...(game.world.對手紀錄 || []).map(item => ({ ...item })), ...planned, ...(SM.Phone?.rivalMentions ? SM.Phone.rivalMentions(game.world) : [])];
  }
  // 僅接收本次尚未結算的消息。未公開內容供理解背景，不能併入公開聲量。
  function rivalEvidence(news, name) {
    const rows = news.filter(item => item.團 === name);
    const published = rows.filter(item => item.公開 === true);
    return {
      團: name,
      公開消息: published.slice(-6).map(item => `${item.程度 ? `（${item.程度}${item.about ? '・後續' : ''}）` : ''}${String(item.內容).slice(0, 160)}`),
      公開消息總數: published.filter(item => !item.about).length, // 後續跟原本那件事算同一件
      業內消息: rows.filter(item => item.公開 !== true).slice(-2).map(item => String(item.內容).slice(0, 100))
    };
  }
  // 上個月的中、大炎上：已經算過分，只讓判定 AI 知道風波可能還在
  function lastTrouble(world, name, year, month) {
    const y = month === 1 ? year - 1 : year, m = month === 1 ? 12 : month - 1;
    const settled = new Set(world.對手已結算 || []);
    return rivalNews({ world }).filter(x => x.團 === name && x.公開 && ['中炎上', '大炎上'].includes(x.程度) && settled.has(x.id) && x.y === y && x.m === m)
      .slice(-3).map(x => `（${x.程度}${x.about ? '・後續' : ''}）${String(x.內容).slice(0, 100)}`);
  }
  // 月報後判定 AI 決定各團變化；程式只收範圍內的數字（粉絲單月最多 ±30%，人氣、口碑最多 ±10）
  function rivalMonth(world, list) {
    if (!Array.isArray(list)) return [];
    const int = v => Number.isFinite(+v) ? Math.round(+v) : 0, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const applied = [];
    for (const item of list) {
      const row = U.isObj(item) && world.對手.find(r => r[0] === item.group);
      if (!row || applied.some(a => a.團 === row[0])) continue;
      const cap = Math.round(row[1] * 0.3);
      const fans = clamp(int(item.fans), -cap, cap), pop = clamp(int(item.popularity), -10, 10), rep = clamp(int(item.reputation), -10, 10);
      row[1] = Math.max(0, row[1] + fans);
      if (row.length >= 5) { row[3] = clamp(row[3] + pop, 0, 100); row[4] = clamp(row[4] + rep, 0, 100); }
      applied.push({ 團: row[0], 粉絲: fans, 人氣: row.length >= 5 ? pop : 0, 口碑: row.length >= 5 ? rep : 0, 原因: typeof item.reason === 'string' ? item.reason.trim().slice(0, 120) : '' });
    }
    return applied;
  }

  // ---------- 活動與通告 ----------
  const fail = (status, reason) => ({ ok: false, status, reason, error: reason, applied: [], rejected: [], warnings: [] });
  const success = (state, world, data = {}) => ({ ok: true, status: 'ok', state, world, applied: [], rejected: [], warnings: [], ...data });
  const ledger = (world, key) => world[key] || {};
  const list = (world, key) => Object.values(ledger(world, key));
  const get = (world, key, id) => has(world[key], id) ? world[key][id] : null;
  const put = (world, key, entry) => { (world[key] ||= {})[entry.id] = entry; };
  const newId = (world, key, prefix) => {
    let id;
    do { id = U.uid(prefix); } while (has(world[key], id) || world.通告?.some(g => g.id === id));
    return id;
  };
  const demoGigs = (st, skip = []) => { // 沒給 st 就是整個通告庫；skip：不要抽到的名稱
    let list = GIGS;
    if (st) { // 先抽一個目前最高等級的，其他從剩下的隨機抽
      const { count, pay, grades } = gigLimit(st), pool = GIGS.filter(g => grades.includes(g.g) && g.pay <= pay && !skip.some(n => g.n.includes(n)));
      const best = pool.filter(g => g.g === grades[0]), first = best.length ? [U.pick(best)] : [];
      list = [...first, ...U.pickSome(pool.filter(g => !first.includes(g)), count - first.length, count - first.length)];
    }
    return list.map(g => ({ ...g, act: GIG_ACT[g.type], id: U.uid('gig'), done: '', status: 'offered' }));
  };

  function workCheck(st, world, member, type, partnerId, gigId) {
    if (type === '休息') return { allowed: true, status: 'ok' };
    const performer = st.成員[member];
    const rule = typeof SM.State?.checkWork === 'function' ?
      SM.State.checkWork(U.clone(st), member, type) : null;
    if (partnerId && SM.Contracts?.blocked(st,world,member,partnerId,gigId)) return {allowed:false,status:'invalid',reason:'此成員目前被該合作方限期封殺'};
    if (partnerId && list(world, '事件紀錄').some(e =>
      e.type === '封殺' && e.status === 'settled' && e.member === member && e.partnerId === partnerId)) {
      return { allowed: false, status: 'invalid', reason: '此成員目前被該合作方封殺' };
    }
    // 尚未載入 A 時，仍阻擋已明定門檻；其餘請求等 A 驗證。
    return rule || { allowed: false, status: 'pending', reason: '等待 Part A 工作資格接口' };
  }

  function checkActivity(st, world, request) {
    if (!request || st.世界.已結束) return fail('invalid', '活動請求無效或年度已結束');
    const date = dateOf(st);
    if (!date) return fail('pending', '目前日期待確認');
    const { type, members, hours, gigId } = request;
    const slot = request.slot ?? st.世界.時段;
    if (!Array.isArray(members) || members.length === 0 || new Set(members).size !== members.length ||
        members.some(name => typeof name !== 'string' || !has(st.成員, name))) return fail('invalid', '請選擇有效且不重複的成員');
    if (!Number.isFinite(hours) || hours <= 0) return fail('invalid', '請填入正數的實際時長');
    if (!Number.isSafeInteger(hours * 2)) return fail('pending', '時間最小單位是半小時');
    if (hours > 24) return fail('pending', '跨日活動待確認');
    if ((request.day != null && request.day !== date.day) || !SLOTS.includes(slot) || slot !== st.世界.時段) {
      return fail('invalid', '只能開始目前日期與時段的活動');
    }
    const gig = gigId == null ? null : get(world, '通告紀錄', gigId);
    const planned = gig && get(world, '活動紀錄', gig.activityId);
    if (gigId != null) {
      if (!gig || !planned || planned.dateNeedsReview || SM.Contracts?.attendance(st,world,gig) || gig.status !== 'accepted' || planned.status !== 'planned') return fail('invalid', '通告尚未接取、已執行或無有效指派');
      if (planned.year !== date.year || planned.day !== date.day || type !== planned.type ||
          (request.officialShow != null && request.officialShow !== planned.officialShow) || members.some(name => !planned.members.includes(name))) {
        return fail('invalid', '通告的日期、類型或成員與指派不符');
      }
      if (!planned.type) return fail('pending', '通告的活動類型映射待確認');
    } else if (type === '錄音' && request.officialShow !== true) {
      const why = members.map(name => songIssue(world, request.songId, name)).find(Boolean);
      if (why) return fail('invalid', why);
    } else if (!PLAN_ACTS.includes(type) || request.officialShow === true) {
      return fail('invalid', has(ACT, type) ? '這種工作要先有通告' : '未知的活動類型或缺少正式通告');
    }
    const eligibility = [];
    for (const member of members) {
      const rule = workCheck(st, world, member, type, gig?.partnerId,gigId);
      if (rule.allowed !== true) return fail(rule.status === 'pending' ? 'pending' : 'invalid', member + '：' + (rule.reason || '目前不能工作'));
      eligibility.push({ member, status: rule.status, reason: rule.reason || '' });
    }
    const activities = list(world, '活動紀錄');
    if (activities.some(x => x.status === 'running')) return fail('pending', '請先完成或撤回進行中的活動');
    // 臨時工作只占實際做的時間，不和當天其他行程互斥
    const sameDay = planned?.spot ? [] : activities.filter(x => !x.spot && x.year === date.year && x.day === date.day &&
      x.members.some(name => members.includes(name)) && x.id !== planned?.id);
    if (sameDay.some(x => x.status === 'planned' && x.gigId && type !== '休息')) {
      return fail('invalid', '成員當天已有通告指派');
    }
    if (!planned?.spot && activities.some(x => x.status === 'cancelled' && x.year === date.year && x.day === date.day &&
        x.type === type && x.members.some(name => members.includes(name)))) return fail('invalid', '當日這項行程已取消，改期方式待確認');
    // 一般行程分三個時段，同一天不同時段可以做同一種工作；有通告的照舊
    if (sameDay.some(x => x.status === 'settled' && (x.slot === slot || (x.type === type && (x.gigId || gigId))))) {
      return fail('duplicate', '成員已結算同一時段或同日同類活動；拆分活動規則待確認');
    }
    return { ok: true, status: 'ok', date, slot, planned, eligibility };
  }

  function beginActivity(st, world, request) {
    const check = checkActivity(st, world, request);
    if (!check.ok) return check;
    const { date, slot, planned } = check;
    if (planned && planned.members.length !== request.members.length) return fail('invalid', '通告必須由所有已指派成員執行');
    const state = U.clone(st), nextWorld = U.clone(world), arrive = planned && get(world, '通告紀錄', planned.gigId)?.開始時段 || slot; // 跨回合做的，看開始的時段算不算遲到
    writeDate(state.世界, date);
    const activity = {
      ...planned, id: planned?.id || newId(nextWorld, '活動紀錄', 'activity'),
      type: request.type, members: [...request.members], hours: request.hours, year: date.year,
      day: date.day, slot, status: 'running', ...(!planned && request.songId ? { songId: request.songId } : {})
    };
    if(planned&&SLOTS.indexOf(arrive)>SLOTS.indexOf(planned.slot)){
      const gig=get(nextWorld,'通告紀錄',planned.gigId);
      if(gig?.contract&&!Object.keys(gig.contract.late||{}).length){
        // 先保留既有15%預設遲到扣款及B級上限，正式完成後才開放危機協商差額。
        const attendance={type:'遲到',status:'running',year:date.year,day:date.day,slot:planned.slot,actualSlot:arrive,members:[...activity.members]};
        for(const n of activity.members)(gig.contract.late||={})[n]={rate:15,id:'pending:'+gig.id};
        setGigStatus(nextWorld,gig.id,'accepted',{attendance,contract:gig.contract});
      }
    }
    put(nextWorld, '活動紀錄', activity);
    state.世界.目前活動 = U.clone(activity);
    return success(state, nextWorld, { activity });
  }

  function calculate(method, state, subject, assessment) {
    if (typeof SM.State?.[method] !== 'function') return fail('pending', '等待 Part A 數值接口');
    const result = SM.State[method](U.clone(state), U.clone(subject), U.clone(assessment));
    if (result?.ok === true && result.status === 'ok' && U.isObj(result.state) && U.isObj(result.state.世界)) return result;
    const status = ['invalid', 'duplicate', 'pending'].includes(result?.status) ? result.status : 'invalid';
    return { ...fail(status, result?.error || result?.reason || 'Part A 未回傳可提交的結果'),
      rejected: result?.rejected || [], warnings: result?.warnings || [] };
  }

  function setGigStatus(world, gigId, status, fields) {
    const gig = get(world, '通告紀錄', gigId);
    if (!gig) return;
    Object.assign(gig, { status, ...fields });
    const offer = world.通告.find(g => g.id === gigId);
    if (offer) Object.assign(offer, { status, ...fields });
  }

  function settleActivity(st, world, id, assessment) {
    const activity = get(world, '活動紀錄', id);
    if (!activity) return fail('invalid', '找不到活動 ID');
    if (activity.status === 'settled') return fail('duplicate', '此活動已結算');
    const date = dateOf(st);
    if (st.世界.已結束 || activity.status !== 'running' || st.世界.目前活動?.id !== id ||
        !date || activity.dateNeedsReview || date.year !== activity.year || date.day !== activity.day || st.世界.時段 !== activity.slot ||
        (assessment?.activityId != null && assessment.activityId !== id)) return fail('invalid', '活動未執行或判定與目前活動不符');
    // 直播：一天最多因為表現好直接加一次人氣，之後的場次改成慢慢累積
    const lives = activity.type === '直播' && !activity.officialShow, dayWork = world.今日工作?.year === date.year && world.今日工作.day === date.day ? world.今日工作.成員 : {}, liveMarks = {};
    if (lives) assessment = { ...assessment, members: (assessment.members || []).map(row => { liveMarks[row?.member] = row?.popularityScore; return row?.popularityScore > 7 && dayWork[row.member]?.直播加過 ? { ...row, popularityScore: 7 } : row; }) };
    const result = calculate('calculateActivity', st, activity, assessment);
    if (!result.ok) return result;
    const nextWorld = U.clone(world), state = result.state;
    const gig = get(world, '通告紀錄', activity.gigId);
    // 能力：和行程表同一條公式，用評分決定效率；通告的評級、付款、人氣照舊
    const grown = [];
    for (const name of activity.members) {
      const row = assessment.members.find(r => r.member === name) || {}, scores = row.scores || {}, base = WORK_SKILLS[activity.type] || [], own = Object.keys(scores).length ? Object.keys(scores) : base;
      const marks = Object.fromEntries(own.map(k => [k, scores[k] ?? row.contractScores?.[k]])), rec = todayWork(state, nextWorld, name), hours = activity.hours;
      const up = lives && row.popularityScore > 7, mark = liveMarks[name];
      if (up) rec.直播加過 = true;
      if (activity.type !== '休息') grown.push(...doWork(state, nextWorld, name, activity.type, hours, { skills: own, marks, watched: !lives || up || mark < 6, live: lives && mark ? rowAt(MARK_RATE, mark)[1] : 1, songId: activity.songId || '', tired: st.成員[name] }));
      if (activity.spot) { // 臨時工作：用掉幾小時就扣幾小時，剩下的時間照原本的行程做
        const used = rec.占用 ||= [0, 0, 0];
        for (let k = SLOTS.indexOf(activity.slot), left = hours; k < SLOTS.length && left > 0; k++) { const take = Math.min(left, SLOT_HOURS[k] - used[k]); used[k] += take; left -= take; }
      } else rec.完成[SLOTS.indexOf(activity.slot)] = true;
    }
    const completed = { ...activity, status: 'settled',
      performance: assessment.members.map(row=>({member:row.member,scores:U.clone(row.scores||{}),...(Number.isInteger(row.showPopularity)?{exposure:row.showPopularity}:{})})) };
    const notes = ['創作', '錄音'].includes(activity.type) && !gig ? activity.members.map(n => [n, todayWork(state, nextWorld, n).紀錄.at(-1)?.備註]).filter(x => x[1]) : [];
    if (notes.length) completed.notes = notes.map(([n, t]) => `${n}：${t}`);
    const rating = assessment.awardEvidence;
    if (gig?.type === '代言' && valid100(rating?.brandBefore) && valid100(rating?.brandAfter))
      completed.brand = {before:rating.brandBefore,after:rating.brandAfter};
    if (activity.type === '錄音' && valid10(rating?.workScore)) // 創作看 world.歌曲，寫完才算一件
      completed.workScore = rating.workScore;
    if(gig?.type==='音樂'&&/OST|原聲帶|主題曲/i.test(gig.n||'')&&valid10(rating?.singingScore))completed.singingScore=rating.singingScore;
    if (gig?.programId && gig.episodeId) {
      if (!['good','normal','poor'].includes(assessment.showResult)) return fail('pending','固定綜藝需要 AI 判斷本集表現好／普通／不佳');
      completed.showResult = assessment.showResult;
    }
    put(nextWorld, '活動紀錄', completed);
    state.世界.目前活動 = null;
    let contractPayment=null;
    if(activity.gigId){
      setGigStatus(nextWorld,activity.gigId,'completed',{tailStatus:'pending'});
      const saved=get(nextWorld,'通告紀錄',activity.gigId);
      if(saved?.contract){contractPayment=SM.Contracts.pay(state,nextWorld,saved,completed,assessment);if(!contractPayment.ok)return contractPayment;completed.contractCompletion=contractPayment.result;if(saved.attendance?.status==='running')setGigStatus(nextWorld,saved.id,'completed',{attendance:{...saved.attendance,status:'pending'}});}
    }
    recordShowCompletion(state,nextWorld,completed,gig);
    return success(state, nextWorld, { activity: completed, applied: [...(result.applied||[]),...grown,...(contractPayment?.applied||[])], protectedPaths:contractPayment?['公司.資金']:[],
      rejected: result.rejected || [], warnings: result.warnings || [], incidents: result.incidents || [] });
  }

  // 舞台商演的地圖行程仍用 demo 的 act，能力判定使用演出類型。
  // 12/10：戲劇類分成電視劇、音樂劇、電影（暫定對應：電視劇／電影評表演，音樂劇算舞台演出）。舊存檔的「戲劇」照戲劇算。
  const DRAMA_GIGS = { 電視劇: '戲劇', 電影: '戲劇', 音樂劇: '舞台演出', 戲劇: '戲劇' };
  const DRAMA_ACT = { 電視劇: '電視劇拍攝', 電影: '電影拍攝', 音樂劇: '音樂劇演出', 戲劇: '電視劇拍攝' }; // 地圖上去哪裡：拍攝在攝影棚／影視片場、音樂劇在演出場館
  // 每種通告類型在地圖上的行程（AI 產生的通告照這個配，才接得起來）
  const GIG_ACT = { 綜藝: '綜藝錄影', 代言: '雜誌拍攝', 商演: '商演演出', 音樂: '錄音', 電視劇: '電視劇拍攝', 電影: '電影拍攝', 音樂劇: '音樂劇演出' };
  function gigActivityType(g) {
    if (has(DRAMA_GIGS, g.type)) return DRAMA_GIGS[g.type];
    if (g.type === '商演') return '演出'; // 數值核心沒有「商演」這種活動，照演出結算（評歌唱／表演／魅力）
    if (g.type === '綜藝' && g.act === '綜藝錄影') return '綜藝錄影';
    if (g.type === '代言' && g.act === '雜誌拍攝') return '雜誌拍攝';
    if (g.type === '音樂' && g.act === '錄音') return '錄音';
    return null;
  }

  // 12/10：通告有固定日期和時段，玩家不選日期；接下後那天的行程由通告霸佔（行程表一天一格，地圖顯示通告的地點）
  function gigPassed(st, gig) {
    const date = dateOf(st);
    if (!date || !Number.isInteger(gig.day) || !SLOTS.includes(gig.slot)) return true;
    if (gig.year !== date.year) return gig.year < date.year;
    return gig.day < date.day || (gig.day === date.day && SLOTS.indexOf(gig.slot) < SLOTS.indexOf(st.世界.時段));
  }
  // 通告日期（年內第幾天）→ 畫面文字，例如「一月 第2週 週三 下午」
  function gigWhen(st, gig) {
    const date = dateOf(st);
    if (!date || gig.dateNeedsReview || !Number.isInteger(gig.day) || gig.day<1 || gig.day>through(date.months,13) || !SLOTS.includes(gig.slot)) return '日期待定';
    let m = 1;
    while (m < date.months.length && gig.day > through(date.months, m + 1)) m++;
    const inMonth = gig.day - through(date.months, m);
    const when = date.configured ? `${inMonth}日` : `第${Math.ceil(inMonth / DAYS.length)}週`;
    return `${gig.year && gig.year!==date.year ? yearText(gig.year)+' ' : ''}${monthText(m)} ${when} ${DAYS[(gig.day - 1) % DAYS.length]} ${gig.slot}`;
  }
  // 某天（年內第幾天）這位成員的通告：待跑、進行中、完成和缺席都算占掉整天，取消的不算
  function weekGig(st, world, name, day) {
    const d = dateOf(st), a = list(world, '活動紀錄').find(x => x.gigId && !x.spot && x.year === d?.year && x.day === day && x.status !== 'cancelled' && !x.dateNeedsReview && x.members?.includes(name));
    return a ? { name: get(world, '通告紀錄', a.gigId)?.n || a.type, slot: a.slot } : null;
  }
  // 共用正式通告行程；取消、替換、完成均以目前活動紀錄為準。
  function memberGigs(st,world,member) {
    const rows=[],activities=Object.values(world?.活動紀錄||{});
    for(const a of activities){
      if(!a?.gigId||!['planned','running'].includes(a.status)||!Array.isArray(a.members)||!a.members.includes(member))continue;
      const g=world.通告紀錄?.[a.gigId]||world.通告?.find(x=>x.id===a.gigId);
      if(!g||['cancelled','completed'].includes(g.status)||SM.Contracts?.attendance(st,world,g)?.type==='缺席')continue;
      rows.push({id:a.gigId,name:g.n||a.type,type:a.type,members:[...a.members],year:a.year,day:a.day,slot:a.slot,status:a.status,dateNeedsReview:!!a.dateNeedsReview});
    }
    // 舊檔只有通告行程時仍可顯示；有正式活動紀錄時不得讀回舊行程。
    for(const [id,a] of Object.entries(st.世界?.通告行程||{})){
      if(activities.some(x=>x?.gigId===id)||!((a.members||[a.member]).includes(member)))continue;
      const g=world.通告紀錄?.[id]||world.通告?.find(x=>x.id===id);
      if(g&&(['cancelled','completed'].includes(g.status)||SM.Contracts?.attendance(st,world,g)?.type==='缺席'))continue;
      rows.push({id,name:g?.n||a.act,type:a.act,members:[...(a.members||[a.member])],year:a.year,day:a.day,slot:a.slot,status:'planned',dateNeedsReview:!!a.dateNeedsReview});
    }
    return rows.sort((a,b)=>(a.year||0)-(b.year||0)||(a.day||0)-(b.day||0)||SLOTS.indexOf(a.slot)-SLOTS.indexOf(b.slot));
  }
  // 沒有日期（或日期不合理）的通告：AI 給的 week／weekday／slot 合理就用，不然在本月剩下的日子裡隨機排
  function fixGigDate(st, gig) {
    const date = dateOf(st);
    if (!date || !U.isObj(gig) || gig.done) return gig;
    if (Number.isInteger(gig.day) && SLOTS.includes(gig.slot) && Number.isInteger(gig.year)) return gig;
    const monthStart = through(date.months, date.month), monthEnd = monthStart + date.months[date.month - 1];
    const wd = DAYS.indexOf(gig.weekday), wk = Math.trunc(+gig.week);
    let day = wk >= 1 && wd >= 0 ? monthStart + (wk - 1) * DAYS.length + wd + 1 : null;
    let slot = SLOTS.includes(gig.slot) ? gig.slot : SLOTS[U.rand(0, SLOTS.length - 1)];
    const ok = d => d != null && d <= monthEnd && !gigPassed(st, { year: date.year, day: d, slot });
    if (!ok(day)) {
      if (date.day < monthEnd) day = U.rand(date.day + 1, monthEnd);
      else { day = date.day; slot = SLOTS[SLOTS.length - 1]; }
    }
    Object.assign(gig, { year: date.year, day, slot });
    delete gig.week; delete gig.weekday;
    return gig;
  }
  function fixGigDates(st, world) { (world.通告 || []).forEach(g => fixGigDate(st, g)); }

  // name：一位成員，或一起去的名單；酬勞是整場的，不會因為人多就變多
  function acceptGig(st, world, gi, name) {
    const offer = Number.isInteger(gi) && world.通告[gi];
    const invited = Array.isArray(offer?.invitedMembers) ? offer.invitedMembers : null;
    const picked = [name].flat(), members = invited || picked;
    if (!offer || st.世界.已結束 || !members.length || new Set(members).size !== members.length || members.some(n=>!has(st.成員,n)) || (invited && !picked.every(n => invited.includes(n)))) return fail('invalid', '通告或成員無效，或年度已結束');
    if (offer.done || (offer.id && get(world, '通告紀錄', offer.id))) return fail('duplicate', '這個通告已經接過了');
    const date = dateOf(st), type = gigActivityType(offer);
    if (!date || !type || !Number.isInteger(offer.day) || !SLOTS.includes(offer.slot)) return fail('pending', '通告日期或活動類型待確認');
    if (gigPassed(st, offer)) return fail('invalid', '通告時間已經過了');
    if (!Number.isSafeInteger(offer.pay) || offer.pay < 0) return fail('invalid', '報價無效');
    if(!SM.Contracts)return fail('pending','合約模組未載入');
    if(Array.isArray(offer.requiredMembers)&&offer.requiredMembers.some(n=>!members.includes(n)))return fail('invalid','合約指定成員必須出席');
    const meta = SM.Contracts.metadata(st,world,offer,members);
    const day = offer.day, weekday = (day - 1) % DAYS.length;
    if (day > through(date.months, 13)) return fail('invalid', '日期超出本年度');
    for (const member of members) {
      const rule = workCheck(st, world, member, type, meta.partnerId);
      if (!rule.allowed) return fail(rule.status === 'pending' ? 'pending' : 'invalid', member+'：'+(rule.reason || '目前不能接取通告'));
    }
    // 原本排的練習、休息等行程會被通告霸佔；只有同一天已經有別的通告或活動時不能接
    const taken = members.filter(n => list(world, '活動紀錄').some(a => !a.spot && a.year === date.year && a.day === day && a.status !== 'cancelled' && a.members.includes(n)));
    if (taken.length) return fail('invalid', taken.join('、') + '那天已經有別的通告或活動');
    if (!Number.isFinite(st.公司?.資金) || !Number.isFinite(world.本月收入)) return fail('invalid', '公司帳務資料無效');
    const state = U.clone(st), nextWorld = U.clone(world), nextOffer = nextWorld.通告[gi];
    writeDate(state.世界, date);
    const gigId = offer.id || newId(nextWorld, '通告紀錄', 'gig');
    const activity = { id: newId(nextWorld, '活動紀錄', 'activity'), type, members: [...members], year: date.year,
      day, hours: null, slot: offer.slot, status: 'planned', gigId, officialShow: true };
    const deposit = Number.isSafeInteger(offer.deposit) ? U.clamp(offer.deposit, 0, meta.contract.pay) : Math.round(meta.contract.pay * 0.3); // 劇情裡談好的訂金優先
    const label = members.join('、');
    Object.assign(nextOffer, { ...meta, id: gigId, done: label + '・' + DAYS[weekday], status: 'accepted' });
    put(nextWorld, '通告紀錄', { ...nextOffer, activityId: activity.id, member: members[0], members: [...members], day, year: date.year, slot: offer.slot,
      payment: { deposit, depositPaid: true, tailPaid: false }, tailStatus: 'pending' });
    SM.Contracts.accepted(nextWorld,get(nextWorld,'通告紀錄',gigId));
    put(nextWorld, '活動紀錄', activity);
    (state.世界.通告行程 ||= {})[gigId] = { member: members[0], members: [...members], day, year: date.year, slot: offer.slot, act: offer.act };
    state.公司.資金 += deposit;
    nextWorld.本月收入 += deposit;
    nextWorld.本月事件.push('接下通告「' + offer.n + '」（' + label + '，' + DAYS[weekday] + ' ' + offer.slot + '）。');
    return success(state, nextWorld, { deposit, activity });
  }

  function settleGigPayment(state, world, gigId) {
    const gig = get(world, '通告紀錄', gigId);
    if (gig?.payment?.tailPaid) return fail('duplicate', '尾款已入帳');
    if (!gig || gig.status !== 'completed' || !gig.payment?.depositPaid ||
        get(world, '活動紀錄', gig.activityId)?.status !== 'settled') return fail('invalid', '只有已完成的通告可結算尾款');
    return fail('pending','舊通告缺少已確認合約及完整評分，不補造歷史帳務；新通告於活動完成時自動結算');
  }

  // ---------- 劇情裡的工作：判定 AI 回報發生了什麼，程式記帳 ----------
  // result：談成（只有邀約）、接下（玩家答應了）、拒絕、完成。還在談、沒談成、只是想做就不回報
  // 錢：已有合約照合約；談妥多少就多少；沒談到金額才由 AI 估，AI 也沒給就用 spotPay
  const MAX_DEAL = 10000000;
  const money = v => v == null || v === '' || !Number.isFinite(+v) ? null : U.clamp(Math.round(+v), 0, MAX_DEAL);
  function spotPay(st, members) {
    const fame = Math.max(...members.map(n => +st.成員[n].人氣 || 0)), talk = +st.經紀人?.經紀能力?.談判;
    return Math.round((10000 + fame * fame * 10) * (Number.isFinite(talk) ? 0.8 + talk / 350 : 1) / 1000) * 1000;
  }
  const gradeFor = (st, members) => { const fame = Math.max(...members.map(n => +st.成員[n].人氣 || 0)); return fame >= 80 ? 'A' : fame >= 60 ? 'B' : fame >= 40 ? 'C' : 'D'; };
  const cut = (v, n) => typeof v === 'string' ? v.replace(/[《》「」\s]+/g, ' ').trim().slice(0, n) : '';
  const sameName = (a, b) => cut(a, 80).replace(/\s/g, '') === cut(b, 80).replace(/\s/g, '');
  const readMarks = (st, raw) => { // {"成員":分數} 或 ["成員"]
    const out = {};
    for (const [n, v] of Array.isArray(raw) ? raw.map(n => [n, 6]) : Object.entries(U.isObj(raw) ? raw : {})) if (has(st.成員, n)) out[n] = U.clamp(Math.round(Number(U.isObj(v) ? v.score : v)) || 6, 1, 10);
    return out;
  };
  // 同一個節目的不同集：第幾集、特別篇、宣傳直播這些字眼不一樣，就不是同一場
  const CN_NUM = '零一二三四五六七八九';
  const cnNum = t => /^\d+$/.test(t) ? +t : t.replace('兩', '二').split('十').reduce((sum, part, i, all) => sum + (all.length === 2 && i === 0 ? (part ? CN_NUM.indexOf(part) : 1) * 10 : part ? CN_NUM.indexOf(part) : 0), 0);
  const plainName = t => cut(t, 80).replace(/第\s*([\d零一二兩三四五六七八九十]+)\s*([集期回場])/g, (_, n) => `第${cnNum(n)}集`).replace(/\s/g, '');
  const episodeOf = t => [...plainName(t).matchAll(/第\d+集|特別篇|特輯|番外|幕後|宣傳|直播|預告/g)].map(m => m[0]).sort().join('|');
  const otherEpisode = (a, b) => { const x = episodeOf(a), y = episodeOf(b); return !!x && x !== y; };
  // 沒有編號時，用名稱、合作方、成員、日期、時段找。找不到或不只一場都不亂認
  function matchGig(st, world, raw, members) {
    const listed = [...world.通告.filter(g => !g.done), ...list(world, '通告紀錄')].filter(g => !g.spot && !['completed', 'cancelled'].includes(g.status)), id = String(raw.gigId || '');
    if (id) {
      const hit = listed.find(g => g.id === id);
      if (!hit) return fail('invalid', '找不到這場通告');
      return otherEpisode(raw.name, hit.n) ? fail('invalid', `劇情講的不是「${hit.n}」這一場`) : { ok: true, gig: hit };
    }
    if (!cut(raw.name, 40)) return { ok: true };
    const d = dateOf(st), who = g => g.members || g.invitedMembers;
    let rows = listed.filter(g => plainName(g.n) === plainName(raw.name) && (!raw.partner || !g.partner || sameName(g.partner, raw.partner)) && (!members.length || !who(g) || who(g).some(n => members.includes(n))));
    if (['完成', '進行中'].includes(raw.result)) rows = rows.filter(g => g.status === 'accepted' && g.year === d.year && g.day === d.day);
    if (rows.length > 1 && +raw.days > 0) rows = rows.filter(g => g.day === d.day + Math.trunc(+raw.days));
    if (rows.length > 1 && SLOTS.includes(raw.slot)) rows = rows.filter(g => g.slot === raw.slot);
    return rows.length > 1 ? fail('invalid', '有好幾場同名的通告，分不出是哪一場') : { ok: true, gig: rows[0] };
  }
  // 劇情裡的工作紀錄：存在 world.洽談紀錄，全部保留。沒有「結果」的還沒結束；有「開始時段」的正在做
  const TALK_DAYS = 14;
  const openTalks = world => (world?.洽談紀錄 || []).filter(t => !t.結果);
  const closeTalk = (world, id, result) => { const t = (world.洽談紀錄 || []).find(x => x.id === id); if (t) t.結果 = result; };
  // 這段文字有沒有講到這份工作：名稱或合作方有兩個字連著對上，或同時講到種類和成員
  function mentions(t, text) {
    const key = cut((t.n || '') + ' ' + (t.partner || ''), 120).replace(/節目|電視|電影|音樂|綜藝|代言|商演|廣告|邀約|工作|案子|公司|娛樂|影業|電台|電臺|[^\p{L}\p{N}]/gu, ' ');
    return key.split(' ').some(w => [...w].some((c, i, all) => i && text.includes(all[i - 1] + c))) || (!!t.type && text.includes(t.type) && (t.members || t.invitedMembers || []).some(n => text.includes(n)));
  }
  // 給判定 AI 的只挑最近談過的和這回合講到的，最多 8 份；其他留在紀錄裡
  function nearTalks(st, world, text) {
    const d = dateOf(st), rows = openTalks(world).reverse(), hit = rows.filter(t => mentions(t, text));
    return [...hit, ...rows.filter(t => !hit.includes(t) && d && t.year === d.year && d.day - t.day <= TALK_DAYS)].slice(0, 8);
  }
  // 判定沒填編號時，找是哪一份。不只一份就回傳 many，不亂認
  function findTalk(world, raw, members) {
    const talks = openTalks(world), id = String(raw.gigId || ''), doing = ['完成', '進行中'].includes(raw.result);
    if (id) return talks.find(t => t.id === id);
    const who = t => t.members || t.invitedMembers || [], meet = t => who(t).some(n => members.includes(n));
    if (cut(raw.name, 40)) {
      let rows = talks.filter(t => plainName(t.n) === plainName(raw.name));
      if (rows.length > 1 && raw.partner) rows = rows.filter(t => sameName(t.partner, raw.partner));
      if (rows.length > 1 && members.length) rows = rows.filter(meet);
      return rows.length > 1 ? { many: true } : rows[0];
    }
    const pool = doing ? talks.filter(t => t.開始時段) : [...talks, ...(world.通告 || []).filter(g => g.story && !g.done)];
    const rows = pool.filter(t => (raw.partner ? sameName(t.partner, raw.partner) : !raw.kind || t.type === raw.kind) && (!members.length || !who(t).length || meet(t)));
    return rows.length > 1 ? { many: true } : rows[0];
  }
  // 給判定 AI 的前文：還沒結束（或等玩家決定）的工作，附上次談到的那回合；其他時候只附上一回合結尾
  function talkContext(st, world, turns, text = '') {
    const done = (turns || []).filter(t => t.status === 'done' && t.narrative), last = done.at(-1);
    if (!last) return '';
    const doing = waitingGigs(st, world).map(a => get(world, '通告紀錄', a.gigId)).filter(g => g.開始時段);
    const works = [...nearTalks(st, world, text), ...(world.通告 || []).filter(g => g.story && !g.done), ...doing].filter(x => x.turn), hit = works.filter(x => mentions(x, text));
    const ids = (hit.length ? hit : works).map(x => x.turn);
    const talked = done.filter(t => ids.includes(t.id)).at(-1), show = t => `〔玩家〕${t.input || ''}\n〔正文〕${String(t.narrative).slice(-1500)}`;
    return '先前內容（已經結算過，只用來了解玩家在回應什麼）：\n' + [talked && show(talked), talked !== last && `〔上一回合結尾〕${String(last.narrative).slice(-400)}`].filter(Boolean).join('\n');
  }
  // 判定 AI 用的狀態名稱 → 程式內部的名稱
  const WORK_RESULT = { 洽談中: '洽談中', 已邀約: '談成', 已接受: '接下', 已取消: '拒絕', 已拒絕: '拒絕', 進行中: '進行中', 已完成: '完成', 談成: '談成', 接下: '接下', 拒絕: '拒絕', 完成: '完成' };
  // 回傳 null＝這回合沒有；{ ok:false }＝對不上；其他是整理好的資料
  function readStoryWork(st, world, input) {
    if (!U.isObj(input) || !has(WORK_RESULT, input.result)) return null;
    const raw = { ...input, result: WORK_RESULT[input.result] };
    let talk = findTalk(world, raw, Object.keys(readMarks(st, raw.members)));
    if (talk?.many) return fail('invalid', '有好幾份工作都符合，分不出是哪一份');
    if (talk?.story) { raw.gigId = talk.id; talk = null; } // 清單上等玩家決定的邀約
    if (talk) { // 前面談過的：這回合沒重講的內容用上次談到的
      raw.gigId = '';
      raw.name = raw.name || talk.n; raw.partner = raw.partner || talk.partner; raw.kind = has(GIG_ACT, raw.kind) ? raw.kind : talk.type;
      raw.pay ??= talk.pay; raw.days = +raw.days > 0 ? raw.days : talk.when && talk.year === dateOf(st).year ? talk.when - dateOf(st).day : 0; raw.slot ||= talk.slot;
      if (!Object.keys(readMarks(st, raw.members)).length) raw.members = talk.members;
    }
    const marks = readMarks(st, raw.members), members = Object.keys(marks), match = matchGig(st, world, raw, members), known = match.gig;
    if (!match.ok) return match;
    const base = { ok: true, result: raw.result, gigId: known?.id || '', talkId: talk?.id || '', marks, members };
    if (raw.result === '拒絕') return known || talk ? base : null;
    if (raw.result === '洽談中') {
      if (known?.status === 'accepted') return null; // 已經成立的合作不退回洽談中
      if (!known && !cut(raw.name, 40) && !cut(raw.partner, 80)) return null;
      return { ...base, kind: known?.type || (has(GIG_ACT, raw.kind) ? raw.kind : ''), name: cut(raw.name, 40), partner: cut(raw.partner, 80), days: Math.trunc(+raw.days) || 0, slot: raw.slot, pay: money(raw.pay) };
    }
    if (raw.result === '進行中' && known) return known.status === 'accepted' ? base : null;
    if (!known && !members.length) return fail('invalid', '沒有寫是哪位成員');
    if (!known && !has(GIG_ACT, raw.kind)) return fail('invalid', '不認得的工作種類');
    return { ...base, kind: known?.type || raw.kind, name: cut(raw.name, 40), partner: cut(raw.partner, 80), days: Math.trunc(+raw.days) || 0, slot: raw.slot,
      pay: money(raw.pay), received: money(raw.received), dueDays: U.clamp(Math.trunc(+raw.dueDays) || 30, 1, 365), hours: U.clamp(Math.round(+raw.hours * 2) / 2 || 4, 0.5, 10),
      fame: Number.isInteger(raw.fame) ? U.clamp(raw.fame, 0, 3) : null };
  }
  function addStoryOffer(st, world, work) {
    const date = dateOf(st), day = work.days > 0 ? date.day + work.days : null;
    const offer = { id: newId(world, '通告紀錄', 'gig'), n: work.name || work.kind + '邀約', type: work.kind, g: gradeFor(st, work.members), pay: work.pay ?? spotPay(st, work.members) * 2,
      fit: '不限', act: GIG_ACT[work.kind], done: '', status: 'offered', partner: work.partner || work.name, invitedMembers: [...work.members], story: true };
    if (day && day <= through(date.months, 13)) Object.assign(offer, { year: date.year, day, slot: SLOTS.includes(work.slot) ? work.slot : SLOTS[1] });
    else if (day) return fail('invalid', '日期超過今年');
    else fixGigDate(st, offer);
    if (gigPassed(st, offer)) return fail('invalid', '時間已經過了');
    world.通告.push(offer);
    return { ok: true, offer };
  }
  // 劇情裡的邀約重新約時間。月通告的時間固定，開始談了才能改
  function moveOffer(st, offer, work) {
    const d = dateOf(st), day = d.day + work.days;
    if (!offer.story || offer.programId || !(work.days > 0) || day > through(d.months, 13)) return;
    Object.assign(offer, { year: d.year, day, slot: SLOTS.includes(work.slot) ? work.slot : offer.slot });
  }
  // 洽談中、進行中：記下（或更新）最新條件；清單上已有的邀約就更新報價。內容沒變就不顯示
  function noteTalk(st, world, work, turnId) {
    const offer = work.gigId && (world.通告 || []).find(g => g.id === work.gigId && !g.done), d = dateOf(st);
    if (offer) { offer.story = true; offer.turn = turnId; if (work.pay !== null) offer.pay = work.pay; moveOffer(st, offer, work); return { ok: true }; }
    const old = work.talkId && (world.洽談紀錄 || []).find(t => t.id === work.talkId), start = old?.開始時段 && old.year === d.year && old.day === d.day ? old.開始時段 : work.result === '進行中' || old?.開始時段 ? st.世界.時段 : '';
    const next = { id: old?.id || newId(world, '通告紀錄', 'talk'), n: work.name || work.partner, type: work.kind, partner: work.partner, members: work.members, pay: work.pay, when: work.days > 0 ? d.day + work.days : null, slot: SLOTS.includes(work.slot) ? work.slot : '', year: d.year, day: d.day, turn: turnId, ...(start ? { 開始時段: start } : {}) };
    world.洽談紀錄 = [...(world.洽談紀錄 || []).filter(t => t.id !== next.id), next];
    if (old && !!old.開始時段 === !!start && old.pay === next.pay && old.members.join() === next.members.join()) return { ok: true };
    return { ok: true, item: { kind: start ? 'working' : 'talk', id: next.id, name: next.n, type: next.type, members: [...next.members], when: '', pay: next.pay } };
  }
  // 談成、接下、拒絕：直接改 st、world，回傳給玩家看的結果
  function storyDecision(st, world, work, turnId) {
    if (work.result === '進行中' && work.gigId) { // 已接的通告開始做了：記住開始的時段，下回合做完不算遲到
      if (!waitingGigs(st, world).some(a => a.gigId === work.gigId)) return fail('invalid', '這場通告今天不能做');
      const gig = get(world, '通告紀錄', work.gigId), fresh = !gig.開始時段;
      gig.開始時段 ||= st.世界.時段; gig.turn = turnId;
      return { ok: true, ...(fresh ? { item: { kind: 'working', id: gig.id, name: gig.n, type: gig.type, members: [...gig.members], when: '', pay: gig.pay } } : {}) };
    }
    if (['洽談中', '進行中'].includes(work.result)) return noteTalk(st, world, work, turnId);
    const talk = work.talkId && (world.洽談紀錄 || []).find(t => t.id === work.talkId);
    if (work.result === '拒絕' && talk) { closeTalk(world, talk.id, '已取消'); return { ok: true, item: { kind: 'declined', id: talk.id, name: talk.n, type: talk.type, members: [...talk.members], when: '', pay: talk.pay || 0 } }; }
    const card = (kind, g, extra = {}) => ({ ok: true, item: { kind, id: g.id, name: g.n, type: g.type, members: [...(g.invitedMembers || work.members)], when: gigWhen(st, g), pay: g.pay, ...extra } });
    let offer = work.gigId ? world.通告.find(g => g.id === work.gigId && !g.done) : null;
    if (work.gigId && !offer) return fail('duplicate', '這場通告已經接了或不在清單裡');
    if (work.result === '接下' && !offer?.invitedMembers && !work.members.length) return fail('invalid', '沒有寫是哪位成員接');
    if (work.result === '拒絕') { const out = card('declined', offer); world.通告 = world.通告.filter(g => g !== offer); return out; }
    if (offer) { if (work.pay !== null) offer.pay = work.pay; moveOffer(st, offer, work); } // 重新談過價錢、時間
    else { const added = addStoryOffer(st, world, work); if (!added.ok) return added; offer = added.offer; }
    if (talk) closeTalk(world, talk.id, '已邀約');
    if (offer.story) offer.turn = turnId;
    if (work.result === '談成') return card('offer', offer);
    const open = !offer.invitedMembers;
    if (open) offer.invitedMembers = [...work.members];
    if (work.received !== null) offer.deposit = work.received;
    const got = acceptGig(st, world, world.通告.indexOf(offer), offer.invitedMembers[0]);
    if (!got.ok) { // 沒接成：邀約原樣留著，之後還能再接
      const out = { ...card('offer', offer, { failed: true, note: got.reason }), result: '談成' };
      offer.story = true; offer.turn = turnId; // 玩家想接，留著繼續協調
      delete offer.deposit; if (open) delete offer.invitedMembers;
      return out;
    }
    Object.assign(st, got.state); Object.assign(world, got.world);
    if (talk) closeTalk(world, talk.id, '已接受');
    return card('accepted', offer, { deposit: got.deposit });
  }
  // 真的做了：對得上今天的通告就照原合約；其他是臨時工作，照實際時數
  function startStoryWork(st, world, work) {
    const date = dateOf(st), slot = st.世界.時段, { kind, marks } = work;
    if (!date || st.世界.已結束 || st.世界.目前活動?.status === 'running') return fail('invalid', '現在不能開始工作');
    let nextWorld = world, gig, planned;
    if (work.gigId) {
      planned = waitingGigs(st, world).find(a => a.gigId === work.gigId); gig = planned && get(world, '通告紀錄', work.gigId);
      if (!gig) return fail('invalid', '這場通告今天不能做');
      if (work.members.length && !work.members.some(n => planned.members.includes(n))) return fail('invalid', '去的成員不是這場通告的人');
    } else {
      nextWorld = U.clone(world);
      const members = [...work.members], id = newId(nextWorld, '通告紀錄', 'spot'), pay = work.pay ?? work.received ?? spotPay(st, members);
      const offer = { id, n: work.name || '臨時' + kind, type: kind, g: gradeFor(st, members), pay, fit: '', act: GIG_ACT[kind], partner: work.partner || work.name || '臨時合作方', spot: true };
      const meta = SM.Contracts.metadata(st, nextWorld, offer, members);
      planned = { id: newId(nextWorld, '活動紀錄', 'activity'), type: gigActivityType(offer), members, year: date.year, day: date.day, hours: null, slot, status: 'planned', gigId: id, officialShow: true, spot: true, ...(work.fame === 0 ? { quiet: true } : {}) };
      gig = { ...offer, ...meta, activityId: planned.id, member: members[0], members, year: date.year, month: date.month, day: date.day, slot, status: 'accepted', done: members.join('、') + '・' + DAYS[dayIdx(st)], received: Math.min(pay, work.received ?? pay), dueDays: work.dueDays, payment: { deposit: 0, depositPaid: true, tailPaid: false }, tailStatus: 'pending' };
      put(nextWorld, '活動紀錄', planned); put(nextWorld, '通告紀錄', gig);
      if (work.talkId) closeTalk(nextWorld, work.talkId, '已完成');
    }
    const hours = gig.spot ? work.hours : 4, begun = beginActivity(st, nextWorld, { type: planned.type, members: [...planned.members], hours, slot, gigId: gig.id, officialShow: true });
    if (!begun.ok) return begun;
    const known = Object.values(marks), mean = known.length ? Math.round(known.reduce((sum, n) => sum + n, 0) / known.length) : 6, skills = SM.State.SCORED_ACTIVITIES[planned.type] || ['歌唱'], [core] = SM.Contracts.table[kind];
    const titles = [...(st.經紀人?.稱號 || [])], fame = work.fame ? [0, 2, 5, 9][work.fame] : null;
    const members = planned.members.map(member => {
      const mark = marks[member] ?? mean, row = { member, scores: Object.fromEntries(skills.map(s => [s, mark])), contractScores: Object.fromEntries(core.map(s => [s, mark])), staminaCost: Math.max(1, Math.round(hours)), showStress: Math.max(1, Math.round(hours * 0.75)), showPopularity: fame ?? (gig.spot ? (mark >= 8 ? 5 : 2) : mark) };
      if (planned.type === '綜藝錄影') row.activityStress = hours > 2 ? 2 : 1;
      if (+st.成員[member].體力 === 0 && ['演出', '舞台演出'].includes(planned.type)) { // 體力 0 硬上台還是會昏倒
        let title = '讓' + member + '倒在台上的人'; for (let i = 2; titles.includes(title); i++) title = `讓${member}倒在台上的人（第 ${i} 次）`;
        titles.push(title); row.collapseTitle = title.slice(0, 40);
      }
      return row;
    });
    return { ...begun, spot: !!gig.spot, assessment: { activityId: begun.activity.id, showResult: mean >= 8 ? 'good' : mean >= 5 ? 'normal' : 'poor', ...(kind === '音樂' ? { awardEvidence: { workScore: mean, singingScore: mean } } : {}), members } };
  }

  // ---------- 劇情裡的歌：寫了、拿到、錄了，歌曲清單都會記住 ----------
  const SONG_STEPS = ['開始寫', '有進展', '寫完', '取得', '錄音', '錄完', '完成製作'];
  function storySongs(st, world, raw, { activity = null, staminaSet = new Set() } = {}) {
    const notes = [], rejected = [], applied = [], trained = new Set(), k = SLOTS.indexOf(st.世界.時段), boss = st.經紀人?.姓名;
    for (const item of (Array.isArray(raw) ? raw : []).slice(0, 20)) {
      const title = cut(item?.name, 30), by = cut(item?.by, 20), step = item?.status, marks = readMarks(st, item?.members), member = has(st.成員, by);
      const reject = why => rejected.push({ change: { path: '劇情裡的歌' + (title ? `《${title}》` : '') }, why });
      if (!SONG_STEPS.includes(step)) { reject('不認得的進度'); continue; }
      const write = ['開始寫', '有進展', '寫完'].includes(step), all = songs(world);
      // 先用 ID 認；沒有 ID 才比歌名、舊名，再看創作者和進度。還是不只一首就不改
      let song = all.find(x => x.id === item?.songId), fresh = false;
      if (!song && title) {
        const now = all.filter(x => sameName(x.名, title)), own = x => x.作者 === by || x.協作?.includes(by), only = (rows, test) => { const some = rows.filter(test); return some.length ? some : rows; };
        let rows = now.length ? now : all.filter(x => x.舊名?.some(n => sameName(n, title)));
        if (by && ['開始寫', '寫完', '取得'].includes(step) && !rows.some(own)) rows = rows.filter(x => !member && !has(st.成員, x.作者)); // 不同人寫的同名歌是另一首
        if (rows.length > 1 && by) rows = only(rows, own);
        if (rows.length > 1) rows = only(rows, x => write || step === '取得' ? !x.完成 : x.完成 && !x.錄完);
        if (rows.length > 1) { reject('有好幾首同名的歌，分不出是哪一首'); continue; }
        song = rows[0];
      }
      if (song?.暫名 && title && !sameName(song.名, title)) renameSong(world, song.id, title);
      // 成員正在寫、還沒取名的那首，就是劇情裡取了名字的這首
      if (!song && write && member) { const open = all.filter(x => x.作者 === by && !x.完成 && (x.暫名 || !title)); if (open.length > 1 && !title) { reject('有好幾首正在寫，分不出是哪一首'); continue; } if (open.length === 1) { song = open[0]; if (title) renameSong(world, song.id, title); } }
      if (!song && !title && !write) { const open = all.filter(x => x.完成 && !x.錄完); if (open.length === 1) song = open[0]; }
      if (!song) {
        if (!by || (!title && !(write && member))) { reject('要有歌名和是誰寫的'); continue; }
        if (!write && step !== '取得') { reject('歌曲清單裡沒有這首，先寫出來或拿到才能錄'); continue; }
        song = newSong(st, world, by, title); fresh = true;
        if (!member) song.來源 = by === boss ? '經紀人' : '外部';
      }
      const mates = (Array.isArray(item.with) ? item.with : []).map(n => cut(n, 20)).filter(n => n && n !== song.作者);
      if (mates.length) song.協作 = [...new Set([...(song.協作 || []), ...mates])].slice(0, 6);
      if (typeof item.note === 'string' && item.note.trim() && !song.備註) noteSong(world, song.id, item.note);
      const mark = marks[song.作者] ?? Object.values(marks)[0] ?? 6;
      // 這段時間做了幾小時：這格本來就是這件事（或空著）就算整格，不然當作額外加練
      const work = (name, act, score) => {
        const m = st.成員[name], rec = todayWork(st, world, name), plan = actAt(st, m, dayIdx(st), k);
        if (activity?.members?.includes(name)) return;
        const whole = !rec.完成[k] && slotLeft(st, world, name, k) > 0 && !gigToday(st, world, name) && [act, FREE].includes(plan), hours = whole ? slotLeft(st, world, name, k) : Math.min(STORY.hours, STORY.max - rec.加練, 10 - rec.時數);
        if (hours <= 0) return;
        if (whole) { rec.完成[k] = true; if (!staminaSet.has(name)) m.體力 = Math.max(0, m.體力 - Math.round(hours)); } else rec.加練 += hours;
        trained.add(name + (act === '創作' ? '.創作' : '.歌唱'));
        applied.push(...doWork(st, world, name, act, hours, { songId: song.id, marks: { [act === '創作' ? '創作' : '歌唱']: score } }));
      };
      if (write && !song.完成) {
        if (has(st.成員, song.作者)) work(song.作者, '創作', mark);
        else { const add = Math.min(100 - song.進度, 20); song.進度 += add; song.分數 += add * mark; if (song.進度 >= 100) finishDemo(st, song); } // 經紀人或外面的人寫，沒有創作能力可以算
      }
      if (['寫完', '取得'].includes(step) && !song.完成) { // 劇情說寫完就是寫完；剩下的進度照這次表現算
        const rest = 100 - song.進度, m = st.成員[song.作者], score = m ? U.clamp(partScore(m.技能.創作, m.壓力, mark, 0) + song.差異, 1, 10) : mark;
        song.分數 += rest * score; finishDemo(st, song);
      }
      if (step === '錄音' || step === '錄完') {
        const names = Object.keys(marks).filter(n => !songIssue(world, song.id, n));
        if (!names.length) { reject(songIssue(world, song.id, Object.keys(marks)[0]) || '沒有寫是誰錄的'); continue; }
        for (const n of names) {
          work(n, '錄音', marks[n]); setSinger(world, song.id, n, true);
          const part = song.錄音[n] ||= { 進度: 0, 分數: 0 };
          if (step === '錄完' && part.進度 < 100) { const m = st.成員[n]; part.分數 += (100 - part.進度) * U.clamp(partScore(m.技能.歌唱, m.壓力, marks[n], 0), 1, 10); part.進度 = 100; dropSong(st, n, song.id, dayIdx(st), k); }
        }
      }
      if (step === '完成製作' && !finishSong(st, world, song.id)) { reject('演唱名單上還有人沒錄好'); continue; }
      notes.push({ kind: 'song', id: song.id, name: song.名, by: song.作者, text: (fresh ? '加入歌曲清單，' : '') + (song.完成 ? songStatus(song) : `寫到 ${Math.floor(song.進度)}%`) });
    }
    return { notes, rejected, applied, trained };
  }
  // 給劇情 AI 的本月通告：只有資料
  const offerBrief = (st, world) => (world?.通告 || []).filter(g => !g.done && !gigPassed(st, g)).map(g => ({ 名稱: g.n, 類型: g.type, 合作方: g.partner, 時間: gigWhen(st, g), 酬勞: g.pay, 適合定位: g.fit || undefined, 成員: g.invitedMembers, 狀態: g.story ? '已邀約，等待玩家決定' : '可接，尚未承接' }));
  // 給判定 AI 對照的通告清單
  function gigBrief(st, world, text = '') {
    const offers = [], rows = nearTalks(st, world, text).reverse().map(t => ({ gigId: t.id, 名稱: t.n, 類型: t.type, 合作方: t.partner, 成員: t.members, 最新報價: t.pay, 狀態: t.開始時段 ? '進行中' : '洽談中' }));
    for (const g of world?.通告 || []) if (!g.done && !gigPassed(st, g)) (g.story ? rows : offers).push({ gigId: g.id, 名稱: g.n, 類型: g.type, 合作方: g.partner, 時間: gigWhen(st, g), 酬勞: g.pay, ...(g.invitedMembers ? { 成員: g.invitedMembers } : {}), 狀態: g.story ? '已邀約，等待玩家決定' : '可接，尚未承接' });
    const today = waitingGigs(st, world).map(a => a.gigId);
    for (const a of list(world || {}, '活動紀錄')) { const g = a.gigId && a.status === 'planned' && get(world, '通告紀錄', a.gigId); if (g) rows.push({ gigId: g.id, 名稱: g.n, 類型: g.type, 合作方: g.partner, 時間: gigWhen(st, g), 成員: a.members, 狀態: !today.includes(g.id) ? '已接' : g.開始時段 ? '進行中' : '已接，今天要做' }); }
    return [...offers.slice(0, Math.max(0, 14 - rows.length)), ...rows]; // 太多時先省略月通告，談過、接下的都留著
  }

  // ---------- 事件 ----------
  const EVENT_TYPES = ['取消', '遲到', '缺席', '醜聞', '封殺'];
  const CONFIRMED_FACTS = { 醜聞: 'publishedScandal', 封殺: 'confirmedBlacklisting' };

  function eventContext(st, world, event) {
    const date = dateOf(st);
    if (!date || st.世界.已結束 || !EVENT_TYPES.includes(event?.type) || !has(st.成員, event.member)) {
      return fail('invalid', '事件類型、成員、日期或年度狀態無效');
    }
    const activity = get(world, '活動紀錄', event.activityId);
    const gig = activity?.gigId && get(world, '通告紀錄', activity.gigId);
    const { type, member } = event;
    if (!activity || activity.dateNeedsReview || !activity.members.includes(member) || activity.year !== date.year ||
        event.day !== activity.day || (event.partnerId != null && (!gig?.partnerId || event.partnerId !== gig.partnerId))) {
      return fail('invalid', '事件缺少相符的活動、日期、成員或合作方');
    }
    if (type === '取消' && (activity.day < date.day || !['planned', 'running'].includes(activity.status))) {
      return fail('invalid', '已過期或已完成的活動不可取消');
    }
    if (type !== '取消' && (activity.day > date.day || activity.status === 'cancelled')) {
      return fail('invalid', '事件尚未發生或活動已取消');
    }
    if (type === '封殺' && (!gig?.partnerId || event.partnerId !== gig.partnerId)) {
      return fail('invalid', '封殺需要通告上的已知合作方');
    }
    return { ok: true, date, activity, gig };
  }

  // evidence 只能由持有已驗證事實的程式呼叫端提供；判定 JSON 只可引用已登錄 ID。
  function registerEvent(st, world, request, evidence) {
    if (!request || request.id != null) return fail('invalid', '事件 ID 由程式登錄');
    const state = U.clone(st), nextWorld = U.clone(world);
    const event = { type: request.type, member: request.member, day: request.day, activityId: request.activityId,
      ...(request.partnerId != null ? { partnerId: request.partnerId } : {}) };
    const date = dateOf(st);
    if (event.type === '取消' && event.activityId == null && date && !st.世界.已結束 &&
        event.day === date.day && has(st.成員, event.member) && ACTS.includes(request.activityType) &&
        request.activityType !== '休息' && request.activityType !== FREE && actOf(st, event.member) === request.activityType) {
      const matches = list(world, '活動紀錄').filter(a => a.year === date.year && a.day === date.day &&
        a.type === request.activityType && a.members.includes(event.member));
      if (matches.length) {
        event.activityId = matches[0].id;
      } else {
        const id = newId(nextWorld, '活動紀錄', 'activity');
        put(nextWorld, '活動紀錄', { id, type: request.activityType, members: [event.member],
          year: date.year, day: date.day, slot: null, hours: null, status: 'planned' });
        event.activityId = id;
      }
    }
    if (list(world, '事件紀錄').some(e => e.type === event.type && e.member === event.member &&
        e.activityId === event.activityId && e.day === event.day)) return fail('duplicate', '此事件已登錄');
    const context = eventContext(st, nextWorld, event);
    if (!context.ok) return context;
    if(context.gig?.contract&&['取消','遲到','缺席'].includes(event.type))return fail('pending','新合約請走危機處理流程，避免重複扣款');
    if (event.type === '取消' && context.activity.members.length > 1) {
      return fail('pending', '部分成員取消或全團取消的處理方式待確認');
    }
    let pending = '';
    if (['遲到', '缺席'].includes(event.type)) pending = '遲到／缺席的認定界線與風險公式待確認';
    else if (CONFIRMED_FACTS[event.type]) {
      if (evidence?.kind !== CONFIRMED_FACTS[event.type] || evidence.activityId !== event.activityId ||
          evidence.member !== event.member || evidence.day !== event.day ||
          (event.type === '封殺' && (evidence.partnerId !== event.partnerId || evidence.exception !== false))) {
        return fail('pending', '缺少已確認的事件事實或例外資格判定');
      }
      if (event.type !== '封殺' && context.activity.status !== 'settled') return fail('pending', '需要已完成活動作為依據');
    }
    event.id = newId(nextWorld, '事件紀錄', 'event');
    event.year = context.date.year;
    event.status = pending ? 'pending' : 'registered';
    if (pending) event.reason = pending;
    put(nextWorld, '事件紀錄', event);
    return success(state, nextWorld, { event, warnings: pending ? [pending] : [] });
  }

  function settleEvent(st, world, reference, assessment) {
    const id = typeof reference === 'string' ? reference : reference?.id;
    const event = get(world, '事件紀錄', id);
    if (!event) return fail('invalid', '事件 ID 尚未由程式登錄');
    if (event.status === 'settled') return fail('duplicate', '此事件已結算');
    if (event.status === 'pending') return fail('pending', event.reason);
    if (event.status !== 'registered' || (assessment?.eventId != null && assessment.eventId !== id)) return fail('invalid', '事件與判定不符');
    const context = eventContext(st, world, event);
    if (!context.ok) return context;
    // 程式登錄過的事件就是已確認事件（數值核心只收 status: 'confirmed'）
    const result = calculate('calculateEvent', st, { ...event, status: 'confirmed' }, assessment);
    if (!result.ok) return result;
    const nextWorld = U.clone(world), state = result.state;
    const settled = { ...event, status: 'settled', ...(event.type==='醜聞'?{loss:assessment.loss}:{}),...(event.type==='取消'&&context.gig?{refundStatus:'pending'}:{}) };
    put(nextWorld, '事件紀錄', settled);
    if (settled.type==='醜聞' && settled.loss>=20 && settled.loss<=30) removeShowCast(state,nextWorld,settled.member);
    if (event.type === '取消') {
      const activity = { ...context.activity, status: 'cancelled' };
      put(nextWorld, '活動紀錄', activity);
      if (state.世界.目前活動?.id === activity.id) state.世界.目前活動 = null;
      if (activity.gigId) {
        setGigStatus(nextWorld, activity.gigId, 'cancelled', { refundStatus: 'pending' });
        delete state.世界.通告行程?.[activity.gigId];
      }
    }
    return success(state, nextWorld, { event: settled, applied: result.applied || [],
      rejected: result.rejected || [], warnings: result.warnings || [] });
  }

  // ---------- 月底結算（程式算數字；「AI 經營分析」由主畫面另外請 AI 寫） ----------
  // 月報是正式結算；後續工作進度存於同一月報，與樓層快照及存檔一起保存。
  const MONTH_TASKS=['advice','rivals','gigs','memory'];
  function initMonthWork(r,{final=false,aiGigs=false,memory=true}={}){
    if(!r.monthWork)r.monthWork={version:1,tasks:{advice:final?'skipped':'pending',rivals:final?'skipped':'pending',gigs:final||!aiGigs?'skipped':'pending',memory:memory?'pending':'skipped'},error:''};
    return r.monthWork;
  }
  const monthPending=r=>!!r?.monthWork&&MONTH_TASKS.some(k=>r.monthWork.tasks?.[k]!=='done'&&r.monthWork.tasks?.[k]!=='skipped');
  const pendingMonth=w=>(w?.月報||[]).find(monthPending)||null;
  function completeMonthTask(w,y,m,key,apply){
    const r=w.月報?.find(x=>x.y===y&&x.m===m);
    if(!r?.monthWork||!MONTH_TASKS.includes(key)||r.monthWork.tasks[key]!=='pending')return false;
    if(apply)apply(r,w);
    r.monthWork.tasks[key]='done';r.monthWork.error='';return true;
  }
  // run 回傳準備完成的提交函式；commit 必須同步原子寫入資料及進度。
  async function runMonthTasks({read,run,commit,signal,onStep=()=>{}}){
    for(const key of MONTH_TASKS){
      if(signal?.aborted)return false;
      const r=read();if(!r?.monthWork)return false;
      if(['done','skipped'].includes(r.monthWork.tasks[key]))continue;
      onStep(key);
      const apply=await run(key,r);
      if(signal?.aborted)return false;
      if(!commit(key,apply))return false;
    }
    return !signal?.aborted&&!monthPending(read());
  }
  const PAY = Object.freeze({ base: 30000, commissionPct: 3, dividendPct: 5 });
  function payTerms(route) {
    return route === 'bankrupt'
      ? `公司老闆沒有底薪。月底從當月公司資金淨增加額提取 ${PAY.dividendPct}% 作為個人分紅，沒有增加就不分紅。`
      : `盛景每月底支付經紀人底薪 $${PAY.base.toLocaleString('en-US')}，另加當月通告淨實收的 ${PAY.commissionPct}% 作為獎金，不扣團隊營運資金。`;
  }

  // 只在本月報表首次建立時結算。錢包直接讀取報表，重刷 AI 內容不再發錢。
  function settlePersonalPay(st, world) {
    const funds = st.公司.資金;
    let pay;
    if (st.公司.路線 === 'bankrupt') {
      const profit = Math.max(0, funds - (world.月初資金 ?? funds));
      const amount = Math.min(Math.max(0, funds), Math.round(profit * PAY.dividendPct / 100));
      pay = { kind: 'dividend', profit, rate: PAY.dividendPct, amount };
      st.公司.資金 -= amount;
    } else {
      const receipts = Math.max(0, world.本月收入);
      const bonus = Math.round(receipts * PAY.commissionPct / 100);
      pay = { kind: 'salary', base: PAY.base, receipts, rate: PAY.commissionPct, bonus, amount: PAY.base + bonus };
    }
    world.月初資金 = st.公司.資金;
    return pay;
  }
  function payDetail(pay) {
    const money = n => '$' + Number(n).toLocaleString('en-US');
    if (pay.kind === 'dividend') return pay.amount
      ? `公司資金淨增 ${money(pay.profit)}，分紅 ${pay.rate}%`
      : '本月無可分配盈餘';
    return `底薪 ${money(pay.base)} ＋ 通告獎金 ${money(pay.bonus)}（${pay.rate}%）`;
  }

  function monthEnd(st, world, month, year = st.世界.年) {
    if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 1) {
      return fail('invalid', '月報年月無效');
    }
    const previous = world.月報.find(r => r.m === month && r.y === year);
    if (previous) return previous;
    const date = dateOf(st);
    if (!date || year > date.year || (year === date.year &&
        (month > date.month || (date.configured && month === date.month && !st.世界.已結束)))) return fail('invalid', '無法結算未開始的月份');
    if (date.configured && !(st.世界.已結束 && month === 12 && year === date.year) &&
        (st.世界.最近結束月份?.month !== month || st.世界.最近結束月份?.year !== year)) {
      return fail('pending', '請依本次時間推進回傳的年月結算月報');
    }
    const rank = myRank(st, world);
    publishRivals(st, world, { year, month, date: 99 });
    const tired = Object.entries(st.成員).sort((a, b) => b[1].壓力 - a[1].壓力)[0];
    // 先還公司貸款，剩下的才算分紅；薪水或分紅入帳後再扣私人還款（公司已經破產就不扣了）
    const loan = SM.Bank.settleCompany(st, world, year, month);
    const personalPay = settlePersonalPay(st, world);
    const privateLoan = st.公司.資金 < 0 ? null : SM.Bank.settlePersonal(st, world, personalPay.amount, year, month);
    // 下個月有沒有團回歸：先抽有沒有（暫定 30%），有的話從今年還沒回歸過的對手團抽 1 或 2 團（各半）
    const returned = (world.今年回歸 ||= {})[year] ||= [];
    // 這個月爆過大炎上的團，下個月不抽它回歸
    const burned = new Set(rivalNews({ world }).filter(x => x.公開 && x.程度 === '大炎上' && x.y === year && x.m === month).map(x => x.團));
    const waiting = world.對手.map(row => row[0]).filter(name => !returned.includes(name) && !burned.has(name));
    // 上個月延期的團先排，再照平常的機率抽；一個月最多兩團
    const next = dateOf(st), late = st.世界.已結束 || !next ? [] : (world.回歸延期 || []).filter(x => x.y === next.year && x.m === next.month && world.對手.some(row => row[0] === x.團)).map(x => x.團).slice(0, 2);
    const comeback = [...late];
    if (!st.世界.已結束 && waiting.length && comeback.length < 2 && Math.random() < COMEBACK_CHANCE) {
      const count = Math.min(2, late.length + (Math.random() < 0.5 ? 1 : 2));
      while (comeback.length < count && waiting.length) comeback.push(...waiting.splice(Math.floor(Math.random() * waiting.length), 1));
    }
    returned.push(...comeback.filter(name => !returned.includes(name)));
    const ev = world.本月事件.slice(-3);
    if (privateLoan?.口碑) {
      const news = `討債的找上公司，媒體爆出${st.經紀人.姓名}欠債不還。`;
      if (ev.length === 3) ev.shift();
      ev.push(news); world.本月事件.push(news);
    }
    comeback.forEach(name => { if (ev.length < 3) ev.push(`${name} 宣布下個月回歸。`); });
    const r = {
      m: month, y: year, rank, rd: Number.isInteger(rank) && Number.isInteger(world.上月名次) ? world.上月名次 - rank : null, prev: world.上月名次 ?? null,
      fans: st.團體.粉絲, fd: st.團體.粉絲 - world.月初粉絲,
      inc: world.本月收入, rep: st.團體.口碑, repd: st.團體.口碑 - world.月初口碑,
      ...(loan ? { loan } : {}), ...(privateLoan ? { privateLoan } : {}),
      personalPay,
      annualEvents: world.本月事件.slice(),
      rivalNews: rivalMonthNews(world, year, month),
      ev, comeback, nowBack: [...(st.世界.本月回歸 || [])], tired: tired ? `${tired[0]}（壓力 ${tired[1].壓力}）` : '',
      adv: '', advBy: ''
    };
    world.月報.push(r);
    world.上月名次 = rank; world.月初粉絲 = st.團體.粉絲; world.月初口碑 = st.團體.口碑;
    world.本月事件 = []; world.本月收入 = 0;
    if (!st.世界.已結束) {
      // 對手的粉絲、人氣、口碑不在這裡亂數成長，改由月報後的判定 AI 依本月消息決定（rivalMonth）
      st.世界.本月回歸 = comeback;
      planRivals(st, world, date.year, date.month, comeback, Math.max(2, date.date));
      delete world.首月通告失敗;
      if (world.通告來源 === 'demo') world.通告 = [...world.通告.filter(g => g.done || (g.programId && !gigPassed(st,g))), ...demoGigs(st, [...world.通告.map(g => g.n), ...(world.綜藝檔案?.weekend ? ['《週末大挑戰》'] : [])])];
      fixGigDates(st, world);
    }
    return r;
  }
  // ---------- 固定綜藝：季度名單、每集邀約、已結算結果 ----------
  const PROGRAMS = [
    {id:'challenge',name:'偶像大考驗',format:'競技、默契、分組挑戰、舞蹈接力；好表現有熱門片段、再次邀約及50%額外通告機會；差表現可能冷場、失誤、失去邀約。'},
    {id:'daily',name:'今天不當偶像',format:'生活實境：餐廳經營、旅行、露營、交換身分；好表現展現反差魅力，差表現可能合作不佳、爭執與輿論。'},
    {id:'stage',name:'舞台無極限',format:'音樂競演：主題改編、限時排練、合作舞台；好表現獲業界肯定，差表現可能舞台失誤與批評。'},
    {id:'weekend',name:'週末大挑戰',format:'保留既有固定班底試錄、團隊遊戲及綜藝挑戰。'}
  ];
  const valid10 = x=>Number.isInteger(x)&&x>=1&&x<=10;
  const valid100 = x=>Number.isInteger(x)&&x>=0&&x<=100;
  const average = xs=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
  const quarter = m=>Math.floor((m-1)/3)+1;
  // 既有世界書的四個對手團成員；未建立的個人能力不捏造，團體指標只作選拔參考。
  const RIVAL_MEMBERS={STARLIGHT:['周既衡','沈曜','韓策','江徹','陸星野'],NOVA:['尹時宇','許望','Zane','傅然'],VELVET:['黎霏','裴知音','宋蔓'],AURORA:['葉晨希','徐汐','柚希','溫以柔','紀澄'],[PRESET_GROUPS.boy]:['林敘','季白','言澈','向陽'],[PRESET_GROUPS.girl]:['夏梨','以岑','安若','予晴']};
  // 還能不能再被固定綜藝邀請：不夠紅的團不在候選名單裡，節目照錄，只是請別人
  const showRoom = (st,world)=>gigLimit(st).shows-(world.通告||[]).filter(g=>g.episodeId&&!gigPassed(st,g)).length;
  const isMine = id=>id.startsWith('member:');
  const showCandidates = (st,world)=>[
    ...Object.entries(showRoom(st,world)>0?st.成員||{}:{}).map(([name,m])=>({id:'member:'+name,name,group:st.團體.團名,skills:m.技能,popularity:m.人氣,reputation:st.團體.口碑,
      past:list(world,'活動紀錄').filter(a=>a.status==='settled'&&a.members?.includes(name)).flatMap(a=>(a.performance||[]).filter(r=>r.member===name&&valid10(r.scores?.綜藝)).map(r=>r.scores.綜藝))})),
    ...(world.對手||[]).flatMap(([name,fans,company,popularity,reputation])=>[
      {id:'rival:'+name,name,group:name,fans,company,popularity,reputation,wholeGroup:true,past:(world.年度對手表現||[]).filter(r=>r.group===name&&r.award==='綜藝人氣獎'&&!r.member).map(r=>r.score)},
      ...(RIVAL_MEMBERS[name]||[]).map(member=>({id:'rival-member:'+name+':'+member,name:member,group:name,company,groupPopularity:popularity,groupReputation:reputation,past:(world.年度對手表現||[]).filter(r=>r.group===name&&r.member===member&&r.award==='綜藝人氣獎').map(r=>r.score)}))])
  ];
  function showPlans(st,world) {
    const date=dateOf(st); if(!date||st.世界.已結束)return [];
    const q=quarter(date.month), key=date.year+':'+q, last=through(date.months,13);
    const plans=[]; world.綜藝檔案 ||= {};
    for(const def of PROGRAMS) {
      const book=world.綜藝檔案[def.id] ||= {seasons:{},episodes:[],nextDay:Math.max(1,date.day)+U.rand(15,30),year:date.year};
      if(book.year!==date.year)continue;
      for(const e of book.episodes)if(e.status==='planned'&&e.day<date.day){const offer=world.通告.find(x=>x.id===e.gigId);if(!offer?.done)e.status='elapsed';}
      // 日期經程式保存；舊存檔不補造已過去的集數。
      if(book.nextDay<date.day) {
        do { book.episodes.push({id:def.id+':'+date.year+':'+book.nextDay,day:book.nextDay,year:date.year,status:'missed'});book.nextDay+=U.rand(15,30); } while(book.nextDay<date.day&&book.nextDay<=last);
      }
      if(book.nextDay>last||book.nextDay>through(date.months,q*3+1)||book.nextDay>date.day+30)continue;
      const season=book.seasons[key], id=def.id+':'+date.year+':'+book.nextDay;
      if(book.episodes.some(e=>e.id===id))continue;
      plans.push({...def,episodeId:id,year:date.year,day:book.nextDay,season:key,cast:season?.cast||null,excluded:season?.excluded||[]});
    }
    return plans;
  }
  function planShow(st,world,plan,reply) {
    const d=dateOf(st), def=PROGRAMS.find(x=>x.id===plan?.id), book=def&&world.綜藝檔案?.[def.id];
    if(!d||st.世界.已結束||!book||!U.isObj(reply)||plan.year!==d.year||plan.season!==d.year+':'+quarter(d.month)||plan.day!==book.nextDay||plan.day<d.day||plan.episodeId!==def.id+':'+d.year+':'+plan.day||book.episodes.some(e=>e.id===plan.episodeId))return fail('invalid','節目計畫已變更或已安排');
    const candidates=new Set(showCandidates(st,world).map(x=>x.id)), prior=book.seasons[plan.season], excluded=new Set(prior?.excluded||[]);
    const validList=xs=>Array.isArray(xs)&&xs.length>0&&new Set(xs).size===xs.length&&xs.every(x=>candidates.has(x)&&!excluded.has(x));
    const cast=prior?prior.cast:reply.cast;
    if((!prior&&!validList(cast))||(prior&&reply.cast!==undefined&&JSON.stringify(reply.cast)!==JSON.stringify(cast))||!validList(reply.guests)||reply.guests.some(x=>cast.includes(x)))return fail('invalid','常駐或飛行嘉賓名單無效（季中不得重抽）');
    const room=showRoom(st,world)>0, come=xs=>xs.filter(x=>room||!isMine(x)), lineup=[...cast,...reply.guests];if(lineup.some(x=>x.startsWith('rival-member:')&&lineup.includes('rival:'+x.split(':')[1])))return fail('invalid','整團與其個別成員不可重複入選');
    const task=typeof reply.task==='string'?reply.task.trim().slice(0,500):'';
    const invited=come(lineup).filter(isMine).map(x=>x.slice(7)), limit=gigLimit(st);
    if(!task||!SLOTS.includes(reply.slot)||(invited.length&&(!Number.isSafeInteger(reply.pay)||reply.pay<10000||reply.pay>500000||!['S','A','B','C','D'].includes(reply.grade))))return fail('invalid','節目任務、時段或原有通告報價格式無效');
    if(plan.day===d.day&&SLOTS.indexOf(reply.slot)<SLOTS.indexOf(st.世界.時段))return fail('invalid','錄製時段已過');
    if(!prior)book.seasons[plan.season]={cast:[...cast],excluded:[]};
    const episode={id:plan.episodeId,year:d.year,day:plan.day,season:plan.season,slot:reply.slot,cast:come(cast),guests:come(reply.guests),task,invitedMembers:invited,status:'planned'};
    book.episodes.push(episode);
    if(def.id==='weekend') world.通告=world.通告.filter(g=>g.done||g.programId||!g.n?.includes('《週末大挑戰》'));
    if(invited.length){
      const id='gig:'+episode.id;
      world.通告.push({id,n:'《'+def.name+'》第'+book.episodes.length+'集',type:'綜藝',g:limit.grades.includes(reply.grade)?reply.grade:limit.grades[0],pay:Math.min(reply.pay,limit.pay),fit:'綜藝',act:'綜藝錄影',done:'',status:'offered',year:d.year,day:plan.day,slot:reply.slot,programId:def.id,episodeId:episode.id,invitedMembers:invited,task});
      episode.gigId=id;
    }
    book.nextDay+=U.rand(15,30);
    return {ok:true,status:'ok',episode};
  }
  // 舊存檔：還沒接、超過上限的固定綜藝邀請拿掉（只整理一次）
  function trimShows(st,world) {
    const open=world.通告.filter(g=>g.episodeId&&!g.done&&!gigPassed(st,g)), drop=open.slice(Math.max(0,open.length+Math.min(0,showRoom(st,world))));
    for(const g of drop){const ep=world.綜藝檔案?.[g.programId]?.episodes?.find(e=>e.id===g.episodeId);if(ep){ep.cast=ep.cast.filter(x=>!isMine(x));ep.guests=ep.guests.filter(x=>!isMine(x));ep.invitedMembers=[];delete ep.gigId;}}
    world.通告=world.通告.filter(g=>!drop.includes(g));
  }
  function removeShowCast(st,world,member) {
    const d=dateOf(st);if(!d)return;
    const id='member:'+member,key=d.year+':'+quarter(d.month);
    for(const book of Object.values(world.綜藝檔案||{})){
      const season=book.seasons?.[key];if(!season)continue;
      season.excluded=[...new Set([...(season.excluded||[]),id])];
      season.cast=season.cast.filter(x=>x!==id);
      for(const ep of book.episodes||[]){
        if(ep.season!==key||ep.status!=='planned'||ep.day<d.day)continue;
        const offer=world.通告.find(x=>x.id===ep.gigId);
        if(offer?.done)continue; // 已接合約仍依既有通告規則處理，不擅自退款或取消。
        ep.cast=ep.cast.filter(x=>x!==id);ep.guests=ep.guests.filter(x=>x!==id);
        ep.invitedMembers=ep.invitedMembers.filter(x=>x!==member);
        if(offer){offer.invitedMembers=[...ep.invitedMembers];if(!offer.invitedMembers.length)world.通告=world.通告.filter(x=>x.id!==offer.id);}
      }
    }
  }
  function recordShowCompletion(st,world,activity,gig) {
    if(!gig?.programId||!gig.episodeId)return;
    const ep=world.綜藝檔案?.[gig.programId]?.episodes?.find(x=>x.id===gig.episodeId);
    if(!ep||ep.status==='settled')return;
    ep.status='settled';ep.result=activity.showResult;ep.activityId=activity.id;
    if(gig.programId!=='challenge'||ep.result!=='good')return;
    ep.followupWon=Math.random()<0.5;
    if(!ep.followupWon)return;
    const d=dateOf(st),day=d&&d.day+1;
    if(!d||day>through(d.months,13)){ep.followupUnavailable='已無本年度可錄製日期';return;}
    // 額外通告沿用原通告報價，仍走原有訂金／尾款流程；不是自動入帳。
    const id='bonus:'+ep.id;
    world.通告.push({id,n:'《偶像大考驗》節目宣傳邀約',type:'綜藝',g:gig.g,pay:gig.pay,fit:'綜藝',act:'綜藝錄影',done:'',status:'offered',year:d.year,day,slot:SLOTS[1],programId:'challenge',bonusOf:ep.id,invitedMembers:[...activity.members]});
    ep.followupId=id;
    world.本月事件.push('《偶像大考驗》表現良好，獲得額外宣傳通告。');
  }
  function showBrief(world) {
    return PROGRAMS.map(def=>{const b=world.綜藝檔案?.[def.id];return {name:def.name,format:def.format,nextDay:b?.nextDay,seasons:b?.seasons||{},episodes:(b?.episodes||[]).slice(-2)};});
  }

  // ---------- 年度獎項：只使用實際已結算的活動與公開對手表現 ----------
  const AWARD_RULES = [
    {title:'最佳舞台表演獎',acts:['舞台演出','演出'],gigs:['商演','音樂劇'],skills:['歌唱','舞蹈','表演','魅力']},
    {title:'綜藝人氣獎',acts:['綜藝錄影','參加節目'],gigs:['綜藝'],skills:['綜藝']},
    {title:'年度品牌代言人',acts:[],gigs:['代言'],skills:['魅力']},
    {title:'最佳 OST',acts:[],gigs:['音樂'],skills:['歌唱']},
    {title:'戲劇演技新人獎',acts:['戲劇'],gigs:['電視劇','電影'],skills:['表演']},
    {title:'年度創作新星',acts:['創作'],gigs:[],skills:['創作']}
  ];
  function teamWord(setup) {
    const team=setup?.team||Object.keys(PRESET_GROUPS).find(key=>PRESET_GROUPS[key]===setup?.group?.name);
    return team==='boy'?'男團':team==='girl'?'女團':'團體';
  }
  function recordRivalAward(world,entry,item,year) {
    const a=item?.awardPerformance;
    if(!entry.公開||!AWARD_RULES.some(r=>r.title===a?.award)||!valid10(a.score))return;
    if(a.member!=null&&!(RIVAL_MEMBERS[entry.團]||[]).includes(a.member))return;
    if(a.award==='年度品牌代言人'&&(!valid100(a.brandBefore)||!valid100(a.brandAfter)))return;
    if(['最佳 OST','年度創作新星'].includes(a.award)&&!valid10(a.workScore))return;
    (world.年度對手表現 ||= []).push({id:entry.id,year,group:entry.團,award:a.award,score:a.score,...(a.member?{member:a.member}:{}),
      exposure:valid10(a.exposure)?a.exposure:null,brand:valid100(a.brandBefore)&&valid100(a.brandAfter)?{before:a.brandBefore,after:a.brandAfter}:null,workScore:valid10(a.workScore)?a.workScore:null});
  }
  function yearAwards(st,world,year,setup) {
    const groups=[...(world.對手||[]).map(([name,fans,company,popularity,reputation])=>({name,company:company||'',fans:+fans||0,popularity:+popularity||0,reputation:+reputation||0,me:false})),
      {name:st.團體.團名||'你的團',company:st.公司?.名稱||'',fans:+st.團體.粉絲||0,popularity:+st.團體.人氣||0,reputation:+st.團體.口碑||0,me:true}].map(g=>({...g,influence:influence(g.fans,g.popularity,g.reputation)}));
    const done=list(world,'活動紀錄').filter(a=>a.year===year&&a.status==='settled');
    const sorted=rows=>rows.sort((a,b)=>b.value-a.value||b.reputation-a.reputation||b.popularity-a.popularity||Number(a.me)-Number(b.me)||a.name.localeCompare(b.name));
    const awards=[],skipped=[];
    function award(title,basis,value,extra={},pool=groups) {
      const nominees=sorted(pool.map(g=>({...g,value:value(g)})).filter(g=>Number.isFinite(g.value)).map(g=>({...g,value:Math.round(g.value*100)/100})));
      if(!nominees.length){skipped.push(title);return null;}
      const result={title,basis,nominees,winner:nominees[0].name,won:nominees[0].me,...extra};awards.push(result);return result;
    }
    award('年度人氣獎','年末粉絲數',g=>g.fans);
    for(const rule of AWARD_RULES){
      const matches=done.filter(a=>{
        const gig=get(world,'通告紀錄',a.gigId);
        if(rule.title==='最佳 OST')return gig?.type==='音樂'&&/OST|原聲帶|主題曲/i.test(gig.n||'');
        return rule.acts.includes(a.type)||rule.gigs.includes(gig?.type);
      });
      const individual=['年度品牌代言人','戲劇演技新人獎','年度創作新星'].includes(rule.title);
      const rowFor=(a,member)=>{const perf=(a.performance||[]).filter(r=>!member||r.member===member);return {score:rule.title==='最佳 OST'&&valid10(a.singingScore)?a.singingScore:average(perf.flatMap(r=>rule.skills.map(k=>r.scores?.[k]).filter(valid10))),exposure:average(perf.map(r=>r.exposure).filter(valid10)),brand:a.brand,workScore:a.workScore};};
      const rowsFor=member=>matches.filter(a=>!member||a.members?.includes(member)||a.performance?.some(r=>r.member===member)).map(a=>rowFor(a,member)).filter(a=>a.score!==null)
        .concat(rule.title==='年度創作新星'?songs(world).filter(x=>x.完成?.year===year&&!x.來源&&x.作者===member).map(x=>({score:x.品質,exposure:null,workScore:x.品質})):[]);
      const pool=individual?groups.flatMap(g=>g.me?Object.entries(st.成員||{}).map(([member,m])=>({...g,name:member,member,group:g.name,popularity:m.人氣??g.popularity})): (RIVAL_MEMBERS[g.name]||[]).map(member=>({...g,name:member,member,group:g.name}))):groups;
      function points(g) {
        const rs=(g.me?rowsFor(g.member):(world.年度對手表現||[]).filter(r=>r.year===year&&r.group===(g.group||g.name)&&r.award===rule.title&&(!individual||r.member===g.member)))
          .filter(r=>rule.title==='年度品牌代言人'?r.brand&&valid100(r.brand.before)&&valid100(r.brand.after):['最佳 OST','年度創作新星'].includes(rule.title)?valid10(r.workScore):true);
        if(!rs.length)return null;
        const score=average(rs.map(r=>r.score).filter(x=>Number.isFinite(x)))??average(rs.map(r=>r.workScore).filter(valid10));
        if(score===null)return null;
        const count=Math.min(rs.length,10); // 次數加成封頂，避免刷單一活動壓過品質。
        if(rule.title==='年度品牌代言人')return 0.4*average(rs.map(r=>r.brand.after-r.brand.before))+0.2*g.popularity+0.2*g.reputation+0.2*count*10;
        if(rule.title==='綜藝人氣獎'){const exp=average(rs.map(r=>r.exposure).filter(x=>Number.isFinite(x)));return 0.7*score*10+0.2*(exp===null?0:exp*10)+count;}
        if(['最佳 OST','年度創作新星'].includes(rule.title))return 0.5*score*10+0.5*average(rs.map(r=>r.workScore))*10;
        return rule.title==='最佳舞台表演獎'?0.9*score*10+count:0.8*score*10+0.2*g.reputation;
      }
      award(rule.title,'全年已記錄表現取平均；依獎項納入次數、曝光、品牌提升或作品評價，缺少依據不入圍',points,{times:rule.title==='年度創作新星'?matches.filter(a=>valid10(a.workScore)).length+songs(world).filter(x=>x.完成?.year===year&&!x.來源).length:matches.length,individual},pool);
    }
    const team=teamWord(setup),gender={STARLIGHT:'男團',NOVA:'男團',VELVET:'女團',AURORA:'女團',[PRESET_GROUPS.boy]:'男團',[PRESET_GROUPS.girl]:'女團'};
    award('年度最佳'+team,'年末人氣、口碑及已完成的通告',g=>0.5*g.popularity+0.4*g.reputation+Math.min(10,g.me?done.filter(a=>a.gigId).length:(world.年度對手表現||[]).filter(r=>r.group===g.name&&r.year===year).length),{},groups.filter(g=>g.me||team==='團體'||gender[g.name]===team));
    const grand=award('年度大賞','年度整體影響力（粉絲、人氣、口碑合計）',g=>g.influence,{grand:true});
    const rank=grand?.nominees.findIndex(n=>n.me)+1;
    return {awards,skipped,rank:!grand.won&&myRank(st,world)===null?null:rank,works:'年度歌曲、最佳 MV、年度專輯：作品紀錄完成後加入'};
  }
  function endingFor(rank,funds,formal) {
    if(funds<0)return formal&&rank===1?{id:'hidden',title:'風光無限但前途無亮'}:{id:'bankrupt',title:'夢想落幕'};
    return rank===1?{id:'champion',title:'登頂之路'}:rank>=2&&rank<=5?{id:'top5',title:'星光正盛'}:rank>=6&&rank<=10?{id:'top10',title:'冉冉新星'}:{id:'growing',title:'未完待續'};
  }
  function endingReport(st,world,year,setup,formal) {
    const date=dateOf(st), reports=(world.月報||[]).filter(r=>r.y===year);
    const results=formal?yearAwards(st,world,year,setup):{awards:[],skipped:[],rank:null,works:''};
    const ending=endingFor(results.rank,st.公司.資金,formal);
    return {y:year,status:'complete',formal,months:reports.map(r=>r.m).sort((a,b)=>a-b),
      totalIncome:reports.reduce((total,r)=>total+r.inc,0)+(formal?0:(world.本月收入||0)),funds:st.公司.資金,
      fans:st.團體.粉絲,popularity:st.團體.人氣,reputation:st.團體.口碑,
      calendar:date?.configured?'正式月曆':'暫定月曆（一個月 4 週）',...results,ending:{...ending,text:'',status:'pending'}};
  }
  function yearEnd(st,world,year,setup) {
    const date=dateOf(st),lastDay=date?through(date.months,13):0;
    if(!date||!st.世界.已結束||date.day!==lastDay||year!==date.year||year!==1)return fail('pending','這一年還沒走完');
    world.年報 ||= [];
    const existing=world.年報.find(r=>r.y===year);
    if(existing){
      if(!existing.ending){const grand=existing.awards?.find(a=>a.grand);const rank=grand?.won?1:myRank(st,world);existing.rank=rank;existing.formal=true;existing.ending={...endingFor(rank,existing.funds??st.公司.資金,true),text:'',status:'pending'};}
      return {ok:true,status:'ok',report:existing};
    }
    monthEnd(st,world,12,year);
    const report=endingReport(st,world,year,setup,true);world.年報.push(report);
    return {ok:true,status:'ok',report};
  }
  function checkBankruptcy(st,world,setup,advanceHint) {
    if(!(st.公司?.資金<0)||st.世界.已結束)return null;
    const date=dateOf(st);if(!date)return null;
    if(advanceHint && !advanceHint.noAdvance){
      const shadow=U.clone(st),ws=U.clone(world);
      if(advance(shadow,ws,advanceHint.speed,advanceHint.time).yearEnded){
        advance(st,world,advanceHint.speed,advanceHint.time);
        return yearEnd(st,world,date.year,setup).report;
      }
    }
    st.世界.已結束=true;st.世界.結束原因='破產';
    const report=endingReport(st,world,date.year,setup,false);(world.年報 ||= []).push(report);return report;
  }

  // 沒連 AI 時的經營分析（程式依數字寫；demo 的句型）
  function fallbackAdvice(r) {
    return `本月曝光${r.fd > 3000 ? '明顯增加' : '持平'}。壓力最高的是${r.tired || '—'}，可以考慮減少他的行程。`;
  }

  // ---------- 存檔與回合快照 ----------
  function migrateDate(st, world) {
    const w = st.世界;
    const previous = validMonths(w.月日配置) ? w.月日配置 : null;
    if (!previous && !w.日期遷移 && (has(w, '旬') || w.年 !== 1 || w.月 !== 1 || legacyDay(w) !== 1)) {
      w.日期遷移 = { year: w.年, month: w.月, week: w.週, weekday: w.星期, slot: w.時段, tenDayPeriod: w.旬 };
    }
    if (has(w, '旬')) {
      warning(w, '舊版只有旬，確切日期待確認；缺少週資料時暫以月初顯示。');
      if (w.週 == null) { w.週 = 1; w.星期 = DAYS[0]; w.時段 ||= SLOTS[0]; }
      delete w.旬;
    }
    if (w.年 > 1) warning(w, '舊存檔已越過第一年，保留原年份；結局待確認。');
    if (w.月日配置 != null && !previous) warning(w, '舊存檔的月份天數無效，待確認。');
    const date = dateOf(st);
    if (!date) {
      warning(w, '日期超出可辨識範圍，保留原始資料；無法推進。');
      return;
    }
    if (date.configured && !previous) {
      const rebase = (entry, key) => {
        const oldDay = entry[key];
        if (!Number.isInteger(oldDay) || oldDay < 1 || oldDay > LEGACY_MONTHS[0] * LEGACY_MONTHS.length) return;
        const month = 1 + Math.floor((oldDay - 1) / LEGACY_MONTHS[0]);
        const dayInMonth = oldDay - through(LEGACY_MONTHS, month);
        if (dayInMonth > date.months[month - 1]) {
          warning(w, '部分舊活動日期超出正式月份範圍，已保留原日次並停用該指派。');
          entry.dateNeedsReview = true;
          return;
        }
        entry[key] = through(date.months, month) + dayInMonth;
      };
      if (w.月日配置 === null) {
        for (const entries of [list(world, '活動紀錄'), list(world, '事件紀錄'), list(world, '通告紀錄'),
          Object.values(w.通告行程 || {}), w.目前活動 ? [w.目前活動] : []]) {
          entries.forEach(entry => rebase(entry, 'day'));
        }
      }
    }
    writeDate(w, date);
  }

  function migratePair(st, world, setup) {
    const w = st.世界 ||= {};
    w.目前地點 = OLD_LOC[w.目前地點] || (has(LOC, w.目前地點) ? w.目前地點 : OFFICE);
    st.公司 ||= {};
    st.公司.路線 ||= SM.State.routeOf(setup);
    delete st.公司.排行榜名次; // 舊版欄位：名次改由排行榜即時計算
    if (st.公司.資金 == null) st.公司.資金 = SM.State.INITIAL_FUNDS;
    // 舊局沒有月初餘額，從讀取時起算，避免把以前的存款重算成當月獲利。
    if (!Number.isSafeInteger(world.月初資金)) world.月初資金 = st.公司.資金;
    for (const [field, key] of [['名稱', 'name'], ['規模', 'scale'], ['背景', 'background']]) {
      if (st.公司[field] == null) st.公司[field] = typeof setup?.company?.[key] === 'string' ? setup.company[key] : '';
    }
    const g = st.團體 ||= {};
    if (g.粉絲 == null) g.粉絲 = 85000;
    if (g.口碑 == null) g.口碑 = 70;
    if (g.人氣 == null) g.人氣 = 62;
    Object.values(st.成員 || {}).forEach((m, i) => {
      if (m.頭像 && window.SM_IMAGES?.restorePortrait) m.頭像 = window.SM_IMAGES.restorePortrait(m.頭像);
      if (!Array.isArray(m.行程)) Object.assign(m, defaultPlan(m.定位));
      if (typeof m.顏色 !== 'string' || !/^#[0-9a-f]{3,8}$/i.test(m.顏色)) m.顏色 = color(i); // 讀檔時顏色只收 #色碼，其他換回預設色
    });
    const defaults = initial(setup);
    world.合作方關係 ||= {};
    for(const gig of Object.values(world.通告紀錄||{})){
      if(SM.Contracts&&gig.status==='accepted'&&!gig.contract&&gig.payment?.depositPaid===true&&Number.isSafeInteger(gig.pay)&&gig.payment.deposit===Math.round(gig.pay*.3)){
        const a=world.活動紀錄?.[gig.activityId];if(a?.status==='planned'&&a.members?.length){const meta=SM.Contracts.metadata(st,world,gig,a.members);meta.contract.pay=gig.pay;meta.contract.discounted=false;Object.assign(gig,meta);const offer=world.通告?.find(o=>o.id===gig.id);if(offer)Object.assign(offer,U.clone(meta));}
      }
    }
    for (const [key, value] of Object.entries(defaults)) {
      if (world[key] == null) world[key] = value;
    }
    // 舊存檔（盛景線）：補上沒選的那個預設團
    if (Array.isArray(world.對手) && SM.State.routeOf(setup) !== 'bankrupt' && !world.對手.some(row => Array.isArray(row) && Object.values(PRESET_GROUPS).includes(row[0]))) world.對手.unshift(otherPresetRow(setup));
    // 舊存檔：對手改成定案名稱；還沒結算過月報的，分數和名次也換成新的（開局墊底）
    // 舊存檔（舊分數格式）：換成新的團名、粉絲和所屬公司，名次重算
    let changed = false;
    world.對手 = world.對手.map(entry => {
      if (!Array.isArray(entry) || entry.length >= 5) return entry;
      if (entry[0] === AGENCY || entry[2] === AGENCY) { changed = true; return [entry[2] === AGENCY ? entry[0] : agencyGroup(setup), ...AGENCY_ROW]; }
      const name = has(COMPANY_TO_GROUP, entry[0]) ? COMPANY_TO_GROUP[entry[0]] : entry[0];
      if (!has(RIVAL_ROW, name)) return entry;
      changed = true;
      return [...RIVAL_ROW[name]];
    });
    if (changed) world.上月名次 = myRank(st, world);
    for (const gig of world.通告) {
      if (!gig.id) gig.id = newId(world, '通告紀錄', 'gig');
      if (!gig.status) gig.status = gig.done ? 'legacyAccepted' : 'offered';
      if (gig.status === 'legacyAccepted' && !get(world, '通告紀錄', gig.id)) {
        put(world, '通告紀錄', { ...gig, payment: { depositPaid: null, tailPaid: false }, tailStatus: 'pending' });
        warning(w, '舊通告保留已接取標記。實際指派日期及付款紀錄待確認。');
      }
    }
    migrateDate(st, world);
    fixGigDates(st, world);
    // 舊通告的行程名稱（商演寫成聲樂練習、戲劇寫成雜誌拍攝）換成正確的
    const typeOf = id => (get(world, '通告紀錄', id) || world.通告.find(g => g.id === id))?.type, fixed = { ...GIG_ACT, 戲劇: DRAMA_ACT.戲劇 };
    for (const gig of [...world.通告, ...list(world, '通告紀錄')]) if (has(fixed, gig?.type) && ['聲樂練習', '雜誌拍攝'].includes(gig.act)) gig.act = fixed[gig.type];
    for (const [id, x] of Object.entries(st.世界.通告行程 || {})) if (has(fixed, typeOf(id)) && ['聲樂練習', '雜誌拍攝'].includes(x?.act)) x.act = fixed[typeOf(id)];
  }

  function migrate(game) {
    game.world ||= {};
    const restorePortrait = window.SM_IMAGES?.restorePortrait;
    if (restorePortrait) {
      if (game.setup?.manager?.avatar) game.setup.manager.avatar = restorePortrait(game.setup.manager.avatar);
      for (const member of game.setup?.members || []) {
        if (member.avatar && !/^(https:|data:image)/i.test(member.avatar)) member.avatar = restorePortrait(member.avatar);
      }
    }
    migratePair(game.state, game.world, game.setup);
    if (!game.world.綜藝已整理) { trimShows(game.state, game.world); game.world.綜藝已整理 = true; }
    game.world.練習種子 ||= String(game.id || 'starmaker');
    // 舊存檔讀進來：今天已經過去的時段不補算
    if (!game.world.今日工作 && dateOf(game.state)) for (const name of Object.keys(game.state.成員 || {})) todayWork(game.state, game.world, name).完成 = SLOTS.map((_, k) => k < SLOTS.indexOf(game.state.世界.時段));
    for (const turn of game.turns || []) {
      if (!U.isObj(turn?.snapshot)) continue;
      if (Array.isArray(turn.worldUndo)) migratePair(turn.snapshot, {}, game.setup); // 只記變更的樓層：世界在最後一層和目前世界裡補齊
      else if (!U.isObj(turn.worldSnapshot)) {
        const w = turn.snapshot.世界 ||= {};
        warning(w, '舊回合缺少世界快照，保留既有世界資料。');
        migratePair(turn.snapshot, {}, game.setup);
      } else {
        // 小手機改成只存一份（另記樓層變更）：舊存檔每層樓的小手機副本拿掉，存檔才不會越存越大
        delete turn.worldSnapshot.phone;
        migratePair(turn.snapshot, turn.worldSnapshot, game.setup);
      }
    }
    game.version = 2;
    return game;
  }

  SM.World = { gigLimit, demoGigs, talkContext, placeOf, payTerms, payDetail, GIG_ACT, gigPassed, gigWhen, memberGigs, fixGigDate, fixGigDates, DRAMA_GIGS, DRAMA_ACT, gigActivityType, yearText, monthText, ymText, MONTHS, zhMonth, migrate, ZONES, LOC, OFFICE, mapFor, placeLabel, FREE, SLOT_HOURS, planAct, actAt, baseAt, songAt, PLAN_ACTS, songOf, songStatus, songIssue, setSinger, renameSong, planSong, dropSong, songBrief, recorded, recordQuality, partScore, streakOf, readStoryWork, storyDecision, startStoryWork, storySongs, gigBrief, offerBrief, finishSong, noteSong, spotPay, slotLeft, dueText, matchGig, settleFunds, newGrowth, growthTold, cellPassed, setPlan, weekGig, overtimeOf, effectiveHours, grow, gateOf, levelOf, storyPractice, waitingGigs, quickReplies, AGENCY, OUTSIDERS, ACT, ACTS, DAYS, SLOTS, WEEKS_PER_MONTH, COLORS, GIGS, RIVALS, SPEED_LABEL, defaultPlan, color, initial,
    PROGRAMS, showCandidates, showPlans, planShow, showBrief, endingFor, checkBankruptcy,
    dateOf, dayIdx, timeText, sceneText, advance, endDay, nextDay, locOf, membersAt, presentNow, presentForPrompt, actOf, myScore, influence, ranking, myRank, rankText, agencyGroup, PRESET_GROUPS, addRivalNews, rivalNews, rivalEvidence, rivalMonth, RIVAL_LEVELS, RIVAL_MEMBERS, planRivals, publishRivals, rivalMonthNews, lastTrouble, acceptGig, settleGigPayment, checkActivity, beginActivity, settleActivity, registerEvent, settleEvent, monthEnd, initMonthWork, monthPending, pendingMonth, completeMonthTask, runMonthTasks, MONTH_TASKS, yearEnd, yearAwards, AWARD_RULES, fallbackAdvice };
})();
