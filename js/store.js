// قلب النظام: كل الحسابات هون، بدون أي علاقة بالشاشات.
// القواعد:
//  1) المخزون حركات (moves)، والكمية دايماً مجموع الحركات.
//  2) الفاتورة ما بتنحذف، بتنلغى بحركة عكسية.
//  3) كل المبالغ بالفلس (عدد صحيح) عشان ما يصير فرق كسور.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Store = factory();
})(this, function () {
  'use strict';

  const DAY = 86400000;
  const jd = (n) => Math.round(n * 1000);

  const USERS = [
    { id: 'seller1', name: 'بائع 1', role: 'worker' },
    { id: 'seller2', name: 'بائع 2', role: 'worker' },
    { id: 'accountant', name: 'المحاسب', role: 'accountant' },
    { id: 'owner', name: 'صاحب المحل', role: 'owner' },
    { id: 'partner', name: 'شريك', role: 'partner' },
  ];

  // الشريك بيشوف كل إشي وما بيعدّل. البائع بيبيع وبيشوف الكميات بس.
  const PERMS = {
    worker: ['sell'],
    accountant: ['sell', 'review', 'stock', 'money', 'viewMoney'],
    owner: ['sell', 'review', 'stock', 'money', 'viewMoney'],
    partner: ['viewMoney'],
  };
  const userOf = (id) => USERS.find((u) => u.id === id);
  const can = (userId, perm) => {
    const u = userOf(userId);
    return !!u && PERMS[u.role].includes(perm);
  };

  function empty() {
    return {
      v: 2, seededAt: 0, touched: false, seq: 1000, ids: 1,
      items: [], customers: [], invoices: [], moves: [],
      payments: [], cheques: [], expenses: [], purchases: [], supplierPays: [], log: [],
      // أرقام البداية: كاش وبنك، عدة ومعدات، وديون علينا للمورّدين.
      settings: { startTs: 0, cash: 0, equipment: 0, payables: 0 },
    };
  }

  const startOfDay = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const nextDay = (ts) => { const d = new Date(startOfDay(ts)); d.setDate(d.getDate() + 1); return d.getTime(); };
  const addDays = (ts, n) => { const d = new Date(ts); d.setDate(d.getDate() + n); return d.getTime(); };

  const newId = (s, p) => p + s.ids++;
  const fail = (msg) => { const e = new Error(msg); e.user = true; throw e; };
  const need = (ctx, perm) => { if (!can(ctx.by, perm)) fail('هاي مش من صلاحيتك'); };
  const whole = (n, msg) => { if (!Number.isInteger(n)) fail(msg); };
  const log = (s, ctx, text) => s.log.push({ ts: ctx.ts, by: ctx.by, text });
  // السالب محاط بعلامات اتجاه عشان الإشارة تضل قبل الرقم بالعربي.
  const jdText = (f) => {
    const n = ((f || 0) / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 });
    return (f < 0 ? `\u2066${n}\u2069` : n) + ' د.أ';
  };

  const item = (s, id) => s.items.find((x) => x.id === id);
  const customer = (s, id) => s.customers.find((x) => x.id === id);
  const invoice = (s, id) => s.invoices.find((x) => x.id === id);

  // ---------- المخزون ----------
  function stockMap(s) {
    const m = {};
    for (const it of s.items) m[it.id] = 0;
    for (const mv of s.moves) m[mv.itemId] = (m[mv.itemId] || 0) + mv.qty;
    return m;
  }
  const stockOf = (s, id) => s.moves.reduce((a, mv) => (mv.itemId === id ? a + mv.qty : a), 0);

  function move(s, ctx, itemId, qty, type, ref, note) {
    s.moves.push({ id: newId(s, 'm'), ts: ctx.ts, by: ctx.by, itemId, qty, type, ref: ref || null, note: note || '' });
  }

  function addItem(s, d, ctx) {
    need(ctx, 'stock');
    const name = String(d.name || '').trim();
    if (!name) fail('اكتب اسم الصنف');
    if (s.items.some((x) => x.name === name)) fail('في صنف بنفس الاسم');
    for (const k of ['price', 'cost', 'min']) if (!Number.isInteger(d[k]) || d[k] < 0) fail('تأكد من الأرقام');
    const opening = d.opening || 0;
    if (!Number.isInteger(opening) || opening < 0) fail('الكمية لازم تكون عدد صحيح');
    const it = { id: newId(s, 'i'), kind: 'part', group: d.group || 'قطع وبراغي', name, price: d.price, cost: d.cost, min: d.min, unit: 'حبة' };
    s.items.push(it);
    if (opening) move(s, ctx, it.id, opening, 'opening');
    log(s, ctx, `ضاف صنف جديد: ${name}`);
    return it;
  }

  // زبون على الحساب: شركة أو شخص عادي.
  function putCustomer(s, rawName) {
    const name = String(rawName || '').trim();
    if (!name) fail('اكتب اسم الزبون');
    const old = s.customers.find((c) => c.name === name);
    if (old) return old;
    const c = { id: newId(s, 'k'), name, opening: 0 };
    s.customers.push(c);
    return c;
  }

  function addStock(s, d, ctx) {
    need(ctx, 'stock');
    const it = item(s, d.itemId) || fail('الصنف مش موجود');
    whole(d.qty, 'الكمية لازم تكون عدد صحيح');
    if (d.qty <= 0) fail('الكمية لازم تكون أكثر من صفر');
    const pay = d.pay === 'cash' ? 'cash' : 'debt';
    move(s, ctx, it.id, d.qty, 'in', null, d.note);
    s.purchases.push({ id: newId(s, 'b'), ts: ctx.ts, by: ctx.by, itemId: it.id, qty: d.qty, amount: d.qty * it.cost, pay });
    log(s, ctx, `استلم بضاعة: ${it.name} × ${d.qty}` + (pay === 'cash' ? ' (دفعناها كاش)' : ' (على الحساب)'));
  }

  // الجرد: بيكتب الموجود فعلياً، والنظام بيسجّل الفرق كحركة.
  function countStock(s, d, ctx) {
    need(ctx, 'stock');
    const it = item(s, d.itemId) || fail('الصنف مش موجود');
    whole(d.counted, 'العدد لازم يكون صحيح');
    if (d.counted < 0) fail('العدد ما بيزبط بالسالب');
    const diff = d.counted - stockOf(s, it.id);
    if (diff) move(s, ctx, it.id, diff, 'count', null, d.note);
    log(s, ctx, `جرد ${it.name}: موجود ${d.counted}` + (diff ? `، الفرق ${diff > 0 ? '+' : ''}${diff}` : '، مطابق'));
    return diff;
  }

  // ---------- الفواتير ----------
  // كل إشي بيطلع من المخزون بسبب سطر، ومعه اللي بتستهلكه الخدمة (مثلاً البنشر بيستهلك رقعة).
  function usage(s, lines) {
    const out = {};
    for (const l of lines) {
      const it = item(s, l.itemId);
      if (it.kind !== 'service') out[it.id] = (out[it.id] || 0) + l.qty;
      for (const u of it.uses || []) out[u.itemId] = (out[u.itemId] || 0) + u.qty * l.qty;
    }
    return out;
  }

  function shortages(s, lines) {
    const u = usage(s, lines);
    return Object.keys(u)
      .map((id) => ({ item: item(s, id), need: u[id], have: stockOf(s, id) }))
      .filter((x) => x.have < x.need);
  }

  function addInvoice(s, d, ctx) {
    need(ctx, 'sell');
    if (!d.lines || !d.lines.length) fail('ضيف إشي على الفاتورة أول');
    const lines = d.lines.map((l) => {
      const it = item(s, l.itemId) || fail('الصنف مش موجود');
      if (!Number.isInteger(l.qty) || l.qty <= 0) fail(`تأكد من كمية ${it.name}`);
      // السعر ممكن ينترك فاضي إذا البيعة على الحساب، والمحاسب بيحطه بعدين.
      if (l.price === null) { if (d.pay !== 'debt') fail(`حط سعر ${it.name}، أو سجّلها على الحساب`); }
      else if (!Number.isInteger(l.price) || l.price < 0) fail(`تأكد من سعر ${it.name}`);
      const used = (it.uses || []).reduce((a, u) => a + item(s, u.itemId).cost * u.qty, 0);
      return { itemId: it.id, name: it.name, qty: l.qty, price: l.price, cost: it.cost + used };
    });
    if (!['cash', 'debt', 'cheque'].includes(d.pay)) fail('اختار كيف دفع');
    const typed = String(d.name || '').trim();
    let c = d.customerId ? customer(s, d.customerId) || fail('الزبون مش موجود') : null;
    if (d.pay === 'debt' && !c && !typed) fail('اكتب على مين الدين');
    const total = linesTotal(lines);
    const paidNow = d.pay === 'debt' ? d.paidNow || 0 : 0;
    if (!Number.isInteger(paidNow) || paidNow < 0) fail('تأكد من المبلغ اللي دفعه');
    if (paidNow && lines.some((l) => l.price === null)) fail('حط الأسعار أول عشان نحسب الباقي');
    if (paidNow && paidNow >= total) fail('إذا دفع كامل المبلغ، اختار كاش');
    const name = c ? c.name : typed;
    if (d.pay === 'cheque') {
      if (!name) fail('اكتب اسم صاحب الشيك');
      if (!d.cheque || !String(d.cheque.no || '').trim() || !d.cheque.due) fail('اكتب رقم الشيك وتاريخه');
    }
    if (d.pay === 'debt' && !c) c = putCustomer(s, typed);
    const short = shortages(s, lines);
    const ok = can(ctx.by, 'review') && !lines.some((l) => l.price === null);
    const inv = {
      id: newId(s, 'v'), no: ++s.seq, ts: ctx.ts, by: ctx.by,
      customerId: c ? c.id : null, name: name || 'زبون عادي', driver: String(d.driver || '').trim(), plate: String(d.plate || '').trim(),
      lines, total, pay: d.pay, chequeId: null,
      // فاتورة المحاسب معتمدة لحالها، وفاتورة البائع أو اللي ناقصها سعر بتستنى مراجعة.
      status: ok ? 'approved' : 'pending',
      reviewedBy: ok ? ctx.by : null,
      einvoiced: false,
      short: short.map((x) => ({ name: x.item.name, need: x.need, have: x.have })),
    };
    if (d.pay === 'cheque') {
      inv.chequeId = putCheque(s, { dir: 'in', party: name, customerId: inv.customerId, amount: total, no: d.cheque.no, due: d.cheque.due }, ctx).id;
    }
    s.invoices.push(inv);
    if (paidNow) s.payments.push({ id: newId(s, 'p'), ts: ctx.ts, by: ctx.by, customerId: c.id, amount: paidNow, method: 'cash', chequeId: null, invoiceId: inv.id });
    const u = usage(s, lines);
    for (const id of Object.keys(u)) move(s, ctx, id, -u[id], 'sale', inv.id);
    log(s, ctx, `باع لـ${inv.name} بـ ${jdText(total)} (فاتورة ${inv.no})` + (isUnpriced(inv) ? '، ناقصها سعر' : ''));
    return inv;
  }

  const linesTotal = (lines) => lines.reduce((a, l) => a + l.qty * (l.price || 0), 0);
  const isUnpriced = (v) => v.lines.some((l) => l.price === null);
  const paidWith = (s, v) => s.payments.reduce((a, p) => (p.invoiceId === v.id && !p.cancelled ? a + p.amount : a), 0);

  // المحاسب بيحط السعر اللي البائع تركه فاضي.
  function setPrices(s, id, prices, ctx) {
    need(ctx, 'review');
    const v = invoice(s, id) || fail('الفاتورة مش موجودة');
    if (v.status !== 'pending') fail('الفاتورة مش بانتظار المراجعة');
    v.lines.forEach((l, i) => {
      if (l.price === null && (!Number.isInteger(prices[i]) || prices[i] < 0)) fail(`حط سعر ${l.name}`);
    });
    v.lines.forEach((l, i) => { if (l.price === null) l.price = prices[i]; });
    v.total = linesTotal(v.lines);
    log(s, ctx, `حط سعر فاتورة ${v.no}: ${jdText(v.total)}`);
  }

  function reviewInvoice(s, id, ctx) {
    need(ctx, 'review');
    const v = invoice(s, id) || fail('الفاتورة مش موجودة');
    if (v.status !== 'pending') fail('الفاتورة مش بانتظار المراجعة');
    if (isUnpriced(v)) fail('حط السعر الناقص أول');
    v.status = 'approved'; v.reviewedBy = ctx.by;
    log(s, ctx, `اعتمد فاتورة ${v.no}`);
  }

  function cancelInvoice(s, id, reason, ctx) {
    need(ctx, 'review');
    const v = invoice(s, id) || fail('الفاتورة مش موجودة');
    if (v.status === 'cancelled') fail('الفاتورة ملغية من قبل');
    if (v.einvoiced) fail('هاي الفاتورة مفوترة، لازم ترجيعها يصير رسمي أول');
    const ch = v.chequeId && s.cheques.find((c) => c.id === v.chequeId);
    if (ch && ch.status === 'cleared') fail('شيك هاي الفاتورة انصرف، ما بيزبط تنلغى');
    for (const mv of s.moves.filter((m) => m.ref === v.id && m.type === 'sale')) {
      move(s, ctx, mv.itemId, -mv.qty, 'cancel', v.id);
    }
    if (ch) ch.status = 'cancelled';
    for (const p of s.payments) if (p.invoiceId === v.id) p.cancelled = true;
    v.status = 'cancelled'; v.cancelReason = String(reason || '').trim(); v.cancelledBy = ctx.by;
    log(s, ctx, `لغى فاتورة ${v.no}` + (v.cancelReason ? `: ${v.cancelReason}` : ''));
  }

  function markEinvoiced(s, id, ctx) {
    need(ctx, 'review');
    const v = invoice(s, id) || fail('الفاتورة مش موجودة');
    if (v.status !== 'approved') fail('اعتمد الفاتورة أول');
    if (v.einvoiced) fail('الفاتورة معلّمة مفوترة من قبل');
    v.einvoiced = true;
    log(s, ctx, `علّم فاتورة ${v.no} مفوترة`);
  }

  // ---------- الفلوس ----------
  function putCheque(s, d, ctx) {
    const c = {
      id: newId(s, 'c'), ts: ctx.ts, by: ctx.by, dir: d.dir, party: String(d.party).trim(),
      customerId: d.customerId || null, amount: d.amount, no: String(d.no).trim(), due: d.due, status: 'pending',
    };
    s.cheques.push(c);
    return c;
  }
  const amountOk = (n) => { if (!Number.isInteger(n) || n <= 0) fail('اكتب مبلغ أكثر من صفر'); };

  function addPayment(s, d, ctx) {
    need(ctx, 'money');
    const c = customer(s, d.customerId) || fail('الزبون مش موجود');
    amountOk(d.amount);
    if (d.amount > balance(s, c.id)) fail('المبلغ أكثر من اللي عليهم');
    let chequeId = null;
    if (d.method === 'cheque') {
      if (!d.cheque || !String(d.cheque.no || '').trim() || !d.cheque.due) fail('اكتب رقم الشيك وتاريخه');
      chequeId = putCheque(s, { dir: 'in', party: c.name, customerId: c.id, amount: d.amount, no: d.cheque.no, due: d.cheque.due }, ctx).id;
    }
    s.payments.push({ id: newId(s, 'p'), ts: ctx.ts, by: ctx.by, customerId: c.id, amount: d.amount, method: d.method === 'cheque' ? 'cheque' : 'cash', chequeId });
    log(s, ctx, `قبض من ${c.name} ${jdText(d.amount)}` + (chequeId ? ' بشيك' : ' كاش'));
  }

  // دفعنا لمورّد: كاش أو شيك. بتنقّص اللي علينا للمورّدين.
  function paySupplier(s, d, ctx) {
    need(ctx, 'money');
    amountOk(d.amount);
    const party = String(d.party || '').trim();
    if (!party) fail('اكتب اسم المورّد');
    const ch = chequeFor(s, d, party, ctx);
    s.supplierPays.push({ id: newId(s, 'u'), ts: ctx.ts, by: ctx.by, party, amount: d.amount, method: ch ? 'cheque' : 'cash', chequeId: ch });
    log(s, ctx, `دفع للمورّد ${party} ${jdText(d.amount)}` + (ch ? ' بشيك' : ' كاش'));
  }
  function chequeFor(s, d, party, ctx) {
    if (d.method !== 'cheque') return null;
    if (!d.cheque || !String(d.cheque.no || '').trim() || !d.cheque.due) fail('اكتب رقم الشيك وتاريخه');
    return putCheque(s, { dir: 'out', party, amount: d.amount, no: d.cheque.no, due: d.cheque.due }, ctx).id;
  }

  function clearCheque(s, id, ctx) {
    need(ctx, 'money');
    const c = s.cheques.find((x) => x.id === id) || fail('الشيك مش موجود');
    if (c.status !== 'pending') fail('الشيك مش معلّق');
    c.status = 'cleared'; c.clearedAt = ctx.ts;
    log(s, ctx, `شيك ${c.no} (${c.party}) انصرف`);
  }

  const CATS = ['رواتب', 'إيجار', 'كهرباء ومي', 'صيانة', 'بنزين ونقل', 'ضيافة', 'غير هيك'];
  // المسحوبات مش مصروف: ما بتنقّص الربح، بس بتنقّص الكاش ورأس المال.
  const DRAW = 'مسحوبات صاحب المحل';
  const catOf = (e) => e.cat || 'غير هيك';

  function addExpense(s, d, ctx) {
    need(ctx, 'money');
    amountOk(d.amount);
    const note = String(d.note || '').trim();
    if (!note) fail('اكتب المصروف على شو');
    const cat = d.cat === DRAW || CATS.includes(d.cat) ? d.cat : 'غير هيك';
    const ch = chequeFor(s, d, note, ctx);
    s.expenses.push({ id: newId(s, 'e'), ts: ctx.ts, by: ctx.by, amount: d.amount, note, cat, method: ch ? 'cheque' : 'cash', chequeId: ch });
    log(s, ctx, `سجّل ${cat === DRAW ? 'مسحوبات' : 'مصروف'} ${note}: ${jdText(d.amount)}`);
  }

  function balance(s, customerId) {
    const c = customer(s, customerId);
    let b = (c && c.opening) || 0;
    for (const v of s.invoices) if (v.customerId === customerId && v.pay === 'debt' && v.status !== 'cancelled') b += v.total;
    for (const p of s.payments) if (p.customerId === customerId && !p.cancelled) b -= p.amount;
    return b;
  }

  const debts = (s) => s.customers.map((c) => ({ customer: c, balance: balance(s, c.id) }))
    .filter((x) => x.balance > 0).sort((a, b) => b.balance - a.balance);

  // كشف حساب من تاريخ معيّن، مع رصيد أول المدة.
  function statement(s, customerId, from) {
    const rows = [];
    for (const v of s.invoices) if (v.customerId === customerId && v.pay === 'debt' && v.status !== 'cancelled') {
      rows.push({ ts: v.ts, text: `فاتورة ${v.no}` + (v.plate ? ` · سيارة ${v.plate}` : '') + (isUnpriced(v) ? ' · السعر ناقص' : ''), amount: v.total, invoiceId: v.id });
    }
    for (const p of s.payments) if (p.customerId === customerId && !p.cancelled) {
      rows.push({ ts: p.ts, text: p.method === 'cheque' ? 'دفعة بشيك' : 'دفعة كاش', amount: -p.amount });
    }
    rows.sort((a, b) => a.ts - b.ts);
    const opening = (customer(s, customerId).opening || 0) + rows.filter((r) => r.ts < from).reduce((a, r) => a + r.amount, 0);
    let run = opening;
    const shown = rows.filter((r) => r.ts >= from).map((r) => ({ ...r, balance: (run += r.amount) }));
    return { opening, rows: shown, closing: run };
  }

  // ---------- الملخصات ----------
  function summary(s, from, to) {
    const inR = (x) => x.ts >= from && x.ts < to;
    const inv = s.invoices.filter((v) => inR(v) && v.status !== 'cancelled');
    const r = { from, to, count: inv.length, total: 0, cash: 0, debt: 0, cheque: 0, cost: 0, tires: 0, unpriced: 0, sold: {}, out: {}, in: {}, sellers: {}, paidCash: 0, paidCheque: 0, expenses: 0, byCat: {}, draws: 0, countDiff: 0, supplierCash: 0, cashOut: 0 };
    for (const v of inv) {
      r.total += v.total; r[v.pay] += v.total;
      if (v.pay === 'debt') r.debt -= paidWith(s, v);
      if (isUnpriced(v)) r.unpriced++;
      r.sellers[v.by] = (r.sellers[v.by] || 0) + v.total;
      for (const l of v.lines) {
        if (l.price !== null) r.cost += l.cost * l.qty;
        const k = item(s, l.itemId).kind;
        if (k === 'new' || k === 'used') r.tires += l.qty;
        const o = r.sold[l.itemId] || (r.sold[l.itemId] = { itemId: l.itemId, name: l.name, qty: 0, total: 0 });
        o.qty += l.qty; o.total += l.qty * (l.price || 0);
      }
    }
    for (const m of s.moves) if (inR(m)) {
      if (m.type === 'sale' || m.type === 'cancel') r.out[m.itemId] = (r.out[m.itemId] || 0) - m.qty;
      else if (m.type === 'in') r.in[m.itemId] = (r.in[m.itemId] || 0) + m.qty;
      else if (m.type === 'count') r.countDiff += m.qty * item(s, m.itemId).cost;
    }
    for (const p of s.payments) if (inR(p) && !p.cancelled) r[p.method === 'cheque' ? 'paidCheque' : 'paidCash'] += p.amount;
    for (const e of s.expenses) if (inR(e)) {
      if (e.method !== 'cheque') r.cashOut += e.amount;
      if (catOf(e) === DRAW) r.draws += e.amount;
      else { r.expenses += e.amount; r.byCat[catOf(e)] = (r.byCat[catOf(e)] || 0) + e.amount; }
    }
    for (const x of s.supplierPays) if (inR(x) && x.method === 'cash') r.supplierCash += x.amount;
    for (const x of s.purchases) if (inR(x) && x.pay === 'cash') r.supplierCash += x.amount;
    r.gross = r.total - r.cost;                          // ربح البيع: قبل المصاريف
    r.profit = r.gross - r.expenses + r.countDiff;       // صافي الربح
    r.drawer = r.cash + r.paidCash - r.cashOut - r.supplierCash;
    r.soldList = Object.values(r.sold).sort((a, b) => b.total - a.total);
    return r;
  }

  // ---------- الأرباح ورأس المال ----------
  const monthStart = (ts, n) => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth() + (n || 0), 1).getTime(); };
  // ملخص كل شهر من أول البيانات (آخر 6 أشهر بالكثير).
  function months(s, now) {
    const out = [];
    for (let i = 5; i >= 0; i--) {
      const from = monthStart(now, -i); const to = monthStart(now, 1 - i);
      if (to > s.settings.startTs) out.push({ ...summary(s, from, Math.min(to, now + 1)), current: i === 0 });
    }
    return out;
  }

  const sum = (l, f) => l.reduce((a, x) => a + f(x), 0);
  const payables = (s) => s.settings.payables + sum(s.purchases, (x) => (x.pay === 'debt' ? x.amount : 0)) - sum(s.supplierPays, (x) => x.amount);
  function cashPool(s) {
    const cleared = (dir) => sum(s.cheques, (c) => (c.dir === dir && c.status === 'cleared' ? c.amount : 0));
    return s.settings.cash
      + sum(s.invoices, (v) => (v.pay === 'cash' && v.status !== 'cancelled' ? v.total : 0))
      + sum(s.payments, (p) => (p.method === 'cash' && !p.cancelled ? p.amount : 0)) + cleared('in')
      - sum(s.expenses, (e) => (e.method === 'cheque' ? 0 : e.amount))
      - sum(s.supplierPays, (x) => (x.method === 'cash' ? x.amount : 0))
      - sum(s.purchases, (x) => (x.pay === 'cash' ? x.amount : 0)) - cleared('out');
  }
  // رأس المال هلأ = اللي إلنا − اللي علينا. ولازم يساوي: البداية + صافي الأرباح − المسحوبات.
  function capital(s, now) {
    const st = stockMap(s);
    const waiting = (dir) => sum(s.cheques, (c) => (c.dir === dir && c.status === 'pending' ? c.amount : 0));
    const r = {
      stock: sum(s.items, (i) => (i.kind === 'service' ? 0 : st[i.id] * i.cost)),
      cash: cashPool(s), debts: sum(s.customers, (c) => balance(s, c.id)), chequesIn: waiting('in'),
      equipment: s.settings.equipment,
      // بضاعة طلعت وسعرها لسا ناقص: منحسبها بكلفتها لحد ما ينحط السعر.
      unpriced: sum(s.invoices, (v) => (v.status === 'cancelled' ? 0 : sum(v.lines, (l) => (l.price === null ? l.cost * l.qty : 0)))),
      chequesOut: waiting('out'), payables: payables(s),
    };
    r.total = r.stock + r.cash + r.debts + r.chequesIn + r.equipment + r.unpriced - r.chequesOut - r.payables;
    const all = summary(s, 0, now + 1);
    r.opening = s.settings.cash + s.settings.equipment - s.settings.payables + sum(s.customers, (c) => c.opening || 0)
      + sum(s.moves, (m) => (m.type === 'opening' ? m.qty * item(s, m.itemId).cost : 0));
    r.net = all.profit; r.draws = all.draws;
    return r;
  }

  function setOpening(s, d, ctx) {
    need(ctx, 'money');
    for (const k of ['cash', 'equipment', 'payables']) if (!Number.isInteger(d[k]) || d[k] < 0) fail('تأكد من الأرقام');
    s.settings = { ...s.settings, cash: d.cash, equipment: d.equipment, payables: d.payables };
    log(s, ctx, 'عدّل أرقام البداية');
  }

  // بيانات محفوظة من أول نسخة، قبل الأرباح ورأس المال.
  function migrate(s) {
    if (s.v !== 1) return s;
    const first = s.moves.reduce((a, m) => Math.min(a, m.ts), s.seededAt);
    const out = s.cheques.filter((c) => c.dir === 'out');
    s.supplierPays = out.map((c) => ({ id: newId(s, 'u'), ts: c.ts, by: c.by, party: c.party, amount: c.amount, method: 'cheque', chequeId: c.id }));
    s.purchases = s.moves.filter((m) => m.type === 'in').map((m) => ({ id: newId(s, 'b'), ts: m.ts, by: m.by, itemId: m.itemId, qty: m.qty, amount: m.qty * item(s, m.itemId).cost, pay: 'debt' }));
    s.settings = { startTs: first, cash: jd(20000), equipment: jd(9000), payables: sum(out, (c) => c.amount) };
    s.v = 2;
    return s;
  }

  const pending = (s) => s.invoices.filter((v) => v.status === 'pending').sort((a, b) => a.ts - b.ts);
  const notEinvoiced = (s) => s.invoices.filter((v) => v.status === 'approved' && !v.einvoiced);

  // الناقص: اللي وصل الحد الأدنى أو أقل. وكم يوم بيكفّي حسب معدل بيع آخر 30 يوم.
  function lowStock(s, now) {
    const st = stockMap(s);
    const out = {};
    for (const m of s.moves) if (m.ts >= addDays(now, -30) && (m.type === 'sale' || m.type === 'cancel')) out[m.itemId] = (out[m.itemId] || 0) - m.qty;
    return s.items.filter((i) => i.kind !== 'service' && i.min > 0 && st[i.id] <= i.min).map((i) => {
      const perDay = (out[i.id] || 0) / 30;
      return { item: i, qty: st[i.id], min: i.min, missing: i.min - st[i.id], days: perDay > 0 ? Math.max(0, Math.floor(st[i.id] / perDay)) : null };
    }).sort((a, b) => a.qty / a.min - b.qty / b.min);
  }

  const chequesDue = (s, now, days) => s.cheques
    .filter((c) => c.status === 'pending' && c.due < addDays(startOfDay(now), days + 1))
    .sort((a, b) => a.due - b.due);

  function tireTotals(s) {
    const st = stockMap(s); const r = { new: 0, used: 0 };
    for (const i of s.items) if (r[i.kind] !== undefined) r[i.kind] += st[i.id];
    return r;
  }

  return {
    DAY, USERS, jd, jdText, userOf, can, empty, startOfDay, nextDay, addDays,
    item, customer, invoice, stockMap, stockOf, shortages,
    addItem, addStock, countStock, addInvoice, setPrices, isUnpriced, paidWith, reviewInvoice, cancelInvoice, markEinvoiced,
    addPayment, paySupplier, clearCheque, addExpense, CATS, DRAW, catOf,
    monthStart, months, payables, cashPool, capital, setOpening, migrate,
    balance, debts, statement, summary, pending, notEinvoiced, lowStock, chequesDue, tireTotals,
  };
});
