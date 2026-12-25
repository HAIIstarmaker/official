/* 小手機介面。所有訊息與事件都透過 SM.Phone 保存。 */
(function () {
  'use strict';
  const SM = window.SM, G = SM.Game, P = SM.Phone, S = SM.Settings, esc = SM.util.esc;
  if (SM.PhoneApps) return;
  const DIAL_LIMIT = 60;
  const { startTone, stopTone, hash, portrait, callIcon } = SM.PhoneUI;
  const dialSince = new Map();
  setInterval(() => {
    document.querySelectorAll('[data-dial-since]').forEach(el => {
      const sec = Math.floor((Date.now() - Number(el.dataset.dialSince)) / 1000);
      if (sec >= DIAL_LIMIT) { stopTone(); el.removeAttribute('data-dial-since'); P.endCall(el.dataset.dialCall, 'timeout'); }
    });
  }, 1000);
  const scopes = [
    ['phone', '電話', 'call'], ['browser', '瀏覽器'], ['camera', '相機'],
    ['forum', '粉絲論壇'], ['live', '直播'], ['shop', '商城'], ['wallet', '錢包'], ['bank', '銀行'],
    ['calendar', '行事曆'], ['gallery', '相簿', 'photos'],
    ['mail', '信箱'], ['memo', '備忘錄'], ['map', '地圖'], ['player', '音樂', 'music'], ['members', '成員的手機', 'member'], ['settings', '設定']
  ];
  const appGlyphs = {
    instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
    x: '<path d="M5 4h4l10 16h-4zM19 4 5 20"/>',
    rednote: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 9h8m-8 5h6"/>',
    member: '<rect x="6" y="2" width="12" height="20" rx="3"/><circle cx="12" cy="9" r="2"/><path d="M8.5 16a3.5 3.5 0 0 1 7 0"/>',
    photos: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m4 17 5-5 4 4 3-3 4 4"/><circle cx="15" cy="9" r="1.3"/>',
    music: '<path d="M9 18V5l11-2v13M9 8l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/>',
    live: '<rect x="3" y="6" width="18" height="12" rx="3"/><path d="m10 9 5 3-5 3z"/>',
    shop: '<path d="M5 8h14l1 12H4L5 8Zm4 0V6a3 3 0 0 1 6 0v2"/>',
    wallet: '<path d="M4 7a2 2 0 0 1 2-2h12v14H6a2 2 0 0 1-2-2zM4 8h16v9H4m12-5h2"/>',
    bank: '<path d="m3 9 9-5 9 5zM5 9v8m4.700-8v8m4.600-8v8M19 9v8M3 20h18"/>',
    settings: '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="8" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="17" r="2" fill="currentColor"/>',
    trending: '<path d="M13 3c1 5 6 6 6 12a7 7 0 0 1-14 0c0-3 2-5 3-6-.1 2 1 3 2 3 2-2 3-5 3-9Z"/><path d="M15 17a3 3 0 0 1-6 0c0-1 1-3 3-4 0 2 3 2 3 4Z"/>',
    news: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h3v3H8zM14 8h2m-2 3h2m-8 4h8"/>',
    forum: '<path d="M14 16H8l-4 3v-5a6 6 0 0 1 4-10h6a6 6 0 0 1 0 12Z"/><path d="M17 8a5 5 0 0 1 3 8v4l-3-2h-4M8 9h6m-6 3h4"/>',
    rivals: '<path d="M4 19V5m0 14h16M8 15l4-5 3 2 5-6m-5 0h5v5"/>',
    chat: '<path d="M20 11a7 7 0 0 1-7 7H9l-5 3v-6a7 7 0 0 1 6-11h3a7 7 0 0 1 7 7Z"/><path d="M8 11h.01m4 0h.01m4 0h.01"/>',
    line: '<path d="M20 11a8 7 0 0 1-8 7l-4 3v-4a8 7 0 1 1 12-6Z"/><path d="M9 9v4h2m2-4v4h3"/>',
    kakao: '<path d="M20 11a8 6 0 0 1-8 6h-1l-4 3 1-4a8 6 0 1 1 12-5Z"/><path d="M9 11h6"/>',
    naver: '<path d="M7 17V7l10 10V7"/>',
    weibo: '<ellipse cx="10.5" cy="14" rx="7.5" ry="4.5"/><ellipse cx="10.5" cy="14" rx="2.7" ry="1.6"/><path d="M16 7a4 4 0 0 1 4 4m-4-8a8 8 0 0 1 8 8"/>',
    korea: '<path d="M20 9c0 5-8 9-8 9S4 14 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1Z"/>',
    china: '<path d="M10 4 7 20m10-16-3 16M5 9h15M4 15h15"/>',
    japan: '<rect x="6" y="4" width="13" height="16" rx="2"/><path d="M9 4v16M4 8h4m-4 4h4m-4 4h4m5-7h3m-3 4h3"/>'
  };
  Object.assign(appGlyphs, {
    call: callIcon,
    browser: '<circle cx="12" cy="12" r="9"/><path d="m15.500 8.500-2 5-5 2 2-5z"/>',
    camera: '<path d="M4 8h3l1.500-2.500h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3.500"/>',
    edit: '<path d="m4 20 1-4L16 5l3 3L8 19z"/>',
    calendar: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4m6-4v4"/>',
    heart: '<path d="M12 20S4 15 4 9.2A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 8 2.2C20 15 12 20 12 20Z"/>',
    comment: '<path d="M12 4c5 0 8.500 3 8.500 7S17 18 12 18l-4.500 3 .6-3.800C5 16 3.500 13.800 3.500 11 3.500 7 7 4 12 4Z"/>',
    share: '<path d="M21 3 3 10l7 3 3 7zM10 13 21 3"/>', save: '<path d="M6 4h12v17l-6-5-6 5z"/>',
    home: '<path d="m4 11 8-7 8 7v9h-5v-6H9v6H4z"/>', search: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
    person: '<circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 18v3"/>',
    gift: '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M3 9h18M12 9v11M12 9S7 8 8 5s4 1 4 4c0-3 3-7 4-4s-4 4-4 4"/>',
    poke: '<path d="M9 11V5a2 2 0 0 1 4 0v6l4 1c2 .5 2 2 1.500 4L17 21h-6l-5-6c-1-2 1-3 3-1"/>',
    smile: '<circle cx="12" cy="12" r="8.500"/><path d="M8.500 14a4 4 0 0 0 7 0M9 9.500h.01M15 9.500h.01"/>',
    refresh: '<path d="M19 8a8 8 0 1 0 1 5M20 4v5h-5"/>',
    flowers: '<circle cx="12" cy="8" r="2.200"/><circle cx="12" cy="4" r="2"/><circle cx="16" cy="8" r="2"/><circle cx="8" cy="8" r="2"/><circle cx="12" cy="12" r="2"/><path d="M12 14v7m0-2c3 0 4-1 5-3m-5 3c-3 0-4-1-5-3"/>',
    notebook: '<rect x="6" y="3" width="13" height="18" rx="2"/><path d="M10 3v18M4 7h4M4 12h4M4 17h4m5-9h3"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7.500 8 6 8-6"/>',
    memo: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 11h7m-7 4h7m-7 3h4"/>',
    map: '<path d="M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21Z"/><circle cx="12" cy="9.500" r="2.500"/>',
    wall: '<rect x="6" y="3" width="12" height="18" rx="3"/><path d="m6 16 4-4 3 3 2-2 3 3"/>',
    grid: '<rect x="4" y="4" width="6.500" height="6.500" rx="1.800"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="1.800"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="1.800"/><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="1.800"/>',
    text: '<path d="M4 18 9 6l5 12M5.700 14h6.600M15.500 18l2.750-7L21 18m-4.600-2.300h3.700"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 21h4"/>',
    spark: '<path d="M11 4c.8 5 2 6.200 7 7-5 .8-6.200 2-7 7-.8-5-2-6.200-7-7 5-.8 6.200-2 7-7ZM19 15v5m-2.500-2.500h5"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18-3-3-3-15 0-18Z"/>',
    play: '<path d="M7 4.500v15l12-7.500z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
    prev: '<path d="M19 5v14L9 12zM6 5v14" fill="currentColor"/>', next: '<path d="M5 5v14l10-7zM18 5v14" fill="currentColor"/>',
    headphones: '<path d="M4 15v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="2"/><rect x="17" y="14" width="4" height="6" rx="2"/>'
  });
  const tabGlyphs = { '': 'home', fans: 'comment', stories: 'refresh', search: 'search', mine: 'person', following: 'heart', trends: 'trending', trending: 'trending', super: 'china', saved: 'save' };
  const stickers = ['👍', '🥹', '😂', '🫶', '😴', '🔥', '🍱', '💪'];
  const liveGifts = [['氣球', '🎈'], ['花束', '💐'], ['星星', '🌟'], ['皇冠', '👑']];
  const fanNames = ['糖漬檸檬', '三號燈牌', '夜貓剪輯', '路過的', '副歌請大聲', '半糖去冰', '今天也早睡', '第七排'];
  const wallpapers = [['team', '團員'], ['city', '城市（隨時段變換）'], ['stage', '舞台'], ['winter', '冬夜'], ['night', '夜幕'], ['dawn', '晨光']];
  const iconLooks = [['color', '彩色'], ['glass', '毛玻璃'], ['mono', '黑白']];
  const textSizes = [['s', '小'], ['m', '標準'], ['l', '大'], ['xl', '特大']];
  // 聊天外觀：氣泡色附上看得清楚的文字色。
  const bubbles = { app: ['跟著 App'], pink: ['粉紅', '#ffc2d6', '#3b1220'], violet: ['紫', '#d5c8ff', '#241848'], blue: ['藍', '#1f6fe5', '#fff'], mint: ['薄荷', '#b5ecd5', '#0d3325'], black: ['黑', '#25262d', '#fff'] };
  const rooms = { app: ['跟著 App'], white: ['白', '#fff'], cream: ['奶油', '#f6efe1'], pink: ['淡粉', '#fbe6ec'], blue: ['淡藍', '#dce9f7'], city: ['城市', ''] };
  const roomColors = { kakao: '#b9cbdb', line: '#8fb0d3', wechat: '#ededed' }, bubbleColors = { kakao: '#fee500', line: '#8de055', wechat: '#95ec69' };
  const clocks = { 上午: 10, 下午: 15, 晚上: 20 };
  const IMG = window.SM_IMAGES;
  const picture = file => IMG && file ? IMG.url(file) : '';

  const plainDate = value => SM.World.zhMonth(value || '').replace(/ · ([一二三四五六七八九十]+月) · /, ' $1 ');
  const shortDate = value => String(value || '').split(' · ').at(-1);
  const compact = value => value >= 10000 ? `${(value / 10000).toFixed(1).replace('.0', '')} 萬` : value.toLocaleString('zh-TW');
  const publicEmpty = {
    news: ['還沒有新聞', '公開活動登上新聞後，文章會出現在這裡。'],
    trending: ['目前沒有熱搜', '有新的公開話題時，就能在這裡查看討論。'],
    live: ['目前沒有直播內容', '公開直播間和團員的直播紀錄會出現在這裡。'],
    rivals: ['還沒有對手動態', '目前的團體排行可在下方查看。'],
    special: ['還沒有新貼文', '團員在這個平台發布的內容會出現在這裡。']
  };
  const publicAppLabels = { trending: '熱搜', news: '新聞', rivals: '對手動態', special: '粉絲平台', forum: '論壇', live: '直播' };
  const renderGlyph = key => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${appGlyphs[key] || appGlyphs.news}</svg>`;
  // 粉絲討論照當地習慣：韓娛用 theqoo，中娛在微博超話，日娛在 X。中娛的錢包在微信的「我」。
  const forumNames = { korea: 'theqoo' }, forumGuests = { korea: '無名德庫' };
  const hiddenApps = { korea: [], china: ['forum', 'wallet'], japan: ['forum'] };
  const qooBoards = { square: '廣場', idol: '偶像討論', drama: '影視演員' };
  const qooNotices = {
    'forum:intros': ['發文前請先看版規', '全站匿名，發文和留言都不會顯示帳號。\n請勿人身攻擊、爆料私生活，或公開藝人未公布的行程。'],
    'forum:stage': ['本月閒聊串', '最近重複在看的舞台、在聽的歌，都可以留在這裡。']
  };
  const regionalApps = {
    korea: [['chat', 'KakaoTalk', 'kakao'], ['instagram', 'Instagram'], ['x', 'X'], ['fan-chat', '付費粉絲聊天', 'korea']],
    china: [['chat', '微信', 'wechat'], ['weibo', '微博'], ['rednote', '小紅書']],
    japan: [['chat', 'LINE', 'line'], ['x', 'X'], ['instagram', 'Instagram'], ['club', '粉絲俱樂部', 'japan']]
  };
  appGlyphs.wechat = appGlyphs.chat;
  appGlyphs.theqoo = '<circle cx="11.5" cy="11.5" r="7" stroke-width="2.6"/><path d="m14 14 5.5 5.5" stroke-width="2.6"/>';
  const socialTabs = {
    instagram: [['', '動態'], ['stories', '限時動態'], ['search', '搜尋'], ['mine', '我的相簿']],
    x: [['', '推薦'], ['following', '追蹤中'], ['trends', '趨勢'], ['search', '搜尋'], ['mine', '我的帳號']],
    weibo: [['', '首頁'], ['trending', '熱搜'], ['super', '超話'], ['mine', '個人頁']],
    rednote: [['', '發現'], ['search', '搜尋'], ['saved', '收藏'], ['mine', '個人頁']],
    'fan-chat': [['', '藝人'], ['following', '已訂閱'], ['mine', '我的']],
    club: [['', '俱樂部'], ['following', '已加入'], ['mine', '我的']]
  };
  function mount(button, ringBox) {
    if (!button) return;
    let view = 'home', chat = '', postId = '', gameId, scrollToComments = false, presenting = false;
    let chatAtEnd = false, showTransfer = false;
    // say() 的提示會留在同一個畫面，畫面重畫時不會被洗掉；換畫面才消失。
    let sayNote = null;
    // 每個 App 的未讀數：訊息、該 App 的新貼文，加上別人回覆你的通知（懸浮球的總數也用這個加總，兩邊才對得起來）
    // 熱搜沒有自己的 App：中娛在微博、韓娛在 NAVER、日娛在 X 的熱搜頁
    const trendApp = market => market === 'china' ? 'weibo' : market === 'korea' ? 'browser' : 'x';
    const appCount = (phone, id, market) => (id === 'chat' ? phone.messages.filter(message => message.unread).length
      : phone.posts.filter(post => post.kind === id && !P.isExample(post) && post.unread).length)
      + (id === trendApp(market) ? phone.posts.filter(post => post.kind === 'trending' && !P.isExample(post) && post.unread).length : 0)
      + (phone.socialNotices || []).filter(notice => notice.app === id).length;
    let panel = '', voiceDraft = '', chatTab = '', unreadOnly = false, story = -1, calendarDay = 0, giftBar = false;
    let addFriendOpen = false; // 好友頁「加好友」表單有沒有打開，重畫時保持
    const openVoices = new Set(), danmuStart = new Map();
    let profileAlt = '';
    let profileApp = '', profileDraft = null, composing = false, cameraText = '', cameraShot = '', pendingPhoto = '';
    const cameraPeople = new Set();
    // 只在個人檔案編輯期間保留預覽，儲存時才建立永久圖片 ID。
    let previewPhoto = '', photoRequest = 0, uploadingAvatar = false;
    const draftPhoto = 'preview:avatar';
    const photoStorageError = '無法保存圖片，請確認瀏覽器儲存空間及權限。';
    function clearProfileDraft() {
      ++photoRequest;
      uploadingAvatar = false;
      previewPhoto = '';
      profileDraft = null;
    }
    let owner = '', spacePage = '', spaceQuery = '', liveArchive = false, forumQuery = '', quoting = '';
    let writingTopic = false, showOrders = false, walletThread = '', forumBoard = '', openingApi = false;
    const appearanceKey = 'starmaker.phone.appearance';
    const layoutKey = 'starmaker.phone.layout';
    let wallpaper = 'team';
    const defaultDock = ['phone', 'browser', 'camera'];
    let layout = { v: 2, dock: defaultDock, order: [], notices: true, badges: true, icons: 'color', text: 'm', bubble: 'app', room: 'app' };
    let noteDraft = null;
    try {
      const picked = localStorage.getItem(appearanceKey) || '';
      if (wallpapers.some(([id]) => id === picked) || (picked.startsWith('photo:') && P.photoUrl(picked.slice(6)))) wallpaper = picked;
      const saved = JSON.parse(localStorage.getItem(layoutKey));
      if (saved && Array.isArray(saved.dock) && Array.isArray(saved.order)) {
        layout = { v: 2, dock: saved.v === 2 ? saved.dock.slice(0, 4) : layout.dock, order: saved.order, notices: saved.notices !== false, badges: saved.badges !== false,
          icons: iconLooks.some(([id]) => id === saved.icons) ? saved.icons : 'color', text: textSizes.some(([id]) => id === saved.text) ? saved.text : 'm',
          bubble: Object.hasOwn(bubbles, saved.bubble) ? saved.bubble : 'app', room: Object.hasOwn(rooms, saved.room) ? saved.room : 'app' };
      }
    } catch {}
    const scrollPositions = new Map();
    const appList = region => [...(regionalApps[region] || [['chat', '訊息']]), ...scopes.filter(([id]) => !(hiddenApps[region] || ['forum']).includes(id))]
      .map(([id, label, glyph = id]) => [id, id === 'forum' && forumNames[region] || (id === 'browser' && region === 'korea' ? 'NAVER' : label),
        id === 'forum' && region === 'korea' ? 'theqoo' : id === 'browser' && region === 'korea' ? 'naver' : glyph]);
    const memberList = region => {
      const [, name, glyph] = appList(region)[0];
      // 成員那一邊的付費粉絲聊天（韓娛）／粉絲俱樂部（日娛）：成員發給粉絲的內容
      const fanApp = appList(region).find(([id]) => id === 'fan-chat' || id === 'club');
      return [['member-chat', name, glyph], ['member-social', '社群', 'instagram'], ...(fanApp ? [fanApp] : []), ['photos', '照片', 'photos'],
        ['notes', '備忘錄', 'japan'], ['orders', '購物紀錄', 'shop'], ['music', '歌單', 'music'], ['searches', '搜尋紀錄', 'search']];
    };
    const drafts = new Map();
    const forumDrafts = new Map();
    const socialDrafts = new Map();
    const dialog = document.querySelector('#sm-phone');
    const achievement = document.querySelector('#sm-achievement');
    const nav = dialog.querySelector('[data-phone-nav]'), body = dialog.querySelector('[data-phone-body]');
    const dockNav = dialog.querySelector('[data-phone-dock]');
    // 桌面最多三行（十二格）。超過時，再把後面這幾個收進群組。
    const folderApps = ['map', 'player', 'phone', 'browser', 'camera'], folderSpare = ['bank', 'wallet', 'gallery', 'shop'];
    const folder = document.createElement('nav');
    folder.className = 'phone-folder'; folder.hidden = true; folder.dataset.phoneNav = ''; folder.setAttribute('aria-label', '更多 App');
    dockNav.after(folder);
    function showFolder(on) {
      const was = !folder.hidden;
      folder.hidden = !on; body.inert = dockNav.inert = on;
      if (on) folder.querySelector('button')?.focus({ preventScroll: true });
      else if (was) nav.querySelector('[data-phone-folder]')?.focus({ preventScroll: true });
    }
    const content = body.querySelector('[data-phone-content]'), phoneTitle = dialog.querySelector('#phone-title');
    const overview = body.querySelector('[data-phone-overview]');
    const composer = dialog.querySelector('[data-phone-composer]');
    const homeKey = dialog.querySelector('[data-phone-home]');
    const back = dialog.querySelector('[data-phone-back]');
    const empty = (copy) => `<p class="phone-empty">${esc(copy)}</p>`;
    const countLabel = n => n ? ` <span class="phone-unread" aria-label="${n} 則未讀">${n}</span>` : '';

    function open() {
      if (!dialog.open) dialog.showModal();
      button.setAttribute('aria-expanded', 'true');
      render();
      markVisibleChatRead();
    }
    function markVisibleChatRead() {
      if (!dialog.open || achievement.open || view !== 'chat' || !chat) return;
      const game = G.view();
      if (game && P.read(game.world).messages.some(message => message.chat === chat && message.unread)) {
        P.markRead(game.id, 'chat', chat);
      }
    }
    const localAvatar = value => typeof value === 'string' ? P.localPhoto(value) : '';
    // 團員和經紀人用自己的照片；其他藝人從圖庫固定分配一張，避開這局團員用掉的臉。
    function faceOf(game, name, face = '') {
      if (Object.hasOwn(game.state.成員, name)) return G.memberPhoto(localAvatar(game.state.成員[name].頭像));
      if (name === (game.state.經紀人?.姓名 || '經紀人')) return localAvatar(game.setup?.manager?.avatar);
      const npc = SM.State.npcOf?.(name);
      if (npc?.avatar && IMG?.url) return IMG.url(npc.avatar);
      const taken = Object.values(game.state.成員).map(member => member.頭像);
      const pool = ['female', 'male'].includes(face) ? (IMG?.[face] || []).map(picture).filter(url => !taken.includes(url)) : [];
      return pool.length ? pool[hash(name) % pool.length] : '';
    }
    function avatar(game, name, fallback = '團', face = '') {
      return portrait(name, faceOf(game, name, face), fallback);
    }
    const accountName = (game, app, as) => P.account(game, app, as).name;
    function meAvatar(game, app, as) {
      const me = P.account(game, app, as);
      return portrait(me.name, me.avatar, me.alt ? '小' : '我');
    }
    // 切換帳號：本帳號＋小號，最多 2 個小號
    function accountSwitch(game, app) {
      if (!P.ALT_APPS.has(app) || owner) return '';
      const now = P.account(game, app).id, alts = P.altsOf(game.world, app);
      const row = (id, label) => `<button type="button" data-phone-use="${esc(app)}|${esc(id)}" aria-pressed="${id === now}">${meAvatar(game, app, id)}<span>${esc(label)}</span></button>`;
      return `<div class="phone-acct-switch" role="group" aria-label="切換帳號"><small>切換帳號</small>${row('', accountName(game, app, '') + '（本帳號）')}${alts.map(item => row(item.id, item.name)).join('')}${
        alts.length < 2 ? `<button type="button" data-phone-add-alt="${esc(app)}">${renderGlyph('plus')}<span>開一個小號</span></button>` : ''}</div>`;
    }
    // 每個 App 裡「我」的入口：看得到目前的帳號，點了就能改。
    function meCard(game, app, compactCard = false) {
      const me = P.account(game, app);
      return `<button type="button" class="phone-me${compactCard ? ' is-compact' : ''}" data-phone-profile="${app}${me.alt ? '|' + esc(me.id) : ''}">${meAvatar(game, app)}<span><b>${esc(me.name)}${me.alt ? ' <i class="phone-alt-tag">小號</i>' : ''}</b>${me.handle ? `<small>@${esc(me.handle)}</small>` : ''}${me.bio ? `<small>${esc(me.bio)}</small>` : ''}</span><i>${renderGlyph('edit')}編輯</i></button>`;
    }
    function renderProfile(game) {
      const saved = P.account(game, profileApp, profileAlt), me = { ...saved, avatar: saved.avatarId, ...profileDraft };
      const faces = [...new Set([me.avatar, localAvatar(game.setup?.manager?.avatar), ...(IMG?.user || []).map(picture),
        ...Object.values(IMG?.map || {}).map(picture)].filter(Boolean))];
      return `<form class="phone-profile" data-phone-account>
        <fieldset><legend>頭像</legend><div class="phone-face-pick"><label class="phone-upload"><input type="file" accept="image/*" data-phone-upload="avatar" aria-label="從電腦選頭像">${renderGlyph('plus')}</label>${faces.map((url, index) => `<label><input type="radio" name="avatar" value="${esc(url)}" ${url === me.avatar ? 'checked' : ''} aria-label="頭像 ${index + 1}"><img src="${esc(url === draftPhoto ? previewPhoto : P.photoUrl(url))}" alt="" loading="lazy"></label>`).join('')}</div></fieldset>
        <label>名字<input name="name" maxlength="20" required value="${esc(me.name)}" autocomplete="off"></label>
        <label>帳號 ID<input name="handle" maxlength="30" value="${esc(me.handle)}" autocomplete="off"></label>
        <label>簡介<textarea name="bio" maxlength="80" rows="2">${esc(me.bio)}</textarea></label>
        <button class="mbtn" type="submit">儲存</button>${profileAlt ? `<button class="mbtn ghost" type="button" data-phone-remove-alt="${esc(profileApp)}|${esc(profileAlt)}">刪除這個小號</button><p class="phone-note">小號是秘密：網友和成員都不知道這是你。</p>` : ''}</form>`;
    }
    function renderPhone(game, phone) {
      const call = (phone.calls || []).find(item => item.id === postId);
      if (call) {
        const lines = phone.messages.filter(message => message.chat === `call:${call.id}`);
        const job = phone.jobs.filter(item => item.chat === `call:${call.id}` && item.status !== 'done').at(-1);
        const busy = job && P.inFlight(job.id), answered = lines.some(line => line.sender);
        // 撥號中：記下開始等的時間（畫面上不顯示），超過上限自動掛斷。
        if (busy && !answered && !dialSince.has(job.id)) dialSince.set(job.id, Date.now());
        const waiting = busy && !answered ? `<span hidden data-dial-since="${dialSince.get(job.id)}" data-dial-call="${esc(call.id)}"></span>` : '';
        const state = call.incoming && call.ended && !answered ? (call.endReason === 'declined' ? '你拒接了這通來電' : '未接來電') : call.ended ? (call.endReason === 'timeout' && !answered ? `撥了 ${DIAL_LIMIT} 秒沒有打通，已自動掛斷` : '通話已結束') : answered ? '通話中' : busy ? '撥號中…' : job?.status === 'failed' ? '沒有打通（AI 請求失敗）' : job ? '' : '對方沒有接聽';
        return `<section class="phone-call"><div class="phone-call-who">${avatar(game, call.member)}<h3>${esc(call.member)}</h3><p role="status">${state}</p></div>
          <div class="phone-call-lines">${lines.map(line => `<p class="${line.sender ? '' : 'is-me'}">${esc(line.text)}</p>`).join('')}${busy && answered ? '<p class="phone-typing"><span class="phone-visually-hidden">對方正在說話</span><i></i><i></i><i></i></p>' : ''}${waiting}${job && !busy ? retryMarkup(job, '電話') : ''}${call.ended && call.endReason === 'timeout' && !answered ? `<p class="phone-job-why">AI ${DIAL_LIMIT} 秒內沒有回應，所以自動掛斷，不是對方不接。可以再打一次，或到 AI 設定幫小手機換一個比較快的模型。</p>` : ''}${!call.ended && !answered && !job ? '<p class="phone-job-why">AI 有正常回應，是角色這時候選擇不接，不是程式出錯。可以晚點再打。</p>' : ''}</div>
          ${call.ended ? '' : `${answered ? `<form class="phone-call-say" data-phone-call-say><input name="text" maxlength="200" required autocomplete="off" aria-label="在電話裡說" placeholder="說點什麼"><button type="submit" aria-label="說出去">${renderGlyph('share')}</button></form>` : ''}
          <button type="button" class="phone-hangup" data-phone-hangup aria-label="掛斷">${renderGlyph('call')}</button>`}</section>`;
      }
      const recent = (phone.calls || []).filter(item => !item.ringing).slice(-8).reverse();
      const answered = id => phone.messages.some(message => message.chat === `call:${id}` && message.sender);
      return `${recent.length ? `<h3>最近通話</h3><div class="phone-inbox">${recent.map(item => `<button type="button" class="phone-conversation" data-phone-call-log="${esc(item.id)}">${avatar(game, item.member)}<span class="phone-conversation-copy"><b>${esc(item.member)}</b><span>${item.incoming ? (answered(item.id) ? '來電' : item.endReason === 'declined' ? '已拒接' : '未接來電') : answered(item.id) ? '撥出' : '未接通'}</span></span><small>${esc(shortDate(item.date).split(' ').slice(-2).join(' '))}</small></button>`).join('')}</div>` : ''}
        <h3>聯絡人</h3><div class="phone-inbox">${P.contacts(game).map(c => c.name).map(name => `<button type="button" class="phone-conversation" data-phone-dial="${esc(name)}" aria-label="打電話給${esc(name)}">${avatar(game, name)}<span class="phone-conversation-copy"><b>${esc(name)}</b></span><span class="phone-dial">${renderGlyph('call')}</span></button>`).join('')}</div>`;
    }
    function renderBrowser(game, phone) {
      const query = spacePage.startsWith('search:') ? spacePage.slice(7) : '';
      const bar = `<form class="phone-web-bar" data-web-search>${renderGlyph('search')}<input name="query" maxlength="60" required autocomplete="off" aria-label="搜尋" placeholder="搜尋" value="${esc(query)}"></form>`;
      const naver = game.setup?.market === 'korea';
      if (naver && spacePage === 'trending') return bar + renderPublic(game, phone, 'trending');
      const trends = naver && !query && !postId ? phone.posts.filter(post => post.kind === 'trending' && !P.isExample(post)).slice(-5).reverse() : [];
      const trendBox = naver && !query && !postId ? `<section class="phone-naver-trend"><h3>即時熱搜 <button type="button" data-naver-trends>全部熱搜</button></h3>${monthlyPending(phone)}${trends.length
        ? `<ol>${trends.map((post, i) => `<li><button type="button" data-phone-post="${esc(post.id)}"><span class="phone-rank">${i + 1}</span>${esc(post.title)}${post.unread ? ' <i class="phone-new">NEW</i>' : ''}</button></li>`).join('')}</ol>`
        : '<p class="phone-note">還沒有熱搜。</p>'}</section>` : '';
      const news = phone.posts.filter(post => post.kind === 'news' && !P.isExample(post)).slice().reverse().map(post => ({ ...post, author: '娛樂新聞' }));
      const rows = query ? spaceRows(game) : [...news, ...spaceRows(game, '')];
      const progressFor = page => retryMarkup(phone.jobs.filter(item => item.kind === 'space' && item.key === P.spaceKey('browser', '', page) && item.status !== 'done').at(-1), '網頁');
      const entry = postId && [...rows, ...spaceRows(game, '')].find(item => item.id === postId);
      if (entry) {
        const full = spaceRows(game, `page:${entry.id}`)[0];
        return `${bar}<article class="phone-article phone-web-page"><small>${esc(entry.author)}${entry.date ? ` · ${esc(shortDate(entry.date))}` : ''}</small><h3>${esc(entry.title || entry.body)}</h3><p>${esc(full?.body || entry.body)}</p></article>${progressFor(`page:${entry.id}`)}`;
      }
      const prefix = '["browser","","search:';
      const recent = Object.keys(phone.spaces || {}).filter(key => key.startsWith(prefix)).map(key => JSON.parse(key)[2].slice(7)).slice(-6).reverse();
      const progress = progressFor(query ? spacePage : '');
      const refresh = !query && !progress && !game.state.世界.已結束 ? `<button type="button" class="phone-refresh" data-space-refresh>${renderGlyph('refresh')}換一批</button>` : '';
      return `${bar}${trendBox}${!query && recent.length ? `<div class="phone-chips" aria-label="最近搜尋">${recent.map(item => `<button type="button" data-web-query="${esc(item)}">${esc(item)}</button>`).join('')}</div>` : ''}
        ${refresh}${progress}<div class="phone-web-list">${rows.map(item => `<button type="button" data-web-open="${esc(item.id)}"><small>${esc(item.author)}</small><b>${esc(item.title || item.body)}</b>${item.title ? `<span class="phone-excerpt">${esc(item.body)}</span>` : ''}</button>`).join('') || (progress ? '' : empty(query ? '找不到相關網頁。' : '輸入關鍵字搜尋，或按「換一批」看今天的網頁。'))}</div>`;
    }
    const cards = phone => (phone.photos || []).filter(item => item.text).map(item => [`card:${item.text}`, item.text]);
    // 相簿裡有兩種照片：遊戲圖檔，和寫下內容的照片卡。
    const thumb = (value, label) => P.cardText(value) ? `<span class="phone-photo-caption" style="--h:${hash(label) % 360}"><span>${esc(label)}</span></span>` : `<img src="${esc(G.memberPhoto(value))}" alt="" loading="lazy">`;
    const shareButtons = value => `<button class="mbtn" type="button" data-forward-photo="${esc(value)}">傳給別人</button><button class="mbtn ghost" type="button" data-share-photo="${esc(value)}">發到社群</button>`;
    function renderCamera(game, phone) {
      const last = cards(phone)[0], names = ['我', ...P.contacts(game).map(c => c.name)];
      const album = `<button type="button" class="phone-last-shot" data-phone-view="gallery" aria-label="打開相簿">${last ? thumb(...last) : renderGlyph('photos')}</button>`;
      if (cameraShot) return `<section class="phone-camera-app"><div class="phone-finder is-shot">${photoCard('', P.cardText(cameraShot))}</div>
        <div class="phone-shot-actions">${shareButtons(cameraShot)}</div>
        <div class="phone-shutter-row">${album}<button type="button" class="phone-retake" data-camera-again>${renderGlyph('camera')}再拍一張</button><span></span></div></section>`;
      return `<form class="phone-camera-app" data-camera><div class="phone-finder"><label for="phone-camera-text">拍到了什麼</label><textarea id="phone-camera-text" name="text" maxlength="200" required placeholder="練習室的鏡子起霧，有人在上面畫了一隻貓">${esc(cameraText)}</textarea></div>
        <div class="phone-chips" role="group" aria-label="畫面裡的人">${names.map(name => `<button type="button" data-camera-person="${esc(name)}" aria-pressed="${cameraPeople.has(name)}">${name === '我' ? '我' : esc(name)}</button>`).join('')}</div>
        <div class="phone-shutter-row">${album}<button type="submit" class="phone-shutter" aria-label="拍照"></button><span></span></div></form>`;
    }
    function renderCompose(game) {
      const draft = socialDrafts.get(screenKey()) || {}, isStory = spacePage === 'stories';
      const picked = P.cardText(draft.image) ? draft.image : P.localPhoto(draft.image);
      return `<form class="phone-social-editor phone-write" data-space-write><div class="phone-write-who">${meAvatar(game, view)}<b>${esc(accountName(game, view))}${P.account(game, view).alt ? ' <i class="phone-alt-tag">小號</i>' : ''}</b><button type="submit" class="mbtn">發布</button></div>${accountSwitch(game, view)}
        ${quoting ? `<blockquote>${esc(quoting)}</blockquote>` : ''}
        <label><span class="phone-visually-hidden">${isStory ? '限時動態文字' : '貼文內容'}</span><textarea name="text" maxlength="800" rows="5" placeholder="${isStory ? '說點什麼' : '有什麼新鮮事？'}">${esc(draft.text || '')}</textarea></label>
        <input type="hidden" name="image" value="${esc(picked)}">
        ${picked ? `<div class="phone-write-photo">${P.cardText(picked) ? photoCard('', P.cardText(picked)) : `<img src="${esc(G.memberPhoto(picked))}" alt="要發布的照片">`}<button type="button" data-write-photo="" aria-label="移除照片">✕</button></div>` : ''}
        <b>加照片</b><div class="phone-photo-pick">${photoPool(game).map(([url, label]) => `<button type="button" data-write-photo="${esc(url)}" aria-pressed="${url === picked}" aria-label="${esc(label)}">${thumb(url, label)}</button>`).join('')}</div>
        <details><summary>用網址貼照片</summary><input name="imageUrl" type="url" aria-label="照片網址" placeholder="https://" value="${esc(draft.imageUrl || '')}"></details></form>`;
    }
    function groupAvatar(game) {
      const names = Object.keys(game.state.成員).slice(0, 2);
      return names.length < 2 ? avatar(game, names[0] || '') : `<span class="phone-avatar-pair" aria-hidden="true">${names.map(name => avatar(game, name)).join('')}</span>`;
    }
    function wallpaperUrl(game, choice = '') {
      const city = () => picture(IMG?.map?.[game.state.世界.時段 === '晚上' ? '傍晚' : game.state.世界.時段] || IMG?.map?.深夜);
      if (owner) return picture(Object.values(IMG?.map || {})[Object.keys(game.state.成員).indexOf(owner) % 4]);
      const id = choice || wallpaper;
      if (id.startsWith('photo:')) return G.memberPhoto(P.photoUrl(id.slice(6)));
      if (id === 'city') return city();
      if (id === 'stage') return picture('預設團/預設團-備用-1.jpeg');
      if (id === 'winter') return picture('預設團/預設團-備用-3.png');
      if (id !== 'team') return '';
      const lead = Object.keys(game.state.成員).map(name => faceOf(game, name)).find(Boolean);
      return lead || city();
    }
    function photoPool(game) {
      return [...cards(P.read(game.world)), ...stockPhotos(game)];
    }
    function stockPhotos(game) {
      const members = Object.keys(game.state.成員).map(name => [localAvatar(game.state.成員[name].頭像), `${name}的照片`]);
      const manager = [faceOf(game, game.state.經紀人?.姓名 || '經紀人'), '我的自拍'];
      const scenes = Object.entries(IMG?.map || {}).map(([slot, file]) => [picture(file), `${slot}的城市街景`]);
      return [...members, manager, ...scenes].filter(([url]) => url);
    }
    const previewText = message => ({ voice: '語音訊息', photo: '傳送了一張照片', sticker: `貼圖 ${message.text}` })[message.type] || message.text;
    function photoCard(url, text) {
      return url ? `<img class="phone-chat-photo" src="${esc(G.memberPhoto(url))}" alt="${esc(text)}">`
        : `<div class="phone-photo-caption" style="--h:${hash(text) % 360}">${renderGlyph('photos')}<span>${esc(text)}</span></div>`;
    }
    function bubble(msg) {
      if (msg.type === 'voice') {
        const seconds = Math.min(59, Math.max(2, Math.ceil(msg.text.length / 4)));
        return `<details class="phone-bubble phone-voice" data-voice="${esc(msg.id)}" ${openVoices.has(msg.id) ? 'open' : ''}><summary aria-label="語音訊息 ${seconds} 秒，點開看文字">${renderGlyph('mic')}<i aria-hidden="true"></i><span>0:${String(seconds).padStart(2, '0')}</span></summary><p>${esc(msg.text)}</p></details>`;
      }
      if (msg.type === 'photo') return photoCard(msg.image, msg.text) + (msg.image && msg.sender ? `<p class="phone-bubble">${esc(msg.text)}</p>` : '');
      if (msg.type === 'sticker') return `<p class="phone-sticker">${esc(msg.text)}</p>`;
      return `<p class="phone-bubble">${esc(msg.text)}</p>`;
    }
    function renderChat(game, phone) {
      const chats = [[P.group, '團體群聊'], ...P.contacts(game).map(c => [P.direct(c.name), c.name])];
      if (!chat) {
        const unreadTotal = phone.messages.filter(message => message.unread).length;
        const wechat = game.setup?.market === 'china';
        const tabs = wechat ? `<nav class="phone-tabbar" aria-label="通訊頁面">${[['', 'comment', '微信'], ['friends', 'notebook', '通訊錄'], ['me', 'person', '我']].map(([id, glyph, label]) =>
          `<button type="button" data-chat-tab="${id}" aria-pressed="${chatTab === id}">${renderGlyph(glyph)}<span>${label}</span></button>`).join('')}</nav>` : `<nav class="phone-tabbar" aria-label="通訊頁面">
          <button type="button" data-chat-tab="friends" aria-pressed="${chatTab === 'friends'}">${renderGlyph('person')}<span>好友</span></button>
          <button type="button" data-chat-tab="" aria-pressed="${!chatTab}">${renderGlyph('comment')}<span>聊天</span></button>
          <button type="button" data-phone-view="wallet">${renderGlyph('wallet')}<span>錢包</span></button></nav>`;
        if (wechat && chatTab === 'me') return `${meCard(game, 'chat')}<div class="phone-me-rows">
          <button type="button" class="phone-set-row" data-phone-view="wallet">${renderGlyph('wallet')}<b>錢包</b><small>${P.walletBalance(game.world).toLocaleString('zh-TW')} 元</small><i aria-hidden="true">›</i></button></div>${tabs}`;
        if (chatTab === 'friends') return `<div class="phone-friends">${wechat ? '' : meCard(game, 'chat')}
          <h3>成員 ${Object.keys(game.state.成員).length}</h3>${Object.entries(game.state.成員).map(([name, member]) =>
            `<button type="button" class="phone-friend" data-phone-chat="${esc(P.direct(name))}">${avatar(game, name)}<b>${esc(name)}</b><small>${esc(member.人設 || (member.定位 || []).join('・'))}</small></button>`).join('')}
          ${(others => others.length ? `<h3>好友 ${others.length}</h3>${others.map(c => `<button type="button" class="phone-friend" data-phone-chat="${esc(P.direct(c.name))}">${avatar(game, c.name)}<b>${esc(c.name)}</b>${c.身分 || c.note || c.nickName ? `<small>${esc(c.身分 || c.note || `暱稱：${c.nickName}`)}</small>` : ''}</button>`).join('')}` : '')(P.contacts(game).filter(c => !c.member))}
          <details class="phone-add-friend"${addFriendOpen ? ' open' : ''}><summary>＋ 加好友</summary><form data-phone-add-friend>
            <label>名字 <input name="name" maxlength="12" required autocomplete="off"></label>
            <label>這個人是誰（可不填） <input name="note" maxlength="80" autocomplete="off" placeholder="例如：電視台製作人，在節目錄影時認識"></label>
            <button class="mbtn" type="submit">加為好友</button></form></details></div>${tabs}`;
        const rows = chats.map(([id, name]) => {
          const messages = phone.messages.filter(message => message.chat === id);
          const last = messages.at(-1), count = messages.filter(message => message.unread).length;
          return { id, name, last, count, order: last ? phone.messages.lastIndexOf(last) : -1 };
        }).filter(row => !unreadOnly || row.count).sort((a, b) => b.order - a.order);
        return `<div class="phone-chips"><button type="button" data-chat-unread="no" aria-pressed="${!unreadOnly}">全部</button><button type="button" data-chat-unread="yes" aria-pressed="${unreadOnly}">未讀${unreadTotal ? ` ${unreadTotal}` : ''}</button></div>
          <div class="phone-inbox">${rows.map(({ id, name, last, count }) => `<button class="phone-conversation" type="button" data-phone-chat="${esc(id)}">
            ${id === P.group ? groupAvatar(game) : avatar(game, name)}<span class="phone-conversation-copy"><b>${esc(id === P.group ? `${game.state.團體?.團名 || ''} 群聊`.trim() : name)}</b><span>${esc(last ? (!last.sender ? '你：' : id === P.group ? `${last.sender}：` : '') + previewText(last) : '還沒有訊息')}</span></span>
            <span class="phone-conversation-meta">${last ? `<small>${esc(shortDate(last.date).split(' ').slice(-2).join(' '))}</small>` : ''}${countLabel(count)}</span>
          </button>`).join('') || empty('沒有未讀訊息。')}</div>${tabs}`;
      }
      const msgs = phone.messages.filter(message => message.chat === chat);
      for (const entry of phone.transfers || []) {
        if (P.direct(entry.member) === chat && !msgs.some(message => message.id === entry.id)) {
          msgs.push({ id: entry.id, receipt: 'transfer', date: entry.date });
        }
      }
      const queued = phone.jobs.filter(job => job.chat === chat && job.kind === 'reply' && job.status !== 'done');
      return `${msgs.some(msg => !msg.receipt) ? editBar() : ''}<div class="phone-thread">${msgs.length ? msgs.map((msg, i) => {
        const stamp = i === 0 || msgs[i - 1].date !== msg.date ? `<p class="phone-thread-date">${esc(plainDate(msg.date))}</p>` : '';
        if (msg.type === 'poke') return `${stamp}<p class="phone-poke">你${esc(msg.text)}${del(msg.id)}</p>`;
        const follows = !stamp && i > 0 && msgs[i - 1].sender === msg.sender && !msgs[i - 1].receipt && msgs[i - 1].type !== 'poke';
        const waiting = !msg.sender && phone.jobs.some(job => job.id === msg.id && job.status !== 'done');
        const transaction = msg.receipt === 'transfer' && phone.transfers?.find(entry => entry.id === msg.id);
        if (transaction) return `${stamp}<article class="phone-message from-player"><button type="button" class="phone-receipt" data-phone-view="wallet">
          <strong>私人轉帳 · ${transaction.amount.toLocaleString('zh-TW')} 元</strong><small>已轉出給 ${esc(transaction.member)} · 查看明細</small></button></article>`;
        if (msg.receipt === 'gift') return `${stamp}<article class="phone-message from-player"><div class="phone-receipt"><strong>${esc(msg.text)}</strong><small>禮物已送達</small></div></article>`;
        return `${stamp}<article class="phone-message${msg.sender ? '' : ' from-player'}${follows ? ' is-follow' : ''}">
          ${msg.sender ? avatar(game, msg.sender) : ''}
          <div>${msg.sender && !follows ? `<small>${esc(msg.sender)}</small>` : ''}${bubble(msg)}</div>
          ${msg.sender ? '' : `<span class="phone-read">${waiting ? '未讀' : '已讀'}</span>`}${del(msg.id)}
        </article>`;
      }).join('') : empty('目前沒有訊息。')}${queued.map(job => P.inFlight(job.id)
        ? `<article class="phone-message" role="status">${chat === P.group ? groupAvatar(game) : avatar(game, chat.slice(7))}<div><p class="phone-bubble phone-typing"><span class="phone-visually-hidden">正在取得回覆…</span><i></i><i></i><i></i></p></div></article>`
        : retryMarkup(job, '回覆')).join('')}</div>`;
    }

    function renderComposer(game) {
      if (game.state.世界.已結束) return empty('這局已結束，可以查閱過往訊息。');
      const memberChat = chat !== P.group;
      const recipient = chat.slice(7);
      const balance = P.walletBalance(game.world);
      const transfer = memberChat && showTransfer ? `<form class="phone-transfer" data-phone-transfer>
        <b>私人帳戶轉帳</b><p>收款人：${esc(recipient)}</p>
        <p>可用餘額：${balance.toLocaleString('zh-TW')} 元</p>
        <label>金額 <input name="amount" type="number" min="1" max="${balance}" step="1" required></label>
        <button class="mbtn ghost" type="submit" ${balance < 1 ? 'disabled' : ''}>確認轉帳</button>
      </form>` : '';
      const tool = (attributes, glyph, label, color) => `<button type="button" ${attributes}><span style="background:${color}">${renderGlyph(glyph)}</span>${label}</button>`;
      const owned = memberChat ? (P.read(game.world).purchases || []).filter(item => !item.delivery) : [];
      const panels = {
        photo: () => `<div class="phone-photo-pick">${photoPool(game).map(([url, label], index) => `<button type="button" data-send-photo="${index}" aria-label="傳送${esc(label)}">${thumb(url, label)}</button>`).join('')}</div>`,
        voice: () => `<form class="phone-voice-form" data-phone-voice><label for="phone-voice-text">想說的話</label><textarea id="phone-voice-text" name="text" rows="2" maxlength="200" required>${esc(voiceDraft)}</textarea><button class="mbtn" type="submit">傳送語音</button></form>`,
        sticker: () => `<div class="phone-sticker-pick">${stickers.map(item => `<button type="button" data-send-sticker="${item}" aria-label="傳送貼圖 ${item}">${item}</button>`).join('')}</div>`,
        gift: () => `<div class="phone-gift-pick">${owned.map(item => {
          const gift = P.gifts.find(entry => entry.id === item.gift);
          return `<button type="button" data-send-gift="${esc(item.id)}"><span>${renderGlyph(item.gift)}</span>${esc(gift?.name || item.gift)}</button>`;
        }).join('') || '<p>還沒有可以送的禮物。</p>'}<button type="button" data-phone-view="shop"><span>${renderGlyph('shop')}</span>去商城</button></div>`
      };
      return `${transfer}<form data-phone-message class="phone-compose">
        <button class="phone-compose-plus" type="button" data-phone-panel="tray" aria-expanded="${!!panel}" aria-label="更多功能">${renderGlyph('plus')}</button>
        <label class="phone-visually-hidden" for="phone-text">輸入訊息</label><textarea id="phone-text" name="message" maxlength="400" rows="1" required placeholder="輸入訊息"></textarea>
        <button class="phone-compose-plus" type="button" data-phone-panel="sticker" aria-label="貼圖">${renderGlyph('smile')}</button>
        <button class="phone-send" type="submit" aria-label="送出">${renderGlyph('share')}</button>
      </form>
      <div class="phone-tray" ${panel === 'tray' ? '' : 'hidden'}>${tool('data-phone-panel="photo"', 'photos', '照片', '#3f9d60')}${tool('data-phone-panel="voice"', 'mic', '語音', '#dd7a26')}
        ${memberChat ? tool(`data-phone-transfer-open aria-expanded="${showTransfer}"`, 'wallet', '轉帳', '#b98900') + tool('data-phone-panel="gift"', 'gift', '送禮', '#d94f7e') + tool('data-send-poke', 'poke', '拍一拍', '#5f6ee0') : ''}
        ${tool('data-phone-panel="sticker"', 'smile', '貼圖', '#1f9d90')}</div>
      ${panels[panel] ? `<div class="phone-panel">${panels[panel]()}</div>` : ''}`;
    }
    // 月底那則熱搜等 AI 寫好才出現；還沒寫好或失敗時，在熱搜上方顯示進度和重試
    const monthlyPending = phone => phone.jobs.filter(job => job.kind === 'public' && job.id.startsWith('monthly:') && job.status !== 'done' && !phone.posts.some(post => post.id === job.id)).map(job => retryMarkup(job, `${job.date}的熱搜`)).join('');
    function retryMarkup(job, label) {
      if (!job || job.status === 'done') return '';
      const progress = P.inFlight(job.id);
      const why = job.status === 'failed' && job.error ? `<small class="phone-job-why">原因：${esc(job.error.title)}${job.error.hint ? `。${esc(job.error.hint)}` : ''}</small>` : '';
      return `<div class="phone-job" role="status"><span>${progress ? `正在取得${label}…` : job.status === 'failed' ? `${label}暫時讀不到。` : `${label}尚未更新。`}${progress ? '' : why}</span>
        ${progress ? '' : `<button class="mbtn ghost" type="button" data-phone-retry="${esc(job.id)}">${job.status === 'failed' ? '重試' : `生成${label}`}</button>`}</div>`;
    }
    const accountList = game => appList(game.setup?.market).filter(([id]) => id === 'chat' || id === 'live' || id === 'mail' || socialTabs[id]);
    const appIcon = glyph => `<span class="phone-mini-icon" data-phone-icon="${glyph}" aria-hidden="true"><span class="phone-app-icon">${renderGlyph(glyph)}</span></span>`;
    const orderedApps = game => {
      const apps = appList(game.setup?.market), rank = id => layout.order.includes(id) ? layout.order.indexOf(id) : layout.order.length + apps.findIndex(([key]) => key === id);
      return apps.slice().sort((a, b) => rank(a[0]) - rank(b[0]));
    };
    const settingPages = { accounts: '我的帳號', wallpaper: '桌布', apps: '主畫面與 App', chat: '聊天外觀', text: '文字大小', notices: '通知', styles: 'App 內容風格' };
    // 每個 App 的氛圍、人物和文章。後台的輸出格式和規則不在這裡。
    const styleLabels = { chat: ['氛圍', '誰會傳訊息', '常聊的事'], phone: ['氛圍', '誰會接電話', '常聊的事'], mail: ['氛圍', '常見寄件人', '常見信件'], browser: ['氛圍', '常見網站', '常見文章'], live: ['氛圍', '常見主播與觀眾', '常見內容'], member: ['氛圍', '會出現的人', '手機裡常見的東西'] };
    const styledApps = game => [...appList(game.setup?.market).filter(([id]) => id !== 'members'), ['member', '成員的手機', 'member']].filter(([id]) => P.styleOf(game.setup?.market, id));
    let styleDraft = null, styleFrom = '';
    let authorFrom = null; // 進作者頁之前在哪一頁、看到第幾則限動，按返回時回到那裡
    const sampleChat = (room, mine, ink) => `<div class="phone-sample" style="--room:${room};--mine:${mine};--mine-fg:${ink}" aria-hidden="true"><p class="phone-bubble">到公司了嗎？</p><p class="phone-bubble is-me">在樓下，馬上到</p></div>`;
    const choices = (kind, list, current) => `<div class="phone-choices" role="group">${list.map(([id, label, face = '']) =>
      `<button type="button" data-set="${kind}:${id}" aria-pressed="${id === current}">${face}<span>${esc(label)}</span></button>`).join('')}</div>`;
    const toggle = (key, label) => `<button type="button" class="phone-set-row" data-set-toggle="${key}" role="switch" aria-checked="${layout[key]}"><b>${label}</b><span class="phone-switch" aria-hidden="true"></span></button>`;
    const settingPage = {
      accounts: game => `<div class="phone-me-list">${accountList(game).map(([id, label]) => `<button type="button" data-phone-profile="${id}">${meAvatar(game, id)}<span><b>${esc(label)}</b><small>${esc(accountName(game, id))}</small></span><i>編輯</i></button>`).join('')}</div>`,
      wallpaper(game) {
        const tile = (id, label, url) => `<button type="button" data-set-wall="${esc(id)}" aria-pressed="${id === wallpaper}"${url ? ` style="background-image:url('${esc(G.memberPhoto(url))}')"` : ''}><span>${esc(label)}</span></button>`;
        return `<div class="phone-walls"><label class="phone-upload"><input type="file" accept="image/*" data-phone-upload="wallpaper" aria-label="從電腦選桌布">${renderGlyph('plus')}<span>選照片</span></label>
          ${wallpaper.startsWith('photo:upload:') ? tile(wallpaper, '我的照片', wallpaperUrl(game)) : ''}
          ${wallpapers.map(([id, label]) => tile(id, label.split('（')[0], wallpaperUrl(game, id))).join('')}
          ${stockPhotos(game).map(([url, label]) => tile(`photo:${url}`, label.replace(/的(照片|城市街景)$/, ''), url)).join('')}</div>`;
      },
      apps: game => `<h3>圖示樣式</h3><div class="phone-set-card phone-icon-looks">${iconLooks.map(([id, label]) => `<button type="button" data-set="icons:${id}" aria-pressed="${id === layout.icons}"><span data-icons="${id}">${appIcon('browser')}${appIcon('photos')}</span>${label}</button>`).join('')}</div>
        <h3>App 排列</h3><p class="phone-set-tip">下排最多放四個。</p>
        <ol class="phone-app-order">${orderedApps(game).map(([id, label, mark], i) => `<li>${appIcon(mark)}<b>${esc(label)}</b>
          <button type="button" data-dock-toggle="${id}" aria-pressed="${layout.dock.includes(id)}" aria-label="${esc(label)}放在下排">下排</button>
          <button type="button" data-phone-move-app="${id}" aria-label="${esc(label)}往前移" ${i ? '' : 'disabled'}>↑</button></li>`).join('')}</ol>
        <button type="button" class="phone-set-reset" data-set-reset>恢復預設排列</button>`,
      chat(game) {
        const glyph = appList(game.setup?.market)[0][2], dot = color => `<i style="background:${color}"></i>`;
        return `${chatSample(game)}<h3>我的氣泡</h3>${choices('bubble', Object.entries(bubbles).map(([id, [label, color]]) => [id, label, dot(color || bubbleColors[glyph] || '#fee500')]), layout.bubble)}
          <h3>聊天背景</h3>${choices('room', Object.entries(rooms).map(([id, [label, color]]) => [id, label, dot(id === 'city' ? cityRoom() : color || roomColors[glyph] || '#b9cbdb')]), layout.room)}`;
      },
      text: game => `${chatSample(game)}${choices('text', textSizes.map(([id, label], i) => [id, label, `<em style="font-size:${14 + i * 4}px">字</em>`]), layout.text)}`,
      styles(game) {
        const apps = styledApps(game), app = apps.find(([id]) => id === postId);
        if (!app) return `<div class="phone-set-card">${apps.map(([id, label, glyph]) => `<button type="button" class="phone-set-row phone-style-row" data-phone-style="${id}">${appIcon(glyph)}<b>${esc(label)}</b><small>${P.styleOf(game.setup.market, id).changed ? '已修改' : '預設'}</small><i aria-hidden="true">›</i></button>`).join('')}</div>`;
        const style = P.styleOf(game.setup.market, postId), value = { ...style, ...styleDraft }, labels = styleLabels[postId] || ['氛圍', '常見網友', '常見文章'];
        return `<form class="phone-style-form" data-style-form>${['mood', 'people', 'posts'].map((field, i) => `<label>${labels[i]}<textarea name="${field}" rows="${i ? 4 : 3}" maxlength="600">${esc(value[field])}</textarea></label>`).join('')}
          <button class="mbtn" type="submit">儲存</button></form>${style.changed ? '<button type="button" class="phone-set-reset" data-style-reset>恢復預設</button>' : ''}`;
      },
      notices: () => `<div class="phone-set-card">${toggle('notices', '主畫面顯示新訊息')}${toggle('badges', 'App 圖示顯示未讀數')}</div>`
    };
    const cityRoom = () => `url('${new URL(picture(IMG?.map?.下午), document.baseURI).href}') center/cover`;
    function chatSample(game) {
      const glyph = appList(game.setup?.market)[0][2], [, mine = bubbleColors[glyph] || '#fee500', ink = '#1b1b12'] = bubbles[layout.bubble];
      return sampleChat(layout.room === 'city' ? cityRoom() : rooms[layout.room][1] || roomColors[glyph] || '#b9cbdb', mine, ink);
    }
    function renderSettings(game) {
      if (settingPage[spacePage]) return `<section class="phone-settings">${settingPage[spacePage](game)}</section>`;
      const { profile, model } = S.resolveRole('phone');
      const connected = !!(profile && model && S.getApiKey(profile.id));
      const name = game.state.經紀人?.姓名 || '經紀人', labelOf = (list, id) => list.find(([key]) => key === id)?.[1] || '';
      const icon = (glyph, tint) => `<span class="phone-set-icon" style="--tint:${tint}">${renderGlyph(glyph)}</span>`;
      const row = (page, glyph, tint, value) => `<button type="button" class="phone-set-row" data-set-page="${page}">${icon(glyph, tint)}<b>${settingPages[page]}</b><small>${esc(value)}</small><i aria-hidden="true">›</i></button>`;
      return `<section class="phone-settings">
        <button type="button" class="phone-me" data-set-page="accounts">${avatar(game, name)}<span><b>${esc(name)}</b><small>各 App 的頭像、名字和簡介</small></span><i aria-hidden="true">›</i></button>
        <div class="phone-set-card">${row('wallpaper', 'wall', '#2f8fd6', labelOf(wallpapers, wallpaper).split('（')[0] || '照片')}${row('apps', 'grid', '#4b5bd6', labelOf(iconLooks, layout.icons))}${row('chat', 'comment', '#1fa653', bubbles[layout.bubble][0])}${row('text', 'text', '#737886', labelOf(textSizes, layout.text))}</div>
        <div class="phone-set-card">${row('notices', 'bell', '#e8483b', layout.notices ? '開啟' : '關閉')}</div>
        <div class="phone-set-card">${row('styles', 'edit', '#c2508a', `${styledApps(game).length} 個`)}<button type="button" class="phone-set-row" data-phone-settings>${icon('spark', '#8a5be0')}<b>小手機 AI</b><small>${connected ? esc(model) : '還沒連線'}</small><i aria-hidden="true">›</i></button>
          <div class="phone-set-row">${icon('globe', '#d97c12')}<b>地區</b><small>${esc(P.market(game)?.label || '尚未選擇')}</small></div></div>
      </section>`;
    }
    const mailProgress = (phone, page) => retryMarkup(phone.jobs.filter(item => item.kind === 'space' && item.key === P.spaceKey('mail', '', page) && item.status !== 'done').at(-1), '信件');
    function renderMail(game, phone) {
      const rows = spaceRows(game, ''), letter = postId && rows.find(row => row.id === postId);
      if (letter) {
        const page = `thread:${letter.id}`, progress = mailProgress(phone, page);
        const card = item => `<article class="phone-letter"><header>${item.mine ? meAvatar(game, 'mail') : avatar(game, item.author)}<span><b>${esc(item.mine ? accountName(game, 'mail') : item.author)}</b><small>${esc(shortDate(item.date))}</small></span></header><p>${esc(item.body)}</p></article>`;
        // 我的信新的在前、對方的回信舊的在前，這裡一來一往排好。
        const replies = spaceRows(game, page), answers = replies.filter(item => !item.mine), mine = replies.filter(item => item.mine).reverse();
        return `<h3 class="phone-letter-title">${esc(letter.title || letter.body)}</h3>${card(letter)}${mine.map((item, i) => card(item) + (answers[i] ? card(answers[i]) : '')).join('')}${progress}
          ${game.state.世界.已結束 ? '' : `<form class="phone-letter-reply" data-space-write><textarea name="text" maxlength="800" rows="3" required aria-label="回信" placeholder="回信">${esc(socialDrafts.get(screenKey())?.text || '')}</textarea><button class="mbtn" type="submit">寄出</button></form>`}`;
      }
      const progress = mailProgress(phone, '');
      return `${progress || game.state.世界.已結束 ? '' : `<button type="button" class="phone-refresh" data-mail-refresh>${renderGlyph('refresh')}收信</button>`}${progress}
        <div class="phone-inbox phone-mails">${rows.map(row => `<button type="button" class="phone-conversation" data-mail="${esc(row.id)}">${avatar(game, row.author)}<span class="phone-conversation-copy"><b>${esc(row.author)}</b><strong>${esc(row.title)}</strong><span>${esc(row.body)}</span></span><small>${esc(shortDate(row.date).split(' ').slice(-2).join(' '))}</small></button>`).join('') || (progress ? '' : empty('收件匣是空的。'))}</div>`;
    }
    function renderMemo(phone) {
      const notes = phone.notes || [];
      if (postId) {
        const note = notes.find(item => item.id === postId);
        return `<form class="phone-memo-page" data-memo><small>${esc(note ? plainDate(note.date) : '新的備忘錄')}</small><textarea name="text" maxlength="2000" aria-label="備忘錄內容" placeholder="寫點什麼">${esc(noteDraft ?? note?.text ?? '')}</textarea>${note ? '<button type="button" class="phone-set-reset" data-memo-delete>刪除</button>' : ''}</form>`;
      }
      return `<div class="phone-memos">${notes.map(note => {
        const [title, ...rest] = note.text.split('\n').filter(line => line.trim());
        return `<button type="button" data-memo-open="${esc(note.id)}"><b>${esc(title)}</b><span>${esc(rest.join(' '))}</span><small>${esc(shortDate(note.date))}</small></button>`;
      }).join('') || empty('還沒有備忘錄。')}</div><button type="button" class="phone-memo-add" data-memo-open="new" aria-label="新增備忘錄">${renderGlyph('edit')}</button>`;
    }
    function renderMap(game) {
      const here = game.state.世界.目前地點, ended = game.state.世界.已結束, picked = window.SM_MAIN?.pendingPlace();
      const spots = zone => zone.places.flatMap(place => place.rooms || [place]), zones = SM.World.mapFor(game.setup);
      const at = name => SM.World.membersAt(game.state, name), hereZone = SM.World.LOC[here]?.zone;
      const slot = ended ? '深夜' : game.state.世界.時段 === '晚上' ? '傍晚' : game.state.世界.時段;
      const chosen = zones.find(zone => zone.name === postId) || zones.find(zone => zone.name === hereZone) || zones[0];
      return `<div class="phone-map" style="background-image:url('${esc(picture(IMG?.map?.[slot] || IMG?.map?.深夜))}')">${zones.map(zone => {
        const faces = spots(zone).flatMap(place => at(place.name));
        return `<button type="button" data-map-place="${zone.name}" aria-pressed="${zone === chosen}" style="left:${zone.x}%;top:${zone.y}%">${faces.length ? `<span class="phone-map-faces">${faces.map(who => avatar(game, who)).join('')}</span>` : ''}<b>${zone.name}</b></button>`;
      }).join('')}</div>
        <h3>${chosen.name}</h3><div class="phone-set-card">${spots(chosen).map(({ name, label }) => `<div class="phone-set-row phone-place"><span class="phone-set-icon" style="--tint:${name === here ? '#2362d8' : '#737886'}">${renderGlyph('map')}</span><b>${label}<small>${esc(at(name).join('、') || '沒有團員在')}</small></b>${name === here ? '<small>目前位置</small>' : name === picked ? '<small>等你送出</small>' : ended ? '' : `<button type="button" class="mbtn ghost" data-map-go="${name}" aria-label="前往${label}">前往</button>`}</div>`).join('')}</div>`;
    }
    const clock = value => Number.isFinite(value) ? `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}` : '0:00';
    function renderPlayer() {
      const M = SM.Music;
      if (!M?.list.length) return empty('還沒有歌曲。');
      const now = M.config.track, key = (id, label, glyph = id) => `<button type="button" data-player="${id}" aria-label="${label}">${renderGlyph(glyph)}</button>`;
      return `<section class="phone-player"><div class="phone-cover-art" style="--h:${now * 115 % 360}">${renderGlyph('music')}</div><h3>${esc(M.list[now].title)}</h3>
        <div class="phone-seek"><input type="range" min="0" max="1000" value="0" data-player-seek aria-label="播放進度"><span data-player-now>0:00</span><span data-player-end>0:00</span></div>
        <div class="phone-player-keys">${key('prev', '上一首')}${M.playing ? key('toggle', '暫停', 'pause') : key('toggle', '播放', 'play')}${key('next', '下一首')}<button type="button" data-player-cycle aria-label="播放方式：${M.modes[M.config.mode]}（按一下切換）" title="${M.modes[M.config.mode]}">${M.modeIcon(M.config.mode, 22)}</button></div>
        </section>
        ${M.error ? `<p class="phone-empty" role="alert">${esc(M.error)}</p>` : ''}<div class="phone-tracks-head"><h3>播放清單</h3><label class="phone-upload"><input type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac" multiple data-player-files aria-label="加入歌曲">${renderGlyph('plus')}加入歌曲</label></div>${M.playlists().length > 1 ? `<div class="phone-chips" role="group" aria-label="歌單">${M.playlists().map(name => `<button type="button" data-player-list="${esc(name)}" aria-pressed="${M.view === name}">${esc(name)}</button>`).join('')}</div>` : ''}<ol class="phone-tracks">${M.tracksIn(M.view).map(i => [M.list[i], i]).map(([track, i]) => `<li><button type="button" data-player-track="${i}" ${i === now ? 'aria-current="true"' : ''}><span class="phone-cover-art" style="--h:${i * 115 % 360}">${renderGlyph('music')}</span><b>${esc(track.title)}</b></button>${track.id ? `<button type="button" class="phone-track-del" data-player-remove="${esc(track.id)}" aria-label="移除${esc(track.title)}">移除</button>` : ''}</li>`).join('')}</ol>`;
    }
    function playerTime() {
      const audio = SM.Music?.audio, seek = content.querySelector('[data-player-seek]');
      if (!audio || !seek) return;
      content.querySelector('[data-player-now]').textContent = clock(audio.currentTime);
      content.querySelector('[data-player-end]').textContent = clock(audio.duration);
      if (!seek.matches(':active')) seek.value = audio.duration ? Math.round(audio.currentTime / audio.duration * 1000) : 0;
    }
    function renderWallet(game, phone) {
      const income = (game.world.月報 || []).filter(r => Number.isSafeInteger(r.personalPay?.amount) && r.personalPay.amount > 0).reverse();
      const bank = (game.world.銀行?.明細 || []).filter(row => row.對象 === SM.Bank.PERSONAL).reverse();
      return `<section class="phone-wallet-card"><small>私人帳戶餘額</small><strong>${P.walletBalance(game.world).toLocaleString('zh-TW')} 元</strong><span>${esc(game.state.經紀人?.姓名 || '經紀人')}</span></section>
        ${income.length ? `<h3>入帳明細</h3><ul class="phone-transfers">${income.map(r =>
          `<li><span>${esc(SM.World.ymText(r.y, r.m))} · ${r.personalPay.kind === 'dividend' ? '老闆分紅' : '經紀人薪資'}<br><strong>＋${r.personalPay.amount.toLocaleString('zh-TW')} 元</strong><br><small>${esc(SM.World.payDetail(r.personalPay))}</small></span></li>`
        ).join('')}</ul>` : ''}
        ${bank.length ? `<h3>銀行明細</h3><ul class="phone-transfers">${bank.map(row =>
          `<li><span>${esc(SM.World.ymText(row.y, row.m))} · 私人${esc(row.類型)}<br><strong>${row.類型 === '借款' ? '＋' : '－'}${row.金額.toLocaleString('zh-TW')} 元</strong></span></li>`).join('')}</ul>` : ''}
        <h3>轉帳明細</h3>
        ${phone.transfers?.length ? `<ul class="phone-transfers">${phone.transfers.slice().reverse().map(entry =>
          `<li>${avatar(game, entry.member)}<span>轉給 ${esc(entry.member)} · ${entry.amount.toLocaleString('zh-TW')} 元<br><small>${esc(shortDate(entry.date))} · 已轉出</small></span></li>`).join('')}</ul>` : empty('還沒有轉帳紀錄。')}`;
    }
    function renderShop(game, phone) {
      const funds = game.state.公司.資金;
      const number = value => value.toLocaleString('zh-TW');
      const purchases = phone.purchases || [];
      const shopNav = `<nav class="phone-weibo-nav" aria-label="商城">
        <button type="button" data-phone-shop-tab="catalog" aria-pressed="${!showOrders}">商品</button>
        <button type="button" data-phone-shop-tab="orders" aria-pressed="${showOrders}">訂單與送禮</button></nav>`;
      if (showOrders) return shopNav + `<div class="phone-shop is-orders">${purchases.length ? purchases.slice().reverse().map(receipt => {
        const gift = P.gifts.find(item => item.id === receipt.gift);
        return `<article><span class="phone-product" data-product="${esc(receipt.gift)}" aria-hidden="true">${renderGlyph(receipt.gift)}</span><div><strong>${esc(gift?.name || receipt.gift)}</strong><small>${receipt.price.toLocaleString('zh-TW')} 元 · ${esc(receipt.date)}</small>
          ${receipt.delivery ? `<small>已送達 ${esc(receipt.delivery.member)}</small>`
            : `<form class="phone-forum-editor" data-phone-gift="${esc(receipt.id)}"><label>收件人 <select name="member" required>
            ${Object.keys(game.state.成員).map(name => `<option>${esc(name)}</option>`).join('')}</select></label>
            <button class="mbtn" type="submit" ${game.state.世界.已結束 ? 'disabled' : ''}>送出禮物</button></form>`}</div></article>`;
      }).join('') : empty('購買的禮物會顯示在這裡。')}</div>`;
      return shopNav + `<p class="phone-note">公司可用資金 ${esc(number(funds))}</p>
        <div class="phone-shop">${P.gifts.map(gift => {
          const owned = purchases.filter(receipt => receipt.gift === gift.id && !receipt.delivery).length;
          const disabled = game.state.世界.已結束 || funds < gift.price;
          return `<article><span class="phone-product" data-product="${gift.id}" aria-hidden="true">${renderGlyph(gift.id)}</span><div><strong>${gift.name}</strong><small>${number(gift.price)} 元 · 已購 ${owned} 件</small><details><summary>商品詳情</summary><small>以公司資金購買，購買後可選團員送禮。</small></details></div>
            <button class="mbtn" type="button" data-phone-buy="${gift.id}" ${disabled ? 'disabled' : ''}>購買</button></article>`;
        }).join('')}</div>`;
    }
    function renderForum(game) {
      const phone = P.read(game.world), inSuper = view === 'weibo' && spacePage === 'super';
      const qoo = !inSuper && game.setup?.market === 'korea';
      const boardOf = topic => qooBoards[topic.board] ? topic.board : topic.board === 'stage' ? 'idol' : 'square';
      const meApp = inSuper ? 'weibo' : 'forum', guest = forumGuests[game.setup?.market] || '板友';
      const writer = name => name === '你' ? accountName(game, meApp) : name || guest;
      const face = name => name === '你' ? meAvatar(game, meApp) : avatar(game, name || guest);
      const topics = P.forumTopics(game.world).filter(topic => inSuper || topic.board !== 'super')
        .map(topic => qoo && qooNotices[topic.id] ? { ...topic, title: qooNotices[topic.id][0], body: qooNotices[topic.id][1] } : topic);
      const selected = topics.find(topic => topic.id === postId), query = forumQuery.trim().toLocaleLowerCase();
      const locked = game.state.世界.已結束;
      const draft = forumDrafts.get(postId) || {};
      const editor = (reply = false) => `<form class="phone-forum-editor" data-phone-forum>
        ${reply ? '' : `${inSuper ? '' : `<label>討論板 <select name="board">${Object.entries(qooBoards).map(([id, label]) => `<option value="${id}" ${(draft.board || forumBoard) === id ? 'selected' : ''}>${label}</option>`).join('')}</select></label>`}
          <label>標題 <input name="title" maxlength="70" value="${esc(draft.title || '')}" required></label>`}
        <label>${reply ? '回覆' : '內容'} <textarea name="body" rows="3" maxlength="1200" required>${esc(draft.body || '')}</textarea></label>
        <button class="mbtn" type="submit">${reply ? '送出回覆' : '發表文章'}</button>
      </form>`;
      // theqoo 全員匿名：沒有頭像和帳號，留言照順序編號。
      const anon = (author, isOp) => `${isOp ? '<em>原PO</em> ' : ''}${author === '版務' ? '公告' : guest}${author === '你' ? ' <i>我</i>' : ''}`;
      const meta = topic => [topic.date && esc(shortDate(topic.date)), topic.views ? `瀏覽 ${topic.views.toLocaleString('zh-TW')}` : ''].filter(Boolean).join(' · ');
      if (qoo && selected) return `<article class="phone-article"><small class="phone-qoo-board">${selected.author === '版務' ? '公告' : qooBoards[boardOf(selected)]}</small><h3>${esc(selected.title)}</h3>
        <small>${anon(selected.author)}${meta(selected) ? ' · ' + meta(selected) : ''}</small><p>${esc(selected.body)}</p>
        <button class="mbtn ghost" type="button" data-forum-follow="${esc(selected.id)}" aria-pressed="${!!phone.followedTopics?.includes(selected.id)}">${phone.followedTopics?.includes(selected.id) ? '取消收藏' : '收藏'}</button></article>
        <h3>留言 ${selected.comments.length}</h3>
        ${floors(postRows(selected, (item, i) => ({ to: '', name: '', face: '', head: `${item.parent ? '' : `<b>${selected.comments.slice(0, i + 1).filter(entry => !entry?.parent).length}.</b> `}${anon(item.author, item.author === '你' && selected.author === '你')}${item.date ? ' · ' + esc(shortDate(item.date)) : ''}` })), { locked, job: threadJob(phone, selected.id) }) || empty('還沒有留言。')}
        ${locked || P.inFlight(threadJob(phone, selected.id)?.id) ? '' : editor(true)}`;
      if (qoo && !writingTopic) {
        const shown = topics.filter(topic => (!query || `${topic.title} ${topic.body || ''}`.toLocaleLowerCase().includes(query)) &&
          (forumBoard === 'followed' ? phone.followedTopics?.includes(topic.id) : forumBoard === 'hot' ? topic.views >= 30000 : topic.pinned || !forumBoard || boardOf(topic) === forumBoard));
        return `<nav class="phone-weibo-nav" aria-label="看板">${[['', '全部'], ['hot', 'HOT'], ...Object.entries(qooBoards), ['followed', '收藏']].map(([id, label]) =>
            `<button type="button" data-phone-board="${id}" aria-pressed="${forumBoard === id}">${label}</button>`).join('')}</nav>
          <form data-forum-search class="phone-social-search"><input name="query" aria-label="搜尋文章" maxlength="60" value="${esc(forumQuery)}"><button>搜尋</button></form>
          <div class="phone-forum-top">${publicRefresh(game, phone, 'forum', '文章')}${locked ? '' : '<button class="mbtn" type="button" data-phone-new-topic>匿名發文</button>'}</div>
          ${shown.length ? editBar() : ''}<div class="phone-feed phone-qoo">${shown.map(topic => `${editing() ? '<div class="phone-deletable">' : ''}<button class="phone-post" type="button" data-phone-post="${esc(topic.id)}">
            <span class="phone-post-copy"><small><b>${topic.author === '版務' ? '公告' : qooBoards[boardOf(topic)]}</b>${topic.views >= 30000 ? '<em>HOT</em>' : ''}${topic.author === '你' ? '<i>我</i>' : ''}</small>
            <strong>${esc(topic.title)}${topic.comments.length ? ` <span>${topic.comments.length}</span>` : ''}</strong>${meta(topic) ? `<small>${meta(topic)}</small>` : ''}</span>${topic.unread ? '<span class="phone-qoo-new" aria-label="未讀"></span>' : ''}</button>${editing() ? del(topic.id) + '</div>' : ''}`).join('') || empty(forumBoard === 'hot' ? '目前沒有熱門文章。' : '這裡還沒有文章。')}</div>`;
      }
      if (selected) return `<article class="phone-article"><h3>${esc(selected.title)}</h3>
        <small>${esc(writer(selected.author))}${selected.date ? ' · ' + esc(selected.date) : ''}</small><p>${esc(selected.body)}</p>
        <button class="mbtn ghost" type="button" data-forum-follow="${esc(selected.id)}" aria-pressed="${!!phone.followedTopics?.includes(selected.id)}">${phone.followedTopics?.includes(selected.id) ? '取消追蹤' : '追蹤主題'}</button></article>
        <h3>回覆</h3>
        ${floors(byLikes(postRows(selected, item => ({ name: writer(item.author), face: face(item.author), head: `${esc(writer(item.author))}${item.date ? ' · ' + esc(item.date) : ''}` }))), { locked, job: threadJob(phone, selected.id) }) || empty('還沒有回覆。')}
        ${locked || P.inFlight(threadJob(phone, selected.id)?.id) ? '' : editor(true)}`;
      if (writingTopic) return editor();
      return `${meCard(game, meApp, true)}<div class="phone-forum-top"><h3>超話</h3>${locked ? '' : '<button class="mbtn" type="button" data-phone-new-topic>發文</button>'}</div>
        <form data-forum-search class="phone-social-search"><input name="query" aria-label="搜尋主題" maxlength="60" value="${esc(forumQuery)}"><button>搜尋</button></form>
        <nav class="phone-weibo-nav" aria-label="討論板">${[['','全部'],['followed','追蹤']].map(([id,label]) =>
          `<button type="button" data-phone-board="${id}" aria-pressed="${forumBoard === id}">${label}</button>`).join('')}</nav>
        ${publicRefresh(game, phone, 'forum', '超話')}
        ${editBar()}<div class="phone-feed">${topics.filter(topic =>
          (!query || `${topic.title} ${topic.body || ''}`.toLocaleLowerCase().includes(query)) &&
          (forumBoard === 'followed' ? phone.followedTopics?.includes(topic.id) : topic.pinned || !forumBoard || (topic.board || 'general') === forumBoard)
        ).map(topic => `${editing() ? '<div class="phone-deletable">' : ''}<button class="phone-post" type="button" data-phone-post="${esc(topic.id)}">${face(topic.author)}
          <span class="phone-post-copy"><strong>${esc(topic.title)}</strong>${topic.body ? `<span class="phone-excerpt">${esc(topic.body)}</span>` : ''}<small>${topic.author === '版務' ? '置頂 · ' : ''}${esc(writer(topic.author))} · ${topic.comments.length} 則回覆</small></span>
          ${countLabel(topic.unread ? 1 : 0)}</button>${editing() ? del(topic.id) + '</div>' : ''}`).join('')}</div>`;
    }
    function publicRefresh(game, phone, kind, label) {
      if (game.state.世界.已結束) return '';
      const job = phone.jobs.filter(entry => entry.only === kind && !P.isExample(entry) && entry.status !== 'done').at(-1);
      return job ? retryMarkup(job, label)
        : `<button class="mbtn ghost" type="button" data-phone-public="${kind}">更新${esc(label)}</button>`;
    }
    function trendFloors(game, phone, post) {
      const app = { china: 'weibo', korea: 'x', japan: 'x' }[game.setup?.market] || 'x';
      return floors(byLikes(postRows(post, item => {
        const name = item.author === '你' ? accountName(game, app) : fanNames[hash(item.text) % fanNames.length];
        return { name, face: item.author === '你' ? meAvatar(game, app) : avatar(game, name), head: esc(name) };
      })), { locked: game.state.世界.已結束, job: threadJob(phone, post.id) });
    }
    function liveFace(game, post) {
      const member = post.id.startsWith('live:') && Object.keys(game.state.成員).find(name => post.title.includes(name));
      return faceOf(game, member || post.author || post.title, post.face || (hash(post.author || post.title) % 2 ? 'female' : 'male'));
    }
    // 記住每則彈幕該出現的時間，畫面重畫時才不會整排重播。
    function danmuMarkup(post, game) {
      const starts = danmuStart.get(post.id) || [], now = Date.now();
      post.comments.forEach((_, index) => { starts[index] ??= Math.max(now, (starts[index - 1] || 0) + 650); });
      danmuStart.set(post.id, starts);
      return post.comments.map((text, index) =>
        `<li style="animation-delay:${starts[index] - now}ms">${text.startsWith('我：') ? `<b>${esc(accountName(game, 'live'))}</b> ${esc(text.slice(2))}` : `<b>${fanNames[hash(text) % fanNames.length]}</b> ${esc(text)}`}</li>`).join('');
    }
    function renderPublic(game, phone, scope = view) {
      const view = scope;
      if (view === 'special' && game.setup?.market === 'china') {
        const ranks = SM.World.ranking(game.state, game.world);
        return `<h3>超話打卡</h3><button class="mbtn" type="button" data-phone-checkin ${game.state.世界.已結束 ? 'disabled' : ''}>打卡</button>
          <p class="phone-note">打卡 ${phone.checkins.length} 次</p><h3>數據榜</h3>
          <ol class="phone-ranking">${ranks.map(row => `<li>${esc(row.name)} <b>${row.unranked ? '未上榜' : esc(row.score)}</b></li>`).join('')}</ol>`;
      }
      const allPosts = phone.posts.filter(post => post.kind === view && !P.isExample(post)).slice().reverse();
      const posts = view === 'live' ? allPosts.filter(post => post.id.startsWith('live:') === liveArchive) : allPosts;
      const selected = allPosts.find(post => post.id === postId);
      if (!selected) {
        const controls = view === 'rivals'
            ? `<h3>目前團體排行</h3><ol class="phone-ranking">${SM.World.ranking(game.state, game.world).map(row => `<li>${esc(row.name)} <b>${row.unranked ? '未上榜' : esc(row.score)}</b></li>`).join('')}</ol>`
            : '';
        const label = publicAppLabels[view];
        const pending = label ? publicRefresh(game, phone, view, label) : '';
        const monthly = view === 'trending' ? monthlyPending(phone) : '';
        const [emptyTitle, emptyDetail] = publicEmpty[view];
        const roomTabs = view === 'live' ? `<nav class="phone-social-tabs"><button type="button" data-live-archive="no" aria-pressed="${!liveArchive}">開播中</button><button type="button" data-live-archive="yes" aria-pressed="${liveArchive}">團體回看</button></nav>` : '';
        return `<section class="phone-public" data-public-view="${view}">${view === 'live' ? meCard(game, 'live', true) : ''}${roomTabs}${monthly}${liveArchive && view === 'live' ? '' : pending}${posts.length ? `${editBar()}<div class="phone-feed${editing() ? ' editing' : ''}">${posts.map((post, index) => `${editing() ? '<div class="phone-deletable">' : ''}<button class="phone-post" type="button" data-phone-post="${esc(post.id)}">
        ${view === 'trending' ? `<span class="phone-rank">${index + 1}</span>` : ''}
        ${view === 'live' ? `<span class="phone-room-art" style="--h:${hash(post.title) % 360}">${liveFace(game, post) ? `<img src="${esc(liveFace(game, post))}" alt="" loading="lazy">` : renderGlyph('live')}<i>${liveArchive ? '回看' : 'LIVE'}</i></span>` : ''}
        <span class="phone-post-copy"><strong>${esc(post.title)}</strong><small>${[post.author, post.category, view === 'live' ? '' : shortDate(post.date),
          post.viewers ? `${compact(post.viewers)} 人觀看` : '', post.comments.length ? `${post.comments.length} 則留言` : ''].filter(Boolean).map(esc).join(' · ')}</small></span>${countLabel(post.unread ? 1 : 0)}
      </button>${editing() ? del(post.id) + '</div>' : ''}`).join('')}</div>`
        : phone.jobs.some(job => job.only === view && P.inFlight(job.id)) ? ''
          : `<div class="phone-app-empty"><span>${renderGlyph(view)}</span><h3>${emptyTitle}</h3><p>${emptyDetail}</p></div>`}${controls}</section>`;
      }
      const comments = selected.kind === 'trending' ? `<section data-phone-comments tabindex="-1"><h3>網友留言</h3>${selected.comments.length ? trendFloors(game, phone, selected) : empty('目前沒有留言。')}${game.state.世界.已結束 || P.inFlight(threadJob(phone, selected.id)?.id) || P.inFlight(selected.id) ? '' : `<form class="phone-social-editor" data-trend-comment><label>寫留言<textarea name="text" maxlength="500" required>${esc(socialDrafts.get(screenKey())?.text || '')}</textarea></label><button type="submit" class="mbtn">留言</button></form>`}</section>` : '';
      const details = [selected.author, selected.date].filter(Boolean).map(esc).join(' · ');
      if (selected.kind === 'live') {
        const job = phone.jobs.filter(entry => entry.kind === 'live' && (entry.postId || entry.id) === selected.id && entry.status !== 'done').at(-1);
        const face = liveFace(game, selected), archived = selected.id.startsWith('live:');
        return `<article class="phone-article phone-live-room">${face ? `<img class="phone-live-face" src="${esc(face)}" alt="">` : ''}<div><h3>${esc(selected.title)}</h3><small>${[selected.author, selected.viewers ? `${compact(selected.viewers)} 人在看` : ''].filter(Boolean).map(esc).join(' · ')}</small></div><b>${archived ? '回看' : 'LIVE'}</b></article>
        <section class="phone-live-stage">${selected.body ? `<p>${esc(selected.body)}</p>` : ''}<h3 class="phone-visually-hidden">彈幕紀錄</h3>${selected.comments.length ? `<ul class="phone-danmu">${danmuMarkup(selected, game)}</ul>` : job ? '' : empty('目前沒有彈幕。')}
        ${job ? retryMarkup(job, '彈幕') : ''}</section>
        ${archived || game.state.世界.已結束 ? '' : `${giftBar ? `<div class="phone-live-gifts">${liveGifts.map(([name, icon]) => `<button type="button" data-live-gift="${name}"><span>${icon}</span>${name}</button>`).join('')}</div>` : ''}
        <form class="phone-social-search" data-live-message><input name="message" aria-label="彈幕" maxlength="100" placeholder="說點什麼" required><button type="submit" aria-label="送出">${renderGlyph('share')}</button>
          <button type="button" data-live-gifts aria-label="送直播禮物" aria-expanded="${giftBar}">${renderGlyph('gift')}</button><button type="button" data-live-heart aria-label="送愛心">${renderGlyph('heart')}</button></form>`}`;
      }
      return `<article class="phone-article"><h3>${esc(selected.title)}</h3><small>${details}</small><p>${esc(selected.body)}</p></article>
        ${comments}${retryMarkup(phone.jobs.find(job => job.id === selected.id), '留言')}`;
    }
    function renderCalendar(game) {
      const now = SM.World.dateOf(game.state);
      if (!now) return empty('目前讀不到日期。');
      const selected = calendarDay || now.date, total = now.months[now.month - 1];
      const weekday = date => (((now.day + date - now.date - 1) % 7) + 7) % 7;
      const bookings = Object.values(game.state.世界.通告行程 || {}).filter(item => !item.dateNeedsReview && item.year === now.year);
      const booked = date => bookings.filter(item => item.day === now.day + date - now.date);
      const rows = new Map();
      for (const [name, member] of Object.entries(game.state.成員)) {
        const gig = booked(selected).find(item => item.member === name);
        // 這週照這週的行程，其他週照每週固定的；自由活動不列
        const thisWeek = Math.floor((now.day - 1) / 7) === Math.floor((now.day + selected - now.date - 1) / 7), day = weekday(selected);
        const items = gig ? [[gig.act, gig.slot || '']] : SM.World.SLOTS.map((slot, k) => { const song = thisWeek && SM.World.songOf(game.world, SM.World.songAt(game.state, member, day, k)); return [thisWeek ? SM.World.actAt(game.state, member, day, k) : SM.World.planAct(member, day, k), slot, song?.名 || '']; });
        for (const [act, slot, song = ''] of items) {
          if (!act || act === SM.World.FREE) continue;
          const key = `${act}|${song}|${slot}|${!!gig}`;
          rows.set(key, { act, song, slot, gig: !!gig, names: [...(rows.get(key)?.names || []), name] });
        }
      }
      return `<section class="phone-calendar"><h3>${esc(SM.World.yearText(now.year))} ${now.month} 月</h3>
        <div class="phone-month">${SM.World.DAYS.map(day => `<small>${day.slice(1)}</small>`).join('')}${'<span></span>'.repeat(weekday(1))}${Array.from({ length: total }, (_, index) => index + 1).map(date =>
          `<button type="button" data-calendar-day="${date}" class="${date === now.date ? 'is-today' : ''}" aria-pressed="${date === selected}" aria-label="${date} 日${booked(date).length ? '，有通告' : ''}">${date}${booked(date).length ? '<i></i>' : ''}</button>`).join('')}</div>
        <h3>${selected} 日 ${SM.World.DAYS[weekday(selected)]}${selected === now.date ? '（今天）' : ''}</h3>
        ${[...rows.values()].sort((a, b) => b.gig - a.gig || SM.World.SLOTS.indexOf(a.slot) - SM.World.SLOTS.indexOf(b.slot)).map(row => `<article class="phone-agenda${row.gig ? ' is-gig' : ''}"><div><b>${esc(row.act)}${row.song ? `《${esc(row.song)}》` : ''}</b><small>${esc([row.gig ? '通告' : '', row.slot, SM.World.ACT[row.act]].filter(Boolean).join(' · '))}</small><small>${row.names.map(esc).join('、')}</small></div>
          <span class="phone-faces">${row.names.slice(0, 4).map(name => avatar(game, name)).join('')}</span></article>`).join('') || empty('這天沒有行程。')}</section>`;
    }
    function albumSections(game, phone) {
      const pool = stockPhotos(game), memberCount = Object.keys(game.state.成員).filter(name => faceOf(game, name)).length;
      const received = [...new Map(phone.messages.filter(message => message.type === 'photo' && (message.sender || message.image)).map(message => {
        const value = P.localPhoto(message.image) || `card:${message.sender}：${message.text}`;
        return [value, [value, `${message.sender || '我'}：${message.text}`]];
      })).values()];
      return [['相機', cards(phone)], ['團員', pool.slice(0, memberCount)], ['聊天中的照片', received], ['我和城市', pool.slice(memberCount)]].filter(([, photos]) => photos.length);
    }
    const albumPhoto = value => {
      const game = G.view();
      return albumSections(game, P.read(game.world)).flatMap(([, photos]) => photos).find(([url]) => url === value);
    };
    function renderGallery(game, phone) {
      const sections = albumSections(game, phone);
      const photo = postId && sections.flatMap(([, photos]) => photos).find(([url]) => url === postId);
      if (photo) return `<figure class="phone-viewer">${P.cardText(photo[0]) ? photoCard('', photo[1]) : `<img src="${esc(G.memberPhoto(photo[0]))}" alt="${esc(photo[1])}"><figcaption>${esc(photo[1])}</figcaption>`}<div class="phone-shot-actions">${shareButtons(photo[0])}${!P.cardText(photo[0]) ? '<button class="mbtn ghost" type="button" data-set-wallpaper>設為桌布</button>' : (phone.photos || []).some(item => item.text === photo[1]) ? '<button class="mbtn ghost" type="button" data-remove-photo>刪除</button>' : ''}</div></figure>`;
      return sections.map(([title, photos]) => `<h3>${title}</h3><div class="phone-album">${photos.map(([url, label]) =>
        `<button type="button" data-album-photo="${esc(url)}" aria-label="${esc(label)}">${thumb(url, label)}</button>`).join('')}</div>`).join('') || empty('相簿還沒有照片。');
    }
    function renderMembers(game) {
      return `<div class="phone-member-list">${Object.keys(game.state.成員).map(name =>
        `<button type="button" class="phone-post" data-phone-owner="${esc(name)}">${avatar(game, name)}
          <strong>${esc(name)}</strong><span aria-hidden="true">›</span></button>`).join('')}</div>`;
    }
    const socialFlag = (phone, action, id) => phone.socialFlags?.[JSON.stringify([view, action, id])];
    function art(entry, game = G.view()) {
      if (entry.photo) return photoCard('', entry.photo);
      if (entry.image) return `<img class="phone-social-image" src="${esc(G.memberPhoto(entry.image))}" alt="" referrerpolicy="no-referrer" loading="lazy">`;
      if (!['instagram', 'rednote', 'photos', 'member-social'].includes(view)) return '';
      const city = () => picture(Object.values(IMG?.map || {})[hash(entry.id || entry.title || entry.body) % 4]);
      const url = entry.shot === 'city' ? city() : faceOf(game, entry.author, entry.face) || city();
      return url ? `<img class="phone-social-image" src="${esc(url)}" alt="${esc(entry.title || '')}" loading="lazy">`
        : `<div class="phone-photo-caption" style="--h:${hash(entry.title || entry.body) % 360}">${renderGlyph('photos')}<span>${esc(entry.title || '照片描述')}</span></div>`;
    }
    function storyViewer(game, rows) {
      const item = rows[story];
      if (!item) return '';
      const url = G.memberPhoto(item.image) || (item.mine ? P.account(game, view, item.as || '').avatar : faceOf(game, item.author, item.face)) || picture(Object.values(IMG?.map || {})[hash(item.id || item.body) % 4]);
      return `<div class="phone-story" role="group" aria-label="${esc(item.author)}的限時動態" style="--h:${hash(item.author) % 360}">${item.photo ? `<div class="phone-story-card">${photoCard('', item.photo)}</div>` : url ? `<img class="phone-story-art" src="${esc(url)}" alt="" referrerpolicy="no-referrer">` : ''}
        <div class="phone-story-bars">${rows.map((_, index) => `<i class="${index < story ? 'done' : index === story ? 'now' : ''}"></i>`).join('')}</div>
        <header>${item.mine ? `${meAvatar(game, view, item.as || '')}<b>${esc(accountName(game, view, item.as || ''))}</b>` : `<button type="button" class="phone-story-author" data-space-author="${esc(item.author)}">${avatar(game, item.author, '', item.face)}<b>${esc(item.author)}</b></button>`}</header>
        <p>${item.title ? `<strong>${esc(item.title)}</strong>` : ''}${esc(item.body)}</p><button type="button" class="phone-story-tap" data-story-next aria-label="下一則"></button><button type="button" data-story-close aria-label="關閉限時動態">✕</button></div>`;
    }
    function spaceRows(game, page = spacePage) {
      return P.space(game.world, view, owner, page);
    }
    function renderMemberChat(game, phone) {
      const rows = spaceRows(game);
      const peer = spacePage.startsWith('account:') ? spacePage.slice(8) : '';
      const job = phone.jobs.find(item => item.kind === 'space' && item.key === P.spaceKey(view, owner, spacePage) && item.status !== 'done');
      const progress = retryMarkup(job, peer ? '聊天紀錄' : '會話');
      if (peer) return `<h3 class="phone-private-contact">${esc(peer)}</h3>${rows.length ? editBar() : ''}<div class="phone-thread">${progress}
        ${rows.map(row => `<article class="phone-message ${row.author === owner ? 'from-player' : ''}">${del(row.id)}
          ${avatar(game, row.author)}
          <div><small>${esc(row.author)}</small><p class="phone-bubble">${esc(row.body)}</p></div></article>`).join('') || (progress ? '' : empty('還沒有聊天紀錄。'))}</div>`;
      return progress + `<div class="phone-inbox">${rows.map(row => `<button type="button" class="phone-post" data-space-author="${esc(row.title || row.author)}">
        ${avatar(game, row.title || row.author)}
        <span class="phone-post-copy"><strong>${esc(row.title || row.author)}</strong><small>${esc(row.body)}</small></span></button>`).join('')
        || (progress ? '' : empty('還沒有會話。'))}</div>`;
    }
    function renderSpace(game, phone) {
      if (view === 'member-chat') return renderMemberChat(game, phone);
      // 成員手機裡的付費粉絲聊天／粉絲俱樂部：成員那一邊，看自己發的和粉絲回的
      const memberTabs = { 'fan-chat': [['', '我發的訊息'], ['fans', '粉絲回覆']], club: [['', '我的日記'], ['fans', '會員留言']] };
      const tabs = owner && memberTabs[view] ? memberTabs[view] : socialTabs[view];
      const spaces = phone.spaces || {};
      const all = Object.entries(spaces).filter(([key]) => {
        const prefix = P.spaceKey(view, owner, '').slice(0, -3);
        return key.startsWith(prefix) && !key.startsWith(`${prefix}"thread:`);
      }).flatMap(([, rows]) => rows);
      const feed = spaceRows(game, '');
      const entry = postId && all.find(item => item.id === postId);
      const account = spacePage.startsWith('account:') ? spacePage.slice(8) : '';
      const membersOnly = ['fan-chat', 'club'].includes(view);
      const publicPost = !owner && !membersOnly;
      const albumPhoto = owner && view === 'photos' ? game.setup?.members?.find(member => member.name === owner)?.avatar : '';
      // 微博首頁上方切換關注和推薦，其他頁面放在下排。
      const onWeiboHome = view === 'weibo' && ['', 'following'].includes(spacePage);
      const homeTabs = onWeiboHome && !entry ? `<nav class="phone-weibo-top" aria-label="首頁">${[['following', '關注'], ['', '推薦']].map(([page, label]) => `<button type="button" data-space-page="${page}" aria-pressed="${spacePage === page}">${label}</button>`).join('')}</nav>` : '';
      const suggested = onWeiboHome && !entry && spacePage ? [...new Map(all.filter(item => !item.mine && !socialFlag(phone, 'follow', item.author)).map(item => [item.author, item])).values()].slice(0, 6) : [];
      const tabBar = !tabs || entry || account ? '' : `<nav class="phone-social-tabs" aria-label="頁面">${tabs.map(([page, label]) =>
        `<button type="button" data-space-page="${page}" aria-pressed="${spacePage === page || (!page && onWeiboHome)}">${renderGlyph(tabGlyphs[page] || 'home')}<span>${label}</span></button>`).join('')}${publicPost && view !== 'weibo' && !game.state.世界.已結束 ? `<button type="button" class="phone-tab-write" data-space-compose>${renderGlyph('plus')}<span>${spacePage === 'stories' ? '發限動' : '發文'}</span></button>` : ''}</nav>`;
      if ((view === 'weibo' || view === 'x') && spacePage === 'trending') return tabBar + renderPublic(game, phone, 'trending');
      if (view === 'weibo' && spacePage === 'super') return tabBar + (postId || writingTopic ? '' : renderPublic(game, phone, 'special')) +
        `<section>${renderForum(game)}</section>`;
      const button = (action, id, label) => `<button type="button" data-social-action="${action}" data-social-id="${esc(id)}" aria-pressed="${!!socialFlag(phone, action, id)}">${label}</button>`;
      const mark = (glyph, label, count = '') => `${renderGlyph(glyph)}<span class="phone-visually-hidden">${label}</span>${count === '' ? '' : `<span>${count}</span>`}`;
      const display = item => `<article class="phone-social-post">${entry ? '' : del(item.id)}
        <header><button type="button" class="phone-social-author" ${item.mine ? 'data-space-page="mine"' : `data-space-author="${esc(item.author)}"`}>${item.mine ? meAvatar(game, view, item.as || '') : avatar(game, item.author, '', item.face)}<strong>${esc(item.mine ? accountName(game, view) : item.author)}</strong></button><small>${esc(shortDate(item.date))}</small></header>
        ${art(item)}${item.title ? `<strong>${esc(item.title)}</strong>` : ''}<p>${esc(item.body)}</p>
        ${item.quote ? `<blockquote>${esc(item.quote)}</blockquote>` : ''}
        ${!owner ? `<footer>${membersOnly ? button('follow', item.author, socialFlag(phone, 'follow', item.author) ? '已加入' : view === 'club' ? '加入' : '訂閱')
           : button('like', item.id, mark('heart', '讚', compact(item.likes + Number(!!socialFlag(phone, 'like', item.id))))) + button('share', item.id, mark('share', '轉發')) + button('save', item.id, mark('save', '收藏')) +
             (view === 'x' ? `<button type="button" data-space-quote="${esc(`${item.author}：${item.body}`)}">引用</button>` : '')}
           ${entry || (membersOnly && !socialFlag(phone, 'follow', item.author)) ? '' : `<button type="button" data-space-post="${esc(item.id)}">${membersOnly ? '查看' : mark('comment', '討論')}</button>`}</footer>` : ''}
      </article>`;
      const draft = socialDrafts.get(screenKey()) || {};
      const editor = label => `<form class="phone-social-editor" data-space-write><label>${label}<textarea name="text" maxlength="800">${esc(draft.text || '')}</textarea></label>
        <button type="submit" class="mbtn">回覆</button></form>`;
      const page = entry ? `thread:${entry.id}` : spacePage === 'search' && spaceQuery ? `search:${spaceQuery}` : spacePage;
      const job = phone.jobs.filter(item => item.kind === 'space' && item.key === P.spaceKey(view, owner, page) && item.status !== 'done').at(-1);
      const progress = retryMarkup(job, '內容');
      // 社群的留言：自己剛留的在最上面，其他照愛心排；付費聊天和俱樂部沒有蓋樓
      const social = (list, job) => {
        const stacked = P.threadApps.has(view) && !owner, name = item => item.mine ? accountName(game, view, item.as || '') : item.title || item.author;
        const rows = list.map(item => ({ ...item, key: item.id, text: item.body, likes: stacked ? item.likes : 0, name: name(item), face: item.mine ? meAvatar(game, view, item.as || '') : avatar(game, item.author, '', item.face), head: `<strong>${esc(name(item))}</strong>` }));
        // 樓裡照先後排，只有第一層照愛心排
        const main = rows.filter(row => !row.parent), order = stacked ? [...main.filter(row => row.mine), ...byLikes(main.filter(row => !row.mine))] : main;
        return floors([...order, ...rows.filter(row => row.parent)], { locked: game.state.世界.已結束, job: job?.parent ? job : null, noReply: !stacked || (job && P.inFlight(job.id)) });
      };
      if (entry) {
        const replies = spaceRows(game, page);
        const label = view === 'fan-chat' ? '訊息紀錄' : view === 'club' ? '會員日記' : '回覆';
        return display(entry) + `<h3>${label}</h3>` + (job?.parent ? '' : progress) + social(replies, job) +
          ((!job || !P.inFlight(job.id)) && (!membersOnly || socialFlag(phone, 'follow', entry.author)) ? editor('寫回覆') : '');
      }
      let rows = feed;
      if (spacePage === 'mine' && membersOnly) rows = all.filter(item => socialFlag(phone, 'follow', item.author));
      else if (spacePage === 'mine') { const nowAs = P.account(game, view).id; rows = all.filter(item => (item.mine && (item.as || '') === nowAs) || (!nowAs && socialFlag(phone, 'share', item.id))); }
      else if (spacePage === 'following') rows = all.filter(item => socialFlag(phone, 'follow', item.author));
      else if (spacePage === 'saved') rows = all.filter(item => socialFlag(phone, 'save', item.id));
      else if (spacePage === 'search') {
        const query = spaceQuery.trim().toLocaleLowerCase();
        rows = query ? [...new Map([...all.filter(item => [item.author, item.title, item.body].some(value => value?.toLocaleLowerCase().includes(query))),
          ...spaceRows(game, `search:${spaceQuery}`)].map(item => [item.id, item])).values()] : [];
      } else if (account) {
        const known = new Map([...(view === 'member-chat' ? [] : all.filter(item => item.author === account)),
          ...spaceRows(game)].map(item => [item.id, item]));
        rows = [...known.values()];
      } else if (spacePage) rows = spaceRows(game);
      const search = spacePage === 'search' ? `<form data-space-search class="phone-social-search"><input name="query" aria-label="搜尋帳號或貼文" value="${esc(spaceQuery)}" required maxlength="80"><button type="submit">搜尋</button></form>` : '';
      const accountHeader = account ? `<div class="phone-account">${avatar(game, account, '', rows.find(item => item.author === account)?.face)}<h3>${esc(account)}</h3>${!owner ? button('follow', account, '追蹤') : ''}</div>` : '';
      const storyRows = view === 'instagram' ? spaceRows(game, 'stories') : [];
      const rings = view === 'instagram' && !owner && !spacePage ? `<div class="phone-stories"><button type="button" data-space-page="stories">${meAvatar(game, view)}<span>限時動態</span></button>${storyRows.map((item, index) =>
        `<button type="button" data-story="${index}">${item.mine ? meAvatar(game, view, item.as || '') : avatar(game, item.author, '', item.face)}<span>${esc(item.mine ? accountName(game, view, item.as || '') : item.author)}</span></button>`).join('')}</div>` : '';
      const refresh = publicPost && !spacePage && !progress && !game.state.世界.已結束 ? `<button type="button" class="phone-refresh" data-space-refresh>${renderGlyph('refresh')}換一批</button>` : '';
      return tabBar + homeTabs + storyViewer(game, storyRows) + rings + refresh + (view === 'x' && spacePage === 'trends' ? renderPublic(game, phone, 'trending') : '') +
        search + accountHeader + progress + (albumPhoto && /^(?:https:\/\/|圖片\/)/.test(albumPhoto) ? art({ image: albumPhoto }) : '') +
        (spacePage === 'mine' && !owner ? meCard(game, view) + accountSwitch(game, view) + (view === 'weibo' && !game.state.世界.已結束 ? '<button type="button" class="phone-me-write" data-space-compose>有什麼新鮮事？<b>發文</b></button>' : '') : '') +
        (view === 'instagram' && !owner && spacePage === 'stories'
          ? `${rows.length ? editBar() : ''}<div class="phone-story-grid${editing() ? ' editing' : ''}">${rows.map((item, index) => `<div class="phone-story-cell">${del(item.id)}<button type="button" class="phone-story-tile" data-story="${index}" aria-label="看${esc(item.mine ? accountName(game, view, item.as || '') : item.author)}的限時動態">${art(item)}<span>${item.mine ? meAvatar(game, view, item.as || '') : avatar(game, item.author, '', item.face)}<b>${esc(item.mine ? accountName(game, view, item.as || '') : item.author)}</b></span></button></div>`).join('') || (!progress ? empty('目前沒有限時動態。') : '')}</div>`
          : `${rows.length && !entry ? editBar() : ''}<div class="phone-social-feed">${rows.map(display).join('') || (!progress ? empty(onWeiboHome && spacePage ? '還沒有關注任何人。' : '目前沒有內容。') : '')}</div>`) +
        (suggested.length ? `<section class="phone-suggested"><h3>推薦關注</h3>${suggested.map(item => `<div>${avatar(game, item.author, '', item.face)}<button type="button" data-space-author="${esc(item.author)}">${esc(item.author)}</button><button type="button" class="mbtn" data-social-action="follow" data-social-id="${esc(item.author)}" aria-label="關注${esc(item.author)}">關注</button></div>`).join('')}</section>` : '');
    }
    function render(game = G.view()) {
      if (!game) return;
      if (game.id !== gameId) {
        gameId = game.id; view = 'home'; owner = spacePage = spaceQuery = forumQuery = quoting = chat = postId = '';
        drafts.clear(); forumDrafts.clear(); socialDrafts.clear(); scrollPositions.clear();
        profileApp = cameraText = cameraShot = pendingPhoto = ''; cameraPeople.clear(); clearProfileDraft(); composing = false;
        showTransfer = false; chatAtEnd = false; scrollToComments = false; writingTopic = false; showOrders = false; panel = voiceDraft = chatTab = ''; unreadOnly = giftBar = false; story = -1; calendarDay = 0; danmuStart.clear(); openVoices.clear(); noteDraft = null; walletThread = ''; forumBoard = '';
      }
      const phone = P.read(game.world), current = P.market(game);
      if (!dialog.open) return;
      const previousText = composer.querySelector('textarea');
      const selection = document.activeElement === previousText ? [previousText.selectionStart, previousText.selectionEnd] : null;
      const field = document.activeElement;
      const currentEditor = field?.closest('[data-space-write], [data-phone-account], [data-phone-call-say], [data-camera], [data-memo], [data-style-form]');
      // 畫面重畫後，鍵盤焦點留在同一顆按鈕上。
      const kept = field && !currentEditor && content.contains(field) && [...field.attributes].find(item => item.name.startsWith('data-'));
      const editing = currentEditor && content.contains(currentEditor) ? {
        name: field.name, start: field.selectionStart, end: field.selectionEnd, said: currentEditor.matches('[data-phone-call-say]') ? field.value : ''
      } : null;
      const oldScroll = body.scrollTop;
      const followingChat = !composer.hidden && body.scrollHeight - body.clientHeight - oldScroll < 44;
      const market = current ? game.setup.market : '';
      const tabs = owner ? memberList(market) : appList(market);
      const onHome = view === 'home' || view === 'member-home';
      dialog.dataset.home = String(onHome);
      dialog.dataset.owner = owner ? 'member' : 'player';
      dialog.dataset.wallpaper = wallpaper.startsWith('photo:') ? 'photo' : wallpaper;
      dialog.dataset.view = view;
      Object.assign(dialog.dataset, { icons: layout.icons, text: layout.text, badges: String(layout.badges), bubble: layout.bubble, room: layout.room });
      const [, mine = '', ink = ''] = bubbles[layout.bubble];
      dialog.style.setProperty('--my-bubble', mine); dialog.style.setProperty('--my-ink', ink);
      dialog.style.setProperty('--my-room', layout.room === 'city' ? cityRoom() : rooms[layout.room][1] || '');
      const room = view === 'live' && postId && phone.posts.find(post => post.id === postId);
      dialog.dataset.liveRoom = String(!!room);
      const call = view === 'phone' && postId && phone.calls?.find(item => item.id === postId);
      dialog.dataset.call = String(!!call);
      if (!room) dialog.querySelector('[data-phone-effects]').textContent = '';
      const cover = onHome ? wallpaperUrl(game) : room ? liveFace(game, room) : call ? faceOf(game, call.member) : '';
      // 用完整網址，避免瀏覽器改從 css 資料夾找圖。
      dialog.style.setProperty('--cover', cover ? `url("${new URL(cover, document.baseURI).href}")` : 'none');
      dialog.dataset.app = tabs.find(([id]) => id === view)?.[2] || (view === 'wallet' ? view : '');
      dialog.dataset.thread = String(view === 'chat' && !!chat);
      homeKey.textContent = owner && onHome ? '回我的手機' : onHome ? '收起手機' : '手機主畫面';
      back.hidden = onHome && !owner;
      phoneTitle.textContent = view === 'chat' && chat ? (chat === P.group ? '團體群聊' : chat.slice(7))
        : onHome ? (owner ? `${owner}的手機` : '我的手機') : view === 'settings' && spacePage && !profileApp ? (spacePage === 'styles' && styledApps(game).find(([id]) => id === postId)?.[1]) || settingPages[spacePage] : pendingPhoto ? '傳給誰' : profileApp ? '編輯個人檔案' : writingTopic ? '發文' : composing ? (spacePage === 'stories' ? '發限時動態' : '發文') : tabs.find(([id]) => id === view)?.[1] || (view === 'wallet' ? '錢包' : '小手機');
      dialog.querySelector('[data-phone-time]').textContent = `${clocks[game.state.世界.時段] ?? 23}:${String((game.turns.length * 7 + 12) % 60).padStart(2, '0')}`;
      const styleKey = dialog.querySelector('[data-phone-style-open]'), styled = owner ? 'member' : view;
      styleKey.hidden = onHome || !!postId || !!chat || writingTopic || composing || !!profileApp || !styledApps(game).some(([id]) => id === styled);
      if (!styleKey.firstChild) styleKey.innerHTML = renderGlyph('settings');
      nav.hidden = !onHome;
      if (!onHome) { folder.innerHTML = ''; showFolder(false); }
      dockNav.hidden = true;
      overview.hidden = !onHome;
      if (onHome) {
        const latest = !owner && phone.posts.filter(post => post.kind === 'trending' && !P.isExample(post) && post.unread).at(-1);
        const notices = owner ? [] : [...new Map(phone.messages.filter(msg => msg.unread).map(msg => [msg.chat,msg])).values()].slice(-2).reverse();
        const date = game.state.世界;
        const today = owner ? '' : Object.keys(game.state.成員).slice(0, 3).map(name => `<li>${avatar(game, name)}<span>${esc(SM.World.actOf(game.state, name) || '沒有行程')}</span></li>`).join('');
        const star = owner ? '' : Object.keys(game.state.成員).filter(name => faceOf(game, name)).at(-1);
        const peek = (app, label) => {
          const rows = P.space(game.world, app, owner, '').slice(0, 2);
          return rows.length ? `<button type="button" class="phone-widget phone-peek" data-phone-view="${app}"><small>${label}</small>${rows.map(row => `<span>${esc(row.title || row.body)}</span>`).join('')}</button>` : '';
        };
        const stamp = `<small>${esc(SM.World.yearText(date.年))} ${esc(SM.World.monthText(date.月))}</small><strong>${esc(date.日)}<span>日　${esc(date.星期)}</span></strong>`;
        overview.innerHTML = `${layout.notices && latest ? `<button class="phone-home-update" type="button" data-phone-post="${esc(latest.id)}"><small>最新熱搜</small><b>${esc(latest.title)}</b></button>` : ''}
          ${layout.notices ? notices.map(msg =>
            `<button class="phone-home-update" type="button" data-phone-chat="${esc(msg.chat)}"><small>${esc(msg.sender || '訊息')}</small><b>${esc(previewText(msg))}</b></button>`).join('') : ''}
          ${layout.notices && !owner ? (phone.socialNotices || []).slice(-2).reverse().map(notice =>
            `<button class="phone-home-update" type="button" data-social-notice="${esc(notice.id)}"><small>${esc(notice.author)}</small><b>${esc(notice.body)}</b></button>`).join('') : ''}
          ${owner ? `<div class="phone-lock">${stamp}</div>${peek('notes', '備忘錄')}${peek('searches', '最近搜尋')}`
            : `<div class="phone-widgets"><section class="phone-widget">${stamp}<ul>${today}</ul></section>${star
              ? `<section class="phone-widget phone-photo-widget"><img src="${esc(faceOf(game, star))}" alt=""><span>${esc(star)}</span></section>` : ''}</div>`}`;
        const shortcut = id => !owner && layout.dock.includes(id);
        const rank = id => layout.order.includes(id) ? layout.order.indexOf(id) : layout.order.length + tabs.findIndex(([key]) => key === id);
        const apps = tabs.map(([id, label, glyph]) => {
          const icon = renderGlyph(glyph);
          const count = appCount(phone, id, game.setup?.market);
          return { id, glyph, count, markup: `<button type="button" class="phone-app" data-phone-view="${id}" data-phone-icon="${glyph}"><span class="phone-app-icon" aria-hidden="true">${icon}${countLabel(count)}</span><span>${label}</span><span class="phone-visually-hidden">${count ? `${count} 則未讀` : ''}</span></button>` };
        }).sort((a,b) => rank(a.id) - rank(b.id));
        const dock = apps.filter(app => shortcut(app.id)).map(app => app.markup).join('');
        const rest = apps.filter(app => !shortcut(app.id));
        const inFolder = new Set(folderApps);
        for (const id of folderSpare) if (rest.filter(app => !inFolder.has(app.id)).length > 11) inFolder.add(id);
        const packed = owner ? [] : rest.filter(app => inFolder.has(app.id)), grouped = packed.length > 1;
        const unread = packed.reduce((sum, app) => sum + app.count, 0);
        nav.innerHTML = `<div class="phone-app-grid">${rest.filter(app => !grouped || !packed.includes(app)).map(app => app.markup).join('')}${grouped ? `<button type="button" class="phone-app phone-app-folder" data-phone-folder aria-haspopup="true"><span class="phone-app-icon" aria-hidden="true"><span class="phone-folder-preview">${packed.slice(0, 4).map(app => appIcon(app.glyph)).join('')}</span>${countLabel(unread)}</span><span>更多</span><span class="phone-visually-hidden">${unread ? `${unread} 則未讀` : ''}</span></button>` : ''}</div>`;
        folder.innerHTML = grouped ? `<h3>更多</h3><div class="phone-app-grid">${packed.map(app => app.markup).join('')}</div>` : '';
        dockNav.innerHTML = dock;
        dockNav.hidden = !dock;
      }
      const legacy = current ? '' : `<form data-phone-market><label>這局的娛樂圈版本 <select name="market" required><option value="">請選擇</option>${Object.entries(SM.State.MARKETS).map(([id, value]) => `<option value="${id}">${value.label}</option>`).join('')}</select></label><button class="mbtn ghost" type="submit">確認</button></form>`;
      const connection = S.resolveRole('phone');
      const ready = connection.profile && connection.model && S.getApiKey(connection.profile.id);
      const setup = ready || game.state.世界.已結束 ? '' :
        `<div class="phone-job"><span>還沒連上小手機 AI，可以先看已存的內容。</span><button class="mbtn ghost" type="button" data-phone-settings>設定 AI 連線</button></div>`;
      const status = game.state.世界.已結束 ? '' : `<p class="phone-note" data-phone-status role="status">${sayNote?.key === screenKey() ? esc(sayNote.copy) : ''}</p>`;
      content.innerHTML = (onHome && !owner ? legacy + setup : '') + status +
        (onHome ? '' : profileApp ? renderProfile(game) : composing ? renderCompose(game) : view === 'phone' ? renderPhone(game, phone) : view === 'browser' ? renderBrowser(game, phone) : view === 'camera' ? renderCamera(game, phone) : view === 'members' ? renderMembers(game) : owner || socialTabs[view] ? renderSpace(game, phone)
          : view === 'chat' ? renderChat(game, phone) : view === 'calendar' ? renderCalendar(game) : view === 'gallery' ? renderGallery(game, phone) : view === 'settings' ? renderSettings(game) : view === 'mail' ? renderMail(game, phone) : view === 'memo' ? renderMemo(phone) : view === 'map' ? renderMap(game) : view === 'player' ? renderPlayer() : view === 'forum' ? renderForum(game)
          : view === 'shop' ? renderShop(game, phone) : view === 'wallet' ? renderWallet(game, phone) : view === 'bank' ? SM.BankUI.html(game) : renderPublic(game, phone));
      if (editing?.name) {
        const restored = content.querySelector('[data-space-write], [data-phone-account], [data-phone-call-say], [data-camera], [data-memo]')?.elements.namedItem(editing.name);
        if (restored && editing.said) restored.value = editing.said;
        restored?.focus?.({ preventScroll: true });
        if (restored?.tagName === 'TEXTAREA' || (restored?.type === 'text' && editing.start != null)) restored.setSelectionRange(editing.start, editing.end);
      }
      else if (kept) content.querySelector(`[${kept.name}="${CSS.escape(kept.value)}"]`)?.focus({ preventScroll: true });
      if (view === 'player') playerTime();
      composer.hidden = view !== 'chat' || !chat;
      composer.innerHTML = composer.hidden ? '' : renderComposer(game);
      const textarea = composer.querySelector('textarea');
      if (textarea) {
        textarea.value = drafts.get(chat) || '';
        if (selection) {
          textarea.focus({ preventScroll: true });
          textarea.setSelectionRange(...selection);
        }
      }
      body.scrollTop = oldScroll;
      if ((chatAtEnd || followingChat) && view === 'chat' && chat) { body.scrollTop = body.scrollHeight; chatAtEnd = false; }
      if (scrollToComments) {
        const target = body.querySelector('[data-phone-comments] h3');
        if (target) {
          const offset = target.getBoundingClientRect().top - body.getBoundingClientRect().top;
          body.scrollTop += offset - 8;
          if (phone.jobs.find(job => job.id === postId)?.status !== 'pending') scrollToComments = false;
        }
      }
    }
    function present() {
      if (presenting || achievement.open || ringBox.open) return;
      const game = G.view();
      const item = game && P.read(game.world).achievements.find(entry => !entry.shown);
      if (!item) return;
      presenting = true;
      owner = ''; view = trendApp(game.setup?.market); spacePage = 'trending'; postId = item.postId; scrollToComments = true;
      open();
      achievement.querySelector('[data-phone-title]').textContent = item.title;
      achievement.showModal();
      P.markRead(game.id, 'achievements', item.id);
      startRetry(item.postId);
      presenting = false;
    }
    function startRetry(id) {
      const { profile, model } = S.resolveRole('phone');
      if (!profile || !model || !S.getApiKey(profile.id)) { say('請先到手機設定連接 AI。'); return; }
      const task = P.process(id, (view === 'trending' || spacePage === 'trending') && id === postId ? 'trending' : '');
      render();
      const dialing = dialSince.has(id);
      if (dialing) startTone(id);
      task.finally(() => {
        if (dialing) {
          dialSince.delete(id);
          stopTone(id);
        }
        render();
        // 失敗時在手機下方跳一行提示（手機是蓋在最上層的視窗，外面的提示會被擋住）。
        const game = G.view(), job = game && P.read(game.world).jobs.find(item => item.id === id);
        if (job?.status === 'failed') say(`AI 請求失敗：${job.error?.title || '未知錯誤'}。可以按「重試」，或到 AI 設定換一個比較快的模型。`);
      });
    }
    // 小手機隨時能打開看。第一幕寫完前、月報完成前先不能操作；其他回合生成中只擋花錢的，
    // 因為劇情失敗或按停止時，資金和好感會退回這回合開始前。
    const waitingTurn = (money = false) => {
      const game = G.view(), generating = window.SM_MAIN?.busy() || game.turns.at(-1)?.status === 'pending';
      if (SM.World.pendingMonth(game.world)) return '月報還沒完成，可以先看看，完成後再操作。';
      if (!generating) return '';
      if (!game.turns.some(turn => turn.status === 'done')) return '第一幕還在生成，可以先看看，寫完再操作。';
      return money ? '劇情還在生成，買東西、送禮和轉帳要等這回合結束。' : '';
    };
    const moneyActions = { click: ['phone-buy', 'send-gift'], submit: ['phone-transfer', 'phone-gift', 'phone-market', 'bank-form'] };
    const otherActions = {
      click: ['phone-dial', 'send-photo', 'send-sticker', 'send-poke', 'phone-checkin', 'social-action', 'phone-delete', 'comment-delete', 'phone-retry', 'phone-public', 'phone-room-refresh', 'space-refresh', 'mail-refresh'],
      submit: ['phone-message', 'phone-voice', 'phone-call-say', 'phone-forum', 'live-message', 'trend-comment', 'thread-write', 'space-write', 'web-search']
    };
    for (const [actions, money] of [[moneyActions, true], [otherActions, false]]) for (const [type, names] of Object.entries(actions)) {
      const selector = names.map(name => `[data-${name}]`).join();
      dialog.addEventListener(type, e => {
        const reason = e.target.closest(selector) && waitingTurn(money);
        if (!reason) return;
        e.preventDefault(); e.stopImmediatePropagation();
        say(reason);
      }, true);
    }
    function loadAppOnEntry(kind) {
      if (!Object.hasOwn(publicAppLabels, kind)) return;
      const game = G.view();
      if (!game || (kind === 'special' && game.setup?.market === 'china')) return;
      const phone = P.read(game.world);
      if (phone.posts.some(post => post.kind === kind && !P.isExample(post))
          || phone.jobs.some(job => job.only === kind && !P.isExample(job))) return;
      if (waitingTurn()) { say(waitingTurn()); return; }
      const { profile, model } = S.resolveRole('phone');
      if (!profile || !model || !S.getApiKey(profile.id)) { say('請先到手機設定連接 AI。'); return; }
      const id = P.queuePublic(kind);
      if (id) startRetry(id);
    }
    function say(copy) {
      sayNote = { key: screenKey(), copy };
      const status = body.querySelector('[data-phone-status]');
      if (status) status.textContent = copy;
    }
    const screenKey = () => JSON.stringify([owner, view, postId, chat, spacePage]);
    // 貼文列表上方的「編輯」：按下去每則貼文旁邊出現刪除
    let editingKey = '';
    const editing = () => editingKey === screenKey();
    const del = id => editing() && id ? `<button type="button" class="phone-delete" data-phone-delete="${esc(id)}">刪除</button>` : '';
    // ---------- 留言和蓋樓（論壇、熱搜、社群共用） ----------
    // rows：{ key, parent, to, text, likes, mine, gone, face, head, name }。一樓底下只有一層，回樓裡的人會標「回覆 某某」
    let replyTo = null, replyDraft = '';
    const openFloors = new Set();
    function floors(rows, { locked = false, job = null, noReply = false } = {}) {
      const keys = new Set(rows.map(row => row.key)), used = new Set(), busy = job && P.inFlight(job.id);
      const tools = (row, root) => row.gone ? '' : `<div class="phone-comment-tools">${row.likes ? `<span>${renderGlyph('heart')}<span class="phone-visually-hidden">愛心</span>${compact(row.likes)}</span>` : ''}
        ${locked || busy || noReply ? '' : `<button type="button" data-thread-reply="${esc(root.key)}" data-thread-to="${esc(row === root ? '' : row.name)}">回覆</button>`}${row.mine && !locked ? `<button type="button" data-comment-delete="${esc(row.key)}">刪除</button>` : ''}</div>`;
      const inner = (row, root) => `<small>${row.head}</small><p${row.gone ? ' class="phone-comment-gone"' : ''}>${row.gone ? '該位用戶已刪除留言' : `${row.to ? `<b class="phone-comment-to">回覆 ${esc(row.to)}</b> ` : ''}${esc(row.text)}`}</p>${tools(row, root)}`;
      return rows.filter(row => !row.parent || !keys.has(row.parent)).map(root => {
        const kids = used.has(root.key) ? [] : rows.filter(row => row !== root && row.parent === root.key);
        used.add(root.key);
        const open = kids.length <= 3 || openFloors.has(root.key), shown = open ? kids : kids.slice(0, 2);
        return `<article class="phone-comment">${root.face}<div>${inner(root, root)}
          ${kids.length ? `<div class="phone-floor">${shown.map(kid => `<div class="phone-floor-row">${inner(kid, root)}</div>`).join('')}${open ? '' : `<button type="button" class="phone-floor-more" data-thread-open="${esc(root.key)}">展開其他 ${kids.length - 2} 則回覆</button>`}</div>` : ''}
          ${job?.parent === root.key ? retryMarkup(job, '網友回覆') : ''}
          ${replyTo?.key === root.key && !locked && !busy && !noReply ? `<form class="phone-floor-form" data-thread-write><label>${replyTo.to ? `回覆 ${esc(replyTo.to)}` : '回覆這則留言'}<textarea name="text" rows="2" maxlength="500" required>${esc(replyDraft)}</textarea></label><div><button type="button" class="mbtn ghost" data-thread-cancel>取消</button><button type="submit" class="mbtn">送出</button></div></form>` : ''}</div></article>`;
      }).join('');
    }
    let keyCache = {};
    const keysFor = (id, list) => (keyCache.list === list && keyCache.keys.length === list.length ? keyCache : keyCache = { list, keys: P.commentKeys(id, list) }).keys;
    // 論壇和熱搜的留言轉成上面的格式
    const postRows = (post, look) => post.comments.map((entry, i, all) => {
      const item = typeof entry === 'string' ? { text: entry } : entry;
      return { ...item, key: keysFor(post.id, all)[i], likes: item.likes || 0, mine: item.author === '你', ...look(item, i) };
    });
    const byLikes = rows => [...rows.filter(row => !row.parent).sort((a, b) => (b.likes || 0) - (a.likes || 0)), ...rows.filter(row => row.parent)]; // 樓裡照先後排
    const threadJob = (phone, id) => phone.jobs.filter(job => job.kind === 'thread' && job.postId === id && job.status !== 'done').at(-1);
    const editBar = () => `<div class="phone-edit-bar"><button type="button" data-phone-edit aria-pressed="${editing()}">${editing() ? '完成' : '編輯'}</button></div>`;
    function navigate(next, { post = '', thread = '', page = '', holder = owner } = {}) {
      hangUp();
      // 打開有新回覆的那篇貼文，就把那則通知算已讀
      if (post) { const game = G.view(); (game ? P.read(game.world).socialNotices || [] : []).filter(n => n.app === next && n.postId === post).forEach(n => P.markSocialRead(n.id)); }
      cameraShot = pendingPhoto = '';
      scrollPositions.set(screenKey(), body.scrollTop);
      profileApp = ''; clearProfileDraft(); composing = false;
      view = next; owner = holder; spacePage = page; postId = post; chat = thread; quoting = ''; replyTo = null; replyDraft = ''; openFloors.clear(); showTransfer = false; writingTopic = false; scrollToComments = false; panel = ''; giftBar = false; story = -1; body.scrollTop = 0;
      const previous = scrollPositions.get(screenKey());
      chatAtEnd = !!thread && previous == null;
      render();
      if (previous != null) body.scrollTop = previous;
      (['home', 'member-home'].includes(view) ? nav.querySelector('button') : back)?.focus({ preventScroll: true });
    }
    // 離開通話畫面就算掛斷。
    function hangUp() {
      // 內容風格和備忘錄離開就自動存。
      if (styleDraft && view === 'settings' && postId) { const draft = styleDraft; styleDraft = null; P.saveStyle(postId, { ...P.styleOf(G.view()?.setup?.market, postId), ...draft }); }
      if (view === 'memo' && postId && noteDraft != null) { const text = noteDraft; noteDraft = null; P.saveNote(postId === 'new' ? '' : postId, text); }
      if (view === 'phone' && postId) { stopTone(); P.endCall(postId); }
    }
    function phoneReady() {
      const { profile, model } = S.resolveRole('phone');
      if (profile && model && S.getApiKey(profile.id)) return true;
      say('請先到手機設定連接 AI。');
      return false;
    }
    function loadSpace(page = '', context = '', refresh = false, fresh = false, parent = '') {
      const game = G.view(), phone = P.read(game.world), key = P.spaceKey(view, owner, page);
      if (!refresh && (Object.hasOwn(phone.spaces || {}, key) || phone.jobs.some(item => item.kind === 'space' && item.key === key))) return;
      if (waitingTurn()) { say(waitingTurn()); return; }
      const { profile, model } = S.resolveRole('phone');
      if (!profile || !model || !S.getApiKey(profile.id)) { say('請先在我的手機設定連接 AI。'); return; }
      const id = P.queueSpace(view, owner, page, context, refresh && !fresh, fresh, parent);
      if (id) startRetry(id);
    }
    // 留言後請網友接著回；沒設定 AI 就只留下自己的留言
    function answerThread(key) {
      const id = phoneReady() && P.queueThread(postId, key);
      if (id) startRetry(id); else render();
    }
    function setLayout(patch) {
      layout = { ...layout, ...patch };
      storeLayout();
      render();
    }
    function setWallpaper(id) {
      ++photoRequest;
      try { localStorage.setItem(appearanceKey, id); }
      catch { say(photoStorageError); return false; }
      wallpaper = id;
      render();
      return true;
    }
    async function usePhoto(input) {
      const kind = input.dataset.phoneUpload, file = input.files[0];
      if (!file) return;
      input.value = '';
      const request = ++photoRequest, screen = screenKey(), app = profileApp, alt = profileAlt;
      const current = () => request === photoRequest && dialog.open && screenKey() === screen &&
        profileApp === app && profileAlt === alt;
      uploadingAvatar = kind === 'avatar';
      try {
        const data = await SM.util.compressPhoto(file, kind);
        if (!current()) return;
        if (kind === 'wallpaper') {
          const id = P.addUpload(data);
          if (!id) return say(photoStorageError);
          if (setWallpaper('photo:' + id)) say('已設為桌布。');
        } else if (app) {
          previewPhoto = data;
          const form = dialog.querySelector('[data-phone-account]');
          profileDraft = { ...(form ? Object.fromEntries(new FormData(form)) : profileDraft), avatar: draftPhoto };
          render();
        }
      } catch (err) {
        if (current()) say(err.name === 'Error' ? err.message : '圖片讀取失敗，請換一張圖片。');
      } finally {
        if (request === photoRequest) uploadingAvatar = false;
      }
    }
    function storeLayout() {
      try { localStorage.setItem(layoutKey, JSON.stringify(layout)); } catch {}
    }
    const sendPhoto = (value, label) => sendToChat(P.cardText(value) || label, { type: 'photo', image: value });
    function sendToChat(text, options) {
      panel = ''; voiceDraft = ''; chatAtEnd = true;
      const queued = P.send(chat, text, options);
      if (!queued) { render(); say('這時還不能送出訊息，請等回合結束再試。'); return; }
      body.scrollTop = body.scrollHeight;
      startRetry(queued);
    }
    // 直播間的愛心和禮物只有畫面效果，不動資金、好感或存檔。
    function burst(symbol, count, big = false) {
      const layer = dialog.querySelector('[data-phone-effects]');
      // 特效只留在直播間：render() 換頁時會清空。
      for (let index = 0; index < count; index++) {
        const item = document.createElement('i');
        item.textContent = symbol;
        item.className = big ? 'is-big' : '';
        item.style.cssText = `--x:${Math.round(Math.random() * 90 - 45)}px;animation-delay:${index * 110}ms`;
        setTimeout(() => item.remove(), 3500);
        layer.append(item);
      }
    }
    function nextStory() {
      story = story + 1 < spaceRows(G.view(), 'stories').length ? story + 1 : -1;
      render();
    }
    dialog.addEventListener('animationend', e => { if (e.target.matches('.phone-story-bars .now')) nextStory(); });
    dialog.addEventListener('toggle', e => {
      const id = e.target.dataset?.voice;
      if (id) openVoices[e.target.open ? 'add' : 'delete'](id);
    }, true);
    dialog.addEventListener('keydown', e => {
      if (e.target.id !== 'phone-text' || e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      e.target.form.requestSubmit();
    });
    dialog.addEventListener('close', () => {
      hangUp(); profileApp = ''; clearProfileDraft(); composing = false;
      scrollToComments = false;
      if (!dialog.open) { styleFrom = ''; folder.hidden = true; body.inert = dockNav.inert = false; view = 'home'; owner = spacePage = spaceQuery = chat = postId = walletThread = ''; writingTopic = false; showTransfer = false; }
      button.setAttribute('aria-expanded', 'false'); button.focus();
      if (openingApi) {
        openingApi = false;
        SM.UI.openDrawer('api', { onClose: () => { open(); navigate('settings'); } });
      }
    });

    dialog.addEventListener('cancel', e => { if (e.target === dialog && !folder.hidden) { e.preventDefault(); showFolder(false); } });
    dialog.addEventListener('click', e => {
      if (e.target.closest('[data-phone-folder]')) { showFolder(true); return; }
      if (!folder.hidden && (e.target === folder || e.target.matches('.phone-folder h3'))) { showFolder(false); return; }
      if (e.target.closest('[data-phone-settings]')) { openingApi = true; dialog.close(); return; }
      if (e.target === dialog) {
        const rect = dialog.getBoundingClientRect();
        if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) dialog.close();
        return;
      }
      if (e.target.closest('[data-phone-home]')) {
        if (view === 'home') dialog.close();
        else if (owner) navigate(view === 'member-home' ? 'home' : 'member-home', { holder: view === 'member-home' ? '' : owner });
        else navigate('home');
        return;
      }
      if (e.target.closest('[data-phone-edit]')) { editingKey = editing() ? '' : screenKey(); render(); return; }
      const deleting = e.target.closest('[data-phone-delete]');
      if (deleting) { P.removePost(deleting.dataset.phoneDelete); render(); return; }
      const dropping = e.target.closest('[data-comment-delete]');
      if (dropping) { if (window.confirm('刪除這則留言？')) { P.hideComment(dropping.dataset.commentDelete); render(); } return; }
      const replying = e.target.closest('[data-thread-reply]');
      if (replying) {
        replyTo = { key: replying.dataset.threadReply, to: replying.dataset.threadTo }; replyDraft = ''; openFloors.add(replyTo.key);
        render();
        content.querySelector('[data-thread-write] textarea')?.focus();
        return;
      }
      const opening = e.target.closest('[data-thread-open]');
      if (opening) { openFloors.add(opening.dataset.threadOpen); render(); return; }
      if (e.target.closest('[data-thread-cancel]')) { replyTo = null; replyDraft = ''; render(); return; }
      if (e.target.closest('[data-phone-back]')) {
        if (profileApp || composing) { profileApp = ''; clearProfileDraft(); composing = false; quoting = ''; body.scrollTop = 0; render(); back.focus({ preventScroll: true }); }
        else if (view === 'settings' && spacePage === 'styles' && styleFrom) { const { to, holder, page } = styleFrom; styleFrom = ''; navigate(to, { holder, page }); }
        else if (view === 'member-home') navigate('home', { holder: '' });
        else if (owner) navigate(spacePage ? view : 'member-home');
        else if (spacePage.startsWith('account:') && !postId && authorFrom && authorFrom.view === view) {
          const from = authorFrom; authorFrom = null;
          navigate(view, { page: from.page });
          if (from.story >= 0) { story = from.story; render(); }
        }
        else if ((socialTabs[view] || ['browser', 'settings'].includes(view)) && (postId || spacePage)) navigate(view, { page: postId ? spacePage : '' });
        else if (view === 'wallet' && walletThread) {
          const thread = walletThread;
          walletThread = '';
          navigate('chat', { thread });
        } else if (view === 'wallet' && G.view().setup?.market === 'china') navigate('chat');
        else navigate(postId || chat || writingTopic ? view : 'home');
        return;
      }
      const hit = name => e.target.closest(`[data-${name}]`);
      if (hit('phone-style-open')) {
        const from = { to: view, holder: owner, page: spacePage }, app = owner ? 'member' : view;
        navigate('settings', { holder: '', page: 'styles', post: app }); styleFrom = from; return;
      }
      if (hit('phone-style')) { styleFrom = ''; navigate('settings', { page: 'styles', post: hit('phone-style').dataset.phoneStyle }); return; }
      if (hit('style-reset')) { styleDraft = null; P.saveStyle(postId); render(); say('已恢復預設。'); return; }
      if (hit('set-page')) { navigate('settings', { page: hit('set-page').dataset.setPage }); return; }
      if (hit('set')) { const [key, value] = hit('set').dataset.set.split(':'); setLayout({ [key]: value }); return; }
      if (hit('set-toggle')) { const key = hit('set-toggle').dataset.setToggle; setLayout({ [key]: !layout[key] }); return; }
      if (hit('set-wall')) { setWallpaper(hit('set-wall').dataset.setWall); return; }
      if (hit('set-reset')) { setLayout({ dock: defaultDock, order: [] }); say('已恢復預設排列。'); return; }
      if (hit('dock-toggle')) {
        const id = hit('dock-toggle').dataset.dockToggle, apps = appList(G.view().setup?.market).map(([key]) => key);
        // 其他地區的 App 不佔這一局的位置。
        const shown = layout.dock.filter(key => apps.includes(key)), next = shown.includes(id) ? shown.filter(key => key !== id) : [...shown, id];
        if (next.length > 4) { say('下排最多放四個，先拿掉一個再放。'); return; }
        setLayout({ dock: next });
        return;
      }
      if (hit('mail')) { navigate('mail', { post: hit('mail').dataset.mail }); return; }
      if (hit('mail-refresh')) { loadSpace('', '收新的信，不要重複先前寄過的內容。', true, true); return; }
      if (hit('memo-open')) {
        noteDraft = null;
        navigate('memo', { post: hit('memo-open').dataset.memoOpen });
        if (postId === 'new') content.querySelector('textarea')?.focus({ preventScroll: true });
        return;
      }
      if (hit('memo-delete')) {
        if (!window.confirm('確定刪除這則備忘錄？')) return;
        const id = postId;
        noteDraft = null; navigate('memo'); P.saveNote(id, '');
        return;
      }
      if (hit('map-place')) {
        postId = hit('map-place').dataset.mapPlace; render();
        content.querySelector('[data-map-place][aria-pressed="true"]')?.focus({ preventScroll: true });
        return;
      }
      if (hit('map-go')) {
        // 跟主畫面的地圖同一條路：先填進輸入框，玩家送出才真的移動。
        const place = hit('map-go').dataset.mapGo;
        if (!window.SM_MAIN || window.SM_MAIN.busy() || G.view().turns.at(-1)?.status === 'pending') { say('劇情還在進行，等這回合結束再前往。'); return; }
        dialog.close();
        if (!document.querySelector('#sheet').hidden) document.querySelector('#closesheet').click();
        window.SM_MAIN.goTo(place);
        return;
      }
      if (hit('player')) { const key = hit('player').dataset.player; key === 'toggle' ? SM.Music.toggle() : SM.Music.next(key === 'prev' ? -1 : 1); return; }
      if (hit('player-track')) { SM.Music.select(+hit('player-track').dataset.playerTrack); return; }
      if (hit('player-remove')) { if (window.confirm('確定從播放清單移除這首歌？')) SM.Music.removeOwn(hit('player-remove').dataset.playerRemove); return; }
      if (hit('player-mode')) { SM.Music.setMode(hit('player-mode').dataset.playerMode); return; }
      if (hit('player-cycle')) { SM.Music.nextMode(); return; }
      if (hit('player-list')) { SM.Music.setView(hit('player-list').dataset.playerList); return; }
      const control = hit('phone-panel');
      if (control) {
        const next = control.dataset.phonePanel;
        panel = next === 'tray' ? (panel ? '' : 'tray') : panel === next ? '' : next;
        showTransfer = false; render();
        composer.querySelector(panel === 'tray' ? '.phone-tray button' : panel ? '.phone-panel button, .phone-panel textarea' : '.phone-compose-plus')?.focus({ preventScroll: true });
        return;
      }
      if (hit('phone-use')) { const [app, id = ''] = hit('phone-use').dataset.phoneUse.split('|'); P.useAccount(app, id); render(); say(id ? '已切換到小號。' : '已切回本帳號。'); return; }
      if (hit('phone-add-alt')) { const app = hit('phone-add-alt').dataset.phoneAddAlt; const id = P.addAlt(app); if (!id) { say('最多開 2 個小號。'); return; } profileApp = app; profileAlt = id; clearProfileDraft(); body.scrollTop = 0; render(); say('開好小號了，可以改名字和頭像。'); return; }
      if (hit('phone-remove-alt')) { const [app, id] = hit('phone-remove-alt').dataset.phoneRemoveAlt.split('|'); P.removeAlt(app, id); profileApp = profileAlt = ''; clearProfileDraft(); render(); say('小號已刪除，用它發過的貼文還在。'); return; }
      if (hit('phone-profile')) { [profileApp, profileAlt = ''] = hit('phone-profile').dataset.phoneProfile.split('|'); clearProfileDraft(); body.scrollTop = 0; render(); back.focus({ preventScroll: true }); return; }
      if (hit('space-compose')) { composing = true; body.scrollTop = 0; render(); content.querySelector('textarea')?.focus({ preventScroll: true }); return; }
      if (hit('write-photo')) {
        const form = content.querySelector('[data-space-write]'), top = body.scrollTop;
        socialDrafts.set(screenKey(), { ...Object.fromEntries(new FormData(form)), image: hit('write-photo').dataset.writePhoto });
        render(); body.scrollTop = top;
        return;
      }
      if (hit('share-photo')) {
        const url = hit('share-photo').dataset.sharePhoto, app = appList(G.view().setup?.market).find(([id]) => ['instagram', 'weibo'].includes(id))?.[0];
        if (!app) return;
        navigate(app);
        composing = true;
        socialDrafts.set(screenKey(), { text: '', image: url });
        render();
        return;
      }
      if (hit('phone-dial')) {
        if (!phoneReady()) return;
        const call = P.startCall(hit('phone-dial').dataset.phoneDial);
        if (!call) { say('現在不能打電話，請等回合結束再試。'); return; }
        navigate('phone', { post: call.id });
        startRetry(call.jobId);
        return;
      }
      if (hit('phone-call-log')) { navigate('phone', { post: hit('phone-call-log').dataset.phoneCallLog }); return; }
      if (hit('phone-hangup')) {
        // 撥號中就掛斷：回到聯絡人後跳提示，說明剛剛是在等 AI，不是對方不接。
        const game = G.view(), phone = game && P.read(game.world);
        const call = phone?.calls?.find(item => item.id === postId);
        const dialing = call && !call.ended && !phone.messages.some(m => m.chat === `call:${call.id}` && m.sender)
          && phone.jobs.some(job => job.chat === `call:${call.id}` && job.status !== 'done' && P.inFlight(job.id));
        navigate('phone');
        if (dialing) say('剛剛在撥號中掛斷了。撥號中代表 AI 還在寫對方的回應，不是對方不接。如果常常等很久，可以到 AI 設定幫小手機換一個比較快的模型。');
        return;
      }
      if (hit('web-open')) {
        const article = hit('web-open');
        navigate('browser', { page: spacePage, post: article.dataset.webOpen });
        loadSpace(`page:${postId}`, article.innerText);
        return;
      }
      if (e.target.closest('[data-naver-trends]')) { navigate('browser', { page: 'trending' }); return; }
      if (hit('web-query')) { navigate('browser', { page: `search:${hit('web-query').dataset.webQuery}` }); return; }
      if (hit('camera-person')) {
        const name = hit('camera-person').dataset.cameraPerson;
        cameraPeople[cameraPeople.has(name) ? 'delete' : 'add'](name);
        hit('camera-person').setAttribute('aria-pressed', String(cameraPeople.has(name)));
        return;
      }
      if (hit('camera-again')) { cameraShot = ''; render(); content.querySelector('#phone-camera-text')?.focus({ preventScroll: true }); return; }
      if (hit('remove-photo')) { if (P.removePhoto(postId)) navigate('gallery'); return; }
      if (hit('forward-photo')) {
        const value = hit('forward-photo').dataset.forwardPhoto;
        chatTab = ''; unreadOnly = false;
        navigate('chat');
        pendingPhoto = value; render();
        return;
      }
      if (hit('send-photo')) {
        const photo = photoPool(G.view())[+hit('send-photo').dataset.sendPhoto];
        if (photo) sendPhoto(...photo);
        return;
      }
      if (hit('send-sticker')) { sendToChat(hit('send-sticker').dataset.sendSticker, { type: 'sticker' }); return; }
      if (hit('send-poke')) { sendToChat(`拍了拍${chat.slice(7)}`, { type: 'poke' }); return; }
      if (hit('send-gift')) {
        const member = chat.slice(7);
        if (!window.confirm(`確定把禮物送給 ${member}？`)) return;
        panel = ''; chatAtEnd = true;
        if (!P.sendGift(hit('send-gift').dataset.sendGift, member)) say('目前無法送出，請重新確認持有物。');
        return;
      }
      if (hit('chat-tab')) { chatTab = hit('chat-tab').dataset.chatTab; body.scrollTop = 0; render(); return; }
      if (hit('chat-unread')) { unreadOnly = hit('chat-unread').dataset.chatUnread === 'yes'; render(); return; }
      if (hit('calendar-day')) {
        calendarDay = +hit('calendar-day').dataset.calendarDay; render();
        content.querySelector(`[data-calendar-day="${calendarDay}"]`)?.focus({ preventScroll: true });
        return;
      }
      if (hit('album-photo')) { navigate('gallery', { post: hit('album-photo').dataset.albumPhoto }); return; }
      if (hit('set-wallpaper')) {
        if (!setWallpaper(`photo:${postId}`)) return;
        say('已設為桌布。');
        return;
      }
      if (hit('story-close')) { story = -1; render(); return; }
      if (hit('story-next')) { nextStory(); return; }
      if (hit('story')) { story = +hit('story').dataset.story; render(); content.querySelector('[data-story-close]')?.focus({ preventScroll: true }); return; }
      if (hit('space-refresh')) { loadSpace('', '換一批新的貼文，不要重複先前寫過的內容。', true, true); return; }
      if (hit('live-heart')) { burst('❤️', 5); return; }
      if (hit('live-gifts')) { giftBar = !giftBar; render(); return; }
      if (hit('live-gift')) {
        const gift = liveGifts.find(([name]) => name === hit('live-gift').dataset.liveGift);
        burst(gift[1], 1, true); burst(gift[1], 8); say(`你送出了${gift[0]}`);
        return;
      }
      const selectedOwner = e.target.closest('[data-phone-owner]');
      if (selectedOwner) { navigate('member-home', { holder: selectedOwner.dataset.phoneOwner }); return; }
      const archive = e.target.closest('[data-live-archive]');
      if (archive) { liveArchive = archive.dataset.liveArchive === 'yes'; render(); return; }
      const noticeButton = e.target.closest('[data-social-notice]');
      if (noticeButton) {
        const notice = P.read(G.view().world).socialNotices.find(entry => entry.id === noticeButton.dataset.socialNotice);
        if (notice) { navigate(notice.app, { post: notice.postId, holder: '' }); P.markSocialRead(notice.id); }
        return;
      }
      const follow = e.target.closest('[data-forum-follow]');
      if (follow) { P.followTopic(follow.dataset.forumFollow); return; }
      const quote = e.target.closest('[data-space-quote]');
      if (quote) {
        navigate(view, { page: 'mine' });
        quoting = quote.dataset.spaceQuote;
        composing = true;
        render();
        content.querySelector('[data-space-write] textarea')?.focus();
        return;
      }
      const section = e.target.closest('[data-space-page]');
      if (section) {
        navigate(view, { page: section.dataset.spacePage });
        if (view === 'weibo' && spacePage === 'trending') loadAppOnEntry('trending');
        else if (['stories', 'trends'].includes(spacePage)) loadSpace(spacePage);
        else if (spacePage === 'super') { forumBoard = forumQuery = ''; render(); }
        return;
      }
      const author = e.target.closest('[data-space-author]');
      if (author) {
        const name = author.dataset.spaceAuthor;
        if (!spacePage.startsWith('account:')) authorFrom = { view, page: spacePage, story };
        navigate(view, { page: `account:${name}` });
        const game = G.view();
        if (name !== accountName(game, view)) loadSpace(spacePage, name);
        return;
      }
      const item = e.target.closest('[data-space-post]');
      if (item) {
        const article = item.closest('article');
        navigate(view, { page: spacePage, post: item.dataset.spacePost });
        loadSpace(`thread:${postId}`, [article.querySelector('.phone-photo-caption')?.textContent.trim(), article.querySelector('p').textContent].filter(Boolean).join('\n'));
        return;
      }
      const socialAction = e.target.closest('[data-social-action]');
      if (socialAction) {
        const { socialAction: action, socialId } = socialAction.dataset;
        P.toggleSocial(view, socialId, action);
        render();
        return;
      }
      const move = e.target.closest('[data-phone-move-app]');
      if (move) {
        const ids = appList(G.view().setup?.market).map(([id]) => id);
        const order = [...new Set([...layout.order, ...ids])].filter(id => ids.includes(id));
        const index = order.indexOf(move.dataset.phoneMoveApp);
        if (index > 0) {
          [order[index - 1], order[index]] = [order[index], order[index - 1]];
          setLayout({ order });
          const updated = body.querySelector(`[data-phone-move-app="${move.dataset.phoneMoveApp}"]`);
          (updated?.disabled ? updated.previousElementSibling : updated)?.focus();
        }
        return;
      }
      const shopTab = e.target.closest('[data-phone-shop-tab]');
      if (shopTab) { showOrders = shopTab.dataset.phoneShopTab === 'orders'; render(); return; }
      const board = e.target.closest('[data-phone-board]');
      if (board) { forumBoard = board.dataset.phoneBoard; render(); return; }
      const generate = e.target.closest('[data-phone-public], [data-phone-room-refresh]');
      if (generate) {
        const { profile, model } = S.resolveRole('phone');
        if (!profile || !model || !S.getApiKey(profile.id)) { say('請先到手機設定連接 AI。'); return; }
        const id = generate.hasAttribute('data-phone-public') ? P.queuePublic(generate.dataset.phonePublic) : P.queueRoom(postId);
        if (id) startRetry(id);
        else say('目前無法更新，請等回合結束再試。');
        return;
      }
      if (e.target.closest('[data-phone-new-topic]')) {
        writingTopic = true; render(); body.querySelector('[name="title"]').focus(); return;
      }
      const buy = e.target.closest('[data-phone-buy]');
      if (buy) {
        const gift = P.gifts.find(item => item.id === buy.dataset.phoneBuy);
        if (gift && window.confirm(`確定用公司資金 ${gift.price.toLocaleString('zh-TW')} 元購買「${gift.name}」？`)) {
          say(P.buyGift(gift.id) ? `已購入${gift.name}。` : '目前無法購買，請確認公司資金及回合狀態。');
          body.querySelector(`[data-phone-buy="${gift.id}"]:not(:disabled)`)?.focus();
        }
        return;
      }
      const tab = e.target.closest('[data-phone-view]');
      if (tab) {
        walletThread = tab.dataset.phoneView === 'wallet' && view === 'chat' ? chat : '';
        navigate(tab.dataset.phoneView);
        if (owner || socialTabs[view] || view === 'mail') loadSpace(); // 瀏覽器等玩家搜尋才取網頁
        else loadAppOnEntry(view);
        return;
      }
      const post = e.target.closest('[data-phone-post]');
      if (post) {
        const phone = P.read(G.view().world);
        const item = phone.posts.find(entry => entry.id === post.dataset.phonePost);
        const fromHome = view === 'home';
        navigate(fromHome ? trendApp(G.view().setup?.market) : view,
          { post: post.dataset.phonePost, page: item?.kind === 'trending' ? 'trending' : spacePage });
        P.markRead(gameId, 'posts', postId);
        const pending = phone.jobs.find(entry => entry.id === postId && entry.status === 'pending');
        if (item?.kind === 'trending' && pending) startRetry(postId);
        if (item?.kind === 'live' && !item.comments.length && !item.id.startsWith('live:bg:')) {
          const job = phone.jobs.find(entry => entry.kind === 'live' && (entry.postId || entry.id) === postId);
          const id = job?.status === 'failed' ? '' : job?.id || P.queueRoom(postId);
          if (id) startRetry(id);
        }
        return;
      }
      const conversation = e.target.closest('[data-phone-chat]');
      if (conversation) {
        const photo = pendingPhoto && albumPhoto(pendingPhoto);
        navigate('chat', { thread: conversation.dataset.phoneChat });
        if (photo) sendPhoto(...photo);
        P.markRead(gameId, 'chat', chat); return;
      }
      if (e.target.closest('[data-phone-transfer-open]')) { showTransfer = !showTransfer; panel = ''; render(); composer.querySelector('[name=amount]')?.focus({ preventScroll: true }); return; }
      const retry = e.target.closest('[data-phone-retry]');
      if (retry) { startRetry(retry.dataset.phoneRetry); return; }
      if (e.target.closest('[data-phone-checkin]')) say(P.checkIn() ? '已完成打卡。' : '今天已打卡，或目前無法打卡。');
    });
    dialog.addEventListener('input', e => {
      if (e.target.id === 'phone-text') drafts.set(chat, e.target.value);
      if (e.target.id === 'phone-voice-text') voiceDraft = e.target.value;
      const editor = e.target.closest('[data-phone-forum]');
      if (editor) forumDrafts.set(postId, Object.fromEntries(new FormData(editor)));
      if (e.target.closest('[data-memo]')) noteDraft = e.target.value;
      if (e.target.closest('[data-style-form]')) styleDraft = { ...styleDraft, [e.target.name]: e.target.value };
      if (e.target.matches('[data-player-seek]') && SM.Music.audio.duration) SM.Music.audio.currentTime = e.target.value / 1000 * SM.Music.audio.duration;
      if (e.target.id === 'phone-camera-text') cameraText = e.target.value;
      const profileForm = e.target.closest('[data-phone-account]');
      if (profileForm && e.target.name === 'avatar') { ++photoRequest; uploadingAvatar = false; }
      if (profileForm) profileDraft = Object.fromEntries(new FormData(profileForm));
      if (e.target.closest('[data-thread-write]')) replyDraft = e.target.value;
      const social = e.target.closest('[data-space-write], [data-trend-comment]');
      if (social) socialDrafts.set(screenKey(), Object.fromEntries(new FormData(social)));
    });
    dialog.addEventListener('change', e => {
      if (e.target.matches('[data-phone-upload]')) usePhoto(e.target);
      if (e.target.matches('[data-player-files]')) {
        const files = [...e.target.files];
        SM.Music.addFiles(files).then(failed => say(failed.length ? `加不進來：${failed.join('、')}。請用 50 MB 以內的音樂檔。` : `已加入 ${files.length} 首歌。`));
      }
    });
    document.addEventListener('sm-music', () => { if (dialog.open && view === 'player') render(); });
    document.addEventListener('sm-music-time', () => {
      if (dialog.open && view === 'player') playerTime();
    });
    dialog.addEventListener('toggle', e => { if (e.target.matches?.('.phone-add-friend')) addFriendOpen = e.target.open; }, true);
    dialog.addEventListener('submit', e => {
      const form = e.target;
      if (form.matches('[data-bank-form]')) {
        e.preventDefault();
        const result = SM.BankUI.submit(form);
        if (result) { render(); say(result.text); }
        return;
      }
      if (form.matches('[data-phone-add-friend]')) {
        e.preventDefault();
        const fields = new FormData(form), name = String(fields.get('name') || '').trim();
        const result = P.addFriend(name, fields.get('note'));
        if (result === 'exists') { say(`${name} 已經在聯絡人裡了。`); return; }
        if (!result) { say('請填一個名字（職稱或「路人」這類稱呼不算）。'); return; }
        addFriendOpen = false; render(); say(`已添加 ${name} 為好友。`);
        return;
      }
      if (form.matches('[data-phone-voice]')) {
        e.preventDefault();
        sendToChat(new FormData(form).get('text'), { type: 'voice' });
        return;
      }
      if (form.matches('[data-style-form]')) {
        e.preventDefault(); styleDraft = null;
        const saved = P.saveStyle(postId, Object.fromEntries(new FormData(form)));
        render(); say(saved ? '已儲存，下次更新內容時就會用。' : '瀏覽器空間不夠，沒有存到。');
        return;
      }
      if (form.matches('[data-phone-account]')) {
        e.preventDefault();
        if (uploadingAvatar) { say('頭像處理中，請稍候。'); return; }
        const fields = Object.fromEntries(new FormData(form));
        if (!fields.name?.trim()) { say('請填上名字。'); return; }
        if (fields.avatar === draftPhoto) {
          fields.avatar = P.addUpload(previewPhoto);
          if (!fields.avatar) { say(photoStorageError); return; }
        }
        if (!P.saveAccount(profileApp, fields, profileAlt)) { say('請填上名字。'); return; }
        profileApp = profileAlt = ''; clearProfileDraft(); body.scrollTop = 0; render(); say('已更新個人檔案。'); back.focus({ preventScroll: true });
        return;
      }
      if (form.matches('[data-camera]')) {
        e.preventDefault();
        const shot = P.addPhoto(new FormData(form).get('text'), [...cameraPeople]);
        if (!shot) { say('先寫下拍到了什麼。'); return; }
        cameraShot = shot; cameraText = ''; cameraPeople.clear();
        render(); say('已存到相簿。');
        content.querySelector('.phone-finder')?.classList.add('is-flash');
        content.querySelector('[data-camera-again]')?.focus({ preventScroll: true });
        return;
      }
      if (form.matches('[data-phone-call-say]')) {
        e.preventDefault();
        const text = new FormData(form).get('text');
        form.reset();
        const id = P.send(`call:${postId}`, text);
        if (id) startRetry(id);
        content.querySelector('[data-phone-call-say] input')?.focus({ preventScroll: true });
        return;
      }
      if (form.matches('[data-web-search]')) {
        e.preventDefault();
        const query = new FormData(form).get('query').trim();
        if (!query) return;
        navigate('browser', { page: `search:${query}` });
        loadSpace(spacePage, query);
        return;
      }
      if (form.matches('[data-forum-search]')) {
        e.preventDefault();
        forumQuery = new FormData(form).get('query');
        render();
        return;
      }
      if (form.matches('[data-live-message]')) {
        e.preventDefault();
        const id = P.queueRoom(postId, new FormData(form).get('message'));
        if (id) startRetry(id);
        return;
      }
      if (form.matches('[data-thread-write], [data-trend-comment]')) {
        e.preventDefault();
        const text = String(new FormData(form).get('text') || '').trim(), floor = form.matches('[data-thread-write]') ? replyTo : null;
        if (!text) return;
        const social = floor && P.threadApps.has(view) && P.space(G.view().world, view, owner, `thread:${postId}`).some(item => item.id === floor.key);
        if (social) {
          const page = `thread:${postId}`, rows = P.space(G.view().world, view, owner, page).filter(item => item.id === floor.key || item.parent === floor.key);
          const said = rows.filter((item, i) => !i || i >= rows.length - 6).map(item => `${item.author}：${item.gone ? '（該位用戶已刪除留言）' : String(item.body || item.title).slice(0, 90)}`);
          if (!P.writeSpace(view, page, text, '', '', floor.key, floor.to)) { say('這時還不能留言，請等回合結束再試。'); return; }
          const original = content.querySelector('.phone-social-post p')?.textContent.slice(0, 300) || '';
          replyTo = null; replyDraft = ''; openFloors.add(floor.key);
          loadSpace(page, JSON.stringify({ 玩家回覆: text, ...(floor.to ? { 回覆對象: floor.to } : {}), 這一樓: said, 原文: original }), true, false, floor.key);
          render();
          return;
        }
        const key = P.comment(postId, text, floor?.key, floor?.to);
        if (!key) { say('這時還不能留言，請等回合結束再試。'); return; }
        if (!floor) socialDrafts.delete(screenKey());
        replyTo = null; replyDraft = ''; openFloors.add(key);
        answerThread(key);
        return;
      }
      if (form.matches('[data-space-search], [data-space-write]')) {
        e.preventDefault();
        const fields = new FormData(form);
        if (form.matches('[data-space-search]')) {
          spaceQuery = fields.get('query').trim();
          render();
          if (spaceQuery && !content.querySelector('.phone-social-post')) loadSpace(`search:${spaceQuery}`, spaceQuery);
          return;
        }
        const text = fields.get('text'), original = content.querySelector('.phone-social-post p, .phone-letter p')?.textContent || '';
        const page = postId ? `thread:${postId}` : spacePage === 'stories' ? spacePage : '';
        if (!P.writeSpace(view, page, text, fields.get('image') || fields.get('imageUrl'), quoting)) { say('請先寫點內容，或選一張照片。'); return; }
        socialDrafts.delete(screenKey());
        quoting = '';
        if (postId) {
          const said = P.space(G.view().world, view, owner, page).filter(item => !item.gone && !item.parent).slice(1).sort((a, b) => (b.likes || 0) - (a.likes || 0)).slice(0, 6).map(item => `${item.author}：${String(item.body || item.title).slice(0, 60)}`);
          loadSpace(page, JSON.stringify({ 玩家回覆: text, 原文: original.slice(0, 400), ...(said.length ? { 之前的留言: said } : {}) }), true, false, P.threadApps.has(view) ? P.space(G.view().world, view, owner, page)[0].id : '');
          render();
        }
        else { composing = false; body.scrollTop = 0; render(); say('已發布。'); back.focus({ preventScroll: true }); }
        return;
      }
      if (!form.matches('[data-phone-message], [data-phone-market], [data-phone-transfer], [data-phone-forum], [data-phone-gift]')) return;
      e.preventDefault();
      const fields = new FormData(form);
      if (form.matches('[data-phone-gift]')) {
        const member = fields.get('member');
        if (!member || !window.confirm(`確定把禮物送給 ${member}？`)) return;
        say(P.sendGift(form.dataset.phoneGift, member) ? `禮物已送達 ${member}。` : '目前無法送出，請重新確認持有物。');
      } else if (form.matches('[data-phone-forum]')) {
        const id = P.postForum(fields.get('title'), fields.get('body'), postId, spacePage === 'super' ? 'super' : fields.get('board'));
        if (id) {
          const answered = postId === id;
          forumDrafts.delete(postId); navigate(view, { post: id, page: spacePage });
          if (answered) answerThread(P.commentKey(id, P.forumTopics(G.view().world).find(topic => topic.id === id).comments.at(-1)));
        }
        else say('目前無法發表。請確認內容，或等遊戲回合結束再試。');
      } else if (form.matches('[data-phone-message]')) {
        const queued = P.send(chat, fields.get('message'));
        if (!queued) { say('這時還不能送出訊息，請等回合結束再試。'); return; }
        drafts.delete(chat);
        const text = composer.querySelector('textarea');
        if (text) text.value = '';
        body.scrollTop = body.scrollHeight;
        startRetry(queued);
      } else if (form.matches('[data-phone-market]')) {
        if (!P.chooseMarket(fields.get('market'))) say('這時無法更改版本。');
      } else {
        const amount = Number(fields.get('amount'));
        const recipient = chat.slice(7);
        if (!Number.isSafeInteger(amount) || amount < 1) { say('請輸入大於 0 的整數。'); return; }
        if (!window.confirm(`確定從私人帳戶轉給 ${recipient} ${amount.toLocaleString('zh-TW')} 元？`)) return;
        showTransfer = false;
        if (P.transfer(recipient, amount)) say(`已轉帳給 ${recipient} ${amount.toLocaleString('zh-TW')} 元。`);
        else { showTransfer = true; render(); say('轉帳未成立，請確認餘額與回合狀態。'); }
      }
    });
    render();
    return {
      open, present,
      refresh(game) { render(game); markVisibleChatRead(); },
      busy() { return presenting || (dialog.open && view === 'phone' && postId &&
        P.read(G.view().world).calls?.some(item => item.id === postId && !item.ended)); },
      answer(id) { open(); navigate('phone', { post: id, holder: '' }); }
    };
  }
  SM.PhoneApps = { mount };
})();
