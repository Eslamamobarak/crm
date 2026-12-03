'use strict';
const KEY = 'crm_ar_v1';
const STATUS = { new:'جديد', interested:'مهتم', followup:'قيد المتابعة', won:'تم البيع', lost:'غير مهتم' };
const $ = (s, el = document) => el.querySelector(s);
const view = $('#view');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const latin = s => String(s ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const num = n => new Intl.NumberFormat('ar-AE-u-nu-latn', { maximumFractionDigits: 2 }).format(n || 0);
const when = iso => new Date(iso).toLocaleString('ar-AE-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' });

/* ---------- التخزين ---------- */
function clean(c) {
  const str = v => String(v ?? '');
  return {
    id: /^[a-z0-9]+$/i.test(c.id) ? c.id : uid(),
    name: str(c.name), phone: str(c.phone), company: str(c.company),
    status: Object.hasOwn(STATUS, c.status) ? c.status : 'new',
    value: Math.max(0, Number(c.value) || 0), notes: str(c.notes),
    followUp: /^\d{4}-\d{2}-\d{2}$/.test(c.followUp) ? c.followUp : '',
    createdAt: isNaN(Date.parse(c.createdAt)) ? new Date().toISOString() : c.createdAt,
    log: Array.isArray(c.log) ? c.log.filter(n => n && n.text).map(n => ({
      id: /^[a-z0-9]+$/i.test(n.id) ? n.id : uid(), text: str(n.text),
      at: isNaN(Date.parse(n.at)) ? new Date().toISOString() : n.at })) : []
  };
}
const defaults = () => ({ customers: [], settings: { currency: 'د.إ', countryCode: '971' } });
let loadError = false;
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const d = JSON.parse(raw);
    return { customers: d.customers.map(clean), settings: { ...defaults().settings, ...d.settings } };
  } catch (e) {
    loadError = true;
    try { localStorage.setItem(KEY + '_damaged', localStorage.getItem(KEY)); } catch (_) {}
    return defaults();
  }
}
let db = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
  catch (e) { alert('تعذّر حفظ البيانات. قد تكون مساحة التخزين ممتلئة أو التصفح خاصاً.'); return false; }
}
// تطبيق التغيير وحفظه، مع التراجع عنه إذا فشل الحفظ
function commit(change) {
  const backup = JSON.stringify(db);
  change();
  if (save()) return true;
  db = JSON.parse(backup);
  return false;
}
const find = id => db.customers.find(c => c.id === id);
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ---------- الهاتف ---------- */
const dial = p => latin(p).replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
function waNumber(p) {
  let n = dial(p);
  const cc = latin(db.settings.countryCode).replace(/\D/g, '');
  if (n.startsWith('+')) return n.slice(1);
  if (n.startsWith('00')) return n.slice(2);
  if (n.startsWith('0')) return cc + n.slice(1);
  if (cc && n.startsWith(cc) && n.length >= cc.length + 8) return n;
  return cc + n;
}

/* ---------- مكوّنات ---------- */
const tag = s => `<span class="tag s-${s}">${STATUS[s]}</span>`;
const contact = c => `<div class="actions">
  <a class="btn call" href="tel:${esc(dial(c.phone))}">📞 اتصال</a>
  <a class="btn wa" href="https://wa.me/${esc(waNumber(c.phone))}" target="_blank" rel="noopener">💬 واتساب</a></div>`;
const card = (c, extra = '') => `<article class="card">
  <div class="row"><div><a class="name" href="#customer/${c.id}">${esc(c.name)}</a>
  <div class="meta">${c.company ? esc(c.company) + ' · ' : ''}<span class="ltr">${esc(c.phone)}</span></div>
  ${c.value ? `<div class="meta">قيمة الصفقة: ${num(c.value)} ${esc(db.settings.currency)}</div>` : ''}</div>${tag(c.status)}</div>
  ${contact(c)}${extra}</article>`;
const isDue = c => c.followUp && c.followUp <= today() && !['won', 'lost'].includes(c.status);

/* ---------- الصفحات ---------- */
function home() {
  const due = db.customers.filter(isDue).sort((a, b) => a.followUp.localeCompare(b.followUp));
  const total = db.customers.filter(c => c.status !== 'lost').reduce((s, c) => s + c.value, 0);
  const stat = (label, val, href, f) => `<a class="stat" href="${href}" data-filter="${f}"><small>${label}</small><b>${val}</b></a>`;
  view.innerHTML = `<div class="stats">
    ${stat('إجمالي العملاء', num(db.customers.length), '#customers', 'all')}
    ${stat('عملاء جدد', num(db.customers.filter(c => c.status === 'new').length), '#customers', 'new')}
    ${stat('متابعات اليوم', num(due.length), '#home', '')}
    ${stat('إجمالي قيمة الصفقات', num(total) + ' <small>' + esc(db.settings.currency) + '</small>', '#customers', 'all')}
  </div><p class="meta">قيمة الصفقات لا تشمل العملاء غير المهتمين.</p>
  <h2>مهام ومتابعات اليوم</h2>
  ${due.length ? due.map(c => card(c, `<div class="meta">${c.followUp < today() ? '⚠️ متأخرة منذ' : '📅 موعدها اليوم'} <span class="ltr">${c.followUp}</span></div>
    <div class="actions"><button class="btn light" data-act="done" data-id="${c.id}">✔️ تمت المتابعة</button>
    <button class="btn light" data-act="postpone" data-id="${c.id}">⏭️ تأجيل للغد</button></div>`)).join('')
  : `<div class="card empty">لا توجد متابعات مستحقة اليوم 🎉</div>`}
  ${db.customers.length ? '' : '<a class="btn block" href="#add">➕ أضف أول عميل</a>'}`;
}

let query = '', filter = 'all';
function matches(c) {
  if (filter !== 'all' && c.status !== filter) return false;
  const q = latin(query).trim().toLowerCase();
  if (!q) return true;
  const norm = s => latin(s).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ً-ْ]/g, '');
  const digits = q.replace(/[\s\-+()]/g, '');
  return [c.name, c.company, STATUS[c.status]].some(v => norm(v).includes(norm(q))) ||
    (/^\d+$/.test(digits) && dial(c.phone).includes(digits));
}
function renderList() {
  const list = db.customers.filter(matches);
  $('#list').innerHTML = `<p class="meta">عدد النتائج: ${num(list.length)}</p>` +
    (list.length ? list.map(c => card(c)).join('') : '<div class="card empty">لا توجد نتائج</div>');
}
function customers() {
  view.innerHTML = `<input id="search" type="search" placeholder="ابحث بالاسم أو الهاتف أو الحالة…" aria-label="بحث" value="${esc(query)}">
  <div class="chips">${[['all', 'الكل'], ...Object.entries(STATUS)].map(([k, v]) => `<button class="chip ${filter === k ? 'on' : ''}" data-act="filter" data-f="${k}">${v}</button>`).join('')}</div>
  <div id="list"></div>`;
  $('#search').addEventListener('input', e => { query = e.target.value; renderList(); });
  renderList();
}

function form(c) {
  const v = c || { status: 'new' };
  view.innerHTML = `<form id="cform" class="card">
  <label for="name">الاسم الكامل *</label><input id="name" name="name" required placeholder="مثال: أحمد محمد" value="${esc(v.name)}">
  <label for="phone">رقم الهاتف *</label><input id="phone" name="phone" type="tel" required placeholder="05x xxx xxxx" value="${esc(v.phone)}">
  <label for="company">اسم الشركة</label><input id="company" name="company" placeholder="اختياري" value="${esc(v.company)}">
  <label for="status">الحالة</label><select id="status" name="status">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}" ${v.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
  <label for="value">قيمة الصفقة (${esc(db.settings.currency)})</label><input id="value" name="value" inputmode="decimal" placeholder="0" value="${v.value || ''}">
  <label for="followUp">تاريخ المتابعة القادمة</label><input id="followUp" name="followUp" type="date" value="${esc(v.followUp)}">
  <label for="notes">ملاحظات</label><textarea id="notes" name="notes" rows="3" placeholder="أي تفاصيل مهمة…">${esc(v.notes)}</textarea>
  <button class="btn block" type="submit">💾 حفظ العميل</button>
  ${c ? `<a class="btn light block" href="#customer/${c.id}">إلغاء</a>` : ''}</form>`;
  $('#cform').addEventListener('submit', e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    f.name = f.name.trim(); f.phone = f.phone.trim(); f.company = f.company.trim();
    const value = latin(f.value).replace(/[,٬\s]/g, '').replace('٫', '.');
    if (!f.name) return toast('يرجى إدخال الاسم');
    if (dial(f.phone).replace('+', '').length < 6) return toast('يرجى إدخال رقم هاتف صحيح');
    if (value && !(Number(value) >= 0 && isFinite(value))) return toast('قيمة الصفقة غير صحيحة');
    f.value = Number(value) || 0;
    const dup = db.customers.find(x => x.id !== c?.id && waNumber(x.phone) === waNumber(f.phone));
    if (dup && !confirm(`هذا الرقم مسجل للعميل «${dup.name}». هل تريد المتابعة؟`)) return;
    const id = c ? c.id : uid();
    if (!commit(() => {
      if (c) Object.assign(find(id), f);
      else db.customers.unshift(clean({ ...f, id }));
    })) return;
    toast('تم حفظ العميل ✅'); location.hash = 'customer/' + id;
  });
}

function profile(c) {
  const extra = `${c.notes ? `<p class="meta" style="margin-top:10px;white-space:pre-wrap">📝 ${esc(c.notes)}</p>` : ''}
    <div class="actions"><a class="btn light" href="#edit/${c.id}">✏️ تعديل</a><button class="btn danger" data-act="del" data-id="${c.id}">🗑️ حذف</button></div>`;
  view.innerHTML = card(c, extra) + `
  <div class="card"><label for="st">تغيير الحالة</label><select id="st">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}" ${c.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
  <label for="fu">موعد المتابعة القادمة</label><input id="fu" type="date" value="${c.followUp}"></div>
  <h2>سجل المتابعات</h2>
  <form id="nform" class="card"><textarea id="ntext" rows="3" required placeholder="مثال: اتصلت بالعميل وطلب عرض سعر" aria-label="ملاحظة جديدة"></textarea>
  <button class="btn block">➕ إضافة إلى السجل</button></form>
  ${c.log.length ? [...c.log].sort((a, b) => b.at.localeCompare(a.at)).map(n => `<div class="card note"><div class="row"><span class="meta">🕒 ${when(n.at)}</span>
    <button class="link" data-act="delnote" data-id="${c.id}" data-note="${n.id}">حذف</button></div><p>${esc(n.text)}</p></div>`).join('') : '<div class="empty">لا توجد متابعات بعد</div>'}`;
  const update = (k, val) => { commit(() => { find(c.id)[k] = val; }) && toast('تم التحديث'); render(); };
  $('#st').addEventListener('change', e => update('status', e.target.value));
  $('#fu').addEventListener('change', e => update('followUp', e.target.value));
  $('#nform').addEventListener('submit', e => {
    e.preventDefault();
    const text = $('#ntext').value.trim();
    if (!text) return toast('اكتب الملاحظة أولاً');
    if (commit(() => find(c.id).log.push({ id: uid(), text, at: new Date().toISOString() }))) { render(); toast('تمت إضافة المتابعة'); }
  });
}

/* ---------- التصدير والنسخ الاحتياطي ---------- */
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // منع تنفيذ المعادلات في Excel
  return '"' + s.replace(/"/g, '""') + '"';
}
function exportCSV() {
  if (!db.customers.length) return toast('لا توجد بيانات للتصدير');
  const head = ['الاسم الكامل', 'رقم الهاتف', 'الشركة', 'الحالة', 'قيمة الصفقة', 'العملة', 'تاريخ المتابعة', 'ملاحظات', 'سجل المتابعات', 'تاريخ الإضافة'];
  const rows = db.customers.map(c => {
    const cells = [c.name, c.phone, c.company, STATUS[c.status], c.value, db.settings.currency, c.followUp, c.notes,
      c.log.map(n => `[${when(n.at)}] ${n.text}`).join('\n'), when(c.createdAt)].map(csvCell);
    // صيغة نصية تحافظ على الأصفار وعلامة + في رقم الهاتف داخل Excel
    cells[1] = `"=""${dial(c.phone)}"""`;
    return cells.join(',');
  });
  download(`customers-${today()}.csv`, '﻿' + [head.map(csvCell).join(','), ...rows].join('\r\n'), 'text/csv;charset=utf-8');
  toast('تم تصدير الملف');
}

let installEvent = null;
function settings() {
  const s = db.settings;
  view.innerHTML = `<form id="sform" class="card">
    <label for="cur">العملة</label><input id="cur" value="${esc(s.currency)}" maxlength="10" required>
    <label for="cc">رمز الدولة الافتراضي للواتساب (بدون +)</label><input id="cc" type="tel" value="${esc(s.countryCode)}" maxlength="4" required>
    <button class="btn block">حفظ الإعدادات</button></form>
  <h2>البيانات</h2><div class="card">
    <button class="btn block" data-act="csv">📤 تصدير البيانات (CSV / Excel)</button>
    <button class="btn light block" data-act="backup">🗄️ تنزيل نسخة احتياطية</button>
    <label for="file">استعادة نسخة احتياطية</label><input id="file" type="file" accept=".json,application/json">
    <button class="btn danger block" data-act="wipe">حذف جميع البيانات</button>
    <p class="meta">البيانات محفوظة على هذا الجهاز فقط. نزّل نسخة احتياطية بشكل دوري.</p></div>
  <h2>تثبيت التطبيق</h2><div class="card">
    ${installEvent ? '<button class="btn block" data-act="install">📲 تثبيت التطبيق</button>' : ''}
    <p class="meta">أندرويد (Chrome): من القائمة ⋮ اختر «إضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق».</p>
    <p class="meta">آيفون (Safari): اضغط زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».</p></div>`;
  $('#sform').addEventListener('submit', e => {
    e.preventDefault();
    const currency = $('#cur').value.trim(), countryCode = latin($('#cc').value).replace(/\D/g, '');
    if (!currency || !countryCode) return toast('يرجى تعبئة الحقول');
    if (commit(() => Object.assign(db.settings, { currency, countryCode }))) toast('تم حفظ الإعدادات');
  });
  $('#file').addEventListener('change', async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const d = JSON.parse(await file.text());
      if (!Array.isArray(d.customers)) throw new Error('bad');
      const list = d.customers.map(clean);
      if (confirm(`سيتم استبدال البيانات الحالية بـ ${list.length} عميل. متابعة؟`) &&
          commit(() => { db = { customers: list, settings: { ...defaults().settings, ...d.settings } }; })) { render(); toast('تمت الاستعادة'); }
    } catch (_) { toast('ملف غير صالح'); }
    e.target.value = '';
  });
}

/* ---------- الأحداث ---------- */
view.addEventListener('click', async e => {
  const stat = e.target.closest('[data-filter]');
  if (stat && stat.dataset.filter) { filter = stat.dataset.filter; query = ''; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const { act, id } = b.dataset;
  if (act === 'filter') { filter = b.dataset.f; customers(); }
  if (act === 'done' && commit(() => { const c = find(id); c.followUp = ''; c.log.push({ id: uid(), text: 'تمت المتابعة ✔️', at: new Date().toISOString() }); })) { render(); toast('أحسنت! تمت المتابعة'); }
  if (act === 'postpone') {
    const d = new Date(today() + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1);
    if (commit(() => { find(id).followUp = d.toISOString().slice(0, 10); })) { render(); toast('تم التأجيل للغد'); }
  }
  if (act === 'del' && confirm('هل تريد حذف هذا العميل وسجله نهائياً؟') && commit(() => { db.customers = db.customers.filter(c => c.id !== id); })) { location.hash = 'customers'; toast('تم حذف العميل'); }
  if (act === 'delnote' && confirm('حذف هذه الملاحظة؟') && commit(() => { const c = find(id); c.log = c.log.filter(n => n.id !== b.dataset.note); })) { render(); toast('تم الحذف'); }
  if (act === 'csv') exportCSV();
  if (act === 'backup') download(`crm-backup-${today()}.json`, JSON.stringify(db, null, 2), 'application/json');
  if (act === 'wipe' && confirm('سيتم حذف جميع العملاء نهائياً. هل أنت متأكد؟') && commit(() => { db.customers = []; })) { render(); toast('تم حذف البيانات'); }
  if (act === 'install' && installEvent) { installEvent.prompt(); await installEvent.userChoice; installEvent = null; render(); }
});

function render() {
  const [page, id] = (location.hash.slice(1) || 'home').split('/');
  const c = id && find(id);
  let title = 'لوحة التحكم', tab = 'home';
  if (page === 'customers') { title = 'العملاء'; tab = page; customers(); }
  else if (page === 'add') { title = 'إضافة عميل'; tab = page; form(); }
  else if (page === 'settings') { title = 'الإعدادات'; tab = page; settings(); }
  else if (page === 'customer' && c) { title = 'ملف العميل'; tab = 'customers'; profile(c); }
  else if (page === 'edit' && c) { title = 'تعديل العميل'; tab = 'customers'; form(c); }
  else home();
  $('#pageTitle').textContent = title;
  $('#backBtn').hidden = !['customer', 'edit'].includes(page);
  document.querySelectorAll('.bottomnav a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
}
$('#backBtn').addEventListener('click', () => {
  const [page, id] = location.hash.slice(1).split('/');
  location.hash = page === 'edit' ? 'customer/' + id : 'customers';
});
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; if (location.hash === '#settings') render(); });
addEventListener('storage', e => { if (e.key === KEY) { db = load(); render(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden && ['', '#home'].includes(location.hash)) render(); });
render();
if (loadError) alert('تعذّرت قراءة البيانات المحفوظة. تم الاحتفاظ بنسخة منها داخل المتصفح.');
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
