// تشغيل: node tests/run.js
const assert = require('assert');
const S = require('../js/store.js');
const { seed } = require('../js/seed.js');
const Bot = require('../js/bot.js');

const NOW = new Date(2027, 0, 1, 15, 0).getTime();
const jd = S.jd;
const as = (by, ts = NOW) => ({ by, ts });
let ok = 0, bad = 0;
const test = (name, fn) => { try { fn(); ok++; } catch (e) { bad++; console.log('✗', name, '\n  ', e.message); } };
const throws = (fn, re) => assert.throws(fn, (e) => e.user === true && re.test(e.message));

function small() {
  const s = S.empty();
  s.items.push(
    { id: 't', kind: 'new', size: '315/80/22.5', brand: 'دبل كوين', name: 'دبل كوين 680 315/80/22.5', price: jd(150), cost: jd(120), min: 5 },
    { id: 'patch', kind: 'part', name: 'رقعة 110', price: jd(2), cost: jd(1), min: 5 },
    { id: 'fix', kind: 'service', name: 'بنشر', price: jd(5), cost: 0, min: 0, uses: [{ itemId: 'patch', qty: 1 }] },
  );
  s.customers.push({ id: 'c', name: 'شركة نقل الشمال', opening: 0 });
  S.addStock(s, { itemId: 't', qty: 10 }, as('owner', NOW - 9e7));
  S.addStock(s, { itemId: 'patch', qty: 10 }, as('owner', NOW - 9e7));
  return s;
}
const line = (itemId, qty, price) => ({ itemId, qty, price });

test('بيعة البائع بتنقّص المخزون وبتستنى مراجعة', () => {
  const s = small();
  const v = S.addInvoice(s, { lines: [line('t', 2, jd(150)), line('fix', 3, jd(5))], pay: 'cash' }, as('seller1'));
  assert.equal(v.total, jd(315)); assert.equal(v.status, 'pending');
  assert.equal(S.stockOf(s, 't'), 8); assert.equal(S.stockOf(s, 'patch'), 7);
  S.reviewInvoice(s, v.id, as('accountant')); assert.equal(v.status, 'approved');
});
test('فاتورة المحاسب معتمدة مباشرة', () => assert.equal(S.addInvoice(small(), { lines: [line('t', 1, jd(150))], pay: 'cash' }, as('accountant')).status, 'approved'));
test('الإلغاء بيرجّع المخزون والدين وما بيحذف الفاتورة', () => {
  const s = small();
  const v = S.addInvoice(s, { lines: [line('t', 4, jd(150))], pay: 'debt', customerId: 'c', paidNow: jd(100) }, as('seller1'));
  assert.equal(S.balance(s, 'c'), jd(500));
  S.cancelInvoice(s, v.id, 'غلط', as('accountant'));
  assert.equal(S.stockOf(s, 't'), 10); assert.equal(S.balance(s, 'c'), 0); assert.equal(s.invoices.length, 1);
  const r = S.summary(s, S.startOfDay(NOW), NOW + 1); assert.equal(r.total, 0); assert.equal(r.drawer, 0);
  throws(() => S.cancelInvoice(s, v.id, '', as('accountant')), /ملغية/);
});
test('دفع جزء: الباقي دين والكاش بالصندوق', () => {
  const s = small();
  S.addInvoice(s, { lines: [line('t', 4, jd(150))], pay: 'debt', name: 'زبون جديد', paidNow: jd(210) }, as('seller1'));
  const r = S.summary(s, S.startOfDay(NOW), NOW + 1);
  assert.equal(r.debt, jd(390)); assert.equal(r.drawer, jd(210)); assert.equal(S.debts(s)[0].customer.name, 'زبون جديد');
});
test('بيعة بدون سعر: على الحساب بس، والمحاسب بيكمّلها', () => {
  const s = small();
  throws(() => S.addInvoice(s, { lines: [line('t', 1, null)], pay: 'cash' }, as('seller1')), /حط سعر/);
  const v = S.addInvoice(s, { lines: [line('t', 2, null)], pay: 'debt', customerId: 'c' }, as('seller1'));
  throws(() => S.reviewInvoice(s, v.id, as('accountant')), /السعر الناقص/);
  S.setPrices(s, v.id, [jd(140)], as('accountant')); S.reviewInvoice(s, v.id, as('accountant'));
  assert.equal(S.balance(s, 'c'), jd(280));
});
test('البيع أكثر من الموجود بيتسجّل وبيتعلّم', () => {
  const s = small();
  const v = S.addInvoice(s, { lines: [line('t', 12, jd(150))], pay: 'cash' }, as('seller1'));
  assert.deepEqual(v.short.map((x) => [x.need, x.have]), [[12, 10]]); assert.equal(S.stockOf(s, 't'), -2);
});
test('الجرد بيسجّل الفرق كحركة', () => {
  const s = small();
  assert.equal(S.countStock(s, { itemId: 't', counted: 7 }, as('accountant')), -3);
  assert.equal(S.stockOf(s, 't'), 7); assert.equal(s.moves.at(-1).type, 'count');
});
test('الصلاحيات', () => {
  const s = small();
  const v = S.addInvoice(s, { lines: [line('t', 1, jd(150))], pay: 'cash' }, as('seller1'));
  throws(() => S.reviewInvoice(s, v.id, as('seller1')), /صلاحيتك/);
  throws(() => S.addStock(s, { itemId: 't', qty: 1 }, as('seller1')), /صلاحيتك/);
  throws(() => S.addInvoice(s, { lines: [line('t', 1, 1)], pay: 'cash' }, as('partner')), /صلاحيتك/);
  throws(() => S.addExpense(s, { amount: 1, note: 'x' }, as('partner')), /صلاحيتك/);
});
test('الفاتورة المفوترة ما بتنلغى', () => {
  const s = small();
  const v = S.addInvoice(s, { lines: [line('t', 1, jd(150))], pay: 'cash' }, as('accountant'));
  S.markEinvoiced(s, v.id, as('accountant')); throws(() => S.cancelInvoice(s, v.id, '', as('owner')), /مفوترة/);
});
test('الشيكات والدفعات', () => {
  const s = small();
  throws(() => S.addInvoice(s, { lines: [line('t', 1, jd(150))], pay: 'cheque', name: 'أ' }, as('seller1')), /رقم الشيك/);
  S.addInvoice(s, { lines: [line('t', 2, jd(150))], pay: 'debt', customerId: 'c' }, as('accountant'));
  throws(() => S.addPayment(s, { customerId: 'c', amount: jd(301), method: 'cash' }, as('accountant')), /أكثر/);
  S.addPayment(s, { customerId: 'c', amount: jd(200), method: 'cheque', cheque: { no: '1', due: NOW + S.DAY } }, as('accountant'));
  assert.equal(S.balance(s, 'c'), jd(100)); assert.equal(S.chequesDue(s, NOW, 7).length, 1);
  S.clearCheque(s, s.cheques[0].id, as('accountant')); assert.equal(S.chequesDue(s, NOW, 7).length, 0);
  assert.equal(S.statement(s, 'c', 0).closing, jd(100));
});
test('مدخلات غلط ما بتغيّر إشي', () => {
  const s = small(); const before = JSON.stringify(s);
  for (const d of [{ lines: [], pay: 'cash' }, { lines: [line('t', 0, 1)], pay: 'cash' }, { lines: [line('t', 1.5, 1)], pay: 'cash' }, { lines: [line('t', 1, -5)], pay: 'cash' }, { lines: [line('t', 1, NaN)], pay: 'cash' }, { lines: [line('t', 1, 1)], pay: 'debt' }, { lines: [line('t', 1, jd(5))], pay: 'debt', name: 'س', paidNow: jd(9) }, { lines: [line('zz', 1, 1)], pay: 'cash' }]) {
    throws(() => S.addInvoice(s, d, as('seller1')), /./);
  }
  assert.equal(JSON.stringify(s), before);
});

// ---------- الأرباح ورأس المال ----------
const balanced = (s, now, tag) => { const c = S.capital(s, now); assert.equal(c.total, c.opening + c.net - c.draws, 'رأس المال مش مطابق ' + (tag || '')); return c; };
test('صافي الربح = المبيعات - الكلفة - المصاريف، والسحب مش مصروف', () => {
  const s = small(); const now = NOW + 1;
  S.addInvoice(s, { lines: [line('t', 2, jd(150)), line('fix', 1, jd(5))], pay: 'cash' }, as('accountant'));
  S.addExpense(s, { amount: jd(20), note: 'بنزين', cat: 'بنزين ونقل' }, as('accountant'));
  S.addExpense(s, { amount: jd(30), note: 'سحب', cat: S.DRAW }, as('owner'));
  const r = S.summary(s, S.monthStart(NOW), now);
  assert.equal(r.gross, jd(305 - 241)); assert.equal(r.profit, jd(44)); assert.equal(r.draws, jd(30)); assert.equal(r.expenses, jd(20)); assert.equal(r.drawer, jd(255));
  balanced(s, now);
});
test('رأس المال بيضل مطابق بعد 400 عملية عشوائية', () => {
  const s = small(); let x = 7; const r = (n) => (x = (x * 1103515245 + 12345) % 2147483648) % n; const A = (ts) => as('accountant', ts);
  S.setOpening(s, { cash: jd(5000), equipment: jd(900), payables: jd(700) }, A(NOW));
  for (let i = 0; i < 400; i++) {
    const c = A(NOW + i * 1000); const cheque = { no: String(i), due: NOW + S.DAY }; const method = r(2) ? 'cheque' : 'cash';
    const ops = [
      () => S.addInvoice(s, { lines: [line(['t', 'patch', 'fix'][r(3)], 1 + r(4), jd(r(200)))], pay: ['cash', 'debt', 'cheque'][r(3)], name: 'زبون ' + r(4), cheque }, r(2) ? c : as('seller1', c.ts)),
      () => S.addInvoice(s, { lines: [line('t', 2, jd(100))], pay: 'debt', customerId: 'c', paidNow: jd(r(199)) }, c),
      () => S.addInvoice(s, { lines: [line('t', 1, null)], pay: 'debt', customerId: 'c' }, as('seller1', c.ts)),
      () => { const v = S.pending(s).find(S.isUnpriced); if (v) S.setPrices(s, v.id, v.lines.map(() => jd(140)), c); },
      () => S.cancelInvoice(s, s.invoices[r(s.invoices.length)].id, '', c), () => S.addStock(s, { itemId: 't', qty: 1 + r(9), pay: r(2) ? 'cash' : 'debt' }, c),
      () => S.countStock(s, { itemId: 't', counted: r(30) }, c), () => S.addExpense(s, { amount: jd(1 + r(50)), note: 'x', cat: r(3) ? 'صيانة' : S.DRAW, method, cheque }, c),
      () => S.paySupplier(s, { party: 'م', amount: jd(1 + r(90)), method, cheque }, c), () => { const q = s.cheques.find((z) => z.status === 'pending'); if (q) S.clearCheque(s, q.id, c); },
      () => S.addPayment(s, { customerId: 'c', amount: jd(1 + r(60)), method, cheque }, c),
      () => S.addItem(s, { name: 'ص' + i, price: jd(2), cost: jd(1), min: 1, opening: r(20) }, c),
    ];
    try { ops[r(ops.length)](); } catch (e) { if (!e.user) throw e; }
    balanced(s, NOW + 1e9, 'بعد العملية ' + i);
  }
  assert(s.invoices.length > 80);
});
test('شيك لمورّد: بينقص اللي علينا، ورأس المال ما بيتغيّر', () => {
  const s = small(); const a = S.capital(s, NOW + 1); assert.equal(a.payables, jd(1210));
  S.paySupplier(s, { party: 'م', amount: jd(200), method: 'cheque', cheque: { no: '1', due: NOW } }, as('accountant'));
  const b = S.capital(s, NOW + 1); assert.equal(b.payables, jd(1010)); assert.equal(b.chequesOut, jd(200)); assert.equal(a.total, b.total);
  throws(() => S.paySupplier(s, { party: 'م', amount: jd(5), method: 'cheque', cheque: {} }, as('accountant')), /رقم الشيك/);
  throws(() => S.paySupplier(s, { party: 'م', amount: jd(5) }, as('partner')), /صلاحيتك/);
});
test('بيانات النسخة الأولى بتتحوّل وبتضل مطابقة', () => {
  const s = small(); S.addInvoice(s, { lines: [line('t', 2, jd(150))], pay: 'cash' }, as('accountant'));
  s.cheques.push({ id: 'z', ts: NOW, by: 'accountant', dir: 'out', party: 'م', amount: jd(50), no: '1', due: NOW, status: 'pending' }); s.expenses.push({ id: 'e', ts: NOW, by: 'accountant', amount: jd(3), note: 'قهوة' });
  s.v = 1; delete s.purchases; delete s.supplierPays; delete s.settings; s.seededAt = NOW;
  S.migrate(s); assert.equal(s.v, 2); balanced(s, NOW + 1); assert.equal(s.invoices.length, 1); assert.equal(S.summary(s, 0, NOW + 1).expenses, jd(3)); assert(S.months(s, NOW).length >= 1);
});

// ---------- البيانات الوهمية، بأوقات مختلفة من اليوم ----------
for (const now of [NOW, new Date(2027, 0, 5, 0, 1).getTime(), new Date(2027, 2, 1, 3, 30).getTime(), new Date(2028, 1, 29, 23, 59).getTime()]) {
  test('البيانات الوهمية سليمة ' + new Date(now).toISOString(), () => {
    const s = seed(now); const t = S.tireTotals(s);
    assert(t.new + t.used >= 2000 && t.new + t.used <= 3000, 'عدد الإطارات');
    assert(Object.values(S.stockMap(s)).every((n) => n >= 0)); assert(s.invoices.every((v) => v.ts <= now && !v.short.length));
    const run = {}; for (const m of s.moves.slice().sort((a, b) => a.ts - b.ts)) { run[m.itemId] = (run[m.itemId] || 0) + m.qty; assert(run[m.itemId] >= 0, 'مخزون سالب'); }
    assert(S.pending(s).length >= 5); assert(S.pending(s).some(S.isUnpriced)); assert(S.lowStock(s, now).length >= 5);
    assert(S.summary(s, S.startOfDay(now), now + 1).count >= 6); assert(s.customers.every((c) => S.balance(s, c.id) >= 0));
    assert.equal(new Set(s.invoices.map((v) => v.no)).size, s.invoices.length);
    balanced(s, now); const ms = S.months(s, now); assert.equal(ms.length, 4); assert(ms.slice(0, 3).every((m) => m.profit > 0 && m.expenses > 0));
    assert.equal(ms.reduce((a, m) => a + m.profit, 0), S.capital(s, now).net); assert(S.capital(s, now).cash > 0); assert(S.chequesDue(s, now, 7).length >= 2);
    assert(JSON.stringify(s).length < 2e6, 'حجم البيانات');
    for (const v of s.invoices) assert.equal(v.total, v.lines.reduce((a, l) => a + l.qty * (l.price || 0), 0));
  });
}

// ---------- التشات ----------
const world = seed(NOW);
const CASES = [
  ['أنا شو ناقصني', 'low'], ['شو ناقصني؟', 'low'], ['شو أجيب للمحل', 'low'], ['شو لازم اشتري', 'low'],
  ['أنا هون شو اليوم شو بعت', 'sold'], ['شو بعنا امبارح', 'sold'], ['كم بعت ٣١٥/٨٠ هالأسبوع', 'sold'], ['المبيعات', 'sold'],
  ['أعطيني جرد اليوم', 'close'], ['ملخص اليوم', 'close'], ['جرد امبارح', 'close'],
  ['أنا شو عملت اليوم', 'did'], ['شو عملت', 'did'], ['ايش سويت اليوم', 'did'],
  ['كم ضايل ٣١٥/٨٠', 'stock'], ['قديش في 385', 'stock'], ['كم برغي عندي', 'stock'], ['البراغي', 'stock'], ['كم كوشوك عندنا', 'stock'], ['في بطاريات؟', 'stock'], ['كم باقي ميشلان', 'stock'], ['كم مستعمل عندي', 'stock'],
  ['مين عليه دين', 'debts'], ['كم على شركة نقل الشمال', 'debts'], ['حساب مصنع الطوب', 'debts'],
  ['شو الشكات القريبة', 'cheques'], ['الشيكات', 'cheques'], ['كم ربحنا اليوم', 'profit'], ['صافي الأرباح هالشهر', 'profit'], ['كم ربحنا الشهر الماضي', 'profit'], ['كم رأس المال', 'capital'], ['كم راس مالنا', 'capital'], ['كم علينا للموردين', 'payables'], ['كم علينا', 'payables'], ['المصاريف هالشهر', 'expenses'], ['كم كاش بالصندوق', 'drawer'],
  ['شو الفواتير المتراكمة', 'pending'], ['شو الفواتير اللي ما تفوترت', 'einvoice'], ['شو أكثر إشي بينباع', 'top'], ['مرحبا', 'hello'],
  ['شو رأيك بالطقس', 'unknown'], ['', 'unknown'], ['؟؟؟', 'unknown'],
];
for (const [q, intent] of CASES) test('تشات: ' + q, () => assert.equal(Bot.answer(world, q, as('owner')).intent, intent));
test('تشات: أرقامه نفس أرقام النظام', () => {
  const st = S.stockMap(world);
  const want = world.items.filter((i) => i.size && i.size.startsWith('315/80')).reduce((a, i) => a + st[i.id], 0);
  assert(Bot.answer(world, 'كم ضايل ٣١٥/٨٠', as('seller1')).text.includes(String(want)));
  assert.equal(Bot.answer(world, 'كم برغي عندي', as('owner')).text, 'ضايل 34 من برغي جنط.');
  assert.equal(Bot.answer(world, 'كم زيت فرامل', as('owner')).text, 'ضايل 52 من زيت فرامل.');
});
test('تشات: البائع ما بيشوف الفلوس', () => {
  for (const q of ['مين عليه دين', 'كم رأس المال', 'كم علينا', 'كم ربحنا', 'جرد اليوم', 'الشيكات', 'كم على مصنع الطوب']) assert.equal(Bot.answer(world, q, as('seller1')).intent, 'denied', q);
});
test('تشات: كل الأسئلة الجاهزة بتشتغل', () => { for (const u of S.USERS) for (const q of Bot.chips(u.id)) assert(!['unknown', 'denied'].includes(Bot.answer(world, q, as(u.id)).intent), u.id + ' ' + q); });
test('تشات: السؤال ما بيغيّر البيانات', () => { const b = JSON.stringify(world); CASES.forEach(([q]) => Bot.answer(world, q, as('owner'))); assert.equal(JSON.stringify(world), b); });

console.log(`${ok} نجح، ${bad} فشل`);
process.exit(bad ? 1 : 0);
