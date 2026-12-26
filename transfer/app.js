(function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var APPROVERS = ['อุกฤษ (BM)', 'อัญชลี (Sup)', 'วิภาพร (Sup)', 'ถนอมลักษณ์ (Sup)'];
  var REASONS = ['โอนเพื่อจำหน่าย', 'โอนเพื่อวางขายหน้าร้าน', 'โอนเพื่อเป็นตัวอย่างงานออเดอร์', 'โอนเพื่อขายออนไลน์', 'อื่นๆ'];
  var STATUS = { wait_recv: ['รอรับ', ''], partial: ['รับบางส่วน', 'warn'], wait_source: ['รอต้นทางยืนยัน', 'warn'], complete: ['ครบแล้ว', 'ok'], cancelled: ['ยกเลิก', 'bad'] };
  var S = null; // { db, stock, me }
  // ร่างใบเก็บในเครื่อง ปิดหน้าหรือย้ายจากหน้าที่กล้องเปิดไม่ได้แล้วของไม่หาย
  var DRAFT = 'bby_tr_draft';
  var fresh = function () { return { from: '', to: '', date: '', approver: '', reason: '', other: '', requester: '', items: [], failed: [] }; };
  var thumbs = {}; // รูปย่อของรูปที่อ่านไม่ผ่าน เก็บเฉพาะตอนเปิดหน้าอยู่
  var D = Object.assign(fresh(), JSON.parse(localStorage.getItem(DRAFT) || 'null') || {});
  var keep = function () { localStorage.setItem(DRAFT, JSON.stringify(D)); };
  var V = { tab: 'send', screen: '', slip: '', picked: [], msg: null, office: 'import', off: {}, branch: localStorage.getItem('bby_tr_branch') || '' };

  var ICONS = { send: 'M4 12l16-8-6 16-3-7z', receive: 'M4 13v6h16v-6M12 4v11M7 10l5 5 5-5', office: 'M4 5h16v4H4zM6 9v10h12V9M10 13h4', unlock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6-1', cam: 'M4 8h3l2-2h6l2 2h3v11H4zM12 10a3 3 0 1 0 .01 0', copy: 'M9 9h10v11H9zM5 15V4h10', x: 'M6 6l12 12M18 6L6 18', dl: 'M12 4v11M7 10l5 5 5-5M5 20h14', bag: 'M6 8h12l1 12H5zM9 8a3 3 0 0 1 6 0' };
  var ic = function (n) { return '<svg class="i" viewBox="0 0 24 24"><path d="' + ICONS[n] + '"/></svg>'; };
  var xbtn = function (attr, label) { return '<button class="icon" ' + attr + ' aria-label="' + (label || 'ลบ') + '">' + ic('x') + '</button>'; };
  var act_ = function (html) { return '<div class="spacer"></div><div class="act">' + html + '</div>'; };

  function say(text, kind) { V.msg = { text: text, kind: kind || '' }; var m = $('msg'); if (m) { m.hidden = false; m.className = 'msg ' + V.msg.kind; m.textContent = text; } }
  function go(tab, screen, slip) { SCAN.stop(); V.tab = tab; V.screen = screen || ''; V.slip = slip || ''; V.picked = []; V.failed = []; V.msg = null; render(); window.scrollTo(0, 0); }
  async function act(action, args, then) {
    try {
      var r = await API.send(action, args);
      S = await API.state(); V.msg = null;
      if (then) then(r);
      render();
    } catch (e) {
      if (e.extra && e.extra.bind) { S = await API.state(); render(); }
      else if (e.network) render();
      say(e.message, 'bad');
    }
  }

  var now = function () { return new Date(); };
  var slips = function () { return S.db.slips.slice().reverse(); };
  var slipById = function (id) { return S.db.slips.filter(function (s) { return s.id === id; })[0]; };
  var dm = function (iso) { var p = iso.slice(0, 10).split('-'); return p[2] + '/' + p[1]; };
  var chip = function (s) { var t = STATUS[BBY.status(s)]; return '<span class="chip ' + t[1] + '">' + t[0] + '</span>'; };
  var itemName = function (i) { return (i.name || 'ไม่พบในสต็อกเช้านี้') + (i.color ? ' · ' + i.color : ''); };
  function opts(list, val, blank) {
    return '<option value="">' + (blank || 'เลือก') + '</option>' + list.map(function (x) { return '<option' + (x === val ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('');
  }
  function select(id, label, list, val) { return '<div><label class="f" for="' + id + '">' + label + '</label><select id="' + id + '">' + opts(list, val) + '</select></div>'; }
  function lateBar(filter) {
    var late = slips().filter(function (s) { return BBY.overdue(s, now()) && filter(s); });
    if (!late.length) return '';
    return '<button class="redbar" data-open="' + late[0].id + '">⚠ ค้างรับเกินกำหนด ' + late.length + ' ใบ · ' + late[0].id + ' (' + BBY.overdue(late[0], now()) + ' วัน)</button>';
  }
  function card(s, extra) {
    var late = BBY.overdue(s, now());
    return '<div class="card' + (late ? ' late' : '') + '" data-open="' + s.id + '"><div class="row"><span class="num">' + s.id + '</span>' + chip(s) + '</div>' +
      esc(s.from) + ' → <b>' + esc(s.to) + '</b><small>' + s.items.length + ' ชิ้น · ' + dm(s.date) + ' · ส่งโดย ' + esc(s.sender.name) + (late ? ' · ค้าง ' + late + ' วัน' : '') + '</small>' + (extra || '') + '</div>';
  }
  function itemCard(i, right, cls, note) {
    return '<div class="card ' + (cls || '') + '"><div class="row"><span class="pic">' + ic('bag') + '</span><div class="grow">' + esc(itemName(i)) + '<small><code>' + esc(i.sn) + '</code></small>' + (note ? '<small>' + esc(note) + '</small>' : '') + '</div>' + (right || '') + '</div></div>';
  }
  var lookup = function (sn) { var p = S.stock[sn]; return { sn: sn, name: p ? p.name : '', color: p ? p.color : '' }; };
  var lockOf = function (sn, from) { return from ? BBY.locked(S.db, S.stock, sn, from, S.stockAt) : ''; };

  // ---------- กล่องสแกน ใช้ร่วมทุกหน้า ----------
  function scanBox(photos) {
    return (photos ? '<label class="btn albumbig">' + ic('cam') + ' แนบรูปสินค้า (เลือกหลายรูป)<input id="files" type="file" accept="image/*" multiple hidden></label>' : '') +
      '<button class="btn" id="live">สแกนสด</button><div id="cam" hidden><video id="video" playsinline muted></video>' +
      '<small>ถือห่างป้ายประมาณ 15–20 ซม. · ป้ายเล็กกดซูม</small><div><button class="btn small" id="zoom" hidden>ซูม 2x</button><button class="btn small" id="torch" hidden>ไฟฉาย</button><button class="btn small" id="stop">ปิดกล้อง</button></div></div>' +
      '<button class="btn" id="ext" hidden></button><div class="two"><input type="text" id="typed" placeholder="พิมพ์เลขบาร์โค้ด" autocapitalize="characters"><button class="btn" id="add" style="margin:0">เพิ่ม</button></div>';
  }
  function wireScan(onCode, onPhotoFail) {
    var live = $('live'); if (!live) return;
    var add = async function (v) { v = BBY.norm(v); if (v) { await API.lookup(v, S.stock); onCode(v); } };
    $('add').onclick = function () { add($('typed').value); $('typed').value = ''; };
    $('typed').onkeydown = function (e) { if (e.key === 'Enter') $('add').onclick(); };
    var off = function () { SCAN.stop(); $('cam').hidden = true; };
    $('stop').onclick = off;
    live.onclick = async function () {
      $('cam').hidden = false;
      try { await SCAN.live($('video'), add, camTools); }
      catch (x) {
        off();
        var ua = navigator.userAgent;
        if (!/\bLine\//.test(ua)) return say('เปิดกล้องไม่ได้ (' + x.name + ') แนบรูปหรือพิมพ์เลขแทนได้', 'bad');
        var app = /Android/.test(ua) ? 'Chrome' : 'Safari';
        say('เปิดกล้องในแอป LINE ไม่ได้ กดปุ่ม "เปิดใน ' + app + '" · ของที่กรอกไว้ในหน้านี้จะไม่ตามไป', 'warn');
        $('ext').textContent = 'เปิดใน ' + app; $('ext').hidden = false;
        $('ext').onclick = function () { var u = new URL(location.href); u.searchParams.set('openExternalBrowser', '1'); location.href = u; };
      }
    };
    if ($('files')) $('files').onchange = async function (e) {
      var files = Array.from(e.target.files); e.target.value = '';
      var bad = 0;
      for (var n = 0; n < files.length; n++) {
        say('กำลังอ่านรูป ' + (n + 1) + '/' + files.length + ' …');
        var v = null;
        try { v = await SCAN.photo(files[n]); } catch (x) { say(x.message, 'bad'); }
        if (v) await add(v); else { bad++; onPhotoFail && onPhotoFail(files[n]); }
      }
      say('อ่านได้ ' + (files.length - bad) + ' จาก ' + files.length + ' รูป' + (bad ? ' · รูปที่อ่านไม่ได้ให้สแกนสดหรือพิมพ์เลข' : ''), bad ? 'warn' : '');
    };
  }
  function camTools(track) {
    var caps = track.getCapabilities ? track.getCapabilities() : {}, z = $('zoom'), f = $('torch'), zoomed = false, lit = false;
    var set = function (o) { return track.applyConstraints({ advanced: [o] }).catch(function () { say('เครื่องนี้ทำไม่ได้', 'warn'); }); };
    z.hidden = !(caps.zoom && caps.zoom.max > (caps.zoom.min || 1)); f.hidden = !caps.torch;
    z.onclick = function () { zoomed = !zoomed; set({ zoom: zoomed ? Math.min(caps.zoom.max, 2) : Math.max(1, caps.zoom.min || 1) }); };
    f.onclick = function () { lit = !lit; set({ torch: lit }); };
  }

  // ---------- หน้าจอ: ต่อ 1 หน้า คืน {title, sub, html, wire} ----------
  var P = {};

  P.send = function () {
    var waiting = slips().filter(function (s) { return BBY.status(s) === 'wait_source' && (!D.from || s.from === D.from); });
    var html = lateBar(function (s) { return !D.from || s.from === D.from; }) +
      '<div class="two">' + select('from', 'ส่งจากสาขา', BBY.allBranches(), D.from) + select('to', 'ส่งไปสาขา', BBY.allBranches(), D.to) + '</div>' +
      (waiting.length ? '<div class="banner">' + ic('send') + '<b>รอยืนยันโอนออก ' + waiting.length + ' ใบ</b></div>' + waiting.map(function (s) { return card(s); }).join('') : '') +
      scanBox(true) + '<div id="list"></div>' +
      slips().filter(function (s) { return s.sender.code === S.me.code && BBY.status(s) === 'wait_recv'; }).slice(0, 5).map(function (s) { return card(s); }).join('') +
      act_('<button class="btn primary" id="next">ต่อไป · รายละเอียดใบ</button>');
    function list() {
      var blocked = 0;
      $('list').innerHTML = '<h3>รายการในใบ · ' + D.items.length + ' ชิ้น</h3>' + D.failed.map(function (f, n) {
        return '<div class="card bad"><div class="row">' + (thumbs[f] ? '<img class="thumb" src="' + thumbs[f] + '" alt="">' : '') + '<div class="grow">รูป ' + esc(f) + ' อ่านไม่ผ่าน<br><button class="btn primary small" data-scan="' + n + '">สแกนชิ้นนี้</button><button class="btn small" data-unfail="' + n + '">เอาออก</button></div></div></div>';
      }).join('') + D.items.map(function (sn, n) {
        var o = BBY.openSlipOf(S.db, sn), w = o ? 'อยู่ในใบ ' + o.id + ' ที่ยังไม่จบ ส่งไม่ได้' : lockOf(sn, D.from);
        var u = D.from && BBY.unlockOf(S.db, sn, D.from);
        if (w) blocked++;
        return itemCard(lookup(sn), xbtn('data-rm="' + n + '"'), w ? 'bad' : u ? 'warn' : '',
          w ? w + (o ? '' : ' · ส่งไม่ได้ ให้เคลียร์สต็อกต้นทางก่อน หรือให้ Sup/office ปลดล็อก') : u ? 'ปลดล็อกโดย ' + u.by + ' · ' + u.reason : '');
      }).join('') + (blocked ? '<button class="btn" id="recheck">เช็กอีกครั้ง (หลังปลดล็อก)</button>' : '');
      $('next').disabled = !D.items.length || !!blocked || !D.from || !D.to || D.from === D.to;
      $('next').textContent = blocked ? 'ต่อไป · มีชิ้นที่ล็อกอยู่' : 'ต่อไป · รายละเอียดใบ';
      if ($('recheck')) $('recheck').onclick = async function () { S = await API.state(); list(); };
      $('list').querySelectorAll('[data-scan]').forEach(function (b) { b.onclick = function () { D.failed.splice(+b.dataset.scan, 1); keep(); list(); $('live').scrollIntoView(); $('live').click(); }; });
      $('list').querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { D.items.splice(+b.dataset.rm, 1); keep(); list(); }; });
      $('list').querySelectorAll('[data-unfail]').forEach(function (b) { b.onclick = function () { D.failed.splice(+b.dataset.unfail, 1); keep(); list(); }; });
    }
    return { eye: 'NEW TRANSFER', title: 'Send Stock', sub: 'แนบรูปสินค้าพร้อมป้าย อ่านไม่ผ่านค่อยสแกน', html: html, wire: function () {
      $('from').onchange = function () { D.from = this.value; keep(); render(); };
      $('to').onchange = function () { D.to = this.value; keep(); list(); };
      $('next').onclick = function () { go('send', 'details'); };
      wireScan(function (sn) {
        if (D.items.indexOf(sn) >= 0) return say('สแกนซ้ำ ' + sn + ' ไม่นับเพิ่ม', 'warn');
        D.items.push(sn); keep(); list(); say('เพิ่มแล้ว ' + sn);
      }, function (file) { thumbs[file.name] = URL.createObjectURL(file); D.failed.push(file.name); keep(); list(); });
      list();
    } };
  };

  // Sup หรือหลังบ้านปลดล็อกชิ้นที่ระบบบอกว่าไม่อยู่ต้นทาง
  function unlockForm() {
    return '<div class="card">' + select('ufrom', 'สาขาต้นทาง', BBY.allBranches(), V.ufrom) + '<label class="f">เลขบาร์โค้ด</label><input type="text" id="usn" autocapitalize="characters">' +
      '<label class="f">เหตุผล</label><input type="text" id="ureason" placeholder="เช่น ของอยู่ร้านจริง Odoo ยังไม่อัปเดต"></div>' +
      '<h3>ปลดล็อกแล้ว</h3>' + ((S.db.unlocks || []).slice().reverse().slice(0, 30).map(function (u) {
        return '<div class="card"><code>' + esc(u.sn) + '</code> · ' + esc(u.from) + '<small>' + dm(BBY.today(new Date(u.at))) + ' · ' + esc(u.by) + ' · ' + esc(u.reason) + (u.used ? ' · ใช้แล้ว' : ' · ยังไม่ใช้') + '</small></div>';
      }).join('') || '<div class="card">ไม่มีรายการ</div>') + act_('<button class="btn primary" id="ugo">ปลดล็อกชิ้นนี้</button>');
  }
  function wireUnlock() {
    $('ufrom').onchange = function () { V.ufrom = this.value; };
    $('ugo').onclick = async function () {
      var sn = BBY.norm($('usn').value);
      await API.lookup(sn, S.stock);
      act('unlock', { sn: sn, from: $('ufrom').value, reason: $('ureason').value }, function () { window.alert('ปลดล็อก ' + sn + ' แล้ว ใช้ได้หนึ่งครั้ง'); });
    };
  }
  P.unlock = function () { return { eye: 'UNLOCK', title: 'Unlock', sub: 'ปลดล็อกชิ้นที่ระบบบอกว่าไม่อยู่ต้นทาง', html: unlockForm(), wire: wireUnlock }; };

  P.details = function () {
    var t = BBY.today(now()), min = new Date(Date.parse(t) - BBY.MAX_BACKDATE * 864e5).toISOString().slice(0, 10);
    var html = '<h3>' + D.items.length + ' ชิ้น · ' + esc(D.from) + ' → ' + esc(D.to) + '</h3>' +
      '<label class="f">วันที่โอน (ย้อนหลังได้ไม่เกิน ' + BBY.MAX_BACKDATE + ' วัน)</label><input type="date" id="date" min="' + min + '" max="' + t + '" value="' + (D.date || t) + '">' +
      '<label class="f">ผู้ส่ง</label><input type="text" value="' + esc(S.me.name) + '" disabled>' +
      select('approver', 'ผู้อนุมัติ', APPROVERS, D.approver) +
      '<label class="f">ผู้ขอสินค้า</label><input type="text" id="requester" value="' + esc(D.requester) + '">' +
      select('reason', 'เหตุผลโอน', REASONS, D.reason) +
      '<input type="text" id="other" placeholder="พิมพ์เหตุผล…" value="' + esc(D.other) + '"' + (D.reason === 'อื่นๆ' ? '' : ' hidden') + '>' +
      '<div class="links"><button id="back">กลับไปแก้รายการ</button></div>' + act_('<button class="btn primary" id="ok">ส่ง ' + D.items.length + ' ชิ้น → ' + esc(D.to) + '</button>');
    return { eye: 'NEW TRANSFER', title: 'Send Stock', sub: 'กรอกรายละเอียดใบ แล้วกดส่ง', html: html, wire: function () {
      ['date', 'approver', 'requester', 'reason', 'other'].forEach(function (k) { $(k).oninput = function () { D[k] = this.value; keep(); if (k === 'reason') $('other').hidden = this.value !== 'อื่นๆ'; }; });
      $('back').onclick = function () { go('send'); };
      $('ok').onclick = function () {
        this.disabled = true;
        var btn = this;
        act('send', { from: D.from, to: D.to, items: D.items, date: D.date, approver: D.approver, requester: D.requester, reason: D.reason === 'อื่นๆ' ? D.other.trim() : D.reason }, function (r) {
          D = Object.assign(fresh(), { from: D.from }); keep(); V.screen = 'sent'; V.slip = r.slip;
        }).then(function () { btn.disabled = false; });
      };
    } };
  };

  function copy(text) {
    navigator.clipboard.writeText(text).then(function () { say('คัดลอกแล้ว ไปแปะใน LINE ได้เลย'); }, function () { window.prompt('คัดลอกข้อความนี้', text); });
  }
  P.sent = function () {
    var s = slipById(V.slip), text = BBY.noteText(s), open = BBY.status(s) === 'wait_recv' && s.sender.code === S.me.code;
    return { eye: 'TRANSFER CREATED', title: 'Sent', sub: 'คัดลอกใบโอนไปสร้างโน้ต LINE', html: '<div class="card big"><span class="lbl">เลขใบโอน</span><div class="num">' + s.id + '</div>' + esc(s.from) + ' → <b>' + esc(s.to) + '</b><small>' + s.items.length + ' ชิ้น · ' + dm(s.date) + ' · ผู้ส่ง ' + esc(s.sender.name) + '</small>' + chip(s) + '</div>' +
      (open ? '<div class="links"><button id="edit">แก้ใบ</button><button id="cancel">ยกเลิกใบ</button></div><p class="hint">แก้หรือยกเลิกได้จนกว่าปลายทางกดรับ หลังจากนั้นให้หลังบ้านทำ</p>' : '') +
      '<label class="f">ข้อความที่จะคัดลอก</label><pre>' + esc(text) + '</pre><p class="hint">แนบรูปสินค้าในโน้ตเองเหมือนเดิม</p>' + act_('<button class="btn primary" id="copy">' + ic('copy') + ' คัดลอกใบโอน</button>'),
      wire: function () {
        $('copy').onclick = function () { copy(text); };
        if ($('edit')) $('edit').onclick = function () { go('send', 'edit', s.id); };
        if ($('cancel')) $('cancel').onclick = function () { if (window.confirm('ยกเลิกใบ ' + s.id + ' ?')) act('cancel', { slip: s.id }); };
      } };
  };

  P.edit = function () {
    var s = slipById(V.slip);
    V.picked = s.items.map(function (i) { return i.sn; });
    function list() {
      $('list').innerHTML = V.picked.map(function (sn, n) { return itemCard(lookup(sn), xbtn('data-rm="' + n + '"')); }).join('');
      $('list').querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { V.picked.splice(+b.dataset.rm, 1); list(); }; });
    }
    return { eye: 'EDIT', title: s.id, sub: 'แก้รายการในใบ', html: scanBox(true) + '<div id="list"></div>' + act_('<div class="two"><button class="btn" id="drop">ยกเลิกทั้งใบ</button><button class="btn primary" id="save">บันทึกการแก้</button></div>'),
      wire: function () {
        wireScan(function (sn) { if (V.picked.indexOf(sn) < 0) { V.picked.push(sn); list(); } });
        $('save').onclick = function () { act('edit', { slip: s.id, items: V.picked }, function (r) { V.screen = S.me.role === 'office' ? 'slip' : 'sent'; if (r.fixOdoo) window.alert('ใบนี้ดึงเข้าไฟล์ Odoo ไปแล้ว ต้องแก้ใน Odoo ด้วย'); }); };
        $('drop').onclick = function () {
          if (window.confirm('ยกเลิกทั้งใบ ' + s.id + ' ?')) act('cancel', { slip: s.id }, function (r) { V.screen = 'slip'; if (r.fixOdoo) window.alert('ใบนี้ดึงเข้าไฟล์ Odoo ไปแล้ว ต้องแก้ใน Odoo ด้วย'); });
        };
        list();
      } };
  };

  P.receive = function () {
    var mine = slips().filter(function (s) { return s.to === V.branch && ['wait_recv', 'partial'].indexOf(BBY.status(s)) >= 0; });
    var n = mine.reduce(function (a, s) { return a + s.items.filter(function (i) { return !i.recv; }).length; }, 0);
    return { eye: 'RECEIVE', title: 'Incoming', sub: 'เลือกสาขาของคุณ แล้วเปิดใบที่จะรับ', html: lateBar(function (s) { return s.to === V.branch; }) +
      select('branch', 'รับเข้าสาขา', BBY.allBranches(), V.branch) +
      (V.branch ? '<div class="banner">' + ic('receive') + '<b>รอรับ ' + mine.length + ' ใบ</b><span>' + n + ' ชิ้น</span></div>' + mine.map(function (s) { return card(s, '<span class="btn primary">เปิดใบ</span>'); }).join('') : '') +
      act_('<button class="btn" id="first">รับของที่ยังไม่มีใบ</button>'),
      wire: function () {
        $('branch').onchange = function () { V.branch = this.value; localStorage.setItem('bby_tr_branch', V.branch); render(); };
        $('first').onclick = function () { go('receive', 'first'); };
      } };
  };

  // หน้าใบ: รับ / ยืนยันโอนออก / ดูอย่างเดียว ตามสถานะและคนเปิด
  P.slip = function () {
    var s = slipById(V.slip), st = BBY.status(s), office = S.me.role === 'office';
    var want = s.items.filter(function (i) { return !i.recv; }), confirm = st === 'wait_source' && V.tab !== 'receive';
    var recvMode = !confirm && ['wait_recv', 'partial', 'wait_source'].indexOf(st) >= 0 && V.tab !== 'send';
    var byOffice = recvMode && office && BBY.officeReceives(s.to);
    var waitSend = s.items.filter(function (i) { return !i.sent; });
    if (confirm) V.picked = waitSend.map(function (i) { return i.sn; });
    if (byOffice) V.picked = want.map(function (i) { return i.sn; });
    function body() {
      var got = s.items.filter(function (i) { return i.recv; }).length + V.picked.filter(function (sn) { return want.some(function (i) { return i.sn === sn; }); }).length;
      $('list').innerHTML = (V.failed || []).map(function (f, n) {
        return '<div class="card bad"><div class="row"><img class="thumb" src="' + f.url + '" alt=""><div class="grow">รูป ' + esc(f.name) + ' อ่านไม่ผ่าน<br><button class="btn primary small" data-scan="' + n + '">สแกนชิ้นนี้</button><button class="btn small" data-unfail="' + n + '">เอาออก</button></div></div></div>';
      }).join('') + (recvMode ? '<h3>ของในใบ · ได้แล้ว ' + got + '/' + s.items.length + '</h3><div class="prog"><i style="width:' + Math.round(got * 100 / s.items.length) + '%"></i></div>' : '') +
        (confirm ? '<p class="hint">กด ✕ ถ้าไม่ได้ส่งชิ้นนั้น</p>' : '') + s.items.map(function (i) {
        var on = V.picked.indexOf(i.sn) >= 0, right = '';
        if (confirm && !i.sent) right = on ? xbtn('data-t="' + i.sn + '"', 'ไม่ได้ส่งชิ้นนี้') : '<button class="btn small" data-t="' + i.sn + '">ใส่กลับ</button>';
        else if (byOffice && !i.recv) right = '<input type="checkbox" class="chk" data-t="' + i.sn + '"' + (on ? ' checked' : '') + '>';
        else right = i.recv || on ? '<span class="chip ok">ได้แล้ว</span>' : '<span class="chip warn">ยังไม่ได้</span>';
        return itemCard(i, right, confirm && !i.sent ? (on ? '' : 'bad') : i.recv || on ? 'ok' : 'warn', confirm && !i.sent ? (on ? '' : 'ไม่ได้ส่ง') : !i.sent ? 'ไม่อยู่ในใบ รอต้นทางยืนยัน' : i.pulled ? 'ดึงเข้าไฟล์ Odoo แล้ว' : '');
      }).join('') + V.picked.filter(function (sn) { return !s.items.some(function (i) { return i.sn === sn; }); }).map(function (sn) {
        return itemCard(lookup(sn), '<span class="chip warn">นอกใบ</span>', 'warn', 'รับไว้ได้ จะรอต้นทางยืนยัน');
      }).join('');
      $('list').querySelectorAll('[data-t]').forEach(function (c) { c[c.tagName === 'INPUT' ? 'onchange' : 'onclick'] = function () {
        var k = V.picked.indexOf(c.dataset.t); if (k >= 0) V.picked.splice(k, 1); else V.picked.push(c.dataset.t); body();
      }; });
      $('list').querySelectorAll('[data-scan]').forEach(function (c) { c.onclick = function () { V.failed.splice(+c.dataset.scan, 1); body(); $('live').scrollIntoView(); $('live').click(); }; });
      $('list').querySelectorAll('[data-unfail]').forEach(function (c) { c.onclick = function () { V.failed.splice(+c.dataset.unfail, 1); body(); }; });
      var b = $('ok'); if (!b) return;
      b.disabled = !V.picked.length;
      if (confirm) b.textContent = 'ยืนยันโอนออก ' + V.picked.length + ' ชิ้น';
      else if (byOffice) b.textContent = 'กดรับแทน ' + V.picked.length + ' ชิ้น';
      else b.textContent = (got >= s.items.length ? 'รับครบ ' : 'รับบางส่วน ') + V.picked.length + ' ชิ้น';
    }
    var html = card(s) + (recvMode && !byOffice ? scanBox(true) : '') +
      (confirm ? select('approver', 'ผู้อนุมัติ', APPROVERS, s.approver) + select('reason', 'เหตุผลโอน', REASONS.slice(0, 4), s.reason) : '') +
      '<div id="list"></div>' +
      (st === 'wait_source' && V.tab === 'receive' ? '<pre>' + esc(BBY.notifyText(s, S.me.name)) + '</pre><button class="btn" id="notify">' + ic('copy') + ' คัดลอกข้อความแจ้งต้นทาง</button>' : '') +
      (s.sender.code === S.me.code && st !== 'cancelled' && V.tab === 'send' && !confirm ? '<button class="btn" id="note">ดูข้อความใบโอน</button>' : '') +
      (office && st !== 'cancelled' ? '<div class="links"><button id="oedit">แก้หรือยกเลิกใบ (office)</button></div>' : '') +
      (confirm ? act_('<div class="two"><button class="btn" id="reject">ปฏิเสธทั้งใบ</button><button class="btn primary" id="ok"></button></div>') : recvMode ? act_('<button class="btn primary" id="ok"></button>') : '');
    return { eye: confirm ? 'WAITING FOR YOU' : recvMode ? 'RECEIVE' : 'TRANSFER', title: s.id, sub: s.from + ' → ' + s.to, html: html, wire: function () {
      if (recvMode && !byOffice) wireScan(function (sn) {
        var i = s.items.filter(function (x) { return x.sn === sn; })[0];
        if (i && i.recv) return say(sn + ' รับแล้วโดย ' + i.recvBy, 'warn');
        if (V.picked.indexOf(sn) >= 0) return say('สแกนซ้ำ ' + sn, 'warn');
        V.picked.push(sn); body(); say(i ? 'ติ๊กแล้ว ' + sn : 'ชิ้นนี้ไม่อยู่ในใบ ' + sn, i ? '' : 'warn');
      }, function (file) { (V.failed = V.failed || []).push({ name: file.name, url: URL.createObjectURL(file) }); body(); });
      if ($('ok')) $('ok').onclick = function () {
        this.disabled = true;
        if (confirm) act('confirmSend', { slip: s.id, items: V.picked, approver: $('approver').value, reason: $('reason').value }, function () { V.screen = 'sent'; });
        else act('receive', { slip: s.id, items: V.picked, byOffice: byOffice }, function (r) {
          V.picked = [];
          if (r.extra.length) window.alert('รับไว้แล้ว ' + r.extra.length + ' ชิ้นที่ไม่อยู่ในใบ คัดลอกข้อความแจ้งต้นทางให้ยืนยัน');
        });
      };
      if ($('reject')) $('reject').onclick = function () { if (window.confirm('ปฏิเสธว่าไม่ได้ส่งของในใบนี้?')) act('confirmSend', { slip: s.id, items: [] }, function () { V.screen = ''; }); };
      if ($('notify')) $('notify').onclick = function () { copy(BBY.notifyText(s, S.me.name)); };
      if ($('note')) $('note').onclick = function () { go('send', 'sent', s.id); };
      if ($('oedit')) $('oedit').onclick = function () { go(V.tab, 'edit', s.id); };
      body();
    } };
  };

  P.first = function () {
    function list() {
      $('list').innerHTML = '<h3>ของที่ได้รับ · ' + V.picked.length + ' ชิ้น</h3>' + V.picked.map(function (sn, n) { return itemCard(lookup(sn), xbtn('data-rm="' + n + '"')); }).join('');
      $('ok').textContent = 'รับ ' + V.picked.length + ' ชิ้น';
      $('ok').disabled = !V.picked.length || !V.fromB || !V.branch;
      $('list').querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { V.picked.splice(+b.dataset.rm, 1); list(); }; });
    }
    return { eye: 'NO TRANSFER YET', title: 'Receive First', sub: 'ต้นทางยังไม่ทำโอน รับได้เลย', html: '<div class="two">' + select('fromb', 'ส่งมาจากสาขา', BBY.allBranches(), V.fromB) + select('branch', 'รับเข้าสาขา', BBY.allBranches(), V.branch) + '</div>' +
      scanBox(true) + '<div id="list"></div><p class="hint">ได้ใบ TR- สถานะ “รอต้นทางยืนยัน” · เข้าไฟล์ Odoo เมื่อต้นทางยืนยันตรงกัน</p>' + act_('<button class="btn primary" id="ok"></button>'),
      wire: function () {
        $('fromb').onchange = function () { V.fromB = this.value; list(); };
        $('branch').onchange = function () { V.branch = this.value; localStorage.setItem('bby_tr_branch', V.branch); list(); };
        wireScan(function (sn) { if (V.picked.indexOf(sn) < 0) { V.picked.push(sn); list(); say('เพิ่มแล้ว ' + sn); } });
        $('ok').onclick = function () { this.disabled = true; act('receiveFirst', { from: V.fromB, to: V.branch, items: V.picked }, function (r) { V.screen = 'slip'; V.slip = r.slip; V.picked = []; }).then(list0); };
        function list0() { if ($('ok') && V.screen === 'first') list(); }
        list();
      } };
  };

  function importable(s) { return s.cancelled ? [] : s.items.filter(function (i) { return i.sent && i.recv && !i.pulled; }); }
  var hasId = function (i) { return S.stock[i.sn] && S.stock[i.sn].lotExt; };
  function download(pid) {
    var pull = S.db.pulls.filter(function (p) { return p.id === pid; })[0];
    var a = document.createElement('a');
    a.href = URL.createObjectURL(xlsx(BBY.importSheets(S.db, pid, S.stock)));
    a.download = 'Transfer_import_' + BBY.today(new Date(pull.at)) + '_' + pid + '_' + pull.rows.length + 'pcs.xlsx';
    a.click();
  }
  P.office = function () {
    var ready = slips().filter(function (s) { return importable(s).some(hasId); });
    var noId = slips().filter(function (s) { return importable(s).some(function (i) { return !hasId(i); }); });
    var miss = slips().filter(function (s) { return ['partial', 'wait_source'].indexOf(BBY.status(s)) >= 0; });
    var late = slips().filter(function (s) { return BBY.overdue(s, now()); });
    var toOffice = slips().filter(function (s) { return BBY.officeReceives(s.to) && ['wait_recv', 'partial'].indexOf(BBY.status(s)) >= 0; });
    var tabs = [['import', 'ไฟล์ import ' + ready.length], ['miss', 'รับไม่ตรง ' + miss.length], ['late', 'ค้างเกินกำหนด ' + late.length], ['recv', 'รับแทน ' + toOffice.length], ['all', 'ทุกใบ'], ['unlock', 'ปลดล็อก'], ['line', 'ปลดผูก LINE']];
    var h = '<div class="tabs">' + tabs.map(function (t) { return '<button data-o="' + t[0] + '" class="' + (V.office === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>';
    var none = '<div class="card">ไม่มีรายการ</div>';
    if (V.office === 'import') {
      h += ready.map(function (s) {
        return '<div class="card"><div class="row"><input type="checkbox" class="chk" data-s="' + s.id + '"' + (V.off[s.id] ? '' : ' checked') + '><div style="flex:1" data-open="' + s.id + '"><b>' + s.id + '</b><small>' + esc(s.from) + ' → ' + esc(s.to) + ' · วันที่ใบ ' + dm(s.date) +
          (s.date !== BBY.today(new Date(s.createdAt)) ? ' (ย้อนหลัง · กดจริง ' + dm(BBY.today(new Date(s.createdAt))) + ')' : '') + '</small></div><b>' + importable(s).filter(hasId).length + ' ชิ้น</b></div>' + importable(s).filter(function (i) { return i.unlocked; }).map(function (i) { return '<small>ปลดล็อก ' + esc(i.sn) + ' โดย ' + esc(i.unlocked.by) + ' · ' + esc(i.unlocked.reason) + ' · เช็กต้นทางใน Odoo</small>'; }).join('') + '</div>';
      }).join('') || none;

      if (noId.length) h += '<div class="msg warn">ไม่มีรหัส Odoo ไม่เข้าไฟล์: ' + noId.map(function (s) { return s.id; }).join(', ') + ' · ให้คีย์ใน Odoo เอง</div>';
      h += '<h3>ดึงแล้ว</h3>' + (S.db.pulls.slice().reverse().map(function (p) {
        return '<div class="card"><div class="row"><span>' + dm(BBY.today(new Date(p.at))) + ' · ' + esc(p.by) + ' · ' + p.rows.length + ' ชิ้น</span><button class="btn small" data-re="' + p.id + '">ดึงซ้ำ (import ไม่ผ่าน)</button></div></div>';
      }).join('') || none);
      var qty = function (f) { return slips().reduce(function (a, s) { return a + (s.cancelled ? 0 : s.items.filter(f).length); }, 0); };
      h += '<div class="card hold"><span class="lbl">ยังไม่ชน · ไม่เข้าไฟล์</span><div class="hist"><span>รอปลายทางรับ · ' + qty(function (i) { return i.sent && !i.recv; }) + ' ชิ้น</span></div><div class="hist"><span>รอต้นทางยืนยัน · ' + qty(function (i) { return !i.sent; }) + ' ชิ้น</span></div></div>';
      h += act_('<button class="btn primary" id="pull">' + ic('dl') + ' ดาวน์โหลดไฟล์ import</button>');
    }
    if (V.office === 'miss') h += miss.map(function (s) {
      var lack = s.items.filter(function (i) { return !i.recv; }), out = s.items.filter(function (i) { return !i.sent; });
      return card(s, (lack.length ? '<small>ขาด ' + lack.map(function (i) { return '<code>' + i.sn + '</code>'; }).join(' ') + '</small>' : '') + (out.length ? '<small>รับนอกใบ ' + out.map(function (i) { return '<code>' + i.sn + '</code>'; }).join(' ') + '</small>' : ''));
    }).join('') || h + none;
    if (V.office === 'late') h += '<div class="msg bad">เตือนอย่างเดียว สาขายังส่งและรับได้ตามปกติ</div><p class="hint">Sup ที่ดูแลสาขาตามจากรายการนี้</p>' + (late.length ? '<button class="btn" id="remind">คัดลอกข้อความเตือนไปกลุ่ม LINE</button>' + late.map(function (s) {
      return '<div class="card late" data-open="' + s.id + '"><div class="row"><div class="days">' + BBY.overdue(s, now()) + '<br><small>วัน</small></div><div class="grow"><b>' + s.id + '</b><br>' + esc(s.from) + ' → ' + esc(s.to) + '<small>' + STATUS[BBY.status(s)][0] + ' · ' + s.items.filter(function (i) { return !i.recv || !i.sent; }).length + ' ชิ้น</small></div></div></div>';
    }).join('') : none);
    if (V.office === 'recv') h += toOffice.map(function (s) { return card(s); }).join('') || none;
    if (V.office === 'all') h += slips().map(function (s) { return card(s); }).join('') || none;
    if (V.office === 'line') h += '<input type="text" id="find" placeholder="ค้นหาชื่อหรือรหัสพนักงาน">' + S.db.staff.map(function (p) {
      var b = S.db.bindings.filter(function (x) { return x.code === p.code; })[0];
      return '<div class="card" data-p="' + esc(p.name + ' ' + p.code) + '"><div class="row"><div>' + esc(p.name) + ' · ' + esc(p.code) + '<small>' + (p.status !== 'active' ? 'ลาออก ตาม Sheet Access · ปิดอัตโนมัติ' : b ? 'ผูก LINE ' + dm(b.at) : 'ยังไม่ผูก') + '</small></div>' +
        (b && p.status === 'active' ? '<button class="btn small" data-unbind="' + p.code + '">ปลดผูก</button>' : '') + '</div></div>';
    }).join('');
    if (V.office === 'unlock') h += unlockForm();
    return { eye: 'ODOO IMPORT', title: 'Back Office', sub: 'รับออกกับโอนเข้าชนกันแล้ว ' + ready.length + ' ใบ', html: h, wire: function () {
      var m = $('main');
      if (V.office === 'unlock') wireUnlock();
      if ($('find')) $('find').oninput = function () { var q = this.value.trim().toLowerCase(); m.querySelectorAll('[data-p]').forEach(function (c) { c.hidden = c.dataset.p.toLowerCase().indexOf(q) < 0; }); };
      m.querySelectorAll('[data-o]').forEach(function (b) { b.onclick = function () { V.office = b.dataset.o; render(); }; });
      m.querySelectorAll('[data-s]').forEach(function (c) { c.onchange = function () { V.off[c.dataset.s] = !c.checked; }; });
      m.querySelectorAll('[data-re]').forEach(function (b) { b.onclick = function () { download(b.dataset.re); }; });
      m.querySelectorAll('[data-unbind]').forEach(function (b) { b.onclick = function () { if (window.confirm('ปลดผูก LINE ของรหัส ' + b.dataset.unbind + ' ?')) act('unbind', { code: b.dataset.unbind }); }; });
      if ($('pull')) { $('pull').disabled = !ready.length; $('pull').onclick = function () {
        this.disabled = true;
        act('pull', { slips: ready.filter(function (s) { return !V.off[s.id]; }).map(function (s) { return s.id; }) }, function (r) { download(r.pull); });
      }; }
      if ($('remind')) $('remind').onclick = function () { copy(BBY.reminderText(S.db, now())); };
    } };
  };

  P.bind = function () {
    return { title: 'BBY Transfer', sub: 'ครั้งแรกครั้งเดียว ใส่รหัสพนักงาน', html: '<label class="f">รหัสพนักงาน</label><input type="text" id="code" autocapitalize="characters">' + act_('<button class="btn primary" id="ok">ผูกรหัสกับ LINE นี้</button>'),
      wire: function () { $('ok').onclick = function () { act('bind', { code: $('code').value }); }; } };
  };

  function render() {
    var page = !S.me ? P.bind() : P[V.screen || V.tab]();
    $('head').innerHTML = '<div class="top"><span class="mark">B</span><span class="who">' + esc(S.me ? S.me.name : '') + '</span></div>' + (page.eye ? '<div class="eyebrow">' + page.eye + '</div>' : '') + '<h1>' + esc(page.title) + '</h1><p>' + esc(page.sub) + '</p>';
    var pend = API.pending();
    $('main').innerHTML = (pend ? '<div class="msg bad">ยังไม่รู้ว่าคำสั่งล่าสุดบันทึกแล้วหรือยัง<button class="btn primary" id="retry">ส่งอีกครั้ง (ไม่เกิดรายการซ้ำ)</button></div>' : '') +
      '<div id="msg" class="msg" hidden></div>' + page.html;
    if (V.msg) say(V.msg.text, V.msg.kind);
    var tabs = S.me ? [['send', 'Send'], ['receive', 'Receive']].concat(S.me.role === 'office' ? [['office', 'Back Office']] : S.me.role === 'sup' ? [['unlock', 'ปลดล็อก']] : []) : [];
    $('nav').innerHTML = tabs.map(function (t) {
      var n = t[0] === 'receive' ? S.db.slips.filter(function (s) { return s.to === V.branch && ['wait_recv', 'partial'].indexOf(BBY.status(s)) >= 0; }).length : 0;
      return '<button data-tab="' + t[0] + '" class="' + (V.tab === t[0] ? 'on' : '') + '">' + ic(t[0]) + t[1] + (n ? '<b>' + n + '</b>' : '') + '</button>';
    }).join('');
    $('nav').querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { go(b.dataset.tab); }; });
    page.wire();
    if (pend) $('retry').onclick = async function () {
      this.disabled = true;
      try {
        var r = await API.retry(); S = await API.state();
        if (pend.action === 'send') { D = Object.assign(fresh(), { from: D.from }); keep(); V.screen = 'sent'; V.slip = r.slip; }
        V.msg = { text: 'บันทึกแล้ว' + (r.slip ? ' · ' + r.slip : ''), kind: '' };
      } catch (e) { V.msg = { text: e.message, kind: 'bad' }; S = await API.state(); }
      render();
    };
    $('main').querySelectorAll('[data-open]').forEach(function (c) { c.onclick = function () { go(V.tab, 'slip', c.dataset.open); }; });
  }

  // ---------- เริ่ม ----------
  async function start() {
    if (API.LOCAL) {
      var who = sessionStorage.getItem('bby_tr_who') || 'line-SC001';
      API.login(who);
      $('dev').innerHTML = 'ทดลองในเครื่อง · ข้อมูลสมมติ <select id="who"><option value="line-SC001">น้องเอ (SC001)</option><option value="line-SC002">น้องบี (SC002)</option><option value="line-OF001">หลังบ้าน (OF001)</option><option value="line-SP001">ซุปตัวอย่าง (SP001)</option><option value="line-new">เครื่องใหม่</option></select>' +
        '<select id="net"><option value="">เน็ตปกติ</option><option value="before">หลุดก่อนถึง</option><option value="after">บันทึกแล้วคำตอบหาย</option></select><button id="reset">ล้างข้อมูลทดลอง</button>';
      $('who').value = who;
      $('who').onchange = async function () { sessionStorage.setItem('bby_tr_who', this.value); API.login(this.value); S = await API.state(); go('send'); };
      $('net').onchange = function () { API.sim.fail = this.value; this.value = ''; say('คำสั่งถัดไปจะจำลองเน็ตหลุด', 'warn'); };
      $('reset').onclick = async function () { if (!window.confirm('ล้างข้อมูลทดลองทั้งหมด?')) return; API.reset(); localStorage.removeItem(DRAFT); D = fresh(); await seed(); go('send'); };
      await seed();
    } else {
      $('dev').hidden = true;
      await liff.init({ liffId: CONFIG.liffId });
      if (!liff.isLoggedIn()) return liff.login({ redirectUri: location.href });
      API.login(liff.getDecodedIDToken().sub, liff.getIDToken());
      try { S = await API.state(); sessionStorage.removeItem('bby_tr_relogin'); }
      catch (e) {
        // โทเคน LINE หมดอายุ: ล็อกอินใหม่เองหนึ่งครั้ง
        if (e.message.indexOf('เข้าสู่ระบบ LINE') < 0 || sessionStorage.getItem('bby_tr_relogin')) throw e;
        sessionStorage.setItem('bby_tr_relogin', '1');
        liff.logout(); return liff.login({ redirectUri: location.href });
      }
    }
    render();
  }
  // โหมดทดลอง: ผูกรหัสตัวอย่างให้ก่อน
  async function seed() {
    var who = sessionStorage.getItem('bby_tr_who') || 'line-SC001';
    S = await API.state();
    if (!S.db.bindings.length) for (var c of ['SC001', 'SC002', 'OF001', 'SP001']) { API.login('line-' + c); await API.send('bind', { code: c }); }
    API.login(who); S = await API.state();
  }
  start().catch(function (e) { $('main').textContent = 'เปิดไม่ได้: ' + e.message; });
})();
