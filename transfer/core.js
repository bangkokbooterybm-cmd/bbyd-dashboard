// BBY Transfer: กติกาทั้งหมดอยู่ไฟล์นี้ ใช้ร่วมกันทั้งโหมดทดลองในเครื่องและ Apps Script
// (ฝั่ง Apps Script คัดลอกไฟล์นี้ไปเป็น core.gs ทั้งไฟล์ ไม่แก้)
var BBY = (function () {
  var HO = 'Head Office';
  var HO_COMPANY = 'BANGKOK BOOTERY THE EXOTIC COMPANY LIMITED (Head Office)';
  var MAX_BACKDATE = 7;
  // ชนิดสาขา กำหนดวันเตือน · Riverside Plaza และ Event Hub ยังเป็นการเดา รอยืนยัน
  var BRANCHES = {
    bkk: ['Head Office', 'Gaysorn Shop', 'Icon Siam Shop', 'Terminal 21 Shop', 'Paragon Lady', 'Paragon Men', 'Central Chidlom Men', 'Zen Men', 'Zen Lady', 'Siam Takashimaya Lady', 'Riverside Plaza Shop', 'Central World Event', 'Terminal Rama3 Shop', 'Terminal 21 Event', 'Event Hub'],
    upc: ['Porto De Phuket Shop', 'HuaHin Naresdamri Shop', 'Turtle Village Shop', 'Samui Airport Shop', 'Samui Lady', 'Phuket Central Event', 'Phuket Central Men', 'Phuket Central Lady', 'Patong Central Lady', 'Patong Central Men', 'Jungceylon Plaza Shop', 'Jungceylon Plaza Event', 'Terminal Pattaya Event'],
    online: ['Website', 'Shopee', 'Lazada', 'Facebook', 'Line Official', 'Online to Offline', 'Central Online'],
    office: ['กองละคร2', 'กองละคร4', 'Marketing Store', 'Woolrich Consign'],
    abroad: ['Singapore Event', 'Dubai Galleria AlWasl Shop', 'Brunei Event']
  };
  var DAYS = { bkk: 2, upc: 5, online: 2, office: 2, abroad: 14 };

  function kind(b) { for (var k in BRANCHES) if (BRANCHES[k].indexOf(b) >= 0) return k; return 'bkk'; }
  function allBranches() { return [].concat(BRANCHES.bkk, BRANCHES.upc, BRANCHES.online, BRANCHES.office, BRANCHES.abroad); }
  // ปลายทางที่ไม่มีคนสแกน office กดรับแทน
  function officeReceives(b) { return kind(b) === 'abroad' || (kind(b) === 'office' && b !== 'Woolrich Consign'); }
  function fail(msg, extra) { var e = new Error(msg); e.user = true; e.extra = extra || null; throw e; }
  function need(v, msg) { if (!v) fail(msg); return v; }
  function norm(sn) { return String(sn || '').trim().toUpperCase().replace(/[\s\-_.\/]+/g, ''); }
  function dayNo(d) { var p = d.split('-'); return Math.floor(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5); }
  function today(now) { return new Date(now.getTime() + 7 * 36e5).toISOString().slice(0, 10); }

  function emptyDb() { return { seq: {}, slips: [], bindings: [], staff: [], pulls: [], unlocks: [], log: [], done: {} }; }

  function done(i) { return i.sent && i.recv; }
  function openSlipOf(db, sn) {
    for (var n = 0; n < db.slips.length; n++) {
      var s = db.slips[n]; if (s.cancelled) continue;
      for (var m = 0; m < s.items.length; m++) if (s.items[m].sn === sn && !done(s.items[m])) return s;
    }
    return null;
  }
  function getSlip(db, id) { return need(db.slips.filter(function (s) { return s.id === id; })[0], 'ไม่พบใบ ' + id); }
  function status(s) {
    if (s.cancelled) return 'cancelled';
    var waitRecv = s.items.filter(function (i) { return i.sent && !i.recv; }).length;
    var waitSend = s.items.filter(function (i) { return !i.sent && i.recv; }).length;
    var full = s.items.filter(done).length;
    if (waitSend) return 'wait_source';
    if (waitRecv) return full ? 'partial' : 'wait_recv';
    return 'complete';
  }
  function overdue(s, now) {
    if (s.cancelled || status(s) === 'complete') return 0;
    var days = dayNo(today(now)) - dayNo(s.date);
    return days > DAYS[kind(s.to)] ? days : 0;
  }
  // สต็อกตอนนี้ = ไฟล์สต็อก + ของที่รับแล้วในระบบซึ่งไฟล์ยังไม่รู้ (ยังไม่ดึง หรือดึงหลังเวลาของไฟล์)
  function whereIs(db, stock, sn, stockAt) {
    var wh = stock && stock[sn] ? stock[sn].wh : null, last = '';
    db.slips.forEach(function (s) {
      if (s.cancelled) return;
      s.items.forEach(function (i) {
        if (i.sn === sn && done(i) && (!i.pulled || !stockAt || i.pulledAt > stockAt) && i.recvAt >= last) { wh = s.to; last = i.recvAt; }
      });
    });
    return wh;
  }
  function unlockOf(db, sn, from) { return (db.unlocks || []).filter(function (u) { return u.sn === sn && u.from === from && !u.used; })[0] || null; }
  // ชิ้นที่ไม่อยู่ในสต็อกต้นทาง ส่งไม่ได้ จนกว่าจะเคลียร์สต็อก หรือ Sup/office ปลดล็อก
  function locked(db, stock, sn, from, stockAt) {
    if (unlockOf(db, sn, from)) return '';
    var wh = whereIs(db, stock, sn, stockAt);
    if (wh === from) return '';
    return wh ? 'ไม่อยู่ในสต็อก ' + from + ' (ระบบบอกว่าอยู่ ' + wh + ')' : 'ไม่พบในสต็อก เช็กว่าอ่านเลขถูก';
  }
  function checkStock(db, ctx, list, from) {
    list.forEach(function (sn) {
      var why = locked(db, ctx.stock, sn, from, ctx.stockAt);
      if (why) fail(sn + ' ' + why + ' · ส่งไม่ได้ ให้เคลียร์สต็อกต้นทางก่อน', { locked: sn });
    });
  }
  // ใช้การปลดล็อกได้ครั้งเดียว และติดชื่อคนปลดไปกับชิ้นนั้น
  function useUnlock(db, i, from) {
    var u = unlockOf(db, i.sn, from);
    if (u) { u.used = true; i.unlocked = { by: u.by, reason: u.reason }; }
    return i;
  }
  function info(stock, sn) { var p = stock && stock[sn]; return { sn: sn, name: p ? p.name : '', color: p ? p.color : '' }; }
  function newId(db, date) {
    var ym = date.slice(2, 4) + date.slice(5, 7);
    db.seq[ym] = (db.seq[ym] || 0) + 1;
    return 'TR-' + ym + '-' + ('000' + db.seq[ym]).slice(-4);
  }
  function checkDate(date, now) {
    var t = today(now), d = date || t;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) fail('วันที่ไม่ถูกต้อง');
    var back = dayNo(t) - dayNo(d);
    if (back < 0) fail('เลือกวันล่วงหน้าไม่ได้');
    if (back > MAX_BACKDATE) fail('ย้อนหลังได้ไม่เกิน ' + MAX_BACKDATE + ' วัน');
    return d;
  }
  function checkRoute(from, to) {
    need(allBranches().indexOf(from) >= 0, 'เลือกสาขาต้นทาง');
    need(allBranches().indexOf(to) >= 0, 'เลือกสาขาปลายทาง');
    if (from === to) fail('ต้นทางกับปลายทางต้องคนละสาขา');
  }
  function serials(list) {
    var out = [];
    (list || []).forEach(function (x) { var s = norm(x); if (s && out.indexOf(s) < 0) out.push(s); });
    need(out.length, 'ยังไม่มีสินค้าในใบ');
    return out;
  }
  function checkFree(db, list, allowId) {
    list.forEach(function (sn) {
      var o = openSlipOf(db, sn);
      if (o && o.id !== allowId) fail(sn + ' อยู่ในใบ ' + o.id + ' (' + o.from + ' → ' + o.to + ') ที่ยังไม่จบ โดย ' + o.sender.name, { slip: o.id, sn: sn });
    });
  }
  function needOffice(user) { if (user.role !== 'office') fail('เฉพาะหลังบ้าน'); }
  function item(stock, sn, sent, recv, user, at) {
    var i = info(stock, sn);
    i.sent = sent; i.recv = recv; i.pulled = null;
    if (sent) { i.sentBy = user.name; i.sentAt = at; }
    if (recv) { i.recvBy = user.name; i.recvAt = at; }
    return i;
  }

  var ACTIONS = {
    send: function (db, user, a, ctx) {
      checkRoute(a.from, a.to);
      var date = checkDate(a.date, ctx.now), list = serials(a.items);
      need(a.approver, 'เลือกผู้อนุมัติ');
      need(a.reason, 'เลือกเหตุผลโอน');
      checkFree(db, list);
      checkStock(db, ctx, list, a.from);
      var s = { id: newId(db, date), origin: 'send', from: a.from, to: a.to, date: date, createdAt: ctx.at, sender: { code: user.code, name: user.name },
        requester: a.requester || '', approver: a.approver, reason: a.reason, cancelled: false, items: list.map(function (sn) { return useUnlock(db, item(ctx.stock, sn, true, false, user, ctx.at), a.from); }) };
      db.slips.push(s);
      return { slip: s.id };
    },
    edit: function (db, user, a, ctx) {
      var s = getSlip(db, a.slip);
      if (s.cancelled) fail('ใบนี้ยกเลิกแล้ว');
      var touched = s.items.some(function (i) { return i.recv; });
      if (user.role !== 'office') {
        if (s.sender.code !== user.code) fail('แก้ได้เฉพาะคนทำใบ หรือหลังบ้าน');
        if (touched) fail('ปลายทางรับแล้ว ให้หลังบ้านแก้');
      }
      var list = serials(a.items);
      checkFree(db, list, s.id);
      var keep = {};
      s.items.forEach(function (i) { keep[i.sn] = i; });
      checkStock(db, ctx, list.filter(function (sn) { return !keep[sn]; }), s.from);
      var warn = s.items.some(function (i) { return i.pulled && list.indexOf(i.sn) < 0; });
      s.items = list.map(function (sn) { return keep[sn] || useUnlock(db, item(ctx.stock, sn, true, false, user, ctx.at), s.from); });
      return { slip: s.id, fixOdoo: warn };
    },
    cancel: function (db, user, a) {
      var s = getSlip(db, a.slip);
      if (s.cancelled) return { slip: s.id };
      if (user.role !== 'office') {
        if (s.sender.code !== user.code) fail('ยกเลิกได้เฉพาะคนทำใบ หรือหลังบ้าน');
        if (s.items.some(function (i) { return i.recv; })) fail('ปลายทางรับแล้ว ให้หลังบ้านยกเลิก');
      }
      s.cancelled = true;
      return { slip: s.id, fixOdoo: s.items.some(function (i) { return i.pulled; }) };
    },
    receive: function (db, user, a, ctx) {
      var s = getSlip(db, a.slip);
      if (s.cancelled) fail('ใบนี้ยกเลิกแล้ว');
      if (a.byOffice) needOffice(user);
      var list = serials(a.items), got = 0, already = [], extra = [];
      list.forEach(function (sn) {
        var i = s.items.filter(function (x) { return x.sn === sn; })[0];
        if (i) {
          if (i.recv) { already.push(sn); return; }
          i.recv = true; i.recvBy = user.name; i.recvAt = ctx.at; got++;
        } else {
          checkFree(db, [sn]);
          s.items.push(item(ctx.stock, sn, false, true, user, ctx.at)); extra.push(sn);
        }
      });
      return { slip: s.id, got: got, already: already, extra: extra };
    },
    receiveFirst: function (db, user, a, ctx) {
      checkRoute(a.from, a.to);
      var list = serials(a.items);
      list.forEach(function (sn) {
        var o = openSlipOf(db, sn);
        if (o && o.from === a.from && o.to === a.to) fail(sn + ' มีใบ ' + o.id + ' รออยู่แล้ว เปิดใบนั้นเพื่อรับ', { slip: o.id, sn: sn });
      });
      checkFree(db, list);
      var date = today(ctx.now);
      var s = { id: newId(db, date), origin: 'receive', from: a.from, to: a.to, date: date, createdAt: ctx.at, sender: { code: '', name: '' },
        requester: '', approver: '', reason: '', cancelled: false, items: list.map(function (sn) { return item(ctx.stock, sn, false, true, user, ctx.at); }) };
      s.sender.name = user.name + ' (ผู้รับ)';
      db.slips.push(s);
      return { slip: s.id };
    },
    // ต้นทางยืนยันของที่ปลายทางรับไว้ก่อน · items = ชิ้นที่ส่งจริง ที่เหลือถูกปฏิเสธ
    confirmSend: function (db, user, a, ctx) {
      var s = getSlip(db, a.slip);
      var wait = s.items.filter(function (i) { return i.recv && !i.sent; });
      if (!wait.length) return { slip: s.id, confirmed: 0 };
      var yes = (a.items || []).map(norm), n = 0;
      if (yes.length) { need(a.approver || s.approver, 'เลือกผู้อนุมัติ'); need(a.reason || s.reason, 'เลือกเหตุผลโอน'); }
      checkStock(db, ctx, wait.filter(function (i) { return yes.indexOf(i.sn) >= 0; }).map(function (i) { return i.sn; }), s.from);
      wait.forEach(function (i) { if (yes.indexOf(i.sn) >= 0) { useUnlock(db, i, s.from); i.sent = true; i.sentBy = user.name; i.sentAt = ctx.at; n++; } });
      s.items = s.items.filter(function (i) { return i.sent; });
      if (!s.items.length) s.cancelled = true;
      if (n) {
        s.approver = a.approver || s.approver; s.reason = a.reason || s.reason;
        if (a.date) s.date = checkDate(a.date, ctx.now);
        if (s.origin === 'receive') s.sender = { code: user.code, name: user.name };
      }
      return { slip: s.id, confirmed: n };
    },
    pull: function (db, user, a, ctx) {
      needOffice(user);
      var picked = [];
      (a.slips || []).forEach(function (id) {
        var s = getSlip(db, id);
        if (s.cancelled) return;
        s.items.forEach(function (i) { if (done(i) && !i.pulled && ctx.stock[i.sn] && ctx.stock[i.sn].lotExt) picked.push([s, i]); });
      });
      need(picked.length, 'ไม่มีชิ้นใหม่ให้ดึง (อาจมีคนดึงไปแล้ว)');
      var pid = 'P' + (db.pulls.length + 1);
      picked.forEach(function (p) { p[1].pulled = pid; p[1].pulledAt = ctx.at; });
      db.pulls.push({ id: pid, by: user.name, at: ctx.at, rows: picked.map(function (p) { return { slip: p[0].id, sn: p[1].sn }; }) });
      return { pull: pid };
    },
    unlock: function (db, user, a, ctx) {
      if (user.role !== 'sup' && user.role !== 'office') fail('ปลดล็อกได้เฉพาะ Sup หรือหลังบ้าน');
      var sn = need(norm(a.sn), 'ใส่เลขบาร์โค้ด'), reason = need(String(a.reason || '').trim(), 'ใส่เหตุผล');
      need(allBranches().indexOf(a.from) >= 0, 'เลือกสาขาต้นทาง');
      if (!locked(db, ctx.stock, sn, a.from, ctx.stockAt)) fail('ชิ้นนี้ไม่ได้ถูกล็อกที่ ' + a.from);
      db.unlocks = db.unlocks || [];
      db.unlocks.push({ id: 'U' + (db.unlocks.length + 1), sn: sn, from: a.from, by: user.name, reason: reason, at: ctx.at, used: false });
      return { sn: sn };
    },
    bind: function (db, user, a, ctx) {
      var code = norm(a.code);
      var st = db.staff.filter(function (x) { return norm(x.code) === code; })[0];
      if (!st || st.status !== 'active') fail('ไม่พบรหัสนี้ หรือรหัสถูกปิดแล้ว');
      var other = db.bindings.filter(function (b) { return b.code === st.code && b.lineId !== ctx.lineId; })[0];
      if (other) fail('รหัสนี้ผูกกับ LINE อื่นอยู่ ให้หลังบ้านปลดผูกก่อน');
      db.bindings = db.bindings.filter(function (b) { return b.lineId !== ctx.lineId; });
      db.bindings.push({ lineId: ctx.lineId, code: st.code, at: ctx.at });
      return { name: st.name };
    },
    unbind: function (db, user, a) {
      needOffice(user);
      db.bindings = db.bindings.filter(function (b) { return b.code !== a.code; });
      return {};
    }
  };

  function userFor(db, lineId) {
    var b = db.bindings.filter(function (x) { return x.lineId === lineId; })[0];
    if (!b) return null;
    var st = db.staff.filter(function (x) { return x.code === b.code; })[0];
    return st && st.status === 'active' ? st : null;
  }

  // ทำงานบนสำเนา ถ้าผิดพลาดฐานข้อมูลเดิมไม่เปลี่ยน · requestId เดิมส่งซ้ำได้ผลเดิม ไม่ทำซ้ำ
  function apply(db, req, env) {
    var key = req.lineId + ':' + req.requestId;
    need(req.requestId, 'ไม่มีเลขคำขอ');
    if (db.done[key]) return { db: db, result: db.done[key], repeated: true };
    var next = JSON.parse(JSON.stringify(db));
    var user = userFor(next, req.lineId);
    if (req.action !== 'bind' && !user) fail('ยังไม่ได้ผูกรหัส หรือรหัสถูกปิดแล้ว', { bind: true });
    var fn = need(ACTIONS[req.action], 'คำสั่งไม่ถูกต้อง');
    var ctx = { now: env.now, at: env.now.toISOString(), stock: env.stock || {}, stockAt: env.stockAt || '', lineId: req.lineId };
    var result = fn(next, user, req.args || {}, ctx);
    next.done[key] = result;
    next.log.push({ at: ctx.at, by: user ? user.name : req.lineId, action: req.action, args: req.args });
    return { db: next, result: result, repeated: false };
  }

  // ไฟล์ import: หนึ่งหัวต่อหนึ่งใบ · รูปแบบเดียวกับหน้า Warehouse Transfer ของงานอีเวนต์ เพิ่มคอลัมน์ Note
  function importSheets(db, pullId, stock) {
    var pull = need(db.pulls.filter(function (p) { return p.id === pullId; })[0], 'ไม่พบรอบดึง');
    var s1 = [['Schedule Date', 'From Company', 'From Warehouse', 'From Picking Type', 'To Company', 'To Warehouse', 'To Picking Type', 'Line/Product/External ID', 'Line/Quantity', 'Line/Unit', 'Note']];
    var s2 = [['Lot/Serial Number / External ID', 'Product / External Id', 'Quantity']];
    var bySlip = {}, order = [];
    pull.rows.forEach(function (r) { if (!bySlip[r.slip]) { bySlip[r.slip] = []; order.push(r.slip); } bySlip[r.slip].push(r.sn); });
    var company = function (w) { return w === HO ? HO_COMPANY : w; };
    order.forEach(function (id) {
      var s = getSlip(db, id), agg = {};
      bySlip[id].forEach(function (sn) {
        var p = stock[sn];
        agg[p.prodExt] = agg[p.prodExt] || { q: 0, u: p.unit };
        agg[p.prodExt].q++;
        s2.push([p.lotExt, p.prodExt, 1]);
      });
      Object.keys(agg).sort().forEach(function (pid, n) {
        var head = n ? [null, null, null, null, null, null, null] : [{ d: dayNo(s.date) + 25569, iso: s.date }, company(s.from), s.from, s.from + ': Delivery (WH)', company(s.to), s.to, s.to + ': Receipt (WH)'];
        s1.push(head.concat([pid, agg[pid].q, agg[pid].u, n ? null : s.id]));
      });
    });
    return [s1, s2];
  }

  // ข้อความตามโน้ต LINE เดิม
  function noteText(s) {
    var d = s.date.split('-');
    var sent = s.items.filter(function (i) { return i.sent; });
    var out = ['วันที่ ' + d[2] + '/' + d[1] + '/' + (+d[0] + 543), 'สินค้าโอนออก ' + s.from, s.from + ' ➡️ ' + s.to, 'จำนวน : ' + sent.length + ' ชิ้น',
      'ผู้ขอสินค้า : ' + s.requester, 'ผู้ส่ง : ' + s.sender.name, 'ผู้รับ : ', 'ผู้อนุมัติ : ' + s.approver, 'เหตุผลโอน : ' + s.reason, 'เลขใบโอน : ' + s.id];
    sent.forEach(function (i, n) { out.push((n + 1) + '. ' + (i.name || '(ไม่พบในสต็อกเช้านี้)') + (i.color ? ' (' + i.color + ')' : ''), '   ' + i.sn); });
    return out.join('\n');
  }
  function notifyText(s, user) {
    var wait = s.items.filter(function (i) { return i.recv && !i.sent; });
    var out = ['⚠ ' + s.from + ' ช่วยยืนยันโอนออก', 'ใบโอน ' + s.id, s.from + ' → ' + s.to, 'ปลายทางรับแล้ว · ' + user];
    wait.forEach(function (i, n) { out.push((n + 1) + '. ' + (i.name || '') + (i.color ? ' (' + i.color + ')' : ''), '   ' + i.sn); });
    out.push('รวม ' + wait.length + ' ชิ้น');
    return out.join('\n');
  }
  function reminderText(db, now) {
    var late = db.slips.filter(function (s) { return overdue(s, now); });
    return ['⚠ ใบโอนค้างเกินกำหนด ' + late.length + ' ใบ'].concat(late.map(function (s) {
      return s.id + ' · ' + s.from + ' → ' + s.to + ' · ' + overdue(s, now) + ' วัน · ' + (status(s) === 'wait_source' ? 'รอต้นทางยืนยัน' : 'รอปลายทางรับ');
    })).join('\n');
  }

  return { emptyDb: emptyDb, apply: apply, userFor: userFor, status: status, overdue: overdue, whereIs: whereIs, locked: locked, unlockOf: unlockOf, openSlipOf: openSlipOf,
    importSheets: importSheets, noteText: noteText, notifyText: notifyText, reminderText: reminderText, norm: norm, today: today,
    kind: kind, officeReceives: officeReceives, allBranches: allBranches, DAYS: DAYS, MAX_BACKDATE: MAX_BACKDATE };
})();
