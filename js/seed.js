// بيانات وهمية: آخر 3 أشهر والشهر الحالي، شغل لمحل إطارات شاحنات. الأسماء والأسعار والكميات من عندنا، مش أرقام المحل.
// التواريخ محسوبة من وقت الفتح، عشان الديمو دايماً يبيّن "اليوم".
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./store.js'));
  else root.Seed = factory(root.Store);
})(this, function (S) {
  'use strict';
  const jd = S.jd;

  function rng(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // الماركة، الترميز، معامل السعر، قديش بتنطلب
  const BRANDS = [['دبل كوين', '680', 1, 5], ['لونج مارش', '116', 0.9, 5], ['بريجستون', '164', 2, 2], ['ميشلان', 'XLine', 2.4, 2]];
  // المقاس، الطلب عليه، السعر الأساسي، الكمية اليوم لكل ماركة (null = ما بنبيعها)، المستعمل
  const SIZES = [
    ['385/65/22.5', 10, 170, [9, 148, 62, 47], 44],
    ['315/80/22.5', 10, 165, [172, 6, 71, 39], 52],
    ['315/70/22.5', 8, 160, [138, 117, 54, 33], 2],
    ['315/60/22.5', 6, 160, [121, 93, 41, 28], 31],
    ['295/80/22.5', 3, 150, [88, 62, 24, null], 23],
    ['295/60/22.5', 2, 150, [54, 41, 0, null], 14],
    ['275/70/22.5', 2, 140, [66, 48, null, null], 17],
    ['385/55/22.5', 2, 175, [58, 39, 18, null], 12],
    ['265/70/19.5', 1, 120, [46, 33, null, null], 9],
    ['245/70/19.5', 1, 110, [42, 28, null, null], 11],
    ['235/75/17.5', 2, 95, [71, 45, null, null], 16],
    ['215/75/17.5', 2, 85, [77, 52, null, null], 19],
  ];
  const G1 = 'قطع وبراغي', G2 = 'زيوت وبطاريات';
  // الاسم، المجموعة، السعر، الكلفة، الحد الأدنى، الكمية اليوم، الطلب، أكثر كمية بالبيعة
  const PARTS = [
    ['برغي جنط', G1, 1.5, 0.8, 100, 34, 4, 8],
    ['صمولة جنط', G1, 0.75, 0.35, 100, 260, 3, 8],
    ['نبل هواء', G1, 2, 0.9, 40, 118, 3, 4],
    ['غطا نبل', G1, 0.25, 0.08, 50, 190, 1, 8],
    ['رقعة 110', G1, 2, 0.9, 40, 12, 0, 1],
    ['جنط 22.5', G1, 75, 58, 8, 26, 1, 2],
    ['لمبة H7', G1, 3, 1.4, 30, 64, 3, 2],
    ['فلتر ديزل', G1, 8, 5, 15, 41, 2, 1],
    ['زيت هيدروليك 20 لتر', G2, 45, 36, 6, 17, 1, 1],
    ['زيت فرامل', G2, 4, 2.4, 20, 52, 1, 2],
    ['بطارية 225 أمبير', G2, 180, 150, 6, 4, 2, 2],
    ['بطارية 150 أمبير', G2, 125, 102, 6, 13, 1, 2],
  ];
  const SERVICES = [['بنشر', 5, [['رقعة 110', 1]]], ['فك وتركيب', 3], ['ميكانيك', 20]];

  const CUSTOMERS = [
    ['شركة نقل الشمال', 640], ['شركة نقل الجنوب', 1180], ['مؤسسة شحن الوسط', 0],
    ['شركة باصات الشرق', 420], ['شركة خلاطات الباطون', 905], ['مصنع الطوب', 0],
  ];
  const DRIVERS = ['سائق 1', 'سائق 2', 'سائق 3', 'سائق 4', 'سائق 5'];

  function seed(now) {
    const s = S.empty();
    const r = rng(20270101);
    const int = (a, b) => a + Math.floor(r() * (b - a + 1));
    const pick = (a) => a[int(0, a.length - 1)];
    const wpick = (arr) => { let t = r() * arr.reduce((x, y) => x + y.w, 0); for (const x of arr) if ((t -= x.w) <= 0) return x; return arr[arr.length - 1]; };
    const today = S.startOfDay(now);
    const H = 3600000;
    const begin = S.monthStart(now, -3);
    const DAYS = Math.round((today - begin) / S.DAY);

    // ---------- الأصناف ----------
    const final = {};
    const put = (it, qty) => { s.items.push(it); if (qty !== undefined) final[it.id] = qty; };
    SIZES.forEach(([size, w, base, qty, used], i) => {
      const min = w >= 6 ? 30 : 8;
      BRANDS.forEach(([brand, code, k, bw], j) => {
        if (qty[j] === null) return;
        const price = Math.round((base * k) / 5) * 5;
        put({ id: `n${i}${j}`, kind: 'new', size, brand, code, name: `${brand} ${code} ${size}`, price: jd(price), cost: jd(Math.round(price * 0.85)), min: k > 1 ? Math.round(min / 2) : min, w: w * bw }, qty[j]);
      });
      const up = Math.round((base * 0.38) / 5) * 5;
      put({ id: `u${i}`, kind: 'used', size, name: `مستعمل ${size}`, price: jd(up), cost: jd(Math.round(up * 0.6)), min: w >= 6 ? 8 : 4, w: w * 2 }, used);
    });
    PARTS.forEach(([name, group, price, cost, min, qty, w, max], i) => put({ id: `p${i}`, kind: 'part', group, name, price: jd(price), cost: jd(cost), min, w, max }, qty));
    SERVICES.forEach(([name, price, uses], i) => put({
      id: `s${i}`, kind: 'service', name, price: jd(price), cost: 0, min: 0,
      uses: (uses || []).map(([n, q]) => ({ itemId: s.items.find((x) => x.name === n).id, qty: q })),
    }));
    CUSTOMERS.forEach(([name, opening], i) => s.customers.push({ id: `co${i}`, name, opening: jd(opening) }));

    const tires = s.items.filter((i) => i.kind === 'new' || i.kind === 'used');
    const parts = s.items.filter((i) => i.kind === 'part' && i.w);
    const price = (id) => S.item(s, id).price;
    const hour = (ts) => new Date(ts).getHours();
    const onDuty = (ts) => hour(ts) >= 8 && hour(ts) < 17;
    const seller = (ts) => (onDuty(ts) ? 'accountant' : hour(ts) >= 17 ? 'seller1' : 'seller2');

    // ---------- المبيعات ----------
    const sales = [];
    function sale(ts) {
      const lines = [];
      const add = (id, qty) => lines.push({ itemId: id, qty, price: price(id) });
      const addPart = () => { const p = wpick(parts); add(p.id, int(1, p.max)); };
      const k = r();
      if (k < 0.58) {
        const t = wpick(tires); const q = pick([1, 1, 2, 2, 2, 4]);
        add(t.id, q);
        if (r() < 0.65) add('s1', q);
        if (r() < 0.2) addPart();
      } else if (k < 0.8) { add('s0', int(1, 2)); if (r() < 0.5) add('s1', 1); }
      else if (k < 0.87) { add('s2', 1); addPart(); }
      else addPart();
      const co = r() < 0.5 ? pick(s.customers) : null;
      const pay = co && r() < 0.9 ? 'debt' : 'cash';
      const d = { customerId: co && co.id, lines, pay, plate: co ? String(int(50000, 89999)) : '', driver: co ? pick(DRIVERS) : '' };
      sales.push({ ts, by: seller(ts), d });
    }
    for (let d = DAYS; d >= 1; d--) {
      const day = S.addDays(today, -d);
      for (let i = int(9, 14); i > 0; i--) sale(day + Math.floor(r() * (S.nextDay(day) - day)));
    }
    // اليوم: موزّعة من نص الليل لحد هلأ.
    const passed = Math.max(0, now - today);
    const n = Math.max(6, Math.round((12 * passed) / S.DAY));
    for (let i = 0; i < n; i++) sale(today + Math.floor((passed * (i + r())) / n));
    // حالتين من دفتر المحل: بيعة بدون سعر، وزبون دفع جزء وضل عليه باقي. حطيناهم بآخر الليل.
    const late = S.addDays(today, -1);
    sales.push({ ts: late + 21.3 * H, by: 'seller1', d: { customerId: 'co1', driver: 'سائق 2', plate: '64210', pay: 'debt', lines: [{ itemId: 'n03', qty: 2, price: null }, { itemId: 's1', qty: 2, price: price('s1') }] } });
    sales.push({ ts: late + 22.6 * H, by: 'seller1', d: { name: 'زبون على الحساب 1', driver: '', plate: '71855', pay: 'debt', paidNow: jd(250), lines: [{ itemId: 'n11', qty: 4, price: price('n11') }, { itemId: 's1', qty: 4, price: price('s1') }] } });

    // ---------- باقي الأحداث ----------
    const events = [];
    const at = (ts, by, fn) => { if (ts <= now) events.push({ ts, fn: () => fn({ ts, by }) }); };
    // الاستهلاك لكل صنف: البيع، واللي بتستهلكه الخدمات.
    const uses = {};
    const use = (id, ts, q) => (uses[id] = uses[id] || []).push({ ts, q: -q });
    for (const v of sales) if (v.ts <= now) for (const l of v.d.lines) {
      const it = S.item(s, l.itemId);
      if (it.kind !== 'service') use(it.id, v.ts, l.qty);
      for (const u of it.uses || []) use(u.itemId, v.ts, u.qty * l.qty);
    }
    // كل شهر بيوصل بدل اللي انباع بالشهر اللي قبله. ورصيد البداية محسوب بالعكس عشان نوصل لكمية اليوم.
    Object.keys(final).forEach((id, n) => {
      const out = uses[id] || [];
      const rec = [];
      for (let m = -2; m <= 0; m++) {
        const ts = S.monthStart(now, m) + (2 + (n % 9)) * S.DAY + 11 * H;
        const q = -out.filter((x) => x.ts >= S.monthStart(now, m - 1) && x.ts < S.monthStart(now, m)).reduce((t, x) => t + x.q, 0);
        if (q && ts <= now) rec.push({ ts, q });
      }
      const opening = () => final[id] - out.concat(rec).reduce((t, x) => t + x.q, 0);
      const lowest = () => { let t = opening(); let low = t; for (const x of out.concat(rec).sort((p, q) => p.ts - q.ts)) low = Math.min(low, t += x.q); return low; };
      while (rec.length && lowest() < 0) { const last = rec[rec.length - 1]; last.q -= Math.min(last.q, -lowest()); if (!last.q) rec.pop(); }
      const q0 = opening();
      if (q0) s.moves.push({ id: 'm' + s.ids++, ts: begin - 1, by: 'accountant', itemId: id, qty: q0, type: 'opening', ref: null, note: 'رصيد أول المدة' });
      for (const x of rec) at(x.ts, 'accountant', (c) => S.addStock(s, { itemId: id, qty: x.q, pay: 'debt', note: 'استلام من المورّد' }, c));
    });
    for (const v of sales) at(v.ts, v.by, (c) => S.addInvoice(s, v.d, c));

    // المحاسب كل يوم الصبح بيراجع شغل الليل. اللي بعد آخر دوام إله بيضل متراكم.
    for (let d = DAYS - 1; d >= 1; d--) {
      at(S.addDays(today, -d) + 8.5 * H, 'accountant', (c) => {
        const p = S.pending(s);
        for (const v of p) { v.status = 'approved'; v.reviewedBy = 'accountant'; }
        if (p.length) s.log.push({ ts: c.ts, by: 'accountant', text: `راجع ${p.length} فواتير من الليل` });
      });
    }

    s.customers.slice().forEach((co, i) => {
      for (let d = DAYS - 4 - i; d > 1; d -= 7 + i) {
        at(S.addDays(today, -d) + (10 + i * 0.7) * H, 'accountant', (c) => {
          const amount = Math.floor((S.balance(s, co.id) * 0.75) / 5000) * 5000;
          if (amount < 50000) return;
          const cheque = (d + i) % 3 === 0;
          S.addPayment(s, { customerId: co.id, amount, method: cheque ? 'cheque' : 'cash', cheque: { no: String(int(100200, 999800)), due: S.addDays(S.startOfDay(c.ts), int(18, 40)) } }, c);
        });
      }
    });

    // المورّدين: كل شهر شيكين على بضاعة الشهر، والباقي بيضل علينا.
    const OWED = jd(64000);
    let no = 4400;
    const pay = (c, party, amount, due) => S.paySupplier(s, { party, amount, method: 'cheque', cheque: { no: String(++no), due } }, c);
    for (let m = -3; m <= 0; m++) at(S.monthStart(now, m) + 14 * S.DAY + 12 * H, 'accountant', (c) => {
      const bought = m === -3 ? OWED : s.purchases.filter((x) => x.ts >= S.monthStart(now, m) && x.ts < c.ts).reduce((t, x) => t + x.amount, 0);
      const part = (k) => Math.floor((bought * k) / 50000) * 50000;
      if (part(0.4) > 0) { pay(c, 'مورّد إطارات 1', part(0.45), S.addDays(S.startOfDay(c.ts), 20)); pay(c, 'مورّد إطارات 2', part(0.4), S.addDays(S.startOfDay(c.ts), 40)); }
    });
    at(S.addDays(today, -6) + 12 * H, 'accountant', (c) => { pay(c, 'مورّد القطع', jd(310), S.addDays(today, 3)); pay(c, 'مورّد بطاريات', jd(1250), S.addDays(today, 1)); });

    // مصاريف ثابتة كل شهر، ومصاريف يومية صغيرة.
    for (let m = -3; m <= 0; m++) {
      const d = (n, h) => S.monthStart(now, m) + (n - 1) * S.DAY + h * H;
      at(d(3, 12), 'accountant', (c) => S.addExpense(s, { amount: jd(900), note: 'إيجار المحل', cat: 'إيجار', method: 'cheque', cheque: { no: String(++no), due: S.addDays(S.startOfDay(c.ts), 7) } }, c));
      at(d(12, 11), 'accountant', (c) => S.addExpense(s, { amount: jd(int(190, 270)), note: 'كهرباء ومي', cat: 'كهرباء ومي' }, c));
      at(d(20, 15), 'owner', (c) => S.addExpense(s, { amount: jd(4000), note: 'سحب الشركاء', cat: S.DRAW }, c));
      at(d(28, 16), 'accountant', (c) => S.addExpense(s, { amount: jd(2850), note: 'رواتب الشهر', cat: 'رواتب' }, c));
    }
    const notes = [['قهوة وضيافة', 2, 6, 'ضيافة'], ['بنزين', 10, 20, 'بنزين ونقل'], ['مواد تنظيف', 3, 8, 'غير هيك'], ['صيانة كمبريسر', 15, 45, 'صيانة'], ['أكل للعمال', 6, 14, 'ضيافة']];
    for (let d = DAYS; d >= 1; d--) for (let i = int(1, 2); i > 0; i--) {
      const [note, a, b, cat] = pick(notes);
      at(S.addDays(today, -d) + int(9, 16) * H, 'accountant', (c) => S.addExpense(s, { amount: jd(int(a, b)), note, cat }, c));
    }
    at(today + Math.floor(passed * 0.6), 'owner', (c) => S.addExpense(s, { amount: jd(6), note: 'قهوة وضيافة', cat: 'ضيافة' }, c));
    // الشيكات بتنصرف بيومها.
    for (let d = DAYS - 1; d >= 0; d--) at(S.addDays(today, -d) + 10 * H, 'accountant', (c) => {
      for (const x of s.cheques) if (x.status === 'pending' && x.due <= c.ts) S.clearCheque(s, x.id, c);
    });

    s.settings = { startTs: begin, cash: 0, equipment: jd(9000), payables: OWED };
    const poolAt = (t) => S.cashPool({ ...s, invoices: s.invoices.filter((x) => x.ts < t), payments: s.payments.filter((x) => x.ts < t), expenses: s.expenses.filter((x) => x.ts < t), supplierPays: [], purchases: [], cheques: s.cheques.filter((x) => x.clearedAt && x.clearedAt < t) });
    let low = 0;
    events.sort((a, b) => a.ts - b.ts).forEach((e) => e.fn());
    // كاش البداية بيكفّي عشان الصندوق والبنك ما ينزلوا تحت الصفر بأي يوم.
    for (let d = DAYS; d >= 0; d--) low = Math.min(low, poolAt(S.addDays(today, 1 - d)));
    s.settings.cash = Math.max(jd(10000), Math.ceil((jd(6000) - low) / jd(1000)) * jd(1000));

    // الفوترة: القديم مفوتر إلا كم وحدة منسية، وآخر يومين لسا.
    const cut = S.addDays(today, -2);
    for (const v of s.invoices) if (v.status === 'approved' && v.ts < cut && r() > 0.02) v.einvoiced = true;
    for (const it of s.items) { delete it.w; delete it.max; }

    s.log = s.log.filter((x) => x.ts >= S.addDays(today, -7)); // السجل القديم بيكبّر الملف على الفاضي
    s.seededAt = now; s.touched = false;
    return s;
  }

  return { seed };
});
