// الشاشات. كل الحسابات بـ store.js، وهون بس عرض وأزرار.
(function () {
  'use strict';
  const KEY = 'tire-shop-demo-v1';
  const $ = (q, el) => (el || document).querySelector(q);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const M = (f) => `<bdi>${Store.jdText(f)}</bdi>`;
  const time = (ts) => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const date = (ts) => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'numeric' });
  const when = (ts) => {
    const d = Store.startOfDay(Date.now());
    return (ts >= d ? '' : ts >= Store.addDays(d, -1) ? 'امبارح ' : date(ts) + ' ') + time(ts);
  };

  // جوّا صفحة مرفوعة المتصفح بيمنع الطباعة، فما منعرض زرها.
  const FRAMED = window.self !== window.top;

  // ---------- الحالة ----------
  let s;
  let mem = null; // احتياط إذا المتصفح مانع التخزين
  function load() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { raw = mem; }
    let d = null;
    try { d = raw && JSON.parse(raw); } catch (e) { d = null; }
    // بيانات ما حدا لمسها من يوم قديم: منجددها عشان "اليوم" يضل فيه شغل.
    const old = d && !d.touched && Store.startOfDay(d.seededAt) !== Store.startOfDay(Date.now());
    if (!d || ![1, 2].includes(d.v) || old) { s = Seed.seed(Date.now()); save(); } else s = Store.migrate(d);
  }
  function save() {
    const raw = JSON.stringify(s);
    try { localStorage.setItem(KEY, raw); } catch (e) { mem = raw; }
  }

  const ui = {
    user: 'accountant', tab: 'today', inv: 'today', last: null, stale: false, ledger: false, q: '', stock: 'low', sq: '', money: 'profit', month: 0,
    sale: null, chat: [], review: false, limit: 40, days: 30,
  };
  const newSale = () => ({ tab: 'new', size: null, lines: [], pay: 'cash', customer: '', name: '', driver: '', plate: '', paid: '', no: '', due: '' });
  ui.sale = newSale();
  try { const u = sessionStorage.getItem('user'); if (Store.userOf(u)) ui.user = u; } catch (e) { /* عادي */ }

  const can = (p) => Store.can(ui.user, p);
  const ctx = () => ({ by: ui.user, ts: Date.now() });
  const userName = (id) => Store.userOf(id).name;

  let toastT;
  function toast(msg, err) {
    const t = $('#toast'); t.textContent = msg; t.className = 'show' + (err ? ' err' : '');
    clearTimeout(toastT); toastT = setTimeout(() => { t.className = ''; }, err ? 4200 : 2600);
  }

  // كل تعديل بيمر من هون: بيتسجّل، بينحفظ، وإذا صار خطأ بنرجع لآخر نسخة محفوظة.
  function commit(fn, done) {
    try {
      const r = fn(ctx()); s.touched = true; save();
      if (done) toast(done);
      return r === undefined ? true : r;
    } catch (e) {
      load();
      if (!e.user) console.error(e);
      toast(e.user ? e.message : 'صار خطأ، وما انحفظ إشي', true);
      return null;
    }
  }

  // أرقام عربية أو إنجليزية، وفاصلة أو نقطة. الفاضي = null.
  function num(v) {
    const t = String(v == null ? '' : v).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫,]/g, '.').trim();
    return t === '' ? null : Number(t);
  }
  const money = (v) => { const n = num(v); return n === null ? null : Number.isFinite(n) ? Math.round(n * 1000) : NaN; };
  const day = (v) => (v ? new Date(v + 'T00:00').getTime() : 0);

  // ---------- التنقل ----------
  const ICON = {
    today: '<path d="M4 11 12 4l8 7v9H4zM10 20v-6h4v6"/>', invoices: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
    sell: '<path d="M12 5v14M5 12h14"/>', stock: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>',
    money: '<path d="M3 7h18v11H3zM3 11h18M7 15h3"/>', ask: '<path d="M4 5h16v11H11l-5 4v-4H4z"/>',
  };
  function tabs() {
    const pending = Store.pending(s).length;
    if (!can('viewMoney')) return [['sell', 'بيع'], ['invoices', 'فواتيري'], ['stock', 'المخزون'], ['ask', 'اسأل']];
    return [['today', 'اليوم'], ['invoices', 'الفواتير', pending]].concat(can('sell') ? [['sell', 'بيع']] : [], [['stock', 'المخزون'], ['money', 'الحسابات'], ['ask', 'اسأل']]);
  }
  function renderNav() {
    $('#nav').innerHTML = tabs().map(([id, label, n]) => `<button data-act="tab" data-v="${id}" class="${id === 'sell' ? 'sell' : ''} ${id === 'ask' ? 'asktab' : ''}" ${ui.tab === id ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg>${label}${n ? `<b>${n}</b>` : ''}</button>`).join('');
  }
  function go(tab) {
    ui.tab = tab; ui.limit = 40; render();
    window.scrollTo(0, 0); $('#view').scrollTop = 0;
    if (tab === 'ask') { const l = $('.msgs'); l.scrollTop = l.scrollHeight; }
  }

  function render() {
    if (!tabs().some(([id]) => id === ui.tab)) ui.tab = tabs()[0][0];
    document.body.dataset.tab = ui.tab;
    renderNav();
    const v = { today: viewToday, invoices: viewInvoices, sell: viewSell, stock: viewStock, money: viewMoney }[ui.tab];
    if (v) $('#view').innerHTML = v();
  }

  const press = (on) => `aria-pressed="${!!on}"`;
  const chipsBar = (act, cur, list) => `<div class="chips">${list.map(([id, label]) => `<button class="chip" data-act="${act}" data-v="${id}" ${press(cur === id)}>${label}</button>`).join('')}</div>`;

  // ---------- اليوم ----------
  function viewToday() {
    const now = Date.now();
    const r = Store.summary(s, Store.startOfDay(now), now + 1);
    const p = Store.pending(s); const noPrice = p.filter(Store.isUnpriced).length;
    const low = Store.lowStock(s, now); const ch = Store.chequesDue(s, now, 7); const ne = Store.notEinvoiced(s);
    const debts = Store.debts(s);
    const todo = [
      low.length && ['stock-low', `${low.length} أصناف ناقصة`, low.slice(0, 2).map((x) => esc(x.item.name)).join('، ')],
      ch.length && ['go-cheques', `${ch.length} شيكات خلال 7 أيام`, `إلنا ${M(ch.filter((c) => c.dir === 'in').reduce((a, c) => a + c.amount, 0))} · علينا ${M(ch.filter((c) => c.dir === 'out').reduce((a, c) => a + c.amount, 0))}`],
      ne.length && ['go-einv', `${ne.length} فاتورة لسا ما تفوترت`, 'معتمدة، وناقصها تدخل على نظام الفوترة'],
      debts.length && ['go-debts', `${M(debts.reduce((a, d) => a + d.balance, 0))} ديون عند الزباين`, `على ${debts.length} زباين`],
    ].filter(Boolean);
    const last = s.invoices.filter((v) => v.ts >= r.from).slice(-5).reverse();
    return `
      <div class="head"><h1>اليوم</h1><div class="btns"><button class="btn small" data-act="go-profit">الأرباح</button>${can('money') ? '<button class="btn small" data-act="expense">سجّل مصروف</button>' : ''}</div></div>
      ${p.length ? `<section class="pile">
        <div class="line"><span class="big">${p.length}</span><div><h2>فاتورة بتستنى المراجعة</h2><p>مجموعها ${M(p.reduce((a, v) => a + v.total, 0))}${noPrice ? ` · ${noPrice} ناقصها سعر` : ''}. مسجّلة جاهزة، ما بدها كتابة من جديد.</p></div></div>
        ${can('review') ? '<button class="btn main" data-act="review-start">ابدأ المراجعة</button>' : ''}
      </section>` : '<section class="pile clear"><h2>ما في إشي متراكم. كل الفواتير متراجعة.</h2></section>'}
      <dl class="figures">
        <div><dt>مبيعات اليوم</dt><dd>${M(r.total)}</dd></div>
        <div><dt>كاش اليوم</dt><dd>${M(r.drawer)}</dd></div>
        <div><dt>على الحساب</dt><dd>${M(r.debt)}</dd></div>
        <div><dt>صافي ربح اليوم</dt><dd class="${r.profit < 0 ? 'bad' : ''}">${M(r.profit)}</dd></div>
      </dl>
      <section class="stack"><h2>بدها انتباه</h2><ul class="list">${todo.map(([a, t, d]) => `<li><button class="row" data-act="${a}"><span><p><b>${t}</b></p><p class="soft">${d}</p></span><span class="soft" aria-hidden="true">‹</span></button></li>`).join('') || '<li class="empty">كل إشي تمام</li>'}</ul></section>
      <section class="stack"><h2>آخر البيعات</h2><ul class="list">${last.map(invRow).join('') || '<li class="empty">لسا ما في بيع اليوم</li>'}</ul></section>
      <p><button class="soft" data-act="reset-ask"><u>رجّع البيانات الوهمية من الأول</u></button></p>`;
  }

  // ---------- الفواتير ----------
  const PAY = { cash: 'كاش', debt: 'على الحساب', cheque: 'شيك' };
  function status(v) {
    if (v.status === 'cancelled') return '<span class="tag no">ملغية</span>';
    if (Store.isUnpriced(v)) return '<span class="tag no">ناقصها سعر</span>';
    if (v.status === 'pending') return '<span class="tag wait">بدها مراجعة</span>';
    return v.einvoiced ? '<span class="tag yes">مفوترة</span>' : '<span class="tag">معتمدة</span>';
  }
  const linesText = (v) => v.lines.map((l) => `${esc(l.name)} ×${l.qty}`).join('، ');
  function invRow(v) {
    return `<li><button class="row" data-act="inv" data-id="${v.id}"><span><p><b>${esc(v.name)}</b> <span class="soft">· ${v.no}</span></p><p class="soft">${linesText(v)}</p><p class="soft">${when(v.ts)} · ${esc(userName(v.by))}</p></span><span class="end"><p class="num">${M(v.total)}</p>${status(v)}</span></button></li>`;
  }
  function invoiceList() {
    const mine = !can('viewMoney');
    let l = mine ? s.invoices.filter((v) => v.by === ui.user) : s.invoices;
    const t = Store.startOfDay(Date.now());
    if (ui.inv === 'pending') l = l.filter((v) => v.status === 'pending');
    else if (ui.inv === 'today') l = l.filter((v) => v.ts >= t);
    else if (ui.inv === 'einv') l = l.filter((v) => v.status === 'approved' && !v.einvoiced);
    const q = Bot.norm(ui.q);
    if (q) l = l.filter((v) => Bot.norm([v.no, v.name, v.driver, v.plate, v.lines.map((x) => x.name).join(' ')].join(' ')).includes(q));
    return l.slice().sort((a, b) => b.ts - a.ts);
  }
  function invoicesBody() {
    const l = invoiceList(); const shown = l.slice(0, ui.limit);
    if (!l.length) return '<p class="list empty">ما في فواتير هون.</p>';
    const more = l.length > shown.length ? `<button class="btn" data-act="more">كمان (${l.length - shown.length})</button>` : '';
    if (!ui.ledger) return `<ul class="list">${shown.map(invRow).join('')}</ul>${more}`;
    const cells = (v, l2, i) => {
      const it = Store.item(s, l2.itemId); const f = (x) => (i ? '' : esc(x || '—'));
      return `<tr class="${i ? '' : 'first'}"><td>${esc(it.brand || (it.kind === 'used' ? 'مستعمل' : l2.name))}</td><td>${esc(it.code || '—')}</td><td><bdi>${esc(it.size || '—')}</bdi></td><td>${i ? '' : time(v.ts)}</td><td>${i ? '' : date(v.ts)}</td><td>${l2.price === null ? '<b class="bad">ناقص</b>' : (l2.price * l2.qty / 1000).toLocaleString('en-US')}</td><td>${l2.qty}</td><td>${f(userName(v.by))}</td><td>${i ? '' : `<button data-act="inv" data-id="${v.id}"><u>${v.no}</u></button>`}</td><td>${f(v.plate)}</td><td>${f(v.driver)}</td><td>${f(v.pay === 'cash' ? 'كاش' : v.name)}${!i && v.status === 'cancelled' ? ' (ملغية)' : ''}</td></tr>`;
    };
    return `<div class="ledger" tabindex="0" role="region" aria-label="دفتر البيع"><table><thead><tr>${['الصنف', 'الترميز', 'المقاس', 'الوقت', 'التاريخ', 'السعر', 'العدد', 'اسم البائع', 'رقم الفاتورة', 'رقم السيارة', 'اسم السائق', 'اسم الشركة'].map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${shown.map((v) => v.lines.map((x, i) => cells(v, x, i)).join('')).join('')}</tbody></table></div>${more}`;
  }
  function viewInvoices() {
    const full = can('viewMoney');
    const n = s.invoices.filter((v) => v.status === 'pending' && (full || v.by === ui.user)).length;
    const list = [['today', 'اليوم'], ['pending', `بدها مراجعة (${n})`], ['all', 'الكل']];
    if (full) list.push(['einv', `لسا ما تفوترت (${Store.notEinvoiced(s).length})`]);
    return `<div class="head"><h1>${full ? 'الفواتير' : 'فواتيري'}</h1><div class="btns">${can('review') && n ? '<button class="btn main small" data-act="review-start">ابدأ المراجعة</button>' : ''}<button class="btn small" data-act="ledger">${ui.ledger ? 'عرض عادي' : 'عرض الدفتر'}</button></div></div>
      ${chipsBar('inv-filter', ui.inv, list)}
      <input class="search" data-search="q" value="${esc(ui.q)}" placeholder="دوّر برقم الفاتورة، اسم، سيارة أو صنف" aria-label="بحث بالفواتير">
      <div class="stack" id="body">${invoicesBody()}</div>`;
  }

  // ---------- البيع ----------
  const KIND = [['new', 'إطار جديد'], ['used', 'مستعمل'], ['service', 'شغل'], ['قطع وبراغي', 'قطع وبراغي'], ['زيوت وبطاريات', 'زيوت وبطاريات']];
  const ofTab = (t) => s.items.filter((i) => (i.kind === 'part' ? i.group : i.kind) === t);
  const sizeBtn = (size, act, on, sub) => {
    const [a, b, c] = size.split('/');
    return `<button class="size" data-act="${act}" data-v="${size}" ${press(on)} aria-label="مقاس ${size}"><b>${a}/${b}</b><span>${sub || '/' + c}</span></button>`;
  };
  const saleTotal = () => ui.sale.lines.reduce((a, l) => a + l.qty * (money(l.price) || 0), 0);

  function picker() {
    const f = ui.sale; const st = Store.stockMap(s);
    const pick = (i, sub) => `<li><button class="row" data-act="add" data-id="${i.id}"><span><p><b>${sub || esc(i.name)}</b></p>${i.kind === 'service' ? '' : `<p class="soft ${st[i.id] <= 0 ? 'bad' : ''}">${st[i.id] <= 0 ? 'خلص حسب النظام' : 'موجود ' + st[i.id]}</p>`}</span><span class="end num">${M(i.price)}</span></button></li>`;
    const items = ofTab(f.tab);
    if (f.tab !== 'new' && f.tab !== 'used') return `<ul class="list">${items.map((i) => pick(i)).join('')}</ul>`;
    const sizes = [...new Set(items.map((i) => i.size))];
    return `<div class="sizes">${sizes.map((z) => sizeBtn(z, 'size', f.size === z)).join('')}</div>
      ${f.size ? `<ul class="list">${items.filter((i) => i.size === f.size).map((i) => pick(i, i.brand ? `${esc(i.brand)} <bdi>${esc(i.code)}</bdi>` : '')).join('')}</ul>` : '<p class="soft">اختار المقاس، وبتطلعلك الماركات الموجودة.</p>'}`;
  }

  function cart() {
    const f = ui.sale;
    const fit = s.items.find((i) => i.name === 'فك وتركيب');
    const tires = f.lines.filter((l) => ['new', 'used'].includes(Store.item(s, l.itemId).kind)).reduce((a, l) => a + l.qty, 0);
    const offer = fit && tires && !f.lines.some((l) => l.itemId === fit.id);
    const short = Store.shortages(s, f.lines);
    if (!f.lines.length) return '<p class="list empty">الفاتورة فاضية. اختار إطار أو شغل أو قطعة.</p>';
    return `<ul class="list cart">${f.lines.map((l, i) => `<li class="line">
        <p><b>${esc(Store.item(s, l.itemId).name)}</b></p><button class="x" data-act="line-x" data-i="${i}" aria-label="شيل ${esc(Store.item(s, l.itemId).name)}">×</button>
        <div class="full"><div class="step"><button data-act="qty" data-i="${i}" data-v="1" aria-label="زيد">+</button><output>${l.qty}</output><button data-act="qty" data-i="${i}" data-v="-1" aria-label="نقّص">−</button></div>
        <label class="field">سعر الحبة<input class="price" inputmode="decimal" data-line="${i}" value="${esc(l.price)}" placeholder="بدون سعر"></label></div></li>`).join('')}</ul>
      ${offer ? `<button class="btn" data-act="add-fit" data-v="${tires}">+ فك وتركيب ×${tires} بـ ${M(fit.price * tires)}</button>` : ''}
      ${short.map((x) => `<p class="note">${esc(x.item.name)}: النظام مسجّل ${x.have} وإنت بايع ${x.need}. بتقدر تحفظ عادي، وبتتعلّم للمحاسب عشان يتأكد.</p>`).join('')}`;
  }

  function payForm() {
    const f = ui.sale; const inp = (k, label, extra) => `<label class="field">${label}<input data-sale="${k}" value="${esc(f[k])}" ${extra || ''}></label>`;
    let more = '';
    if (f.pay === 'debt') more = `<label class="field wide">على مين؟<select data-sale="customer"><option value="">اختار الزبون</option>${s.customers.map((c) => `<option value="${c.id}" ${f.customer === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="+" ${f.customer === '+' ? 'selected' : ''}>+ زبون جديد</option></select></label>
      ${f.customer === '+' ? `<div class="wide">${inp('name', 'اسم الزبون الجديد')}</div>` : ''}<div class="wide">${inp('paid', 'دفع جزء هلأ؟ (اختياري)', 'inputmode="decimal" placeholder="0"')}</div>`;
    if (f.pay === 'cheque') more = `<div class="wide">${inp('name', 'اسم صاحب الشيك')}</div>${inp('no', 'رقم الشيك', 'inputmode="numeric"')}${inp('due', 'تاريخ الشيك', 'type="date"')}`;
    return `<div class="pay" role="group" aria-label="كيف دفع">${Object.keys(PAY).map((p) => `<button class="chip" data-act="pay" data-v="${p}" ${press(f.pay === p)}>${PAY[p]}</button>`).join('')}</div>
      <div class="fields">${more}${inp('driver', 'اسم السائق')}${inp('plate', 'رقم السيارة', 'inputmode="numeric"')}</div>`;
  }
  const saveLabel = () => (ui.sale.lines.length ? `احفظ البيعة · ${Store.jdText(saleTotal())}` : 'احفظ البيعة');
  function lastSale() {
    const v = !ui.sale.lines.length && ui.last && Store.invoice(s, ui.last);
    return v ? `<section class="stack"><h2 class="good">انحفظت آخر بيعة</h2><ul class="list">${invRow(v)}</ul></section>` : '';
  }
  function viewSell() {
    return `<div class="head"><h1>بيعة جديدة</h1>${ui.sale.lines.length ? '<button class="btn small" data-act="sale-clear">فضّيها</button>' : ''}</div>
      ${lastSale()}<div class="till"><div>${chipsBar('kind', ui.sale.tab, KIND)}${picker()}</div>
      <div><h2>الفاتورة</h2>${cart()}<h2>كيف دفع؟</h2>${payForm()}
      <div class="savebar ${ui.sale.lines.length ? 'on' : ''}"><button class="btn main" id="save" data-act="sale-save" ${ui.sale.lines.length ? '' : 'disabled'}>${saveLabel()}</button></div></div></div>`;
  }
  function addLine(id, qty) {
    const f = ui.sale; const it = Store.item(s, id); const old = f.lines.find((l) => l.itemId === id);
    if (old) old.qty += qty; else f.lines.push({ itemId: id, qty, price: String(it.price / 1000) });
    render(); toast(`انضاف: ${it.name}`);
  }

  // ---------- المخزون ----------
  function stockBody() {
    const st = Store.stockMap(s); const q = Bot.norm(ui.sq);
    const row = (i, label, sub) => `<li><button class="row" data-act="item" data-id="${i.id}"><span><p><b>${label}</b></p>${sub ? `<p class="soft">${sub}</p>` : ''}</span><span class="end"><span class="qty ${st[i.id] <= i.min ? 'bad' : ''}">${st[i.id]}</span></span></button></li>`;
    if (q) {
      const l = s.items.filter((i) => i.kind !== 'service' && Bot.norm(i.name).includes(q));
      return l.length ? `<ul class="list">${l.map((i) => row(i, esc(i.name))).join('')}</ul>` : '<p class="list empty">ما لقيت صنف بهالاسم.</p>';
    }
    if (ui.stock === 'low') {
      const l = Store.lowStock(s, Date.now());
      return l.length ? `<ul class="list">${l.map((x) => row(x.item, esc(x.item.name), (x.qty <= 0 ? 'خلص' : x.days === null ? 'ما انباع منه آخر شهر' : `بيكفّي ${x.days} يوم تقريباً`) + ` · الحد الأدنى ${x.min}`)).join('')}</ul>` : '<p class="list empty">ما في إشي ناقص.</p>';
    }
    const items = ofTab(ui.stock);
    if (ui.stock !== 'new') return `<ul class="list">${items.map((i) => row(i, i.size ? `<bdi>${i.size}</bdi>` : esc(i.name))).join('')}</ul>`;
    return [...new Set(items.map((i) => i.size))].map((z) => {
      const g = items.filter((i) => i.size === z); const [a, b, c] = z.split('/');
      return `<div class="group"><div class="size"><b>${a}/${b}</b><span>/${c}</span></div><ul>${g.map((i) => row(i, `${esc(i.brand)} <bdi>${esc(i.code)}</bdi>`)).join('')}</ul></div>`;
    }).join('');
  }
  function viewStock() {
    const t = Store.tireTotals(s); const f = (n) => n.toLocaleString('en-US');
    return `<div class="head"><div><h1>المخزون</h1><p class="soft">${f(t.new + t.used)} إطار: ${f(t.new)} جديد و${f(t.used)} مستعمل</p></div>${can('stock') ? '<button class="btn small" data-act="item-new">صنف جديد</button>' : ''}</div>
      <input class="search" data-search="sq" value="${esc(ui.sq)}" placeholder="دوّر: 315/80، ميشلان، برغي" aria-label="بحث بالمخزون">
      ${chipsBar('stock-filter', ui.stock, [['low', `ناقص (${Store.lowStock(s, Date.now()).length})`], ['new', 'جديد'], ['used', 'مستعمل'], ['قطع وبراغي', 'قطع وبراغي'], ['زيوت وبطاريات', 'زيوت وبطاريات']])}
      <div class="stack" id="body">${stockBody()}</div>`;
  }

  // ---------- الحسابات ----------
  function viewMoney() {
    const now = Date.now(); let body = '';
    if (ui.money === 'profit') body = profitView(now);
    else if (ui.money === 'debts') {
      const d = Store.debts(s);
      body = `<ul class="list">${d.map((x) => `<li><button class="row" data-act="cust" data-id="${x.customer.id}"><b>${esc(x.customer.name)}</b><span class="end num">${M(x.balance)}</span></button></li>`).join('') || '<li class="empty">ما حدا عليه دين.</li>'}</ul><p class="sum"><span>المجموع</span>${M(d.reduce((a, x) => a + x.balance, 0))}</p>`;
    } else if (ui.money === 'cheques') {
      const l = s.cheques.filter((c) => c.status === 'pending').sort((a, b) => a.due - b.due);
      const block = (dir, title) => {
        const g = l.filter((c) => c.dir === dir);
        return `<section class="stack"><h2>${title} · ${M(g.reduce((a, c) => a + c.amount, 0))}</h2><ul class="list">${g.map((c) => {
          const left = Math.round((Store.startOfDay(c.due) - Store.startOfDay(now)) / Store.DAY);
          return `<li class="row"><span><p><b>${esc(c.party)}</b></p><p class="soft">شيك ${esc(c.no)} · ${date(c.due)} <span class="${left <= 3 ? 'bad' : ''}">(${left < 0 ? 'فات موعده' : left === 0 ? 'اليوم' : left === 1 ? 'بكرا' : `بعد ${left} يوم`})</span></p></span><span class="end"><p class="num">${M(c.amount)}</p>${can('money') ? `<button class="btn small" data-act="cheque-clear" data-id="${c.id}">انصرف</button>` : ''}</span></li>`;
        }).join('') || '<li class="empty">ما في شيكات.</li>'}</ul></section>`;
      };
      body = block('out', 'علينا') + block('in', 'إلنا');
    } else {
      const l = s.expenses.slice().sort((a, b) => b.ts - a.ts).slice(0, 30);
      body = `<ul class="list">${l.map((e) => `<li class="row"><span><p><b>${esc(e.note)}</b></p><p class="soft">${esc(Store.catOf(e))}${e.method === 'cheque' ? ' · شيك' : ''} · ${when(e.ts)} · ${esc(userName(e.by))}</p></span><span class="end num">${M(e.amount)}</span></li>`).join('') || '<li class="empty">ما في مصاريف.</li>'}</ul>`;
    }
    const add = { cheques: ['cheque-new', 'ادفع لمورّد'], expenses: ['expense', 'سجّل مصروف'] }[ui.money];
    return `<div class="head"><h1>الحسابات</h1>${add && can('money') ? `<button class="btn small" data-act="${add[0]}">${add[1]}</button>` : ''}</div>
      ${chipsBar('money-tab', ui.money, [['profit', 'الأرباح'], ['debts', 'الديون'], ['cheques', 'الشيكات'], ['expenses', 'المصاريف']])}<div class="stack">${body}</div>`;
  }

  // ---------- الأرباح ورأس المال ----------
  const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
  const monthName = (ts) => MONTHS[new Date(ts).getMonth()];
  const round = (f) => Math.round(f / 1000).toLocaleString('en-US');
  const sumRow = (label, f, cls, sub) => `<li class="row ${cls || ''}"><span><p>${label}</p>${sub ? `<p class="soft">${sub}</p>` : ''}</span><span class="end num">${M(f)}</span></li>`;
  function pickedMonth(now) {
    const l = Store.months(s, now);
    return { list: l, m: l.find((x) => x.from === ui.month) || l[l.length - 1] };
  }
  function profitView(now) {
    const { list, m } = pickedMonth(now); const c = Store.capital(s, now);
    const top = Math.max(1, ...list.map((x) => Math.abs(x.profit)));
    const cats = Object.entries(m.byCat).sort((a, b) => b[1] - a[1]);
    const pct = m.total ? Math.round((m.profit / m.total) * 1000) / 10 : 0;
    const since = c.total - c.opening;
    return `<div class="two"><section class="stack">
        <div class="bars" role="group" aria-label="صافي الربح كل شهر">${list.map((x) => `<button data-act="month" data-v="${x.from}" ${press(x === m)} aria-label="${monthName(x.from)}: صافي ${Store.jdText(x.profit)}"><span class="num ${x.profit < 0 ? 'bad' : ''}"><bdi dir="ltr">${round(x.profit)}</bdi></span><i class="${x.profit < 0 ? 'neg' : ''}" style="height:${Math.max(4, Math.round((Math.abs(x.profit) / top) * 96))}px"></i><span>${monthName(x.from)}</span></button>`).join('')}</div>
        <div class="net"><p>صافي ربح ${monthName(m.from)}${m.current ? ' (لحد هلأ)' : ''}</p><p class="big ${m.profit < 0 ? 'bad' : ''}">${M(m.profit)}</p><p class="soft">${m.total ? `<bdi dir="ltr">${pct}%</bdi> من المبيعات · ` : ''}${m.count} فاتورة · ${m.tires} إطار</p></div>
        <ul class="list">${sumRow('المبيعات', m.total)}${sumRow('كلفة البضاعة اللي انباعت', -m.cost)}${sumRow('ربح البيع', m.gross, 'strong', 'قبل المصاريف')}${cats.map(([k, v]) => sumRow(esc(k), -v)).join('')}${m.countDiff ? sumRow('فرق جرد', m.countDiff) : ''}${sumRow('صافي الربح', m.profit, 'strong')}</ul>
        ${m.draws ? `<p class="soft">الشركاء سحبوا ${M(m.draws)} هالشهر. السحب مش مصروف، فما بينقّص الربح، بس بينقّص رأس المال.</p>` : ''}
        ${m.unpriced ? `<p class="note">في ${m.unpriced} فاتورة ناقصها سعر، ومش محسوبة بالربح لحد ما ينحط.</p>` : ''}
        <div class="btns"><button class="btn small" data-act="profit-copy">انسخ ملخص الشهر للواتساب</button></div></section>
      <section class="stack"><div class="net dark"><p>رأس المال هلأ</p><p class="big">${M(c.total)}</p><p class="soft">كان ${M(c.opening)} بـ ${date(s.settings.startTs)}، و${since >= 0 ? 'زاد' : 'نقص'} ${M(Math.abs(since))}</p></div>
        <h2>اللي إلنا</h2><ul class="list">${sumRow('بضاعة بالمحل', c.stock, '', 'محسوبة بالكلفة، مش بسعر البيع')}${sumRow('كاش وبنك', c.cash)}${sumRow('ديون عند الزباين', c.debts)}${sumRow('شيكات إلنا ما انصرفت', c.chequesIn)}${sumRow('عدة ومعدات', c.equipment)}${c.unpriced ? sumRow('بضاعة انباعت وسعرها ناقص', c.unpriced) : ''}</ul>
        <h2>اللي علينا</h2><ul class="list">${sumRow('شيكات علينا ما انصرفت', c.chequesOut)}${c.payables < 0 ? sumRow('دافعين للمورّدين زيادة', c.payables) : sumRow('علينا للمورّدين', c.payables)}</ul>
        ${can('money') ? '<div class="btns"><button class="btn small" data-act="settings">عدّل أرقام البداية</button></div>' : ''}</section></div>`;
  }
  function profitText() {
    const { m } = pickedMonth(Date.now());
    return [`ملخص ${monthName(m.from)} ${new Date(m.from).getFullYear()}${m.current ? ' (لحد هلأ)' : ''}`, '', `المبيعات: ${Store.jdText(m.total)}`, `كلفة البضاعة: ${Store.jdText(m.cost)}`, `ربح البيع: ${Store.jdText(m.gross)}`, ...Object.entries(m.byCat).map(([k, v]) => `${k}: ${Store.jdText(v)}`), ...(m.countDiff ? [`فرق جرد: ${Store.jdText(m.countDiff)}`] : []), `صافي الربح: ${Store.jdText(m.profit)}`, ...(m.draws ? [`مسحوبات: ${Store.jdText(m.draws)}`] : [])].join('\n');
  }

  // ---------- النوافذ ----------
  const dlg = $('#dlg');
  function openDlg(title, body, sub) {
    dlg.innerHTML = `<div class="dlg"><div class="head"><div><h2>${title}</h2>${sub ? `<p class="soft">${sub}</p>` : ''}</div><button class="close" data-act="close" aria-label="سكّر">×</button></div>${body}</div>`;
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
  }
  const closeDlg = () => { ui.review = false; if (dlg.open) dlg.close(); };
  const form = (name, fields, label, id) => `<form class="stack" data-form="${name}" data-id="${id || ''}"><div class="fields">${fields}</div><button class="btn main">${label}</button></form>`;
  const fld = (name, label, extra, wide) => `<label class="field ${wide ? 'wide' : ''}">${label}<input name="${name}" ${extra || ''}></label>`;
  const DEC = 'inputmode="decimal" autocomplete="off"';
  const how = (def) => `<label class="field wide">كيف؟<select name="method"><option value="cash">كاش</option><option value="cheque" ${def === 'cheque' ? 'selected' : ''}>شيك</option></select></label>${fld('no', 'رقم الشيك (إذا شيك)', 'inputmode="numeric" autocomplete="off"')}${fld('due', 'تاريخ الشيك', 'type="date"')}`;
  const pays = (f) => ({ method: f.method.value, cheque: { no: f.no.value, due: day(f.due.value) } });

  function dlgInvoice(id) {
    const v = Store.invoice(s, id); const full = can('viewMoney');
    const unpriced = Store.isUnpriced(v); const paid = Store.paidWith(s, v);
    const edit = can('review') && v.status === 'pending';
    const n = Store.pending(s).length;
    const lines = v.lines.map((l, i) => `<li class="row"><span><p><b>${esc(l.name)}</b></p><p class="soft">${l.qty} × ${l.price === null ? 'السعر ناقص' : M(l.price)}</p></span>${l.price === null && edit ? `<label class="field">سعر الحبة<input class="price" ${DEC} name="p${i}" required></label>` : `<span class="end num ${l.price === null ? 'bad' : ''}">${l.price === null ? 'ناقص' : M(l.qty * l.price)}</span>`}</li>`).join('');
    const info = [PAY[v.pay], v.driver && 'السائق: ' + esc(v.driver), v.plate && 'سيارة: ' + esc(v.plate)].filter(Boolean).join(' · ');
    let acts = '';
    if (edit) acts = `<div class="btns"><button class="btn main grow">${unpriced ? 'احفظ السعر واعتمدها' : 'صح، اعتمدها'}</button><button type="button" class="btn" data-act="inv-redo" data-id="${v.id}">فيها غلط، عدّلها</button></div>${ui.review && n > 1 ? `<button type="button" class="btn" data-act="review-skip" data-id="${v.id}">خليها لبعدين</button>` : ''}`;
    else if (can('review') && v.status === 'approved') acts = `<div class="btns">${v.einvoiced ? '' : `<button type="button" class="btn main grow" data-act="einv" data-id="${v.id}">علّمها مفوترة</button><button type="button" class="btn danger" data-act="inv-cancel" data-id="${v.id}">إلغاء الفاتورة</button>`}</div>`;
    openDlg(`فاتورة ${v.no} · ${esc(v.name)}`, `
      <p>${status(v)} ${v.cancelReason ? `<span class="soft">${esc(v.cancelReason)}</span>` : ''}</p>
      ${v.short.map((x) => `<p class="note">${esc(x.name)}: انباع ${x.need} والنظام كان مسجّل ${x.have}. بدها جرد.</p>`).join('')}
      <form class="stack" data-form="approve" data-id="${v.id}"><ul class="list">${lines}</ul>
      <p class="sum"><span>المجموع</span>${M(v.total)}</p>
      ${paid ? `<p class="sum soft"><span>دفع منها</span>${M(paid)}</p><p class="sum bad"><span>الباقي عليه</span>${M(v.total - paid)}</p>` : ''}${acts}</form>
      ${full && v.status !== 'cancelled' ? `<div class="btns"><button class="btn small" data-act="inv-copy" data-id="${v.id}">انسخها للواتساب</button></div>` : ''}`,
    `${when(v.ts)} · ${esc(userName(v.by))} · ${info}${ui.review ? ` · ضايل ${n}` : ''}`);
  }
  function nextReview(skip) {
    const l = Store.pending(s); const i = skip ? l.findIndex((v) => v.id === skip) + 1 : 0;
    render();
    if (i >= l.length) { closeDlg(); toast(l.length ? `وصلت للآخر، ضايل ${l.length}` : 'خلصت المراجعة، ما في إشي متراكم'); return; }
    ui.review = true; dlgInvoice(l[i].id);
  }

  const MOVE = { opening: 'رصيد أول المدة', in: 'استلام بضاعة', sale: 'بيع', cancel: 'إلغاء فاتورة', count: 'تعديل جرد' };
  function dlgItem(id) {
    const i = Store.item(s, id); const q = Store.stockOf(s, id);
    const l = s.moves.filter((m) => m.itemId === id).sort((a, b) => b.ts - a.ts).slice(0, 12);
    openDlg(esc(i.name), `<dl class="figures" style="grid-template-columns:repeat(3,1fr)"><div><dt>موجود</dt><dd class="${q <= i.min ? 'bad' : ''}">${q}</dd></div><div><dt>الحد الأدنى</dt><dd>${i.min}</dd></div><div><dt>السعر</dt><dd>${M(i.price)}</dd></div></dl>
      ${can('stock') ? `<div class="fields"><form class="stack" data-form="stock-in" data-id="${id}">${fld('qty', 'وصل بضاعة', 'inputmode="numeric" placeholder="كم حبة؟" autocomplete="off"')}<label class="field">كيف دفعناها؟<select name="pay"><option value="debt">على الحساب</option><option value="cash">كاش</option></select></label><button class="btn">ضيفها</button></form>
      <form class="stack" data-form="stock-count" data-id="${id}">${fld('qty', 'جرد: كم عدّيت؟', 'inputmode="numeric" placeholder="العدد الفعلي" autocomplete="off"')}<button class="btn">صحّح العدد</button></form></div>` : ''}
      ${can('viewMoney') ? `<section class="stack"><h2>آخر الحركات</h2><ul class="list">${l.map((m) => { const v = m.ref && Store.invoice(s, m.ref); return `<li class="row"><span><p>${MOVE[m.type]}${v ? ` · فاتورة ${v.no}` : ''}</p><p class="soft">${when(m.ts)} · ${esc(userName(m.by))}</p></span><span class="end num ${m.qty < 0 ? 'bad' : 'good'}"><bdi dir="ltr">${m.qty > 0 ? '+' : ''}${m.qty}</bdi></span></li>`; }).join('')}</ul></section>` : ''}`);
  }

  function dlgCustomer(id) {
    const c = Store.customer(s, id); const from = Store.addDays(Store.startOfDay(Date.now()), -(ui.days - 1));
    const st = Store.statement(s, id, from);
    openDlg(`كشف حساب ${esc(c.name)}`, `${chipsBar('days', String(ui.days), [['7', 'آخر أسبوع'], ['30', 'آخر شهر']]).replace(/data-act="days"/g, `data-act="days" data-id="${id}"`)}
      <ul class="list"><li class="row"><span>رصيد قبل ${date(from)}</span><span class="num">${M(st.opening)}</span></li>${st.rows.map((r) => `<li class="row"><span><p>${esc(r.text)}</p><p class="soft">${when(r.ts)}</p></span><span class="end"><p class="num ${r.amount < 0 ? 'good' : ''}">${M(r.amount)}</p><p class="soft">${M(r.balance)}</p></span></li>`).join('')}</ul>
      <p class="sum"><span>عليه هلأ</span>${M(st.closing)}</p>
      <div class="btns">${can('money') && st.closing > 0 ? `<button class="btn main grow" data-act="pay-new" data-id="${id}">سجّل دفعة</button>` : ''}<button class="btn" data-act="cust-copy" data-id="${id}">انسخ للواتساب</button>${FRAMED ? '' : '<button class="btn" data-act="print">اطبع</button>'}</div>`);
  }
  function customerText(id) {
    const c = Store.customer(s, id); const from = Store.addDays(Store.startOfDay(Date.now()), -(ui.days - 1)); const st = Store.statement(s, id, from);
    return [`كشف حساب: ${c.name}`, `من ${date(from)} لـ ${date(Date.now())}`, `رصيد سابق: ${Store.jdText(st.opening)}`, '', ...st.rows.map((r) => `${date(r.ts)} · ${r.text}: ${Store.jdText(r.amount)}`), '', `المطلوب: ${Store.jdText(st.closing)}`].join('\n');
  }
  function invoiceText(v) {
    const paid = Store.paidWith(s, v);
    return [`فاتورة ${v.no} · ${v.name}`, `${date(v.ts)} ${time(v.ts)}`, v.driver ? `السائق: ${v.driver}` : null, v.plate ? `سيارة: ${v.plate}` : null, '', ...v.lines.map((l) => `${l.name} × ${l.qty}: ${l.price === null ? 'السعر لاحقاً' : Store.jdText(l.price * l.qty)}`), '', `المجموع: ${Store.jdText(v.total)}`, paid ? `الباقي: ${Store.jdText(v.total - paid)}` : null].filter((x) => typeof x === 'string').join('\n');
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); } catch (e) {
      const t = document.createElement('textarea'); t.value = text; (dlg.open ? dlg : document.body).append(t); t.select();
      const done = document.execCommand('copy'); t.remove();
      if (!done) { toast('المتصفح منع النسخ', true); return; }
    }
    toast('انسخت، الصقها بالواتساب');
  }

  // ---------- التشات ----------
  const GO = { stock: 'افتح المخزون', invoices: 'افتح الفواتير', money: 'افتح الحسابات', today: 'افتح اليوم' };
  const rows = (l) => (l && l.length ? `<dl>${l.map((r) => `<div><dt>${esc(r.label)}</dt><dd class="${r.tone}"><bdi>${esc(r.value)}</bdi></dd></div>`).join('')}</dl>` : '');
  function renderChat(keep) {
    const draft = keep && $('#ask-in') ? $('#ask-in').value : '';
    $('#chat').innerHTML = `<div class="chat-head"><h2>اسأل عن المحل</h2><p class="soft">أجوبة جاهزة من بيانات المحل، بدون ذكاء اصطناعي.</p></div>
      <div class="msgs" aria-live="polite">${ui.chat.map((m) => (m.me ? `<div class="msg me">${esc(m.me)}</div>` : `<div class="msg bot"><p>${esc(m.text)}</p>${rows(m.rows)}${(m.sections || []).map((x) => `<h3>${esc(x.title)}</h3>${rows(x.rows)}`).join('')}${m.note ? `<p class="soft">${esc(m.note)}</p>` : ''}${m.go && tabs().some(([t]) => t === m.go) ? `<div class="btns"><button class="btn small" data-act="tab" data-v="${m.go}">${GO[m.go]}</button></div>` : ''}</div>`)).join('')}</div>
      <div class="ask"><div class="chips">${Bot.chips(ui.user).map((c) => `<button class="chip" data-act="ask" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <form data-form="ask"><input class="search" id="ask-in" name="q" placeholder="اكتب سؤالك" aria-label="سؤالك" autocomplete="off" value="${esc(draft)}"><button class="btn main">اسأل</button></form></div>`;
    const l = $('.msgs'); l.scrollTop = l.scrollHeight;
  }
  function ask(q) {
    if (!q.trim()) return;
    ui.chat.push({ me: q.trim() }, Bot.answer(s, q, ctx())); renderChat();
    const last = $('.msgs').lastElementChild; if (last) $('.msgs').scrollTop = last.previousElementSibling.offsetTop - $('.msgs').offsetTop - 10;
  }
  const resetChat = () => { ui.chat = [{ text: can('viewMoney') ? 'هلا. اسألني شو ناقص، شو انباع، أو مين عليه دين.' : 'هلا. اسألني شو موجود بالمحل أو شو بعت اليوم.' }]; renderChat(); };

  // ---------- الأزرار ----------
  const ACT = {
    tab: (d) => go(d.v), close: closeDlg, more: () => { ui.limit += 60; render(); }, print: () => window.print(), ask: (d) => ask(d.v),
    'stock-low': () => { ui.stock = 'low'; ui.sq = ''; go('stock'); }, 'go-cheques': () => { ui.money = 'cheques'; go('money'); }, 'go-profit': () => { ui.money = 'profit'; go('money'); }, month: (d) => { ui.month = Number(d.v); render(); }, 'profit-copy': () => copy(profitText()),
    'go-debts': () => { ui.money = 'debts'; go('money'); },
    'go-einv': () => { ui.inv = 'einv'; ui.q = ''; go('invoices'); },
    'inv-filter': (d) => { ui.inv = d.v; ui.limit = 40; render(); }, ledger: () => { ui.ledger = !ui.ledger; render(); },
    'stock-filter': (d) => { ui.stock = d.v; ui.sq = ''; render(); }, 'money-tab': (d) => { ui.money = d.v; render(); },
    inv: (d) => { ui.review = false; dlgInvoice(d.id); }, item: (d) => dlgItem(d.id), cust: (d) => dlgCustomer(d.id), days: (d) => { ui.days = Number(d.v); dlgCustomer(d.id); },
    'review-start': () => nextReview(), 'review-skip': (d) => nextReview(d.id),
    einv: (d) => { if (commit((c) => Store.markEinvoiced(s, d.id, c), 'تعلّمت مفوترة')) { render(); dlgInvoice(d.id); } },
    'inv-copy': (d) => copy(invoiceText(Store.invoice(s, d.id))), 'cust-copy': (d) => copy(customerText(d.id)),
    'inv-cancel': (d) => openDlg(`إلغاء فاتورة ${Store.invoice(s, d.id).no}؟`, `<p>البضاعة بترجع للمخزون والمبلغ بينشال من الحسابات. الفاتورة بتضل مبيّنة إنها ملغية.</p>${form('cancel', fld('reason', 'ليش؟', 'required', true), 'الغيها', d.id)}`),
    // التعديل = إلغاء القديمة وفتح نسخة منها، عشان يضل كل إشي موثّق.
    'inv-redo': (d) => {
      const v = Store.invoice(s, d.id); const c = v.customerId; const ch = v.chequeId && s.cheques.find((x) => x.id === v.chequeId);
      const paid = Store.paidWith(s, v);
      const copyOf = { ...newSale(), lines: v.lines.map((l) => ({ itemId: l.itemId, qty: l.qty, price: l.price === null ? '' : String(l.price / 1000) })), pay: v.pay, customer: v.pay === 'debt' ? c : '', name: v.pay === 'cheque' ? v.name : '', driver: v.driver, plate: v.plate, paid: paid ? String(paid / 1000) : '', no: ch ? ch.no : '', due: ch ? new Date(ch.due - new Date(ch.due).getTimezoneOffset() * 60000).toISOString().slice(0, 10) : '' };
      if (!commit((x) => Store.cancelInvoice(s, d.id, 'تعديل: انكتبت من جديد', x))) return;
      ui.sale = copyOf; closeDlg(); go('sell'); toast('عدّل واحفظ، والقديمة انلغت');
    },
    kind: (d) => { ui.sale.tab = d.v; ui.sale.size = null; render(); }, size: (d) => { ui.sale.size = ui.sale.size === d.v ? null : d.v; render(); },
    add: (d) => addLine(d.id, 1), 'add-fit': (d) => addLine(s.items.find((i) => i.name === 'فك وتركيب').id, Number(d.v)),
    qty: (d) => { const l = ui.sale.lines[d.i]; l.qty = Math.max(1, l.qty + Number(d.v)); render(); }, 'line-x': (d) => { ui.sale.lines.splice(d.i, 1); render(); },
    pay: (d) => { ui.sale.pay = d.v; render(); }, 'sale-clear': () => { ui.sale = newSale(); render(); },
    'sale-save': () => {
      const f = ui.sale;
      const debt = f.pay === 'debt';
      const v = commit((c) => Store.addInvoice(s, {
        lines: f.lines.map((l) => ({ itemId: l.itemId, qty: l.qty, price: money(l.price) })), pay: f.pay,
        customerId: debt && f.customer !== '+' ? f.customer : null, name: f.pay === 'cash' || (debt && f.customer !== '+') ? '' : f.name,
        driver: f.driver, plate: f.plate, paidNow: debt ? money(f.paid) || 0 : 0, cheque: { no: f.no, due: day(f.due) },
      }, c));
      if (!v) return;
      // البيعة الجديدة لازم تبيّن بالفواتير مين ما كان سجّلها، وأي فلتر أو بحث كان مفتوح.
      ui.sale = newSale(); ui.last = v.id; ui.inv = 'today'; ui.q = '';
      go('sell'); toast(`انحفظت فاتورة ${v.no} · ${Store.jdText(v.total)}`);
    },
    'cheque-clear': (d) => { const c = s.cheques.find((x) => x.id === d.id); openDlg(`شيك ${esc(c.no)} انصرف؟`, `<p>${esc(c.party)} · ${M(c.amount)}</p><div class="btns"><button class="btn main grow" data-act="cheque-yes" data-id="${c.id}">آه، انصرف</button><button class="btn" data-act="close">لا</button></div>`); },
    'cheque-yes': (d) => { if (commit((c) => Store.clearCheque(s, d.id, c), 'الشيك انصرف')) { closeDlg(); render(); } },
    'cheque-new': () => openDlg('دفعة لمورّد', form('supplier', fld('party', 'لمين؟', 'required', true) + fld('amount', 'المبلغ', DEC + ' required', true) + how('cheque'), 'احفظ الدفعة'), `علينا للمورّدين ${M(Store.payables(s))}`),
    settings: () => { const c = s.settings; openDlg('أرقام البداية', form('settings', fld('cash', 'كاش وبنك أول المدة', `${DEC} required value="${c.cash / 1000}"`, true) + fld('equipment', 'عدة ومعدات', `${DEC} required value="${c.equipment / 1000}"`, true) + fld('payables', 'كان علينا للمورّدين', `${DEC} required value="${c.payables / 1000}"`, true), 'احفظ'), `كيف كان الوضع بـ ${date(c.startTs)}`); },
    expense: () => openDlg('مصروف جديد', form('expense', fld('note', 'على شو؟', 'required placeholder="بنزين، صيانة، قهوة"', true) + fld('amount', 'المبلغ', DEC + ' required', true) + `<label class="field wide">النوع<select name="cat">${Store.CATS.concat(Store.DRAW).map((c) => `<option ${c === 'غير هيك' ? 'selected' : ''}>${c}</option>`).join('')}</select></label>` + how('cash'), 'احفظ المصروف')),
    'pay-new': (d) => openDlg(`دفعة من ${esc(Store.customer(s, d.id).name)}`, `<form class="stack" data-form="payment" data-id="${d.id}"><div class="fields">${fld('amount', 'المبلغ', DEC + ' required', true)}${how('cash')}</div><button class="btn main">احفظ الدفعة</button></form>`, `عليه ${M(Store.balance(s, d.id))}`),
    'item-new': () => openDlg('صنف جديد', form('item', fld('name', 'الاسم', 'required placeholder="مثلاً: برغي 20 ملم"', true) + '<label class="field wide">النوع<select name="group"><option>قطع وبراغي</option><option>زيوت وبطاريات</option></select></label>' + fld('price', 'سعر البيع', DEC + ' required') + fld('cost', 'الكلفة', DEC + ' required') + fld('opening', 'كم موجود؟', 'inputmode="numeric" required') + fld('min', 'الحد الأدنى', 'inputmode="numeric" required'), 'ضيف الصنف')),
    'reset-ask': () => openDlg('ترجع البيانات من الأول؟', '<p>كل إشي سجّلته بالديمو رح ينمسح، وبترجع البيانات الوهمية.</p><div class="btns"><button class="btn danger grow" data-act="reset">آه، رجّعها</button><button class="btn" data-act="close">لا</button></div>'),
    reset: () => { s = Seed.seed(Date.now()); save(); ui.sale = newSale(); ui.last = null; closeDlg(); resetChat(); render(); toast('رجعت البيانات الوهمية'); },
  };

  const FORM = {
    ask: (f) => { ask(f.q.value); if (matchMedia('(min-width: 1080px)').matches) $('#ask-in').focus(); },
    approve: (f, id) => {
      const v = Store.invoice(s, id); if (v.status !== 'pending' || !can('review')) return;
      const prices = v.lines.map((l, i) => (f['p' + i] ? money(f['p' + i].value) : l.price));
      if (!commit((c) => { if (Store.isUnpriced(v)) Store.setPrices(s, id, prices, c); Store.reviewInvoice(s, id, c); }, `اعتمدت فاتورة ${v.no}`)) return;
      if (ui.review) nextReview(); else { closeDlg(); render(); }
    },
    cancel: (f, id) => { if (commit((c) => Store.cancelInvoice(s, id, f.reason.value, c), 'انلغت الفاتورة')) { closeDlg(); render(); } },
    'stock-in': (f, id) => { if (commit((c) => Store.addStock(s, { itemId: id, qty: num(f.qty.value), pay: f.pay.value }, c), 'انضافت على المخزون')) { render(); dlgItem(id); } },
    'stock-count': (f, id) => { const r = commit((c) => Store.countStock(s, { itemId: id, counted: num(f.qty.value) }, c)); if (r !== null) { render(); dlgItem(id); toast(r ? `تعدّل العدد، الفرق ${r > 0 ? '+' : ''}${r}` : 'العدد مطابق'); } },
    expense: (f) => { if (commit((c) => Store.addExpense(s, { amount: money(f.amount.value), note: f.note.value, cat: f.cat.value, ...pays(f) }, c), 'تسجّل المصروف')) { closeDlg(); render(); } },
    supplier: (f) => { if (commit((c) => Store.paySupplier(s, { party: f.party.value, amount: money(f.amount.value), ...pays(f) }, c), 'انحفظت الدفعة')) { closeDlg(); render(); } },
    settings: (f) => { if (commit((c) => Store.setOpening(s, { cash: money(f.cash.value), equipment: money(f.equipment.value), payables: money(f.payables.value) }, c), 'انحفظت أرقام البداية')) { closeDlg(); render(); } },
    payment: (f, id) => { if (commit((c) => Store.addPayment(s, { customerId: id, amount: money(f.amount.value), ...pays(f) }, c), 'انحفظت الدفعة')) { render(); dlgCustomer(id); } },
    item: (f) => { if (commit((c) => Store.addItem(s, { name: f.name.value, group: f.group.value, price: money(f.price.value), cost: money(f.cost.value), min: num(f.min.value), opening: num(f.opening.value) }, c), 'انضاف الصنف')) { closeDlg(); ui.stock = f.group.value; render(); } },
  };

  document.addEventListener('click', (e) => {
    if (e.target === dlg) { closeDlg(); return; }
    const b = e.target.closest('[data-act]'); if (b && ACT[b.dataset.act]) ACT[b.dataset.act](b.dataset);
  });
  document.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-form]'); if (!f) return;
    e.preventDefault(); FORM[f.dataset.form](f.elements, f.dataset.id);
  });
  document.addEventListener('input', (e) => {
    const d = e.target.dataset;
    if (d.search) { ui[d.search] = e.target.value; ui.limit = 40; $('#body').innerHTML = d.search === 'q' ? invoicesBody() : stockBody(); }
    if (d.line !== undefined) { ui.sale.lines[d.line].price = e.target.value; $('#save').textContent = saveLabel(); }
    if (d.sale) { ui.sale[d.sale] = e.target.value; if (d.sale === 'customer') render(); }
  });
  dlg.addEventListener('close', () => { ui.review = false; if (ui.stale) { ui.stale = false; render(); } });
  $('#user').innerHTML = Store.USERS.map((u) => `<option value="${u.id}">${u.name}</option>`).join('');
  $('#user').addEventListener('change', (e) => {
    ui.user = e.target.value; try { sessionStorage.setItem('user', ui.user); } catch (x) { /* عادي */ }
    ui.sale = newSale(); ui.last = null; ui.inv = 'today'; ui.q = ''; ui.sq = ''; ui.stock = 'low';
    resetChat(); go(tabs()[0][0]);
  });
  // شباكين مفتوحين على نفس الجهاز (بائع ومحاسب) بيتحدّثوا مع بعض.
  window.addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) { s = Store.migrate(JSON.parse(e.newValue)); if (!dlg.open && !(ui.tab === 'sell' && ui.sale.lines.length)) render(); else { renderNav(); ui.stale = dlg.open; } } });

  // إذا الصفحة مرفوعة وانعمللها تحديث وهي مفتوحة، بترجع لنفس المكان والبيعة اللي كانت عم تنكتب.
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ user: ui.user, tab: ui.tab, sale: ui.sale }));
  function start(d) {
    load();
    if (d && Store.userOf(d.user)) ui.user = d.user;
    $('#user').value = ui.user; ui.tab = tabs()[0][0];
    if (d && d.user) { ui.tab = d.tab || ui.tab; if (d.sale && d.sale.lines.every((l) => Store.item(s, l.itemId))) ui.sale = { ...newSale(), ...d.sale }; }
    resetChat(); render();
  }
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
})();
