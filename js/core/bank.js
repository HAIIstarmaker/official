/* 銀行：公司與私人的借款、還款、欠繳後果。金額全部由程式算，AI 不能改。
   資料放在 world.銀行，跟著每回合的世界快照一起存檔、退回、換版本。
   舊存檔沒有這個欄位，等於沒有欠款，所以不能放進 World.initial() 的預設值。 */
(function () {
  'use strict';
  const SM = window.SM;
  const U = SM.util;

  const COMPANY = '公司', PERSONAL = '私人';
  const TERMS = 10, RATE = 1; // 10 個月還完，月利率 1%
  const STEP = 10000;         // 借款以 1 萬為單位
  const OPENING_DEBT = 1000000;
  const PERSONAL_LIMIT = Object.freeze({ agency: 300000, bankrupt: 50000 }); // 老闆沒有底薪，能借的比較少
  const COMPANY_INCOME_TIMES = 2; // 公司新貸款最多是上個月公司收入的幾倍
  const LATE_FEE = 5;             // 欠繳加罰 %
  const GARNISH_FROM = 2, SCANDAL_AT = 3, SCANDAL_LOSS = 5; // 連續第 2 個月先扣一半薪水、不能再借；第 3 個月被爆出來

  const isAmount = n => Number.isSafeInteger(n) && n >= 0;
  const sum = (rows, pick) => rows.reduce((total, row) => total + pick(row), 0);
  const money = n => '$' + Number(n).toLocaleString('en-US');
  const loansOf = (world, who) => (world?.銀行?.貸款 || []).filter(loan => loan.對象 === who);
  const remaining = loans => sum(loans, loan => loan.剩餘);
  const late = world => world?.銀行?.欠繳 || { 金額: 0, 連續: 0 };
  function ensure(world) {
    const bank = world.銀行 ||= {};
    bank.貸款 ||= []; bank.明細 ||= [];
    return bank;
  }
  const record = (world, st, who, type, amount) => ensure(world).明細.push({ 對象: who, 類型: type, 金額: amount, y: st.世界.年, m: st.世界.月, d: st.世界.日 });

  // 這筆貸款某個月底要還多少。借款當月不用還，從下個月底開始
  function due(loan, year, month) {
    if (!loan.剩餘 || (loan.y === year && loan.m === month)) return { 本金: 0, 利息: 0 };
    return { 本金: Math.min(loan.剩餘, Math.ceil(loan.本金 / loan.期數)), 利息: Math.round(loan.剩餘 * loan.月利率 / 100) };
  }
  // 扣掉這個月的本金，回傳本金和利息合計
  function collect(loans, year, month) {
    const rows = loans.map(loan => due(loan, year, month));
    loans.forEach((loan, i) => { loan.剩餘 -= rows[i].本金; });
    return { 本金: sum(rows, row => row.本金), 利息: sum(rows, row => row.利息) };
  }
  const nextDue = (loans, st) => sum(loans.map(loan => due(loan, st.世界.年, st.世界.月)), row => row.本金 + row.利息);

  // 新開的破產路線才有開局負債
  function open(world, setup) {
    if (SM.State.routeOf(setup) !== 'bankrupt') return;
    ensure(world).貸款.push({ id: 'opening', 對象: COMPANY, 本金: OPENING_DEBT, 剩餘: OPENING_DEBT, 期數: TERMS, 月利率: RATE });
  }

  // 私人存款＝開局存款＋薪水或分紅＋借到的錢－還掉的錢－轉帳
  function wallet(world) {
    const initial = Number.isSafeInteger(world.初始存款) ? world.初始存款 : 10000; // 開局沒填存款時
    const paid = sum(world.月報 || [], r => isAmount(r.personalPay?.amount) ? r.personalPay.amount : 0);
    const banked = sum((world.銀行?.明細 || []).filter(row => row.對象 === PERSONAL), row => row.類型 === '借款' ? row.金額 : -row.金額);
    return initial + paid + banked - sum(world.phone?.transfers || [], entry => entry.amount);
  }

  // 畫面用。公司：沒有貸款紀錄（盛景路線、舊存檔）回傳 null；還清後負債是 0
  function company(world, st) {
    const loans = loansOf(world, COMPANY);
    return loans.length ? { 負債: remaining(loans), 下次還款: nextDue(loans, st) } : null;
  }
  function personal(world, st) {
    const loans = loansOf(world, PERSONAL), owed = late(world);
    return { 負債: remaining(loans) + owed.金額, 下次還款: nextDue(loans, st) + owed.金額, 欠繳: owed.金額, 連續: owed.連續 };
  }

  // 現在最多還能借多少；不能借時說明原因
  function offer(world, st, who) {
    const no = why => ({ 最多: 0, why });
    if (who === COMPANY) {
      if (st.公司.路線 !== 'bankrupt') return no('只有公司老闆可以用公司名義借錢。');
      if (loansOf(world, COMPANY).some(loan => loan.id !== 'opening' && loan.剩餘 > 0)) return no('上一筆公司新貸款還清後才能再借。');
      const income = Math.max(0, world.月報?.at(-1)?.inc || 0);
      const 最多 = Math.floor(income * COMPANY_INCOME_TIMES / STEP) * STEP;
      return 最多 ? { 最多 } : no('銀行要看上個月的公司收入，沒有收入就借不到。');
    }
    if (late(world).連續 >= GARNISH_FROM) return no('連續欠繳中，補繳清楚後才能再借。');
    const limit = PERSONAL_LIMIT[st.公司.路線 === 'bankrupt' ? 'bankrupt' : 'agency'];
    const 最多 = Math.max(0, Math.floor((limit - personal(world, st).負債) / STEP) * STEP);
    return 最多 ? { 最多 } : no(`私人借款最多 ${money(limit)}，已經借滿了。`);
  }

  // 現在能不能辦：跟買禮物、轉帳一樣，回合進行中、月報沒完成、遊戲結束都不行
  function closed(game) {
    if (!game || game.state.世界.已結束) return '遊戲已結束，不能再借款或還款。';
    if (!game.turns.some(turn => turn.status === 'done')) return '第一幕寫完才能辦理。';
    if (game.turns.at(-1).status === 'pending') return '劇情還在生成，等這回合結束再辦理。';
    if (SM.World.pendingMonth(game.world)) return '月報還沒完成，完成後再辦理。';
    return '';
  }
  function borrow(who, amount) {
    const game = SM.Game.view(), blocked = closed(game);
    if (blocked) return { ok: false, text: blocked };
    const { 最多, why } = offer(game.world, game.state, who);
    if (why) return { ok: false, text: why };
    if (!Number.isSafeInteger(amount) || amount < STEP || amount % STEP) return { ok: false, text: `借款要以 ${money(STEP)} 為單位。` };
    if (amount > 最多) return { ok: false, text: `目前最多可以借 ${money(最多)}。` };
    SM.Game.mutate((st, world) => {
      ensure(world).貸款.push({ id: U.uid('loan'), 對象: who, 本金: amount, 剩餘: amount, 期數: TERMS, 月利率: RATE, y: st.世界.年, m: st.世界.月 });
      record(world, st, who, '借款', amount);
      if (who === COMPANY) {
        st.公司.資金 += amount;
        world.月初資金 += amount; // 借來的錢不是賺的，不算進老闆分紅
      }
    }, 'bank');
    return { ok: true, text: `已借到 ${money(amount)}，下個月底開始還款。` };
  }
  // 提前還款：先補欠繳，再照借款順序還本金
  function repay(who, amount) {
    const game = SM.Game.view(), blocked = closed(game);
    if (blocked) return { ok: false, text: blocked };
    const debt = who === COMPANY ? company(game.world, game.state)?.負債 || 0 : personal(game.world, game.state).負債;
    const cash = who === COMPANY ? game.state.公司.資金 : wallet(game.world);
    if (!debt) return { ok: false, text: '目前沒有負債。' };
    if (!Number.isSafeInteger(amount) || amount < 1) return { ok: false, text: '請輸入大於 0 的整數。' };
    if (amount > debt) return { ok: false, text: `負債只剩 ${money(debt)}。` };
    if (amount > cash) return { ok: false, text: who === COMPANY ? '公司資金不夠。' : '你的存款不夠。' };
    SM.Game.mutate((st, world) => {
      let left = amount;
      const bank = ensure(world);
      if (who === PERSONAL && bank.欠繳) {
        const paid = Math.min(left, bank.欠繳.金額);
        bank.欠繳.金額 -= paid; left -= paid;
        if (!bank.欠繳.金額) delete bank.欠繳;
      }
      for (const loan of loansOf(world, who)) { const paid = Math.min(left, loan.剩餘); loan.剩餘 -= paid; left -= paid; }
      record(world, st, who, '還款', amount);
      if (who === COMPANY) st.公司.資金 -= amount;
    }, 'bank');
    return { ok: true, text: `已還款 ${money(amount)}，負債剩 ${money(debt - amount)}。` };
  }

  // ---------- 月底（由 World.monthEnd 呼叫，一個月只會呼叫一次） ----------
  // 公司：從公司資金扣。扣到負的就由破產判定結束遊戲。
  function settleCompany(st, world, year, month) {
    const loans = loansOf(world, COMPANY), paid = collect(loans, year, month), 合計 = paid.本金 + paid.利息;
    if (!合計) return null;
    const 扣款前 = st.公司.資金;
    st.公司.資金 -= 合計;
    return { ...paid, 合計, 剩餘: remaining(loans), 扣款前, 扣款後: st.公司.資金 };
  }
  // 私人：薪水或分紅入帳後，從私人存款扣。不夠就記欠繳，遊戲不會結束。
  function settlePersonal(st, world, income, year, month) {
    const loans = loansOf(world, PERSONAL), owed = late(world).金額;
    const paid = collect(loans, year, month), 應還 = paid.本金 + paid.利息 + owed;
    if (!應還) return null;
    const cash = wallet(world) + income, bank = ensure(world);
    let 已還 = 應還, 連續 = 0, 欠繳 = 0, 口碑 = 0;
    if (cash < 應還) {
      連續 = late(world).連續 + 1;
      已還 = 連續 >= GARNISH_FROM ? Math.min(應還, cash, Math.round(income / 2)) : 0;
      欠繳 = Math.round((應還 - 已還) * (1 + LATE_FEE / 100));
      if (連續 === SCANDAL_AT) {
        口碑 = -Math.min(SCANDAL_LOSS, st.團體.口碑);
        st.團體.口碑 += 口碑;
      }
      bank.欠繳 = { 金額: 欠繳, 連續 };
    } else delete bank.欠繳;
    if (已還) bank.明細.push({ 對象: PERSONAL, 類型: '月底還款', 金額: 已還, y: year, m: month });
    return { 應還, 已還, 欠繳, 連續, 口碑, 剩餘: remaining(loans) + 欠繳 };
  }

  // ---------- 給寫正文的 AI ----------
  // 平常不送，免得劇情一直繞著欠錢打轉：開場、月底前一週、欠繳、人在銀行，或玩家提到錢才送
  function brief(st, world, query = '') {
    const debt = company(world, st), own = personal(world, st), date = SM.World.dateOf(st), lines = [];
    const opening = query.startsWith('（開場：');
    const asked = opening || st.世界.目前地點 === '銀行' || /銀行|貸款|借錢|借款|還錢|還款|負債|債|欠|資金|利息|破產/.test(query);
    const soon = !!date && date.date > date.months[date.month - 1] - 7;
    if (debt?.負債 && (asked || soon)) lines.push(`公司負債 ${debt.負債}，這個月底要還 ${debt.下次還款}，還不出來公司就破產`);
    if (own.負債 && !opening && (asked || soon || own.連續)) {
      lines.push(`經紀人的私人負債 ${own.負債}${own.欠繳 ? `，其中 ${own.欠繳} 已經逾期（連續 ${own.連續} 個月沒繳）` : ''}。` +
        (own.連續 >= SCANDAL_AT ? '討債的已經找上公司，媒體也爆出來了，大家都知道' : '這是秘密：除非玩家自己說出來，其他角色不知道'));
    }
    return lines.length ? `銀行（遊戲資料，借款和還款只由程式結算，正文不要自己寫借到、還掉或改變金額）：${lines.join('；')}。` : '';
  }

  // 存檔檢查
  function valid(bank) {
    if (bank == null) return true;
    const who = value => [COMPANY, PERSONAL].includes(value);
    return U.isObj(bank) && Array.isArray(bank.貸款) && (bank.明細 === undefined || Array.isArray(bank.明細)) &&
      bank.貸款.every(loan => U.isObj(loan) && who(loan.對象) && isAmount(loan.本金) && isAmount(loan.剩餘) && loan.剩餘 <= loan.本金 &&
        Number.isInteger(loan.期數) && loan.期數 > 0 && Number.isFinite(loan.月利率) && loan.月利率 >= 0) &&
      (bank.明細 || []).every(row => U.isObj(row) && who(row.對象) && ['借款', '還款', '月底還款'].includes(row.類型) && isAmount(row.金額)) &&
      (bank.欠繳 === undefined || (U.isObj(bank.欠繳) && isAmount(bank.欠繳.金額) && isAmount(bank.欠繳.連續)));
  }

  SM.Bank = { COMPANY, PERSONAL, STEP, TERMS, RATE, money, open, wallet, company, personal, offer, closed, borrow, repay, settleCompany, settlePersonal, brief, valid };
})();
