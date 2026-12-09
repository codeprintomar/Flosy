/* ---- فلوسي: home-screen widget (AppMint bridge) ----
   Fills the app's Android home-screen widget with the same numbers the
   dashboard shows. Does nothing in a normal browser. */
(function () {
  var A = window.AppMint;
  if (!A || !A.widget) return;
  var last = '';

  function monthKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }
  function monthExpense() {
    try {
      var k = monthKey();
      return (state.transactions || [])
        .filter(function (t) { return t && t.type === 'expense' && String(t.date || '').slice(0, 7) === k; })
        .reduce(function (a, b) { return a + (Number(b.amount) || 0); }, 0);
    } catch (e) { return null; }
  }

  function card() {
    var avail, total, res, owed, saved, spent;
    try {
      avail = availableMoney(); total = totalBalance(); res = reservedMoney();
      owed = owedToYouTotal(); saved = savingsTotal(); spent = monthExpense();
    } catch (e) { return null; }
    var signedIn = (state.transactions || []).length > 0 || total !== 0;
    var lines;
    if (!signedIn) {
      lines = [{ text: 'افتح التطبيق وسجّل دخولك عشان الأرقام تظهر هنا', route: '/' }];
    } else {
      lines = [
        { text: 'إجمالي الرصيد: ' + money(total), marker: '#0091FF', route: '/' },
        { text: 'محجوز: ' + money(res), marker: '#F4B33F', route: '/' },
        { text: 'مستحق لك: ' + money(owed), marker: '#169790', route: '/' },
        { text: 'موفّر في الأهداف: ' + money(saved), marker: '#914EFD', route: '/' }
      ];
      if (spent !== null) lines.push({ text: 'مصاريف الشهر: ' + money(spent), marker: '#DB3636', route: '/' });
    }
    return {
      title: 'فلوسي',
      value: signedIn ? money(avail) : '—',
      caption: signedIn ? 'متاح للصرف' : 'لسه مفيش بيانات',
      lines: lines,
      align: 'end',
      textSize: 'auto',
      bg: '#F1F5FA', ink: '#0E1726', accent: '#169790',
      route: '/'
    };
  }

  var timer = null;
  function push(force) {
    clearTimeout(timer);
    timer = setTimeout(function () {
      var c = card();
      if (!c) return;
      var sig = JSON.stringify([c.value, c.caption, c.lines.map(function (l) { return l.text; })]);
      if (!force && sig === last) return;
      last = sig;
      A.widget.set(c).then(function (r) {
        if (r && r.ok === false) console.warn('widget: ' + r.error);
      }).catch(function () {});
    }, 400);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') push(true);
  });
  window.addEventListener('online', function () { push(true); });
  setInterval(function () { if (document.visibilityState === 'visible') push(false); }, 20000);
  setTimeout(function () { push(true); }, 1500);
})();
