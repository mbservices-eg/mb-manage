'use strict';
/* ============ إدارة المحل — النواة ============ */
const CFG = {
  url: 'https://sqxhttkblxkwvxckniev.supabase.co',
  key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxeGh0dGtibHhrd3Z4Y2tuaWV2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU3MzQ3MDcsImV4cCI6MjExMTMxMDcwN30.mdCY56cK6M_eD9OGzvT7lCJOQj5jFrTyVR5M92DnBUw',
  admin: 'mrbasem2781989@gmail.com',
  cloud: false   // يُفعَّل بعد تجهيز جداول المزامنة
};

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const E = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = p => (p || 'r') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const p2 = n => String(n).padStart(2, '0');
const dstr = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const pd = s => { const [a, b, c] = String(s).split('-').map(Number); return new Date(a, b - 1, c); };
const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return dstr(d); };
const today = () => dstr(new Date());
const nowT = () => p2(new Date().getHours()) + ':' + p2(new Date().getMinutes());
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const fmtD = s => { if (!s) return ''; const d = pd(s); return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); };
const fmtDs = s => { if (!s) return ''; const d = pd(s); return d.getDate() + ' ' + MONTHS[d.getMonth()]; };
const fmtT = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return (h % 12 || 12) + ':' + p2(m) + (h >= 12 ? ' م' : ' ص'); };
const money = n => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
const EGP = n => money(n) + ' ج.م';
const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isNaN(n) ? 0 : n; };
const monthOf = s => String(s || '').slice(0, 7);
const monthName = ym => { const [y, m] = ym.split('-').map(Number); return MONTHS[m - 1] + ' ' + y; };
const todayYM = () => today().slice(0, 7);

/* ---------- التخزين ---------- */
let DB = null;
const S = {
  parties: new Map(), txs: new Map(), charges: new Map(), days: new Map(),
  set: {}, profiles: [], user: null, mode: 'local', sync: 'idle',
  view: 'home', txFilter: 'all', txRange: 'today', debtTab: 'client', q: '',
  hideNet: localStorage.getItem('mgm_hideNet') !== '0',
  cashDate: today(), repYM: todayYM(), pending: 0
};

function openDB(name) {
  return new Promise((res, rej) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      const s = d.createObjectStore('recs', { keyPath: 'id' });
      s.createIndex('kind', 'kind');
      d.createObjectStore('meta', { keyPath: 'k' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const tx0 = (st, mode = 'readonly') => DB.transaction(st, mode).objectStore(st);
const prom = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const dbPut = rec => prom(tx0('recs', 'readwrite').put(rec));
const dbGet = id => prom(tx0('recs').get(id));
const dbKind = k => prom(tx0('recs').index('kind').getAll(k));
const metaGet = async k => { const r = await prom(tx0('meta').get(k)); return r ? r.v : undefined; };
const metaSet = (k, v) => prom(tx0('meta', 'readwrite').put({ k, v }));

const MAPKIND = { party: 'parties', tx: 'txs', charge: 'charges', day: 'days' };

async function loadAll() {
  S.parties.clear(); S.txs.clear(); S.charges.clear(); S.days.clear();
  for (const r of await dbKind('party')) if (!r.deleted) S.parties.set(r.id, r);
  for (const r of await dbKind('charge')) if (!r.deleted) S.charges.set(r.id, r);
  for (const r of await dbKind('tx')) if (!r.deleted) S.txs.set(r.id, r);
  for (const r of await dbKind('day')) if (!r.deleted) S.days.set(r.id, r);
  const st = await dbGet('appset');
  S.set = (st && !st.deleted) ? (st.data || {}) : {};
  if (!S.set.services || !S.set.services.length) S.set.services = DEFSET.services.slice();
  if (!S.set.cats || !S.set.cats.length) S.set.cats = DEFSET.cats.slice();
  if (!S.set.methods || !S.set.methods.length) S.set.methods = DEFSET.methods.slice();
}

async function saveRec(kind, id, data, extra) {
  extra = extra || {};
  const old = await dbGet(id);
  const rec = {
    id, kind, owner: old ? old.owner : (S.user ? S.user.id : 'local'),
    data, updated_at: Math.max(Date.now(), (old ? old.updated_at : 0) + 1),
    deleted: !!extra.deleted, dirty: 1
  };
  await dbPut(rec);
  const key = MAPKIND[kind];
  if (key) { rec.deleted ? S[key].delete(id) : S[key].set(id, rec); }
  if (kind === 'setting') { S.set = rec.deleted ? {} : data; }
  scheduleSync();
  return rec;
}
const saveParty = (id, data) => saveRec('party', id, data);
const saveTx = (id, data) => saveRec('tx', id, data);
const saveCharge = (id, data) => saveRec('charge', id, data);
const saveDay = (id, data) => saveRec('day', id, data);
const delRec = (kind, id) => saveRec(kind, id, {}, { deleted: true });

/* ---------- المزامنة ---------- */
function getSession() { try { return JSON.parse(localStorage.getItem('mgm_session')); } catch (e) { return null; } }
function setSession(s) { s ? localStorage.setItem('mgm_session', JSON.stringify(s)) : localStorage.removeItem('mgm_session'); }
async function authCall(path, body) {
  const r = await fetch(CFG.url + '/auth/v1/' + path, { method: 'POST', headers: { apikey: CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.msg || j.message || ('خطأ ' + r.status));
  return j;
}
const mkSession = j => ({ access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, user: { id: j.user.id, email: (j.user.email || '').toLowerCase() } });
async function token() {
  const s = getSession(); if (!s) throw new Error('no session');
  if (s.exp - Date.now() < 90000 && navigator.onLine) {
    try { const j = await authCall('token?grant_type=refresh_token', { refresh_token: s.refresh }); const n = mkSession(j); setSession(n); return n.access; }
    catch (e) { throw e; }
  }
  return s.access;
}
async function api(path, opt) {
  opt = opt || {};
  const t = await token();
  const r = await fetch(CFG.url + path, { ...opt, headers: { apikey: CFG.key, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json', ...(opt.headers || {}) } });
  if (!r.ok) { const x = await r.text(); throw new Error(r.status + ' ' + x.slice(0, 200)); }
  const tt = await r.text(); return tt ? JSON.parse(tt) : null;
}
let syncT = null, syncing = false;
function scheduleSync() { if (S.mode !== 'cloud') return; clearTimeout(syncT); syncT = setTimeout(sync, 800); }
async function sync() {
  if (S.mode !== 'cloud' || syncing) return;
  if (!navigator.onLine) { S.sync = 'off'; paintSync(); return; }
  syncing = true; S.sync = 'busy'; paintSync();
  try {
    let dirty = (await prom(tx0('recs').getAll())).filter(r => r.dirty);
    if (dirty.length) {
      const ids = dirty.map(r => r.id);
      const srv = await api('/rest/v1/mg_records?select=id,updated_at&id=in.(' + ids.map(encodeURIComponent).join(',') + ')');
      const sm = new Map((srv || []).map(r => [r.id, r.updated_at]));
      const newer = ids.filter(id => sm.has(id) && sm.get(id) > ((dirty.find(r => r.id === id) || {}).updated_at || 0));
      if (newer.length) {
        const rows = await api('/rest/v1/mg_records?select=*&id=in.(' + newer.map(encodeURIComponent).join(',') + ')');
        for (const r of rows || []) await dbPut({ ...r, dirty: 0 });
      }
      dirty = dirty.filter(r => !newer.includes(r.id));
    }
    for (let i = 0; i < dirty.length; i += 20) {
      const b = dirty.slice(i, i + 20);
      await api('/rest/v1/mg_records?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(b.map(r => ({ id: r.id, kind: r.kind, owner: r.owner, data: r.data, updated_at: r.updated_at, deleted: !!r.deleted }))) });
      for (const r of b) { const cur = await dbGet(r.id); if (cur && cur.updated_at === r.updated_at) { cur.dirty = 0; await dbPut(cur); } }
    }
    let last = (await metaGet('last')) || 0, changed = false;
    for (let n = 0; n < 40; n++) {
      const rows = await api('/rest/v1/mg_records?updated_at=gte.' + last + '&order=updated_at.asc&limit=300');
      if (!rows || !rows.length) break;
      for (const r of rows) {
        const loc = await dbGet(r.id);
        if (loc && loc.dirty && loc.updated_at > r.updated_at) continue;
        if (loc && !loc.dirty && loc.updated_at === r.updated_at) continue;
        await dbPut({ ...r, dirty: 0 }); changed = true;
      }
      const mx = rows[rows.length - 1].updated_at;
      if (mx <= last) break; last = mx; if (rows.length < 300) break;
    }
    await metaSet('last', last);
    if (changed) await loadAll();
    S.sync = 'ok'; S.lastSync = Date.now(); await metaSet('lastSync', S.lastSync);
    if (changed && typeof onDataChanged === 'function') onDataChanged();
  } catch (e) { console.warn('sync', e); S.sync = navigator.onLine ? 'err' : 'off'; }
  syncing = false; paintSync();
}
function paintSync() {
  const el = $('#syncb'); if (!el) return;
  if (S.mode !== 'cloud') { el.innerHTML = '<span class="dot"></span><span>هذا الجهاز</span>'; return; }
  const m = { ok: ['ok', 'متزامن'], busy: ['busy', 'جارٍ المزامنة…'], off: ['off', 'بدون إنترنت'], err: ['err', 'تعذرت المزامنة'], idle: ['off', '—'] }[S.sync] || ['off', '—'];
  el.innerHTML = '<span class="dot ' + m[0] + '"></span><span>' + m[1] + '</span>';
}
window.addEventListener('online', () => { if (S.mode === 'cloud') sync(); });
window.addEventListener('offline', () => { S.sync = 'off'; paintSync(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.mode === 'cloud') sync(); });

/* ---------- النموذج ---------- */
const DEFSET = {
  name: 'مركز إم بي للخدمات الإلكترونية',
  short: 'إدارة المحل',
  owner: 'أ/ باسم وجيه',
  phone: '01286500130',
  services: [
    'مصر الرقمية', 'تموين', 'كعب العمل', 'مخالفات المرور', 'منصة الكهرباء', 'تصريح سفر داخلي', 'تصريح سفر خارجي',
    'شهادة ميلاد', 'بطاقة رقم قومي', 'قيد عائلي', 'وثيقة زواج', 'محو أمية', 'تأمينات ومعاش', 'حوالات',
    'موقف التجنيد', 'تأجيل التجنيد', 'إعفاء من التجنيد', 'تصريح سفر للتجنيد',
    'استمارة مدرسية', 'شهادة نجاح', 'بيان درجات', 'تقديم مدارس', 'أوراق جامعية',
    'تقديم وظائف حكومية', 'عمل CV', 'تقديم وظائف شركات', 'بيان حالة وظيفية',
    'خطوط نت', 'تحويل خطوط وي لأورنج', 'باقات إنترنت', 'شحن رصيد', 'فوري ودفع فواتير',
    'تصميم وطباعة', 'طباعة وتصوير', 'خدمة أخرى'
  ],
  prices: {},
  cats: ['إيجار', 'كهرباء ومياه', 'إنترنت', 'مرتبات', 'مستلزمات ومطبوعات', 'مواصلات', 'صيانة', 'أخرى'],
  methods: ['كاش', 'إنستاباي', 'فوري', 'محفظة إلكترونية', 'تحويل بنكي'],
  logo: ''
};
const set = () => ({ ...DEFSET, ...(S.set || {}) });
const svcPrice = n => {
  const pr = set().prices || {}; const v = pr[n];
  if (v != null && v !== '') return num(v);
  let best = null, bt = '';
  for (const r of S.txs.values()) {
    if (r.deleted || r.data.dir !== 'in' || r.data.cat !== n) continue;
    const t = (r.data.date || '') + (r.data.time || '');
    if (t > bt) { bt = t; best = r; }
  }
  return best ? num(best.data.amount) : null;
};
const logoSrc = () => set().logo || LOGO;

const allParties = kind => [...S.parties.values()].filter(r => !r.deleted && (!kind || r.data.kind === kind))
  .sort((a, b) => String(a.data.name || '').localeCompare(String(b.data.name || ''), 'ar'));
const allTx = () => [...S.txs.values()].filter(r => !r.deleted);
const allCharges = () => [...S.charges.values()].filter(r => !r.deleted);
const partyOf = id => S.parties.get(id);

function partyBal(id) {
  let b = 0;
  for (const c of S.charges.values()) if (!c.deleted && c.data.partyId === id) b += num(c.data.amount);
  for (const t of S.txs.values()) if (!t.deleted && t.data.partyId === id) b -= num(t.data.amount);
  return b;
}
function partyLedger(id) {
  const rows = [];
  for (const c of S.charges.values()) if (!c.deleted && c.data.partyId === id) rows.push({ id: c.id, kind: 'charge', date: c.data.date, time: c.data.time || '', amount: num(c.data.amount), note: c.data.note || '', method: '' });
  for (const t of S.txs.values()) if (!t.deleted && t.data.partyId === id) rows.push({ id: t.id, kind: 'pay', date: t.data.date, time: t.data.time || '', amount: num(t.data.amount), note: t.data.note || '', method: t.data.method || '' });
  return rows.sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
}
function partyLastDate(id) { const l = partyLedger(id); return l.length ? l[0].date : ''; }
const debtTotal = kind => allParties(kind).reduce((s, p) => s + Math.max(0, partyBal(p.id)), 0);

const isCash = t => (t.method || 'كاش') === 'كاش';
function dayTx(date) { return allTx().filter(t => t.data.date === date); }
function dayIn(date) { return dayTx(date).filter(t => t.data.dir === 'in').reduce((s, t) => s + num(t.data.amount), 0); }
function dayOut(date) { return dayTx(date).filter(t => t.data.dir === 'out').reduce((s, t) => s + num(t.data.amount), 0); }
function dayCashIn(date) { return dayTx(date).filter(t => t.data.dir === 'in' && isCash(t.data)).reduce((s, t) => s + num(t.data.amount), 0); }
function dayCashOut(date) { return dayTx(date).filter(t => t.data.dir === 'out' && isCash(t.data)).reduce((s, t) => s + num(t.data.amount), 0); }
function dayRec(date) { return S.days.get('day_' + date); }
function _cashBase(upto) { // آخر نقطة جرد/افتتاح معروفة قبل تاريخ معيّن
  const list = [...S.days.values()].filter(r => r.data.date < upto);
  const counted = list.filter(r => r.data.counted != null && r.data.counted !== '').sort((a, b) => a.data.date.localeCompare(b.data.date));
  if (counted.length) { const c = counted[counted.length - 1]; return { base: num(c.data.counted), date: c.data.date }; }
  const opens = list.filter(r => r.data.opening != null && r.data.opening !== '').sort((a, b) => a.data.date.localeCompare(b.data.date));
  if (opens.length) { const o = opens[0]; return { base: num(o.data.opening), date: addD(o.data.date, -1) }; }
  return { base: 0, date: '0000-01-01' };
}
function _cashBetween(fromEx, toIn) {
  let bal = 0;
  for (const t of allTx()) if (isCash(t.data) && t.data.date > fromEx && t.data.date <= toIn) bal += (t.data.dir === 'in' ? 1 : -1) * num(t.data.amount);
  return bal;
}
function dayOpening(date) {
  const d = dayRec(date);
  if (d && d.data.opening != null && d.data.opening !== '') return num(d.data.opening);
  const b = _cashBase(date);
  return b.base + _cashBetween(b.date, addD(date, -1));
}
function dayExpected(date) { return dayOpening(date) + dayCashIn(date) - dayCashOut(date); }
function cashBalance() { const b = _cashBase(addD(today(), 1)); return b.base + _cashBetween(b.date, today()); }
function rangeDates(range, ref) {
  ref = ref || today();
  if (range === 'today') return [ref, ref];
  if (range === 'week') return [addD(ref, -6), ref];
  if (range === 'month') return [monthOf(ref) + '-01', ref];
  return ['0000-01-01', ref];
}
function txInRange(range, ref) { const [a, b] = rangeDates(range, ref); return allTx().filter(t => t.data.date >= a && t.data.date <= b); }
function sumDir(list, dir) { return list.filter(t => t.data.dir === dir).reduce((s, t) => s + num(t.data.amount), 0); }

/* ---------- تشكيل ---------- */
function toast(m) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = m; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
function sheet(html, cls) {
  closeSheet();
  const d = document.createElement('div'); d.className = 'ov'; d.id = 'ovl';
  d.innerHTML = '<div class="sh ' + (cls || '') + '">' + html + '</div>';
  d.addEventListener('mousedown', e => { if (e.target === d) closeSheet(); });
  document.body.appendChild(d);
  return d;
}
function closeSheet() { const o = $('#ovl'); if (o) o.remove(); if (S.dirtyRender) { S.dirtyRender = false; render(); } }
const hasSheet = () => !!$('#ovl');
function onDataChanged() { if (hasSheet()) S.dirtyRender = true; else render(); }
