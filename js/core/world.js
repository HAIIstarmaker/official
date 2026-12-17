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
      { name: '美容中心', actions: ['皮膚管理', '上鏡急救', '醫美微調與整容'] }] },
    // 機場不屬於任何區，單獨放在地圖最外圍（市郊）
    { name: '機場', x: 89, y: 12, places: [{ name: '機場', actions: ['接送機', '外勤出發'] }] }
  ];
  // 玩家真的能待的地點（經紀公司拆成 3 個空間）→ 所在大區
  const LOC = Object.fromEntries(ZONES.flatMap(zone => zone.places.flatMap(place => place.rooms || [place]).map(place => [place.name, { zone: zone.name }])));
  // 舊存檔的地名
  const OLD_LOC = { 經紀公司: OFFICE, 練習室: '經紀公司・練習室', 錄音室: '經紀公司・錄音室', 攝影棚: '攝影棚／影視片場', 宿舍: DORM };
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
  const ACT = { 舞蹈練習: '經紀公司・練習室', 聲樂練習: '經紀公司・練習室', 錄音: '經紀公司・錄音室', 綜藝錄影: '電視台', 雜誌拍攝: '攝影棚／影視片場', 休息: DORM, 直播: DORM, 公司會議: OFFICE, 舞台演出: '演出場館' };
  // 創作：成員想在哪寫就在哪寫，不綁地圖上的地點（地圖上不顯示，實際在哪由劇情決定）
  const FREE_PLACE = '地點不固定';
  const ACTS = [...Object.keys(ACT), '創作'];
  const DAYS = ['週一', '週二', '週三', '週四', '週五', '週六', '週日'];
  const SLOTS = ['上午', '下午', '晚上'];
  const WEEKS_PER_MONTH = 4; // 暫定：demo 一個月 4 週
  const COLORS = ['#e0607e', '#5b7cfa', '#f2a33a', '#2fb39a', '#a26bff', '#e6794a'];
  // demo 四位成員的一週行程，新開局依序套用（暫定，開局後可以在「行程管理」改）
  const SCHEDULES = [
    ['聲樂練習', '舞蹈練習', '錄音', '舞蹈練習', '綜藝錄影', '休息', '直播'],
    ['舞蹈練習', '舞蹈練習', '雜誌拍攝', '舞蹈練習', '綜藝錄影', '舞蹈練習', '休息'],
    ['公司會議', '舞蹈練習', '舞蹈練習', '綜藝錄影', '綜藝錄影', '直播', '休息'],
    ['錄音', '錄音', '休息', '錄音', '綜藝錄影', '錄音', '休息']
  ];
  // demo 的示範通告（暫定）
  const GIGS = [
    { n: '《週末大挑戰》固定班底試錄', type: '綜藝', g: 'A', pay: 80000, fit: '綜藝', act: '綜藝錄影' },
    { n: '運動飲料「SPARK」平面廣告', type: '代言', g: 'B', pay: 150000, fit: '門面', act: '雜誌拍攝' },
    { n: '大學校慶商演（三首歌）', type: '商演', g: 'C', pay: 60000, fit: '主唱', act: '聲樂練習' },
    { n: '偶像劇 OST 試唱', type: '音樂', g: 'S', pay: 200000, fit: '主唱', act: '錄音' }
  ];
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
  // 盛景線：沒選的那個預設團在其他公司，一樣上排行榜（12/14 決定兩團都要出現；公司照團體風格配，數字暫定）
  const PRESET_HOMES = { boy: '引力娛樂（GRAVITY Ent.）', girl: '晴空娛樂（CLEARSKY Ent.）' };
  // 富二代線：選預設團時，盛景是另一個預設團；選自定義團時，兩個預設團都在盛景（12/14）
  function agencyRows(setup) {
    const team = setup?.team || Object.keys(PRESET_GROUPS).find(key => PRESET_GROUPS[key] === setup?.group?.name);
    if (team === 'boy' || team === 'girl') return [[agencyGroup(setup), ...AGENCY_ROW]];
    return [[PRESET_GROUPS.boy, ...AGENCY_ROW], [PRESET_GROUPS.girl, ...AGENCY_ROW_2]];
  }
  function otherPresetRow(setup) {
    const name = agencyGroup(setup), key = Object.keys(PRESET_GROUPS).find(k => PRESET_GROUPS[k] === name);
    return [name, 1500000, PRESET_HOMES[key], 72, 74];
  }
  // 盛景線：選預設團時，另一個預設團在別家；選自定義團時，兩個預設團都在各自的公司（12/14）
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
  // 對手團每月動態：開局排 1 月，每月結算時排下個月，日子到了才公開（12/15 決定機率和做法）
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

  const defaultSchedule = i => [...SCHEDULES[i % SCHEDULES.length]];
  const color = i => COLORS[i % COLORS.length];

  function initial(setup) {
    const bankrupt = SM.State.routeOf(setup) === 'bankrupt';
    return {
      焦點: null,                 // 目前角色（地圖上點到的人）
      通告: demoGigs(),
      活動紀錄: {}, 事件紀錄: {}, 通告紀錄: {}, 年報: [], 綜藝檔案: {}, 年度對手表現: [],
      通告來源: 'demo',
      月報: [],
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
  function nextDate(st, label) {
    const w = st.世界;
    if (w.已結束) return boundary(st, '本年度已結束');
    const date = dateOf(st);
    if (!date) return boundary(st, label, fail('pending', '舊存檔的日期需要確認'));
    if (w.目前活動?.status === 'running') return boundary(st, label, fail('pending', '請先完成或撤回進行中的活動'));
    const monthEnded = date.date === date.months[date.month - 1];
    const yearEnded = monthEnded && date.month === 12;
    // 正式月曆還沒定：先用暫定月曆（一個月 4 週）走到年底，年底一樣可以結算、頒獎
    if (yearEnded && date.year !== 1) return boundary(st, label, fail('pending', '舊存檔已越過第一年，年度結算需確認'));
    rememberForcedRest(st, date);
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

  function nextDay(st) { return nextDate(st, '+1 天').monthEnded; }

  function nextSlot(st) {
    const w = st.世界;
    const i = SLOTS.indexOf(w.時段);
    if (i === SLOTS.length - 1) return nextDate(st, '+半天，進入隔天');
    if (i < 0) return boundary(st, '時間未變', fail('invalid', '目前時段無效'));
    w.時段 = SLOTS[i + 1];
    clearTempPlaces(st);
    return boundary(st, '+半天');
  }

  // judgeTime 優先；實際活動小時由活動紀錄提供，和時段推進分開。
  function advance(st, world, speed, judgeTime) {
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
    if(moving&&jumpDay){
      const wait=prepareDayEnd(st,world);if(wait)return wait;
    }
    if (judgeTime === '不變') outcome = boundary(st, '不變');
    else if (judgeTime === '隔天' || (judgeTime !== '下一個時段' && speed === '快速')) outcome = nextDate(st, '+1 天');
    else if (judgeTime !== '下一個時段' && speed === '細膩' && tick % 2) outcome = boundary(st, '+2 小時');
    else outcome = nextSlot(st);
    if (outcome.ok) {
      if (!st.世界.已結束) writeDate(st.世界, dateOf(st));
      rememberForcedRest(st, date);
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
  function endDay(st,world) { if(pendingMonth(world))return boundary(st,'月底待處理',fail('pending','請先完成月底後續工作'));return prepareDayEnd(st,world)||nextDate(st,'結束今天'); }

  // ---------- 地點與在場成員 ----------
  // 晚上：只有晚上有通告的成員看得到在哪；其他人行程結束，地點不固定（地圖不顯示，劇情可合理安排）
  const NIGHT_FREE = '晚上行程結束・地點不固定';
  const locOf = (st, name) => {
    const moved = st.成員?.[name]?.臨時地點;
    if (moved && has(LOC, moved)) return moved; // 劇情把他帶到這裡了
    const act = actOf(st, name);
    if (st.世界?.時段 === '晚上') {
      const date = dateOf(st);
      const gig = Object.values(st.世界.通告行程 || {}).find(x => date && !x.dateNeedsReview && x.year === date.year && x.day === date.day && (x.member === name || x.members?.includes(name)) && x.slot === '晚上');
      return gig ? ACT[gig.act] || DORM : NIGHT_FREE;
    }
    return act === '創作' ? FREE_PLACE : ACT[act] || DORM;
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
    return assignment ? assignment.act : member?.行程?.[dayIdx(st)] || '';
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
      業內消息: rows.filter(item => item.公開 !== true).slice(-2).map(item => String(item.內容).slice(0, 100)),
      消息總數: rows.length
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
  const demoGigs = () => GIGS.map(g => ({ ...g, id: U.uid('gig'), done: '', status: 'offered' }));

  // 壓力滿了不再強制休息（12/14 決定），保留函式讓舊的呼叫不用改
  function rememberForcedRest(st, date) {
    return;
    const w = st.世界;
    Object.entries(st.成員 || {}).forEach(([name, m]) => {
      if (m.壓力 !== 100 || has(w.強制休息, name)) return;
      w.強制休息 ||= {};
      w.強制休息[name] = { year: date.year, observedDay: date.day, startDay: null, endDay: null,
        remainingDays: 1, status: 'pending' };
    });
  }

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
    if (!Number.isSafeInteger(hours)) return fail('pending', '非整數小時的計算方式待確認');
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
    } else if (!ACTS.includes(type) || request.officialShow === true) {
      return fail('invalid', '未知的活動類型或缺少正式通告');
    }
    const eligibility = [];
    for (const member of members) {
      const rule = workCheck(st, world, member, type, gig?.partnerId,gigId);
      if (rule.allowed !== true) return fail(rule.status === 'pending' ? 'pending' : 'invalid', member + '：' + (rule.reason || '目前不能工作'));
      eligibility.push({ member, status: rule.status, reason: rule.reason || '' });
    }
    const activities = list(world, '活動紀錄');
    if (activities.some(x => x.status === 'running')) return fail('pending', '請先完成或撤回進行中的活動');
    const sameDay = activities.filter(x => x.year === date.year && x.day === date.day &&
      x.members.some(name => members.includes(name)) && x.id !== planned?.id);
    if (sameDay.some(x => x.status === 'planned' && x.gigId && type !== '休息')) {
      return fail('invalid', '成員當天已有通告指派');
    }
    if (activities.some(x => x.status === 'cancelled' && x.year === date.year && x.day === date.day &&
        x.type === type && x.members.some(name => members.includes(name)))) return fail('invalid', '當日這項行程已取消，改期方式待確認');
    if (sameDay.some(x => x.status === 'settled' && (x.slot === slot || x.type === type))) {
      return fail('duplicate', '成員已結算同一時段或同日同類活動；拆分活動規則待確認');
    }
    return { ok: true, status: 'ok', date, slot, planned, eligibility };
  }

  function beginActivity(st, world, request) {
    const check = checkActivity(st, world, request);
    if (!check.ok) return check;
    const { date, slot, planned } = check;
    if (planned && planned.members.length !== request.members.length) return fail('invalid', '通告必須由所有已指派成員執行');
    const state = U.clone(st), nextWorld = U.clone(world);
    writeDate(state.世界, date);
    rememberForcedRest(state, date);
    const activity = {
      ...planned, id: planned?.id || newId(nextWorld, '活動紀錄', 'activity'),
      type: request.type, members: [...request.members], hours: request.hours, year: date.year,
      day: date.day, slot, status: 'running'
    };
    if(planned&&SLOTS.indexOf(slot)>SLOTS.indexOf(planned.slot)){
      const gig=get(nextWorld,'通告紀錄',planned.gigId);
      if(gig?.contract&&!Object.keys(gig.contract.late||{}).length){
        // 先保留既有15%預設遲到扣款及B級上限，正式完成後才開放危機協商差額。
        const attendance={type:'遲到',status:'running',year:date.year,day:date.day,slot:planned.slot,actualSlot:slot,members:[...activity.members]};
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
    const result = calculate('calculateActivity', st, activity, assessment);
    if (!result.ok) return result;
    const nextWorld = U.clone(world), state = result.state;
    const gig = get(world, '通告紀錄', activity.gigId);
    const completed = { ...activity, status: 'settled',
      performance: assessment.members.map(row=>({member:row.member,scores:U.clone(row.scores||{}),...(Number.isInteger(row.showPopularity)?{exposure:row.showPopularity}:{})})) };
    const rating = assessment.awardEvidence;
    if (gig?.type === '代言' && valid100(rating?.brandBefore) && valid100(rating?.brandAfter))
      completed.brand = {before:rating.brandBefore,after:rating.brandAfter};
    if (['錄音','創作'].includes(activity.type) && valid10(rating?.workScore))
      completed.workScore = rating.workScore;
    if(gig?.type==='音樂'&&/OST|原聲帶|主題曲/i.test(gig.n||'')&&valid10(rating?.singingScore))completed.singingScore=rating.singingScore;
    if (gig?.programId && gig.episodeId) {
      if (!['good','normal','poor'].includes(assessment.showResult)) return fail('pending','固定綜藝需要 AI 判斷本集表現好／普通／不佳');
      completed.showResult = assessment.showResult;
    }
    put(nextWorld, '活動紀錄', completed);
    state.世界.目前活動 = null;
    rememberForcedRest(state, date);
    let contractPayment=null;
    if(activity.gigId){
      setGigStatus(nextWorld,activity.gigId,'completed',{tailStatus:'pending'});
      const saved=get(nextWorld,'通告紀錄',activity.gigId);
      if(saved?.contract){contractPayment=SM.Contracts.pay(state,nextWorld,saved,completed,assessment);if(!contractPayment.ok)return contractPayment;completed.contractCompletion=contractPayment.result;if(saved.attendance?.status==='running')setGigStatus(nextWorld,saved.id,'completed',{attendance:{...saved.attendance,status:'pending'}});}
    }
    recordShowCompletion(state,nextWorld,completed,gig);
    return success(state, nextWorld, { activity: completed, applied: [...(result.applied||[]),...(contractPayment?.applied||[])], protectedPaths:contractPayment?['公司.資金']:[],
      rejected: result.rejected || [], warnings: result.warnings || [], incidents: result.incidents || [] });
  }

  // 舞台商演的地圖行程仍用 demo 的 act，能力判定使用演出類型。
  // 12/10：戲劇類分成電視劇、音樂劇、電影（暫定對應：電視劇／電影評表演，音樂劇算舞台演出）。舊存檔的「戲劇」照戲劇算。
  const DRAMA_GIGS = { 電視劇: '戲劇', 電影: '戲劇', 音樂劇: '舞台演出', 戲劇: '戲劇' };
  const DRAMA_ACT = { 電視劇: '雜誌拍攝', 電影: '雜誌拍攝', 音樂劇: '聲樂練習', 戲劇: '雜誌拍攝' }; // 地圖上去哪裡：拍攝在攝影棚／影視片場、音樂劇排練在練習室
  // 每種通告類型在地圖上的行程（AI 產生的通告照這個配，才接得起來）
  const GIG_ACT = { 綜藝: '綜藝錄影', 代言: '雜誌拍攝', 商演: '聲樂練習', 音樂: '錄音', 電視劇: '雜誌拍攝', 電影: '雜誌拍攝', 音樂劇: '聲樂練習' };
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

  function acceptGig(st, world, gi, name) {
    const offer = Number.isInteger(gi) && world.通告[gi];
    const invited = Array.isArray(offer?.invitedMembers) ? offer.invitedMembers : null;
    const members = invited || [name];
    if (!offer || st.世界.已結束 || !members.length || new Set(members).size !== members.length || members.some(n=>!has(st.成員,n)) || (invited && !invited.includes(name))) return fail('invalid', '通告或成員無效，或年度已結束');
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
    if (list(world, '活動紀錄').some(a =>
      a.year === date.year && a.day === day && a.status !== 'cancelled' && a.members.some(n=>members.includes(n)))) {
      return fail('invalid', '該成員那天已經有別的通告或活動');
    }
    if (!Number.isFinite(st.公司?.資金) || !Number.isFinite(world.本月收入)) return fail('invalid', '公司帳務資料無效');
    const state = U.clone(st), nextWorld = U.clone(world), nextOffer = nextWorld.通告[gi];
    writeDate(state.世界, date);
    rememberForcedRest(state, date);
    const gigId = offer.id || newId(nextWorld, '通告紀錄', 'gig');
    const activity = { id: newId(nextWorld, '活動紀錄', 'activity'), type, members: [...members], year: date.year,
      day, hours: null, slot: offer.slot, status: 'planned', gigId, officialShow: true };
    const deposit = Math.round(meta.contract.pay * 0.3);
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

  // ---------- 事件 ----------
  const EVENT_TYPES = ['取消', '遲到', '缺席', '醜聞', '過量工作', '封殺'];
  const CONFIRMED_FACTS = { 醜聞: 'publishedScandal', 過量工作: 'confirmedOverwork', 封殺: 'confirmedBlacklisting' };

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
        request.activityType !== '休息' && actOf(st, event.member) === request.activityType) {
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
    rememberForcedRest(state, context.date);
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
    comeback.forEach(name => { if (ev.length < 3) ev.push(`${name} 宣布下個月回歸。`); });
    const r = {
      m: month, y: year, rank, rd: Number.isInteger(rank) && Number.isInteger(world.上月名次) ? world.上月名次 - rank : null, prev: world.上月名次 ?? null,
      fans: st.團體.粉絲, fd: st.團體.粉絲 - world.月初粉絲,
      inc: world.本月收入, rep: st.團體.口碑, repd: st.團體.口碑 - world.月初口碑,
      personalPay: settlePersonalPay(st, world),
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
      world.新通告待提 = true; // 下一回合告訴劇情 AI 一次
      if (world.通告來源 === 'demo') world.通告 = [...world.通告.filter(g => g.done || (g.programId && !gigPassed(st,g))), ...demoGigs().filter(g=>!g.n.includes('《週末大挑戰》') || !world.綜藝檔案?.weekend)];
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
  const showCandidates = (st,world)=>[
    ...Object.entries(st.成員||{}).map(([name,m])=>({id:'member:'+name,name,group:st.團體.團名,skills:m.技能,popularity:m.人氣,reputation:st.團體.口碑,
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
    const lineup=[...cast,...reply.guests];if(lineup.some(x=>x.startsWith('rival-member:')&&lineup.includes('rival:'+x.split(':')[1])))return fail('invalid','整團與其個別成員不可重複入選');
    const task=typeof reply.task==='string'?reply.task.trim().slice(0,500):'';
    const invited=[...cast,...reply.guests].filter(x=>x.startsWith('member:')).map(x=>x.slice(7));
    if(!task||!SLOTS.includes(reply.slot)||(invited.length&&(!Number.isSafeInteger(reply.pay)||reply.pay<10000||reply.pay>500000||!['S','A','B','C','D'].includes(reply.grade))))return fail('invalid','節目任務、時段或原有通告報價格式無效');
    if(plan.day===d.day&&SLOTS.indexOf(reply.slot)<SLOTS.indexOf(st.世界.時段))return fail('invalid','錄製時段已過');
    if(!prior)book.seasons[plan.season]={cast:[...cast],excluded:[]};
    const episode={id:plan.episodeId,year:d.year,day:plan.day,season:plan.season,slot:reply.slot,cast:[...cast],guests:[...reply.guests],task,invitedMembers:invited,status:'planned'};
    book.episodes.push(episode);
    if(def.id==='weekend') world.通告=world.通告.filter(g=>g.done||g.programId||!g.n?.includes('《週末大挑戰》'));
    if(invited.length){
      const id='gig:'+episode.id;
      world.通告.push({id,n:'《'+def.name+'》第'+book.episodes.length+'集',type:'綜藝',g:reply.grade,pay:reply.pay,fit:'綜藝',act:'綜藝錄影',done:'',status:'offered',year:d.year,day:plan.day,slot:reply.slot,programId:def.id,episodeId:episode.id,invitedMembers:invited,task});
      episode.gigId=id;
    }
    book.nextDay+=U.rand(15,30);
    return {ok:true,status:'ok',episode};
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
      const rowsFor=member=>matches.filter(a=>!member||a.members?.includes(member)||a.performance?.some(r=>r.member===member)).map(a=>rowFor(a,member)).filter(a=>a.score!==null);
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
      award(rule.title,'全年已記錄表現取平均；依獎項納入次數、曝光、品牌提升或作品評價，缺少依據不入圍',points,{times:matches.length,individual},pool);
    }
    const team=teamWord(setup),gender={STARLIGHT:'男團',NOVA:'男團',VELVET:'女團',AURORA:'女團',[PRESET_GROUPS.boy]:'男團',[PRESET_GROUPS.girl]:'女團'};
    award('年度最佳'+team,'年末人氣、口碑及年度已記錄成果',g=>0.5*g.popularity+0.4*g.reputation+Math.min(10,g.me?done.length:(world.年度對手表現||[]).filter(r=>r.group===g.name&&r.year===year).length),{},groups.filter(g=>g.me||team==='團體'||gender[g.name]===team));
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
        Object.values(w.強制休息 || {}).forEach(entry => rebase(entry, 'observedDay'));
      }
    }
    writeDate(w, date);
    rememberForcedRest(st, date);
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
      if (!Array.isArray(m.行程)) m.行程 = defaultSchedule(i);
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

  SM.World = { payTerms, payDetail, GIG_ACT, gigPassed, gigWhen, memberGigs, fixGigDate, fixGigDates, DRAMA_GIGS, DRAMA_ACT, gigActivityType, yearText, monthText, ymText, MONTHS, zhMonth, migrate, ZONES, LOC, OFFICE, mapFor, placeLabel, AGENCY, OUTSIDERS, ACT, ACTS, DAYS, SLOTS, WEEKS_PER_MONTH, COLORS, GIGS, RIVALS, SPEED_LABEL, defaultSchedule, color, initial,
    PROGRAMS, showCandidates, showPlans, planShow, showBrief, endingFor, checkBankruptcy,
    dateOf, dayIdx, timeText, sceneText, advance, endDay, nextDay, locOf, membersAt, presentNow, presentForPrompt, actOf, myScore, influence, ranking, myRank, rankText, agencyGroup, PRESET_GROUPS, addRivalNews, rivalNews, rivalEvidence, rivalMonth, RIVAL_LEVELS, RIVAL_MEMBERS, planRivals, publishRivals, rivalMonthNews, lastTrouble, acceptGig, settleGigPayment, checkActivity, beginActivity, settleActivity, registerEvent, settleEvent, monthEnd, initMonthWork, monthPending, pendingMonth, completeMonthTask, runMonthTasks, MONTH_TASKS, yearEnd, yearAwards, AWARD_RULES, fallbackAdvice };
})();
