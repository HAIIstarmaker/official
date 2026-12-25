/* AI 請求失敗時，在畫面中間上方短暫顯示錯誤碼和處理建議，1.5 秒後自己消失（沒有按鈕，不擋操作）。
   用 popover 放在最上層，小手機開著時也看得到。 */
(function () {
  const api = window.SM.API;
  let box, timer;
  function show(title, text, ms) {
    if (!box) {
      box = document.createElement('div');
      box.className = 'panel';
      box.setAttribute('role', 'alert');
      if ('popover' in box) box.popover = 'manual';
      box.style.cssText = 'position:fixed;inset:24px 0 auto;margin:0 auto;width:min(360px,90vw);height:fit-content;box-sizing:border-box;padding:18px 20px;border-radius:18px;background:var(--surface,#fff);color:var(--fg,#302940);text-align:center;border:1px solid var(--line,#ddd6ef);box-shadow:var(--shadow,0 10px 30px rgba(0,0,0,.2));pointer-events:none;z-index:2147483647;transition:opacity .25s;opacity:0';
      box.innerHTML = '<strong style="display:block"></strong><p style="margin:8px 0 0;line-height:1.6"></p>';
      document.body.appendChild(box);
    }
    box.querySelector('strong').textContent = title;
    box.querySelector('p').textContent = text;
    clearTimeout(timer);
    if (box.popover && !box.matches(':popover-open')) box.showPopover();
    box.hidden = false;
    void box.offsetWidth; // 先排版一次，淡入才會生效（不用 requestAnimationFrame：分頁在背景時它不會跑）
    box.style.opacity = '1';
    timer = setTimeout(() => {
      box.style.opacity = '0';
      timer = setTimeout(() => { if (box.popover && box.matches(':popover-open')) box.hidePopover(); else box.hidden = true; }, 250);
    }, ms);
  }
  api.onLog(entry => {
    if (!entry || entry.ok || ['ABORTED', 'APP'].includes(entry.code)) return;
    const error = api.ERR[entry.code] || api.ERR.UNKNOWN;
    const status = entry.status >= 400 ? '（HTTP ' + entry.status + '）' : '';
    const hint = entry.code === 'RATE_LIMIT' ? '請稍等一下再試。' : error.hint;
    show((entry.action || 'AI 請求') + '失敗' + status, error.title + '。' + hint, 1500);
  });
  api.onGuard(({ action, wait }) => show('請求太頻繁（429）', wait ? `${Math.ceil(wait / 1000)} 秒後會自動再送「${action}」，不用重按。` : `已打開防 429，正在重送「${action}」，不用重按。`, wait ? 4000 : 1500));
})();
