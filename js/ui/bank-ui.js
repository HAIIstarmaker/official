/* 銀行櫃台：地圖上的「銀行」和小手機「銀行」App 共用同一份畫面和操作 */
(function () {
  'use strict';
  const SM = window.SM, B = SM.Bank;
  const esc = SM.util.esc;

  function counter(game, who, title, debt, cash, cashLabel) {
    const { world, state } = game, { 最多, why } = B.offer(world, state, who), closed = !!B.closed(game);
    const most = Math.min(debt.負債, Math.max(0, cash)), off = closed ? 'disabled' : '';
    const facts = [['負債', B.money(debt.負債)], ['這個月底要還', B.money(debt.下次還款)], [cashLabel, B.money(cash)]];
    const form = (type, label, max, step, value) => `<form class="bank-form" data-bank-form="${type}" data-bank-who="${who}">
      <label>${label}<input name="amount" type="number" inputmode="numeric" min="${step}" max="${max}" step="${step}" value="${value}" required ${off}></label>
      <button class="mbtn" type="submit" ${off}>${type === 'borrow' ? '借款' : '還款'}</button></form>`;
    return `<section class="bank-card"><h3>${title}</h3>
      <dl>${facts.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>
      ${debt.欠繳 ? `<p class="bank-warn" role="status">已經連續 ${debt.連續} 個月沒繳清，逾期 ${B.money(debt.欠繳)}。${debt.連續 >= 2 ? '月底會先扣一半薪水或分紅，而且不能再借。' : '下個月再繳不出來，會先扣一半薪水或分紅。'}</p>` : ''}
      ${最多 ? form('borrow', `借款（最多 ${B.money(最多)}）`, 最多, B.STEP, Math.min(最多, 5 * B.STEP)) : `<p class="bank-note">${esc(why)}</p>`}
      ${most ? form('repay', `提前還款（最多 ${B.money(most)}）`, most, 1, Math.min(most, B.STEP)) : ''}</section>`;
  }
  function html(game) {
    const { world, state } = game, company = B.company(world, state), closed = B.closed(game);
    return `<div class="bank-desk">${closed ? `<p class="bank-note">${esc(closed)}</p>` : ''}
      ${state.公司.路線 === 'bankrupt' ? counter(game, B.COMPANY, '公司貸款', company || { 負債: 0, 下次還款: 0 }, state.公司.資金, '公司資金') : ''}
      ${counter(game, B.PERSONAL, '私人貸款', B.personal(world, state), B.wallet(world), '你的存款')}
      <p class="bank-note">利息每月 ${B.RATE}%，分 ${B.TERMS} 個月還，借款後從下個月底開始自動扣款。刪掉或重寫最新一層劇情，那之後的借還款也會取消。</p></div>`;
  }
  // 送出表單：先確認再辦理。玩家取消時回傳 null
  function submit(form) {
    const type = form.dataset.bankForm, who = form.dataset.bankWho, amount = Number(new FormData(form).get('amount'));
    // 公司提前還款會讓月底更容易周轉不來，先把還完剩多少說清楚
    const game = SM.Game.view(), left = type === 'repay' && who === B.COMPANY ? `還完公司資金剩 ${B.money(game.state.公司.資金 - amount)}，月底仍要還一期。資金不夠還，公司就會破產。` : '';
    if (!window.confirm(`確定用${who === B.COMPANY ? '公司' : '私人'}名義${type === 'borrow' ? '借款' : '還款'} ${B.money(amount)}？${left}`)) return null;
    const result = type === 'borrow' ? B.borrow(who, amount) : B.repay(who, amount);
    return { ...result, act: `辦理${who}${type === 'borrow' ? '借款' : '還款'} ${B.money(amount)}` };
  }
  SM.BankUI = { html, submit };
})();
