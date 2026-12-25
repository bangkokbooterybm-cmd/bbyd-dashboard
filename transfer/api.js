// ตัวส่งคำขอ · คำขอที่ยังไม่รู้ผลถูกเก็บไว้ กดลองอีกครั้งใช้เลขคำขอเดิม จึงไม่เกิดรายการซ้ำ
var API = (function () {
  var LOCAL = !CONFIG.api, DB = 'bby_tr_db2', PENDING = 'bby_tr_pending';
  var lineId = '', idToken = '';
  var sim = { fail: '' }; // โหมดทดลอง: 'before' = เน็ตหลุดก่อนถึง, 'after' = บันทึกแล้วแต่คำตอบไม่กลับ

  function loadDb() {
    var raw = localStorage.getItem(DB);
    if (raw) return JSON.parse(raw);
    var db = BBY.emptyDb(); db.staff = MOCK.staff; return db;
  }
  function netError() { var e = new Error('เน็ตหลุด ยังไม่รู้ว่าบันทึกแล้วหรือยัง'); e.network = true; return e; }

  async function transport(req) {
    if (LOCAL) {
      await new Promise(function (r) { setTimeout(r, 120); });
      if (sim.fail === 'before') { sim.fail = ''; throw netError(); }
      var out = BBY.apply(loadDb(), req, { now: new Date(), stock: MOCK.stock });
      localStorage.setItem(DB, JSON.stringify(out.db));
      if (sim.fail === 'after') { sim.fail = ''; throw netError(); }
      return out.result;
    }
    var res;
    try { res = await (await fetch(CONFIG.api, { method: 'POST', body: JSON.stringify(Object.assign({ idToken: idToken }, req)) })).json(); }
    catch (x) { throw netError(); }
    if (res.retry) throw netError();
    if (!res.ok) { var e = new Error(res.error); e.user = true; e.extra = res.extra; throw e; }
    return res.result;
  }

  var pending = function () { return JSON.parse(localStorage.getItem(PENDING) || 'null'); };
  async function run(req) {
    try { var r = await transport(req); localStorage.removeItem(PENDING); return r; }
    catch (e) { if (!e.network) localStorage.removeItem(PENDING); throw e; }
  }
  function send(action, args) {
    var p = pending();
    if (p) return Promise.reject(new Error('มีคำสั่งก่อนหน้าค้างอยู่ กด "ส่งอีกครั้ง" ก่อน'));
    var req = { lineId: lineId, action: action, args: args, requestId: Date.now().toString(36) + Math.random().toString(36).slice(2, 8) };
    localStorage.setItem(PENDING, JSON.stringify(req));
    return run(req);
  }

  // ข้อมูลสำหรับแสดงผล
  async function state() {
    if (LOCAL) {
      var db = loadDb();
      db.staff = db.staff.length ? db.staff : MOCK.staff;
      return { db: db, stock: MOCK.stock, stockAt: '', me: BBY.userFor(db, lineId) };
    }
    var r = await (await fetch(CONFIG.api, { method: 'POST', body: JSON.stringify({ idToken: idToken, action: 'state' }) })).json();
    if (!r.ok) throw new Error(r.error);
    Object.assign(r.result.stock, cache);
    return r.result;
  }
  // โหมดจริง: สต็อกไม่ส่งมาทั้งไฟล์ ถามเฉพาะเลขที่เพิ่งสแกน
  var cache = {};
  async function lookup(sn, into) {
    if (LOCAL || into[sn]) return;
    try {
      var r = await (await fetch(CONFIG.api, { method: 'POST', body: JSON.stringify({ idToken: idToken, action: 'lookup', serials: [sn] }) })).json();
      if (r.ok) { Object.assign(cache, r.result); Object.assign(into, r.result); }
    } catch (x) { /* ไม่ได้ชื่อรุ่น ยังส่งใบได้ */ }
  }

  return { LOCAL: LOCAL, sim: sim, send: send, state: state, lookup: lookup, pending: pending,
    retry: function () { return run(pending()); },
    login: function (id, token) { lineId = id; idToken = token || ''; },
    reset: function () { localStorage.removeItem(DB); localStorage.removeItem(PENDING); } };
})();
