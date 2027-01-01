// التشات: قواعد وكلمات مفتاحية بس، بدون أي ذكاء اصطناعي.
// بيفهم نوع السؤال، بينادي نفس دوال store.js، وبيرجّع جواب جاهز. ما بيخترع أرقام.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./store.js'));
  else root.Bot = factory(root.Store);
})(this, function (S) {
  'use strict';

  // توحيد الكتابة: أرقام عربية، همزات، تاء مربوطة، تشكيل.
  function norm(t) {
    return String(t)
      .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .toLowerCase().replace(/[^\p{L}\p{N}/.]+/gu, ' ').trim();
  }

  const WORKER_CHIPS = ['شو عملت اليوم؟', 'شو بعت اليوم؟', 'شو ناقصني؟', 'كم ضايل 315/80؟'];
  const FULL_CHIPS = ['أعطيني جرد اليوم', 'شو ناقصني؟', 'شو بعنا اليوم؟', 'شو عملت اليوم؟', 'مين عليه دين؟', 'شو الشيكات القريبة؟', 'كم ربحنا الشهر الماضي؟', 'كم رأس المال؟', 'كم ضايل 315/80؟'];
  const chips = (user) => (S.can(user, 'viewMoney') ? FULL_CHIPS : WORKER_CHIPS);

  function period(q, now) {
    const t = S.startOfDay(now);
    if (/مبارح|امس/.test(q)) return { from: S.addDays(t, -1), to: t, label: 'امبارح' };
    if (/اسبوع/.test(q)) return { from: S.addDays(t, -6), to: now + 1, label: 'آخر 7 أيام' };
    if (/شهر (الماضي|الفايت|اللي (فات|قبل))/.test(q)) return { from: S.monthStart(now, -1), to: S.monthStart(now), label: 'الشهر الماضي' };
    if (/شهر/.test(q)) return { from: S.monthStart(now), to: now + 1, label: 'هالشهر' };
    return { from: t, to: now + 1, label: 'اليوم' };
  }

  // بيلاقي الأصناف المذكورة بالسؤال: مقاس (315/80 أو 315)، ماركة، أو اسم قطعة.
  function findItems(s, q) {
    const sz = q.match(/(?<!\d)(\d{3})(?:\s*[/ ]\s*(\d{2})(?!\d))?(?!\d)/);
    const words = q.split(' ');
    const has = (w) => words.some((x) => x === w || x === 'ال' + w || x === 'لل' + w);
    const brands = [...new Set(s.items.filter((i) => i.brand).map((i) => i.brand))].filter((b) => q.includes(norm(b)));
    const used = /مستعمل/.test(q);
    let tires = [];
    if (sz) {
      const prefix = sz[1] + (sz[2] ? '/' + sz[2] : '');
      tires = s.items.filter((i) => i.size && i.size.startsWith(prefix));
    }
    if (brands.length) tires = (tires.length ? tires : s.items.filter((i) => i.size)).filter((i) => brands.includes(i.brand));
    if (used) tires = (tires.length ? tires : s.items.filter((i) => i.size)).filter((i) => i.kind === 'used');
    if (tires.length) return tires;

    const ALIAS = { براغي: 'برغي', صواميل: 'صموله', رقع: 'رقعه', جنوط: 'جنط', جنطات: 'جنط', لمبات: 'لمبه', لمض: 'لمبه', فلاتر: 'فلتر', زيوت: 'زيت', بطاريات: 'بطاريه', نبال: 'نبل', بلف: 'نبل', بلوف: 'نبل' };
    const keys = words.map((w) => w.replace(/^ال(?=.{3})/, '')).map((w) => ALIAS[w] || w);
    const parts = s.items.filter((i) => i.kind === 'part');
    const first = parts.filter((i) => keys.includes(norm(i.name).split(' ')[0]));
    if (!first.length) return [];
    // إذا ذكر تفاصيل أكثر (زي "زيت فرامل") منضيّق عليها.
    const score = (i) => norm(i.name).split(' ').filter((w) => keys.includes(w) || has(w)).length;
    const best = Math.max(...first.map(score));
    return first.filter((i) => score(i) === best);
  }

  function findCustomer(s, q) {
    const skip = /^(شركه|موسسه|مصنع|زبون|نقل|شحن|علي|الحساب)$/;
    return s.customers.find((c) => q.includes(norm(c.name)))
      || s.customers.find((c) => norm(c.name).split(' ').some((w) => w.length > 2 && !skip.test(w) && q.split(' ').includes(w)));
  }

  const row = (label, value, tone) => ({ label, value: String(value), tone: tone || '' });
  const date = (ts) => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'numeric' });
  const time = (ts) => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const M = S.jdText;
  const cut = (rows, n, what) => (rows.length > n ? rows.slice(0, n).concat(row(`و${rows.length - n} ${what} غيرهم`, '')) : rows);

  const INTENTS = [
    ['einvoice', /فوتر|مفوتر|ضريب/],
    ['cheques', /شيك|شكات|شيكات/],
    ['capital', /راس ?(ال)?مال|راسمال|قيمه المحل|كم بيسوي المحل|كم يسوي المحل/],
    ['payables', /(كم|قديش|شو) علينا|للمورد|المورد/],
    ['debts', /دين|ديون|عليه|عليهم|باقي علي|كشف حساب|حساب شركه/],
    ['profit', /ربح|ارباح|كسب|صافي/],
    ['expenses', /مصروف|مصاريف|صرف/],
    ['drawer', /صندوق|كاش|الغله/],
    ['pending', /متراكم|مراجعه|راجع|فواتير الليل|ناقصها سعر|بدون سعر/],
    ['top', /اكثر (اشي|شي|صنف|اطار|كوشوك|مقاس)|الاكثر|شو بيمشي/],
    ['did', /(شو|ايش|ماذا) (انا )?(عملت|سويت|اشتغلت)|شغلي اليوم|عملت انا/],
    ['low', /ناقص|نواقص|اجيب|اشتري|اطلب|خلص|قرب يخلص/],
    ['close', /جرد|ملخص|تقرير|تسكير|قفل/],
    ['sold', /بعت|بعنا|بيع|مبيع|انباع|فواتير/],
    ['stock', /ضايل|باقي|موجود|عندي|عندنا|كم|قديش|مخزون|في منه/],
    ['hello', /^(مرحبا|هلا|اهلا|السلام|سلام|صباح|مسا)/],
  ];
  const MONEY = ['einvoice', 'cheques', 'capital', 'payables', 'debts', 'profit', 'expenses', 'drawer', 'pending', 'close', 'top'];

  function detect(s, q) {
    const hit = INTENTS.find(([, re]) => re.test(q));
    let intent = hit ? hit[0] : null;
    const items = findItems(s, q);
    const who = findCustomer(s, q);
    // "كم ضايل 315/80" مخزون، و"كم بعت 315/80" مبيعات.
    if (items.length && !['sold', 'low'].includes(intent)) intent = 'stock';
    else if (who && (!intent || ['stock', 'sold', 'close'].includes(intent))) intent = 'debts';
    return { intent, items, who };
  }

  function answer(s, text, ctx) {
    const now = ctx.ts; const q = norm(text);
    const { intent, items, who } = detect(s, q);
    const seesMoney = S.can(ctx.by, 'viewMoney');
    if (MONEY.includes(intent) && !seesMoney) {
      return { intent: 'denied', text: 'هاي المعلومة للمحاسب وصاحب المحل. بقدر أحكيلك عن الكميات وعن شغلك إنت.' };
    }
    const p = period(q, now);

    switch (intent) {
      case 'stock': {
        const st = S.stockMap(s);
        if (!items.length) {
          if (!/اطار|كوشوك|كاوتش|عجل|مخزون|بضاعه/.test(q)) break;
          const t = S.tireTotals(s);
          return { intent, text: `عندك ${(t.new + t.used).toLocaleString('en-US')} إطار:`, rows: [row('جديد', t.new.toLocaleString('en-US')), row('مستعمل', t.used.toLocaleString('en-US'))], go: 'stock' };
        }
        const total = items.reduce((a, i) => a + st[i.id], 0);
        const rows = items.slice().sort((a, b) => st[b.id] - st[a.id]).map((i) => row(i.name, st[i.id], st[i.id] <= i.min ? 'bad' : ''));
        return { intent, text: items.length > 1 ? `ضايل ${total} حبة بالمجموع:` : `ضايل ${total} من ${items[0].name}.`, rows: items.length > 1 ? cut(rows, 12, 'صنف') : [], go: 'stock' };
      }
      case 'low': {
        let l = S.lowStock(s, now);
        if (items.length) l = l.filter((x) => items.includes(x.item));
        if (!l.length) return { intent, text: items.length ? 'لا، هاد مش ناقص. الكمية فوق الحد الأدنى.' : 'ما في إشي ناقص، كل الأصناف فوق الحد الأدنى.' };
        return {
          intent, text: `${l.length === 1 ? 'صنف واحد وصل' : l.length + ' أصناف وصلت'} الحد الأدنى:`, go: 'stock',
          rows: l.map((x) => row(x.item.name, x.qty === 0 ? `خلص (الحد ${x.min})` : `ضايل ${x.qty} من حد ${x.min}` + (x.days !== null ? ` · بيكفّي ${x.days} يوم تقريباً` : ''), x.qty === 0 || (x.days !== null && x.days < 5) ? 'bad' : '')),
          note: '"بيكفّي" محسوبة على معدل البيع بآخر 30 يوم.',
        };
      }
      case 'sold': {
        const mine = !seesMoney;
        const src = mine ? { ...s, invoices: s.invoices.filter((v) => v.by === ctx.by) } : s;
        const r = S.summary(src, p.from, p.to);
        let list = r.soldList;
        if (items.length) {
          const ids = items.map((i) => i.id); list = list.filter((x) => ids.includes(x.itemId));
          const n = list.reduce((a, x) => a + x.qty, 0);
          return { intent, text: n ? `${p.label} انباع ${n} حبة:` : `${p.label} ما انباع منه إشي.`, rows: cut(list.map((x) => row(x.name, `${x.qty} × · ${M(x.total)}`)), 10, 'صنف') };
        }
        if (!r.count) return { intent, text: `${p.label} ما في مبيعات${mine ? ' مسجّلة باسمك' : ''}.` };
        return { intent, text: `${p.label} ${mine ? 'بعت' : 'بعنا'} بـ ${M(r.total)} على ${r.count} فاتورة:`, rows: cut(list.map((x) => row(x.name, `${x.qty} × · ${M(x.total)}`)), 10, 'صنف'), note: r.unpriced ? `في ${r.unpriced} فاتورة ناقصها سعر ومش محسوبة بالمجموع.` : '', go: 'invoices' };
      }
      case 'close': {
        const r = S.summary(s, p.from, p.to); const st = S.stockMap(s);
        const out = Object.keys(r.out).filter((id) => r.out[id] > 0).map((id) => ({ i: S.item(s, id), n: r.out[id] })).sort((a, b) => b.n - a.n);
        const inn = Object.keys(r.in).map((id) => row(S.item(s, id).name, `+${r.in[id]}`, 'good'));
        return {
          intent, text: `جرد ${p.label}: ${r.count} فاتورة بـ ${M(r.total)}`,
          rows: [row('كاش من البيع', M(r.cash)), row('على الحساب', M(r.debt)), row('شيكات', M(r.cheque)), row('قبض من زباين', M(r.paidCash)), row('مصاريف', M(r.expenses), r.expenses ? 'bad' : '')].concat(r.draws ? [row('مسحوبات', M(r.draws), 'bad')] : [], r.supplierCash ? [row('دفعنا للمورّدين كاش', M(r.supplierCash), 'bad')] : [], [row('لازم يكون بالصندوق من حركة ' + p.label, M(r.drawer), 'good')]),
          sections: [{ title: 'طلع من المحل', rows: cut(out.map((x) => row(x.i.name, `${x.n} · ضايل ${st[x.i.id]}`)), 12, 'صنف') }].concat(inn.length ? [{ title: 'دخل على المحل', rows: inn }] : []),
          note: r.unpriced ? `في ${r.unpriced} فاتورة ناقصها سعر ومش محسوبة بالمجموع.` : '', go: 'today',
        };
      }
      case 'did': {
        const l = s.log.filter((x) => x.by === ctx.by && x.ts >= p.from && x.ts < p.to);
        if (!l.length) return { intent, text: `${p.label} ما في إشي مسجّل باسمك.` };
        return { intent, text: `${p.label} عملت ${l.length === 1 ? 'شغلة وحدة' : l.length + ' شغلات'}:`, rows: cut(l.slice().reverse().map((x) => row(x.text, p.label === 'اليوم' ? time(x.ts) : `${date(x.ts)} ${time(x.ts)}`)), 12, 'شغلة') };
      }
      case 'debts': {
        if (who) {
          const b = S.balance(s, who.id);
          const st = S.statement(s, who.id, S.addDays(S.startOfDay(now), -29));
          return { intent, text: b > 0 ? `${who.name} عليه ${M(b)}.` : `${who.name} ما عليه إشي.`, rows: st.rows.slice(-6).reverse().map((x) => row(`${date(x.ts)} · ${x.text}`, M(x.amount), x.amount < 0 ? 'good' : '')), go: 'money' };
        }
        const d = S.debts(s);
        if (!d.length) return { intent, text: 'ما حدا عليه دين.' };
        return { intent, text: `إلك عند الزباين ${M(d.reduce((a, x) => a + x.balance, 0))}:`, rows: d.map((x) => row(x.customer.name, M(x.balance))), go: 'money' };
      }
      case 'cheques': {
        const c = S.chequesDue(s, now, 14);
        if (!c.length) return { intent, text: 'ما في شيكات مستحقة خلال أسبوعين.' };
        return { intent, text: 'الشيكات المستحقة خلال أسبوعين:', rows: c.map((x) => row(`${date(x.due)} · ${x.dir === 'in' ? 'إلنا من' : 'علينا لـ'} ${x.party}`, M(x.amount), x.dir === 'in' ? 'good' : 'bad')), go: 'money' };
      }
      case 'pending': {
        const l = S.pending(s);
        if (!l.length) return { intent, text: 'ما في إشي متراكم، كل الفواتير متراجعة.' };
        return { intent, text: `${l.length} فاتورة بتستنى المراجعة، مجموعها ${M(l.reduce((a, v) => a + v.total, 0))}:`, rows: cut(l.map((v) => row(`${v.no} · ${v.name}`, S.isUnpriced(v) ? 'ناقصها سعر' : M(v.total), S.isUnpriced(v) ? 'bad' : '')), 10, 'فاتورة'), go: 'invoices' };
      }
      case 'einvoice': {
        const l = S.notEinvoiced(s);
        return { intent, text: l.length ? `${l.length} فاتورة معتمدة ولسا مش معلّمة مفوترة، مجموعها ${M(l.reduce((a, v) => a + v.total, 0))}.` : 'كل الفواتير المعتمدة معلّمة مفوترة.', go: 'invoices' };
      }
      case 'profit': {
        const r = S.summary(s, p.from, p.to);
        const rows = [row('المبيعات', M(r.total)), row('كلفة البضاعة', M(-r.cost)), row('ربح البيع', M(r.gross)), row('المصاريف', M(-r.expenses))];
        if (r.countDiff) rows.push(row('فرق جرد', M(r.countDiff)));
        return { intent, text: `صافي الربح ${p.label}: ${M(r.profit)}`, rows: rows.concat(row('صافي الربح', M(r.profit), r.profit < 0 ? 'bad' : 'good')), note: 'محسوب على الكلفة المسجّلة لكل صنف والمصاريف اللي انكتبت.', go: 'money' };
      }
      case 'capital': {
        const c = S.capital(s, now);
        return {
          intent, text: `رأس المال هلأ: ${M(c.total)}`, go: 'money',
          rows: [row('بضاعة بالمحل (بالكلفة)', M(c.stock)), row('كاش وبنك', M(c.cash)), row('ديون إلنا', M(c.debts)), row('شيكات إلنا', M(c.chequesIn)), row('عدة ومعدات', M(c.equipment))]
            .concat(c.unpriced ? [row('بضاعة انباعت وسعرها ناقص', M(c.unpriced))] : [], [row('شيكات علينا', M(-c.chequesOut), 'bad'), row('علينا للمورّدين', M(-c.payables), 'bad')]),
        };
      }
      case 'payables': {
        const c = S.capital(s, now);
        return { intent, text: `علينا ${M(c.payables + c.chequesOut)}:`, rows: [row('للمورّدين على الحساب', M(c.payables)), row('شيكات ما انصرفت', M(c.chequesOut))], go: 'money' };
      }
      case 'expenses': {
        const l = s.expenses.filter((e) => e.ts >= p.from && e.ts < p.to && S.catOf(e) !== S.DRAW);
        return { intent, text: l.length ? `مصاريف ${p.label}: ${M(l.reduce((a, e) => a + e.amount, 0))}` : `${p.label} ما في مصاريف مسجّلة.`, rows: cut(l.slice().reverse().map((e) => row(`${date(e.ts)} · ${e.note}`, M(e.amount))), 10, 'مصروف'), go: 'money' };
      }
      case 'drawer': {
        const r = S.summary(s, p.from, p.to);
        return { intent, text: `حركة الكاش ${p.label}: ${M(r.drawer)}`, rows: [row('بيع كاش', M(r.cash)), row('قبض من زباين', M(r.paidCash)), row('مصاريف ومسحوبات', M(-r.cashOut)), row('دفعنا للمورّدين كاش', M(-r.supplierCash))], note: 'ما بيشمل الفكة اللي كانت بالصندوق من قبل.' };
      }
      case 'top': {
        const r = S.summary(s, S.addDays(S.startOfDay(now), -29), now + 1);
        const l = r.soldList.filter((x) => S.item(s, x.itemId).kind !== 'service').sort((a, b) => b.qty - a.qty).slice(0, 8);
        return { intent, text: 'أكثر إشي انباع بآخر 30 يوم:', rows: l.map((x) => row(x.name, `${x.qty} حبة`)) };
      }
      case 'hello':
        return { intent, text: 'هلا فيك. اسألني عن المحل، أو اختار سؤال جاهز.' };
    }
    return { intent: 'unknown', text: 'ما فهمت السؤال. أنا بجاوب على أسئلة محددة عن المحل، جرّب وحدة من هدول:', chips: chips(ctx.by) };
  }

  return { norm, answer, chips, detect };
});
