/* Goal Board data processing — shared by the page and the node tests. Needs global XLSX (SheetJS). */
var GSProc = (function () {
  var MAIN = {
    PRGL: { w: 'Paragon Lady', t: 'L', s: 'BKK', tier: 'A' }, ZENL: { w: 'Zen Lady', t: 'L', s: 'BKK', tier: 'B' }, STKL: { w: 'Siam Takashimaya Lady', t: 'L', s: 'BKK', tier: 'C' },
    PRGM: { w: 'Paragon Men', t: 'M', s: 'BKK', tier: 'C' }, CHDM: { w: 'Central Chidlom Men', t: 'M', s: 'BKK', tier: 'B' }, ZENM: { w: 'Zen Men', t: 'M', s: 'BKK', tier: 'B' },
    GSVS: { w: 'Gaysorn Shop', t: 'S', s: 'BKK', tier: 'A' }, ICDS: { w: 'Icon Siam Shop', t: 'S', s: 'BKK', tier: 'A' }, TMNS: { w: 'Terminal 21 Shop', t: 'S', s: 'BKK', tier: 'A' }, RGRS: { w: 'Riverside Plaza Shop', t: 'S', s: 'BKK', tier: 'C' },
    PKCL: { w: 'Phuket Central Lady', t: 'L', s: 'UPC', tier: 'B' }, PHCL: { w: 'Patong Central Lady', t: 'L', s: 'UPC', tier: 'C' }, SMUL: { w: 'Samui Lady', t: 'L', s: 'UPC', tier: 'C' },
    PKCM: { w: 'Phuket Central Men', t: 'M', s: 'UPC', tier: 'C' }, PHCM: { w: 'Patong Central Men', t: 'M', s: 'UPC', tier: 'C' },
    JCPS: { w: 'Jungceylon Plaza Shop', t: 'S', s: 'UPC', tier: 'C' }, SMAS: { w: 'Samui Airport Shop', t: 'S', s: 'UPC', tier: 'A' }
  };
  var POOL_EXTRA = ['Phuket Central Event', 'Jungceylon Plaza Event', 'Terminal Rama 3 Event'];
  var TIER_ORDER = { C: 0, B: 1, A: 2 };
  var TH_MONTH = { 'มกราคม': 1, 'กุมภาพันธ์': 2, 'มีนาคม': 3, 'เมษายน': 4, 'พฤษภาคม': 5, 'มิถุนายน': 6, 'กรกฎาคม': 7, 'สิงหาคม': 8, 'กันยายน': 9, 'ตุลาคม': 10, 'พฤศจิกายน': 11, 'ธันวาคม': 12 };

  function norm(s) { return String(s == null ? '' : s).trim(); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  // Buddhist-era year (2569) typed in the HR sheet -> Gregorian (2026), whatever way the cell reaches us
  function toDate(v) { var d = toDate0(v); if (d && d.getFullYear() > 2400) d = new Date(d.getFullYear() - 543, d.getMonth(), d.getDate()); return d; }
  function toDate0(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date && !isNaN(v)) return v;
    if (typeof v === 'number') { var p = XLSX.SSF.parse_date_code(v); return p ? new Date(p.y, p.m - 1, p.d) : null; }
    var s = String(v).trim(), m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); // M/D/YYYY (Google Sheets US locale)
    if (m) { var y = +m[3]; if (y > 2400) y -= 543; return new Date(y, +m[1] - 1, +m[2]); }
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    return null;
  }
  function firstNum(v) { if (typeof v === 'number') return v; var m = String(v == null ? '' : v).replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? +m[0] : 0; }

  // Who counts for which board: BKK = คุณเอ + คุณโอ๋, UPC = คุณโบว์ (written คุณโบ in the sheet)
  function scopeOfPerson(name) {
    var n = norm(name).replace(/^คุณ/, '').replace(/\s+/g, '');
    if (!n) return null;
    if (n === 'เอ' || n === 'โอ๋' || n === 'โอ') return 'BKK';
    if (n === 'โบ' || n === 'โบว์' || n === 'โบ้' || n === 'มิ้ว' || n === 'มิว' || n === 'มิ๊ว' || n === 'มิ้วส์') return 'UPC';
    return null;
  }

  // one spelling per Sup on every record
  function supName(name) { var n = norm(name).replace(/^คุณ/, '').replace(/\s+/g, ''); return n === 'โบ' || n === 'โบว์' || n === 'โบ้' ? 'คุณโบว์' : norm(name); }

  // Free-text branch names in the evaluation sheet -> branch codes
  function branchCode(raw) {
    var s = norm(raw).toLowerCase(); if (!s) return null;
    var up = s.toUpperCase(); if (MAIN[up] || BRANCH_SCOPE[up]) return up; // already a branch code
    var has = function (k) { return s.indexOf(k) >= 0; };
    var ev = has('event') || has('อีเว้น') || has('fair');
    if (has('paragon') || has('พารากอน')) return has('men') ? 'PRGM' : 'PRGL';
    if (has('zen') || has('เซ็น')) return ev ? 'ZENE' : (has('men') ? 'ZENM' : 'ZENL');
    if (has('chidlom') || has('ชิดลม')) return 'CHDM';
    if (has('taka') || has('ทาคา')) return 'STKL';
    if (has('gaysorn') || has('gasorn') || has('gatorn') || has('เกษร')) return 'GSVS';
    if (has('icon') || has('ไอคอน')) return ev ? 'ICDE' : 'ICDS';
    if (has('rama') || has('พระราม')) return ev ? 'TMTE' : 'TMTS';
    if (has('terminal') || has('asok') || has('อโศก')) return ev ? 'TMNE' : 'TMNS';
    if (has('riverside') || has('ริเวอร์')) return 'RGRS';
    if (has('emporium')) return has('men') ? 'EMPM' : 'EMPL';
    if (has('patong') || has('pathong') || has('ป่าตอง')) return has('men') ? 'PHCM' : 'PHCL';
    if (has('jungceylon') || has('jungcylon') || has('จังซีลอน')) return ev ? 'JCPE' : 'JCPS';
    if (has('samui') || has('สมุย')) return has('airport') || has('สนามบิน') ? 'SMAS' : 'SMUL';
    if (has('phuket') || has('ภูเก็ต') || has('floresta') || has('foresta')) return ev ? 'PKCE' : (has('men') ? 'PKCM' : 'PKCL');
    return null;
  }
  var BRANCH_SCOPE = { ZENE: 'BKK', ICDE: 'BKK', TMTE: 'BKK', TMTS: 'BKK', TMNE: 'BKK', EMPL: 'BKK', EMPM: 'BKK', PKCE: 'UPC', JCPE: 'UPC' };
  function scopeOfBranch(code) { return code ? (MAIN[code] ? MAIN[code].s : BRANCH_SCOPE[code] || null) : null; }

  function sheetRows(wb, mustHave) {
    var best = null;
    for (var i = 0; i < wb.SheetNames.length; i++) {
      var rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[i]], { header: 1, raw: true, defval: null });
      for (var r = 0; r < Math.min(rows.length, 5); r++) {
        var h = (rows[r] || []).map(norm);
        if (mustHave.every(function (k) { return h.some(function (x) { return x.indexOf(k) >= 0; }); })) {
          var cand = { name: wb.SheetNames[i], header: h, rows: rows.slice(r + 1), hr: r };
          if (!best || cand.rows.length > best.rows.length) best = cand; // a manual/guide sheet can repeat the headers; the data sheet has the most rows
          break;
        }
      }
    }
    return best;
  }
  function focusFromWorkbook(wb) {
    for (var i = 0; i < wb.SheetNames.length; i++) {
      var rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[i]], { header: 1, raw: true, defval: null });
      for (var r = 0; r < Math.min(rows.length, 10); r++) {
        var h = (rows[r] || []).map(norm), cm = h.indexOf('Model'), cl = h.indexOf('Lady'), cmen = h.indexOf('Men'), cs = h.indexOf('Shop');
        if (cm < 0 || cl < 0 || cmen < 0 || cs < 0) continue;
        var out = [], grp = null;
        rows.slice(r + 1).forEach(function (x) {
          if (!x) return;
          if (cm >= 2 && x[cm - 2]) grp = norm(x[cm - 2]);
          var no = x[cm - 1], name = norm(x[cm]);
          if (no == null || no === '' || !name || /TOTAL/i.test(name)) return;
          var yes = function (v) { return /^y/i.test(norm(v)); };
          out.push({ no: no, group: grp, name: name, L: yes(x[cl]), M: yes(x[cmen]), S: yes(x[cs]) });
        });
        return out;
      }
    }
    throw new Error('ไม่พบหัวคอลัมน์ Model / Lady / Men / Shop ในไฟล์ Focus Product');
  }
  function col(h, test) { for (var i = 0; i < h.length; i++) if (test(h[i])) return i; return -1; }

  /* ---------- Evaluation sheet: audits + visits + exam ---------- */
  function parseAudit(wb) {
    var t = sheetRows(wb, ['SC ที่ถูกประเมิน', 'ผู้ประเมิน']);
    if (!t) throw new Error('ไม่พบชีทที่มีหัวคอลัมน์ "SC ที่ถูกประเมิน" และ "ผู้ประเมิน"');
    var h = t.header;
    var c = {
      ts: col(h, function (x) { return x === 'Timestamp'; }),
      date: col(h, function (x) { return x.indexOf('วันที่เข้าประเมิน') >= 0; }),
      year: col(h, function (x) { return x.indexOf('ประจำปี') >= 0; }),
      month: col(h, function (x) { return x.indexOf('ประจำเดือน') >= 0; }),
      method: col(h, function (x) { return x.indexOf('วิธีการประเมิน') >= 0; }),
      sc: col(h, function (x) { return x.indexOf('SC ที่ถูกประเมิน') >= 0; }),
      br: col(h, function (x) { return x.indexOf('สาขาที่เข้าไปประเมิน') >= 0; }),
      ev: col(h, function (x) { return x.indexOf('ผู้ประเมิน') >= 0; })
    };
    var scoreCols = [], examCols = [], noteCols = [], items = [], noteFrom = [];
    h.forEach(function (x, i) {
      var m = x.match(/^(Store Management|Product Knowledge|Selling Roleplay|Skill การขาย)[^\[]*\[\s*(.*?)\s*\]\s*$/);
      if (m) { scoreCols.push(i); items.push({ c: m[1], l: m[2] }); }
      else if (/^(Store Management|Product Knowledge|Selling Roleplay|Skill การขาย)/.test(x)) { scoreCols.push(i); items.push({ c: x.split(/[\s(]/)[0], l: x }); }
      else if (/^Exam/.test(x)) examCols.push(i);
      else if (x.indexOf('ข้อเสนอแนะ') >= 0) { noteCols.push(i); noteFrom.push(/Director/i.test(x) ? 'Director' : /พนักงาน/.test(x) ? 'SC' : ''); }
    });
    var diag = { sheet: t.name, total: 0, inYear: 0, audits: 0, visitOnly: 0, otherEvaluator: 0, crossScope: 0, unknownEvaluators: {}, unknownBranches: {}, monthDateMismatch: 0, scoreCols: scoreCols.length, examCols: examCols.length, items: items };
    var audits = [], visitMap = {}, logs = [], auditIdx = {}; diag.resubmitted = 0;
    t.rows.forEach(function (r) {
      if (!r || r.every(function (v) { return v == null || v === ''; })) return;
      diag.total++;
      var d = toDate(r[c.date]) || toDate(r[c.ts]);
      var tsD = toDate(r[c.ts]), lag = tsD && d ? Math.max(0, Math.round((tsD - d) / 864e5)) : null; // days between the visit and the form entry
      var yr = firstNum(r[c.year]); if (yr > 2400) yr -= 543;
      if (!yr && d) yr = d.getFullYear();
      if (yr !== 2026) return;
      diag.inYear++;
      var evName = supName(r[c.ev]), scope = scopeOfPerson(evName);
      if (!scope) { diag.otherEvaluator++; if (evName) diag.unknownEvaluators[evName] = (diag.unknownEvaluators[evName] || 0) + 1; return; }
      var brRaw = norm(r[c.br]), br = branchCode(brRaw);
      if (!br && brRaw) diag.unknownBranches[brRaw] = (diag.unknownBranches[brRaw] || 0) + 1;
      var bs = scopeOfBranch(br);
      var cross = bs && bs !== scope; if (cross) diag.crossScope++; // kept but flagged: team boards skip it, the Senior board shows it outside the KPI
      var mName = norm(r[c.month]), mNum = TH_MONTH[mName] || (d ? d.getMonth() + 1 : null);
      // count by the visit date (agreed 17 Oct 2026); the month picked in the form is used only when the date is missing
      var ymAudit = d ? ymd(d).slice(0, 7) : (mNum ? '2026-' + pad(mNum) : null);
      if (d && mNum && d.getMonth() + 1 !== mNum) diag.monthDateMismatch++;
      var isNum = function (v) { return typeof v === 'number' || (v !== null && v !== '' && !isNaN(+v)); };
      var sArr = scoreCols.map(function (i) { return isNum(r[i]) ? Number(r[i]) : null; });
      var scores = sArr.filter(function (v) { return v !== null; });
      var exams = examCols.map(function (i) { return r[i]; }).filter(function (v) { return typeof v === 'number' || (v !== null && v !== '' && !isNaN(+v)); }).map(Number);
      var sc = norm(r[c.sc]);
      var method = norm(r[c.method]);
      var online = /online|ออนไลน์/i.test(method);
      var isAudit = sc && !/ไม่ได้ประเมิน|visit|^-$/i.test(sc) && (scores.length > 0 || exams.length > 0);
      var notes = noteCols.map(function (i, j) { var x = norm(r[i]); return x ? { f: noteFrom[j], t: x.slice(0, 400) } : null; }).filter(Boolean);
      var note = notes.map(function (x) { return x.t; }).join(' / ').slice(0, 240);
      // the same SC, same day, same evaluator sent twice = a corrected resubmission: keep the later one only
      var aKey = (d ? ymd(d) : '') + '|' + sc.replace(/\s+/g, '') + '|' + evName, resub = isAudit && auditIdx[aKey] != null;
      if (isAudit) {
        if (resub) diag.resubmitted++; else diag.audits++;
        var aRec = ({ d: d ? ymd(d) : null, ym: ymAudit, sc: sc, br: br, brRaw: br ? undefined : brRaw, ev: evName, scope: scope,
          avg: scores.length ? Math.round(scores.reduce(function (a, b) { return a + b; }, 0) / scores.length * 100) / 100 : null, n: scores.length,
          exam: exams.length ? Math.round(exams.reduce(function (a, b) { return a + b; }, 0) / exams.length * 100) / 100 : null,
          online: online || undefined, x: cross ? 1 : undefined, lag: lag == null ? undefined : lag, note: note || undefined, s: scores.length ? sArr : undefined, notes: notes.length ? notes : undefined });
        if (resub) audits[auditIdx[aKey]] = aRec; else { auditIdx[aKey] = audits.length; audits.push(aRec); }
      } else diag.visitOnly++;
      // Every onsite row is a store visit: one per evaluator + branch + day
      if (!online && d && (br || brRaw)) {
        var k = scope + '|' + evName + '|' + (br || brRaw) + '|' + ymd(d);
        var v = visitMap[k] || (visitMap[k] = { d: ymd(d), ym: ymd(d).slice(0, 7), br: br, brRaw: br ? undefined : brRaw, ev: evName, scope: scope, x: cross ? 1 : undefined, audits: 0 });
        if (isAudit && !resub) v.audits++;
        if (lag != null && (v.lag == null || lag < v.lag)) v.lag = lag;
        notes.forEach(function (n) { var t = n.t.slice(0, 300); v.notes = v.notes || []; if (!v.notes.some(function (o) { return o.t === t; })) v.notes.push({ f: n.f, t: t, sc: isAudit ? sc : undefined }); });
      } else if (!online && d && notes.length) {
        // a Sup's work day with no branch (head office, meeting, other site): keep the note as a log line
        logs.push({ d: ymd(d), ym: ymd(d).slice(0, 7), ev: evName, scope: scope, lag: lag == null ? undefined : lag, t: notes.map(function (n) { return n.t; }).join(' / ').slice(0, 300) });
      }
    });
    var visits = Object.keys(visitMap).map(function (k) { return visitMap[k]; });
    visits.forEach(function (v) { Object.keys(v).forEach(function (k) { if (v[k] === undefined) delete v[k]; }); });
    audits.forEach(function (v) { Object.keys(v).forEach(function (k) { if (v[k] === undefined) delete v[k]; }); });
    diag.visits = visits.length;
    visits.forEach(function (v) { (v.notes || []).forEach(function (n) { if (n.sc === undefined) delete n.sc; }); });
    return { audits: audits, visits: visits, logs: logs, diag: diag };
  }

  /* ---------- Store Visit form (one form for checklist, floor score, coaching, assessment; counted from 1 Dec 2026) ---------- */
  var SV_START = '2026-12-01';
  var SV_SUP = { aow: 'คุณโอ๋', a: 'คุณเอ', milk: 'คุณมิ้ว' }; // names in the form's Supervisor list -> names used on the board
  function formSup(name) { var n = norm(name), m = n.match(/^sup\.?\s*(.+)$/i), k = m && m[1].replace(/\s+/g, '').toLowerCase(); return (k && SV_SUP[k]) || supName(n); }
  function svDate(v) { // this export writes day/month/year when a cell is text, unlike the older sheets
    var m = typeof v === 'string' && v.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (!m) return toDate(v);
    var y = +m[3]; if (y > 2400) y -= 543; return new Date(y, +m[2] - 1, +m[1]);
  }
  function parseStoreVisit(wb, people) {
    var t = sheetRows(wb, ['ประทับเวลา', 'ชื่อ Supervisor', '[ประเมิน] ชื่อ SC']);
    if (!t) throw new Error('ไม่พบชีทที่มีหัวคอลัมน์ "ประทับเวลา", "ชื่อ Supervisor" และ "[ประเมิน] ชื่อ SC"');
    var clean = function (v) { return norm(v).replace(/\s+/g, ' '); };
    var h = t.header.map(clean), at = function (r, name) { var i = h.indexOf(name); return i < 0 ? null : r[i]; };
    var cols = [];
    h.forEach(function (x, i) { var m = x.match(/^\[ประเมิน (\d+)\] (.*?) \[(.*)\]$/); if (m) cols.push({ i: i, n: +m[1], c: m[2], l: m[3] }); });
    cols.sort(function (a, b) { return a.n - b.n || a.i - b.i; });
    var byCode = {};
    (people || []).forEach(function (p) { if (p.code && (!byCode[p.code] || !p.left)) byCode[p.code] = p.name; });
    var diag = { sheet: t.name, since: SV_START, total: 0, inYear: 0, audits: 0, visitOnly: 0, otherEvaluator: 0, crossScope: 0, resubmitted: 0, unknownEvaluators: {}, unknownBranches: {}, unknownSC: {}, items: cols.map(function (c) { return { c: c.c, l: c.l }; }) };
    var bump = function (o, k) { o[k] = (o[k] || 0) + 1; };
    var audits = [], auditIdx = {}, visitMap = {};
    t.rows.forEach(function (r) { // rows are in the order they were sent, so a later one overrides
      if (!r) return;
      var tsD = svDate(at(r, 'ประทับเวลา'));
      if (!tsD || ymd(tsD) < SV_START) return;
      diag.total++;
      var g = function (name) { return clean(at(r, name)); };
      var d = svDate(at(r, 'วันที่เข้าสาขา')) || tsD;
      if (d.getFullYear() !== 2026) return;
      diag.inYear++;
      var evName = formSup(g('ชื่อ Supervisor')), scope = scopeOfPerson(evName);
      if (!scope) { diag.otherEvaluator++; if (evName) bump(diag.unknownEvaluators, evName); return; }
      var brRaw = g('สาขา'), br = MAIN[brRaw] || BRANCH_SCOPE[brRaw] ? brRaw : branchCode(brRaw);
      if (!br && brRaw) bump(diag.unknownBranches, brRaw);
      var bs = scopeOfBranch(br), cross = bs && bs !== scope; if (cross) diag.crossScope++;
      var lag = Math.max(0, Math.round((new Date(tsD.getFullYear(), tsD.getMonth(), tsD.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5));
      var notes = [];
      [['ปัญหาที่พบ', '[เช็คลิสต์] ปัญหาที่พบ'], ['บันทึกการโค้ช', '[โค้ช] บันทึกเพิ่มเติม']].forEach(function (p) { var x = g(p[1]); if (x && !/^(ไม่มี|-)$/.test(x)) notes.push({ f: '', t: (p[0] + ': ' + x).slice(0, 400) }); });
      var evNotes = [];
      [['ผลการประเมิน', '[ประเมิน] ผลการประเมิน'], ['บันทึกการประเมิน', '[ประเมิน] บันทึกเพิ่มเติม']].forEach(function (p) { var x = g(p[1]); if (x && !/^(ไม่มี|-)$/.test(x)) evNotes.push({ f: '', t: (p[0] + ': ' + x).slice(0, 400) }); });
      var label = g('[ประเมิน] ชื่อ SC'), method = g('[ประเมิน] วิธีการประเมิน'), coachMethod = g('[โค้ช] วิธีการโค้ช');
      var online = /online|ออนไลน์/i.test(method), isAudit = false, sc = '';
      if (label) {
        var sp = [];
        cols.forEach(function (c, k) { var v = clean(r[c.i]); if (/^[0-5]$/.test(v)) sp.push([k, +v]); });
        if (sp.length) {
          isAudit = true;
          var code = label.split('|')[0].trim();
          sc = byCode[code];
          if (!sc) { bump(diag.unknownSC, label); sc = label.split(' - ').pop().trim(); }
          var key = ymd(d) + '|' + sc.replace(/\s+/g, '') + '|' + evName, a = auditIdx[key];
          if (a) { diag.resubmitted++; var m = {}; a.sp.concat(sp).forEach(function (p) { m[p[0]] = p[1]; }); sp = Object.keys(m).map(function (k) { return [+k, m[k]]; }).sort(function (x, y) { return x[0] - y[0]; }); }
          else { a = auditIdx[key] = { d: ymd(d), ym: ymd(d).slice(0, 7), sc: sc, ev: evName, scope: scope }; audits.push(a); diag.audits++; }
          var all = (a.notes || []).concat(evNotes).filter(function (n, i, l) { return l.findIndex(function (o) { return o.t === n.t; }) === i; });
          Object.assign(a, { br: br, brRaw: br ? undefined : brRaw, avg: Math.round(sp.reduce(function (s, p) { return s + p[1]; }, 0) / sp.length * 100) / 100, n: sp.length, exam: null,
            online: online || undefined, x: cross ? 1 : undefined, lag: lag, sp: sp, notes: all.length ? all : undefined,
            note: all.map(function (n) { return n.t; }).join(' / ').slice(0, 240) || undefined });
        }
      }
      if (!isAudit) diag.visitOnly++;
      // an entry is an on-site visit unless everything in it was done online
      var atStore = g('[หน้างาน 1] ชื่อ SC') || /^ยังไม่ได้กรอก/.test(g('เช็คลิสต์ร้านของสาขานี้ในวันนี้'));
      var methods = [method, coachMethod].filter(Boolean), allOnline = methods.length && methods.every(function (x) { return /online|ออนไลน์/i.test(x); });
      if ((atStore || !allOnline) && (br || brRaw)) {
        var k = scope + '|' + evName + '|' + (br || brRaw) + '|' + ymd(d);
        var v = visitMap[k] || (visitMap[k] = { d: ymd(d), ym: ymd(d).slice(0, 7), br: br, brRaw: br ? undefined : brRaw, ev: evName, scope: scope, x: cross ? 1 : undefined, audits: 0 });
        if (v.lag == null || lag < v.lag) v.lag = lag;
        notes.concat(evNotes).forEach(function (n) { var tx = n.t.slice(0, 300); v.notes = v.notes || []; if (!v.notes.some(function (o) { return o.t === tx; })) v.notes.push({ f: '', t: tx, sc: isAudit ? sc : undefined }); });
      }
    });
    var visits = Object.keys(visitMap).map(function (k) { return visitMap[k]; });
    visits.forEach(function (v) { v.audits = audits.filter(function (a) { return !a.online && a.d === v.d && a.ev === v.ev && (a.br || a.brRaw) === (v.br || v.brRaw); }).length; });
    diag.visits = visits.length;
    return JSON.parse(JSON.stringify({ audits: audits, visits: visits, diag: diag })); // drops empty fields
  }
  /* one database document per month keeps each one far below the size limit */
  function splitByMonth(r) {
    var out = {}, get = function (ym) { return out[ym] || (out[ym] = { audits: [], visits: [], diag: { items: r.diag.items } }); };
    r.audits.forEach(function (a) { get(a.ym).audits.push(a); });
    r.visits.forEach(function (v) { get(v.ym).visits.push(v); });
    var last = Object.keys(out).sort().pop(); if (last) out[last].diag = r.diag; // skipped-row report is stored once
    return out;
  }
  /* the old evaluation sheet, one database document per month (the single document grew past the size limit).
     Scores go in as [itemIndex, score] pairs, the same shape the Store Visit months use, so mergeAudit reads both alike. */
  function splitAudit(r) {
    var items = ((r.diag || {}).items || []), out = {};
    var get = function (ym) { return out[ym] || (out[ym] = { audits: [], visits: [], logs: [], diag: { items: items } }); };
    var mo = function (x) { return x.ym || String(x.d || '').slice(0, 7) || 'undated'; };
    (r.audits || []).forEach(function (a) {
      var o = Object.assign({}, a), sp = [];
      (a.s || []).forEach(function (v, i) { if (v != null) sp.push([i, v]); });
      delete o.s; o.sp = sp; get(mo(a)).audits.push(o);
    });
    (r.visits || []).forEach(function (v) { get(mo(v)).visits.push(v); });
    (r.logs || []).forEach(function (l) { get(mo(l)).logs.push(l); });
    var last = Object.keys(out).sort().pop(); if (last) out[last].diag = r.diag; // the skipped-row report is stored once
    return out;
  }
  /* old evaluation sheet + Store Visit documents -> the one shape the board reads. Inputs are not modified. */
  function mergeAudit(base, docs) {
    docs = (docs || []).filter(Boolean);
    if (!docs.length) return base || null;
    var b = base || { audits: [], visits: [], logs: [], diag: {} };
    var items = ((b.diag || {}).items || []).slice(), pos = {};
    items.forEach(function (x, i) { pos[x.c + '|' + x.l] = i; });
    var aKey = function (a) { return a.d + '|' + String(a.sc).replace(/\s+/g, '') + '|' + a.ev; };
    var vKey = function (v) { return v.scope + '|' + v.ev + '|' + (v.br || v.brRaw) + '|' + v.d; };
    var added = [], addedV = [], addedL = [], stamps = base ? [b.updatedAt] : [];
    var diag = Object.assign({}, b.diag, { unknownEvaluators: Object.assign({}, (b.diag || {}).unknownEvaluators), unknownBranches: Object.assign({}, (b.diag || {}).unknownBranches), unknownSC: {} });
    docs.forEach(function (d) {
      var map = ((d.diag || {}).items || []).map(function (x) { var k = x.c + '|' + x.l; if (pos[k] == null) { pos[k] = items.length; items.push({ c: x.c, l: x.l }); } return pos[k]; });
      (d.audits || []).forEach(function (a) { added.push({ a: a, map: map }); });
      addedV = addedV.concat(d.visits || []);
      addedL = addedL.concat(d.logs || []);
      ['unknownEvaluators', 'unknownBranches', 'unknownSC'].forEach(function (f) { Object.keys((d.diag || {})[f] || {}).forEach(function (k) { diag[f][k] = (diag[f][k] || 0) + d.diag[f][k]; }); });
      if (d.updatedAt) stamps.push(d.updatedAt);
    });
    diag.items = items;
    var fresh = added.map(function (x) {
      var o = Object.assign({}, x.a), s = items.map(function () { return null; });
      (o.sp || []).forEach(function (p) { if (x.map[p[0]] != null) s[x.map[p[0]]] = p[1]; });
      delete o.sp; o.s = s; return o;
    });
    var replaced = {}; fresh.forEach(function (a) { replaced[aKey(a)] = 1; });
    var audits = (b.audits || []).filter(function (a) { return !replaced[aKey(a)]; }).concat(fresh);
    var visits = (b.visits || []).slice(), at = {};
    visits.forEach(function (v, i) { at[vKey(v)] = i; });
    addedV.forEach(function (v) {
      var i = at[vKey(v)];
      if (i == null) { at[vKey(v)] = visits.length; visits.push(v); return; }
      var o = visits[i], m = Object.assign({}, o, v);
      m.audits = audits.filter(function (a) { return !a.online && a.d === v.d && a.ev === v.ev && (a.br || a.brRaw) === (v.br || v.brRaw); }).length;
      var lags = [o.lag, v.lag].filter(function (x) { return x != null; }); if (lags.length) m.lag = Math.min.apply(null, lags);
      var notes = (o.notes || []).concat(v.notes || []); if (notes.length) m.notes = notes;
      visits[i] = m;
    });
    return Object.assign({}, b, { audits: audits, visits: visits, logs: (b.logs || []).concat(addedL), diag: diag, updatedAt: stamps.filter(Boolean).length ? Math.min.apply(null, stamps.filter(Boolean)) : undefined });
  }

  /* ---------- Product demand sheet ---------- */
  function parseDemand(wb) {
    var t = sheetRows(wb, ['ผู้แจ้ง', 'Model', 'Status']);
    if (!t) throw new Error('ไม่พบชีทที่มีหัวคอลัมน์ "ผู้แจ้ง", "Model", "Status"');
    var h = t.header, c = {
      ts: col(h, function (x) { return x === 'Timestamp'; }), model: col(h, function (x) { return x === 'Model'; }), size: col(h, function (x) { return x === 'Size'; }),
      skin1: col(h, function (x) { return x === 'Skin1'; }), q1: col(h, function (x) { return x.indexOf('จำนวนSkin1') >= 0; }), skin2: col(h, function (x) { return x === 'Skin2'; }),
      q2: col(h, function (x) { return x.indexOf('จำนวนSkin2') >= 0; }), by: col(h, function (x) { return x.indexOf('ผู้แจ้ง') >= 0; }), others: col(h, function (x) { return x === 'Others'; }),
      plan: col(h, function (x) { return x.indexOf('Plan') >= 0; }), status: col(h, function (x) { return x === 'Status'; })
    };
    var diag = { sheet: t.name, total: 0, inYear: 0, counted: 0, otherRequester: {}, qtyUnreadable: 0 }, rows = [];
    t.rows.forEach(function (r) {
      if (!r || r.every(function (v) { return v == null || v === ''; })) return;
      diag.total++;
      var d = toDate(r[c.ts]); if (!d || d.getFullYear() !== 2026) return;
      diag.inYear++;
      var by = supName(r[c.by]), scope = scopeOfPerson(by);
      if (!scope) { var key = by || '(ว่าง)'; diag.otherRequester[key] = (diag.otherRequester[key] || 0) + 1; return; }
      var q1raw = r[c.q1], q2raw = r[c.q2];
      var qty = firstNum(q1raw) + firstNum(q2raw);
      if ((q1raw == null || q1raw === '') && (q2raw == null || q2raw === '')) diag.qtyUnreadable++;
      var model = norm(r[c.model]) || norm(r[c.others]).slice(0, 60) || '(ไม่ระบุรุ่น)';
      var status = norm(r[c.status]);
      diag.counted++;
      rows.push({ d: ymd(d), ym: ymd(d).slice(0, 7), by: by, scope: scope, item: model, size: norm(r[c.size]) || undefined,
        skin: [norm(r[c.skin1]), norm(r[c.skin2])].filter(Boolean).join(' / ') || undefined, qty: qty, done: /^done/i.test(status), status: status || undefined, plan: norm(r[c.plan]) || undefined });
    });
    rows.forEach(function (v) { Object.keys(v).forEach(function (k) { if (v[k] === undefined) delete v[k]; }); });
    return { rows: rows, diag: diag };
  }

  /* ---------- Main Stock file + Focus list ---------- */
  function focusBase(name) {
    var parts = String(name).replace(/\s+3\/4/, '').split('/');
    return parts.map(function (p) { return p.split(',')[0].replace(/\s+V\.?\s*\d+$/i, '').trim(); }).filter(Boolean);
  }
  // Odoo models counted under each focus item, as agreed for the Offline Sales Review (26 Oct 2026). Items not listed here fall back to name-prefix matching.
  var FOCUS_MODELS = {"Cervin With Handle": ["Cervin With Handle Bag"], "Barzaar 3/4": ["Barzaar Bag"], "Daisy Sling / Daisy Chain": ["Daisy Sling Bag", "Daisy Chain Bag", "Daisy Chain V.3 Bag"], "Maria": ["Maria Bag"], "Fairy Square": ["Fairy Square Bag"], "Lennox": ["Lennox Bag"], "Selena": ["Selena Bag"], "Richard": ["Richard Bag"], "Baby Maria": ["Baby Maria Bag"], "Sarah": ["Sarah Bag"], "Baby Goldmas": ["Baby Goldmas Bag"], "Austin": ["Austin Bag"], "Corey": ["Corey Bag"], "Stuffy": ["Stuffy Bag"], "Goldmas": ["Goldmas Bag"], "Rosalie": ["Rosalie Bag"], "Emma": ["Emma Bag"], "Grandmax": ["Grandmax Bag", "Grandmax V.2 Bag", "Grandmax V.3 Bag"], "Pillody": ["Pillody Bag"], "Vanna": ["Vanna Bag"], "Veera": ["Veera Bag"], "Travelling Bag": ["Travelling Bag", "Travelling Bag V.2"], "Carmen": ["Carmen Backpack"], "Belt Pin Buckle": ["Belt Pin Buckle", "Belt Pin Buckle Extra", "Belt Pin Buckle 2 Tone", "Belt Pin Buckle 2 Tone Extra"], "Belt Auto Buckle": ["Belt Auto Buckle", "Belt Auto Buckle Extra"], "Belt B Buckle": ["Belt B Buckle"], "Card Holder BBY": ["Card Holder BBY"], "Claudia, M,L, V2": ["Claudia M Purse", "Claudia L Purse", "Claudia V.2 Purse", "Claudia Purse"], "Round Zipper": ["Round Zipper Purse", "Round Zipper V.2 Purse", "Round Zipper C Purse", "Round Zipper For Card Purse", "Round Zipper With Handle Purse", "Mini Round Zipper Purse", "2 Round Zipper", "2 Round Zipper C"], "3 Puff": ["3 Puff Purse"], "2 Pollar For Card, V2": ["2 Pollar For Card", "2 Pollar For Card V.2"], "Round Zipper Open": ["Round Zipper Open Purse", "Round Zipper Open C Purse", "Round Zipper Open With Handle Purse"], "US Card, V 2": ["US Card Wallet", "US Card V.2 Wallet"], "Baby Wallet With Card Side": ["Baby Wallet With Card Side"], "US Coin": ["US Coin Wallet"], "SMS9191": ["SMS9191 Men Shoes"], "SWS5117": ["SWS5117 Lady Shoes"], "SMC4945": ["SMC4945 Men Shoes"], "SMC4973": ["SMC4973 Men Shoes"], "SMC4968": ["SMC4968 Men Shoes"], "SMC4967": ["SMC4967 Men Shoes"], "SMD9826": ["SMD9826 Men Shoes"], "SMD3955": ["SMD3955 Men Shoes"], "SMD9821": ["SMD9821 Men Shoes"], "SWS5113": ["SWS5113 Lady Shoes"], "Key Chain Valent": ["Key Chain Valent"], "Key Chain": ["Key Chain"], "Key Chain Heart V.2": ["Key Chain Heart", "Key Chain Heart V.2"], "Magnet BBY": ["Magnet BBY"]};
  function makeMatcher(focus) {
    var bases = [], exactModel = {};
    focus.forEach(function (f) { var ms = FOCUS_MODELS[f.name]; if (ms) ms.forEach(function (m) { exactModel[m.toLowerCase()] = f.name; }); });
    focus.forEach(function (f) { if (f.name === 'All Model' || FOCUS_MODELS[f.name]) return; focusBase(f.name).forEach(function (b) { bases.push({ b: b, item: f.name }); }); });
    bases.sort(function (a, b) { return b.b.length - a.b.length; });
    var exact = { 'Key Chain': true };
    var glasses = focus.some(function (f) { return f.name === 'All Model'; });
    return function (model, group) {
      if (glasses && group && /Glasses Case/i.test(group)) return 'All Model';
      var m = norm(model).replace(/\s+/g, ' '); if (!m) return null;
      if (exactModel[m.toLowerCase()]) return exactModel[m.toLowerCase()];
      for (var i = 0; i < bases.length; i++) {
        var b = bases[i].b;
        if (exact[b]) { if (m.toLowerCase() === b.toLowerCase()) return bases[i].item; continue; }
        if (m.toLowerCase().indexOf(b.toLowerCase()) === 0) { var nx = m.charAt(b.length); if (!nx || /[\s.]/.test(nx)) return bases[i].item; }
      }
      return null;
    };
  }
  // product group used for the sell-through benchmark (same mapping as the Offline Sales Review)
  var GROUP_MAP = { 'PW Wallet': 'Wallet', 'PW Card Holder': 'Card Holder', 'PW Purse': 'Purse', 'BG Clutch': 'Clutch', 'BG Slingbag': 'Sling Bag', 'BG Handbag': 'Handbag',
    'BG Shoulder Bag': 'Shoulder Bag', 'BG Backpack': 'Backpack', 'BG Document': 'Document Bag', 'BG Travel': 'Travel & Waist Bag', 'BG Waist Bag': 'Travel & Waist Bag', 'BG Golf Bag': 'Travel & Waist Bag',
    'AC Key Chain': 'Key Chain', 'AC Glasses Case': 'Glasses Case', "AC Watch's Strap": 'Watch Strap', 'AC Watch Box': 'Watch Strap' };
  function groupOf(cat) {
    var c = norm(cat), sub = c.indexOf(' / ') >= 0 ? c.split(' / ').pop() : c;
    if (!c || /^Model/.test(c)) return null; // display models
    if (GROUP_MAP[sub]) return GROUP_MAP[sub];
    if (/^Belt/.test(c)) return 'Belt';
    if (/^SW/.test(sub)) return "Women's Shoes";
    if (/^(SM|SU)/.test(sub) || /^SM/.test(c)) return "Men's Shoes";
    return 'Other Accessories';
  }
  // production year from the barcode: 2 digits after a letter, followed by 4 digits, + 1980
  function prodYear(lot) { var re = /[A-Za-z](\d{2})(?=\d{4})/g, m, last = null; lot = String(lot || ''); while ((m = re.exec(lot))) { last = m[1]; re.lastIndex = m.index + 1; } if (last == null) return null; var y = 1980 + +last; return y >= 2000 && y <= 2030 ? y : null; }
  // skin type without size letter / (LTD) / (XTD): "Matte Crocodile Belly S (XTD)" -> "Matte Crocodile Belly" (same as the stock file's Skin Group)
  function skinType(s) { return norm(s).replace(/\s*\((LTD|XTD)\)/ig, '').replace(/\s+[A-Z]$/, '').trim() || '(ไม่ระบุหนัง)'; }
  function colorOf(s) { var m = norm(s).match(/Color:\s*([^,]+)/i); return m ? m[1].trim() : (norm(s).replace(/^Color:\s*/i, '') || '(ไม่ระบุสี)'); }
  function bump3(o, a, b, c, q) { o[a] = o[a] || {}; o[a][b] = o[a][b] || {}; o[a][b][c] = (o[a][b][c] || 0) + q; }
  var IDLE_YEAR = 2024; // made 2024 or earlier and no sale of that model at that branch = idle stock
  function nested(o) { return Object.keys(o).map(function (k) { var v = o[k]; return [k, typeof v === 'object' ? nested(v) : v]; }); }
  // item -> skin -> colour -> place -> pieces, flattened to [['item|skin|colour','PLACE:n,PLACE:n']] to keep the saved document small
  function flatWh(w) { var out = []; Object.keys(w).forEach(function (i) { Object.keys(w[i]).forEach(function (s) { Object.keys(w[i][s]).forEach(function (c) { var o = w[i][s][c]; out.push([i + '|' + s + '|' + c, Object.keys(o).sort().map(function (k) { return k + ':' + o[k]; }).join(',')]); }); }); }); return out; }
  // excl = { BRANCH: [focus item names the branch does not carry] } (e.g. Paragon has no sunglass)
  function parseStock(wb, focus, excl) {
    excl = excl || {}; var skip = function (k, item) { return (excl[k] || []).indexOf(item) >= 0; };
    // two layouts: "Main Stock" (Barcode / Prod.Group / Qty., date in A1 "Stock: 25.09.69")
    // and "Stock Card" (Serial No. / Product Category / QTY, date in B1, sheet named "Stock 30.09.69")
    var t = sheetRows(wb, ['Barcode', 'Model', 'Branch']) || sheetRows(wb, ['Serial No', 'Model', 'Branch']);
    if (!t) throw new Error('ไม่พบชีทที่มีหัวคอลัมน์ "Barcode" หรือ "Serial No.", "Model", "Branch"');
    var sheet = wb.Sheets[t.name], a1 = sheet.A1 ? String(sheet.A1.v) : '', stockDate = null;
    var dmy = function (txt) { var md = String(txt || '').match(/(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2,4})/); if (!md) return null; var y = +md[3]; if (y < 100) y += 2500; if (y > 2400) y -= 543; return y + '-' + pad(+md[2]) + '-' + pad(+md[1]); };
    stockDate = dmy(a1) || dmy(t.name);
    if (!stockDate) { for (var ci = 0; ci < 6 && !stockDate; ci++) { var cell = sheet[XLSX.utils.encode_cell({ r: 0, c: ci })]; if (cell && typeof cell.v === 'number') { var dd = toDate(cell.v); if (dd) stockDate = ymd(dd); } } }
    var h = t.header, find = function (names) { for (var i = 0; i < names.length; i++) { var k = h.indexOf(names[i]); if (k >= 0) return k; } return -1; };
    var cSk = find(['Skin']), cCo = find(['Color', 'Colour']);
    var cB = find(['Barcode', 'Serial No.', 'Serial No']), cM = h.indexOf('Model'), cG = find(['Prod.Group', 'Product Category']), cBr = h.indexOf('Branch'), cQ = find(['Qty.', 'QTY', 'Qty']);
    if (!/stock/i.test(a1) || !/\d/.test(a1)) a1 = stockDate ? 'Stock: ' + stockDate : a1;
    var match = makeMatcher(focus);
    var wToCode = {}; Object.keys(MAIN).forEach(function (k) { wToCode[MAIN[k].w] = k; });
    var poolSet = {}; POOL_EXTRA.forEach(function (w) { poolSet[w] = 1; }); Object.keys(MAIN).forEach(function (k) { poolSet[MAIN[k].w] = 1; });
    var seen = {}, have = {}, mq = {}, pool = {}, rowsRead = 0, dup = 0, grp = {}, old = {}, ig = {}, sk = {}, wh = {}, ONLINE = { WhatsApp: 1, Website: 1, Shopee: 1, 'Central Online': 1, 'Online to Offline': 1 };
    Object.keys(MAIN).forEach(function (k) { have[k] = {}; grp[k] = {}; old[k] = {}; sk[k] = {}; });
    t.rows.forEach(function (r) {
      if (!r || !r[cB]) return;
      if (seen[r[cB]]) { dup++; return; } seen[r[cB]] = 1; // 1 barcode = 1 piece
      rowsRead++;
      var w = norm(r[cBr]), q = cQ >= 0 ? (+r[cQ] || 1) : 1, item = match(r[cM], cG >= 0 ? r[cG] : null);
      // where is each skin/colour: every physical place (17 branches, Head Office, other shops/events), not the online channels
      if (item && !ONLINE[w] && w) { var wl = wToCode[w] || (w === 'Head Office' ? 'HO' : w), ws = skinType(cSk >= 0 ? r[cSk] : ''), wc = colorOf(cCo >= 0 ? r[cCo] : '');
        var w1 = wh[item] = wh[item] || {}, w2 = w1[ws] = w1[ws] || {}, w3 = w2[wc] = w2[wc] || {}; w3[wl] = (w3[wl] || 0) + q; }
      if (!poolSet[w]) return;
      var code = wToCode[w], g = groupOf(cG >= 0 ? r[cG] : null);
      if (code && g) grp[code][g] = (grp[code][g] || 0) + q;
      if (!item) return;
      pool[item] = (pool[item] || 0) + q;
      if (g) { ig[item] = ig[item] || {}; ig[item][g] = (ig[item][g] || 0) + q; }
      if (code) { have[code][item] = (have[code][item] || 0) + q;
        bump3(mq, code, item, norm(r[cM]), q); // left per Odoo model, to show V / V.2 apart
        bump3(sk[code], item, skinType(cSk >= 0 ? r[cSk] : ''), colorOf(cCo >= 0 ? r[cCo] : ''), q);
        var yr = prodYear(r[cB]), md = norm(r[cM]);
        if (yr == null || yr <= IDLE_YEAR) { old[code][item] = old[code][item] || {}; old[code][item][md] = (old[code][item][md] || 0) + q; } }
    });
    var need = {}; // item -> list of main branches that must carry it
    focus.forEach(function (f) { need[f.name] = Object.keys(MAIN).filter(function (k) { return f[MAIN[k].t] && !skip(k, f.name); }); });
    var exempt = {}; Object.keys(MAIN).forEach(function (k) { exempt[k] = []; });
    var shortages = [];
    focus.forEach(function (f) {
      var br = need[f.name], p = pool[f.name] || 0, short = Math.max(0, br.length - p);
      if (!short) return;
      var missing = br.filter(function (k) { return !have[k][f.name]; })
        .sort(function (a, b) { return TIER_ORDER[MAIN[a].tier] - TIER_ORDER[MAIN[b].tier] || a.localeCompare(b); });
      var given = missing.slice(0, short);
      given.forEach(function (k) { exempt[k].push(f.name); });
      shortages.push({ item: f.name, pool: p, need: br.length, exempted: given });
    });
    var branches = {};
    Object.keys(MAIN).forEach(function (k) {
      var req = focus.filter(function (f) { return f[MAIN[k].t] && !skip(k, f.name); }).map(function (f) { return f.name; });
      var h2 = req.filter(function (i) { return have[k][i]; }).map(function (i) { return [i, have[k][i]]; });
      var ex = exempt[k];
      var miss = req.filter(function (i) { return !have[k][i] && ex.indexOf(i) < 0; });
      branches[k] = { req: req.length, have: h2, exempt: ex, missing: miss, ok: h2.length + ex.length, pcs: h2.reduce(function (a, x) { return a + x[1]; }, 0) };
    });
    var poolAll = {}; focus.forEach(function (f) { poolAll[f.name] = pool[f.name] || 0; });
    var itemGroup = Object.keys(ig).map(function (i) { var o = ig[i]; return [i, Object.keys(o).sort(function (a, b) { return o[b] - o[a]; })[0]]; });
    return { stockDate: stockDate, stockLabel: a1, rowsRead: rowsRead, dupBarcodes: dup, branches: branches, shortages: shortages, pool: poolAll, grp: nested(grp), old: nested(old), sk: nested(sk), mq: nested(mq), wh: flatWh(wh), itemGroup: itemGroup };
  }


  /* ---------- Sales_Normalized (daily sales form) ---------- */
  var OLD_CODE = { ZENS: 'ZENL', STKS: 'STKL', PKCS: 'PKCL', PHCS: 'PHCL', SMUA: 'SMAS' };
  var EVENT_SCOPE = { ZENE: 'BKK', ICDE: 'BKK', TMNE: 'BKK', TMTE: 'BKK', CTWE: 'BKK', CTWF: 'BKK', DISE: 'BKK', BDHE: 'BKK', PKCE: 'UPC', PKCE2: 'UPC', JCPE: 'UPC' };
  function salesScope(code) {
    if (MAIN[code]) return MAIN[code].s;
    if (code === 'O2O') return 'BKK';
    if (EVENT_SCOPE[code]) return EVENT_SCOPE[code];
    if (code === 'TMTS' || code === 'EMPL' || code === 'EMPM') return 'BKK';
    if (code === 'JCLS') return 'UPC';
    return null;
  }
  function isEvent(code) { return !!EVENT_SCOPE[code] || /^[A-Z]{3}[EF]\d?$/.test(code); }
  function parseSales(wb) {
    var ws = wb.Sheets['Sales_Normalized'];
    if (!ws) throw new Error('ไม่พบชีท Sales_Normalized');
    var rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
    var h = (rows[0] || []).map(norm);
    var cD = h.indexOf('ยอดขายวันที่'), cB = h.indexOf('สาขา'), cP = h.indexOf('พนักงานขาย'), cS = h.indexOf('Status'), who = {}, conflict = {}, allVals = {}, cT = col(h, function (x) { return x.indexOf('ยอดขายประจำสาขาวันนี้') === 0; });
    if (cD < 0 || cB < 0 || cT < 0) throw new Error('ไม่พบหัวคอลัมน์ ยอดขายวันที่ / สาขา / ยอดขายประจำสาขาวันนี้ ในชีท Sales_Normalized');
    var diag = { rows: 0, unknown: {}, wholesale: 0 }, day = {}, lastDate = {};
    rows.slice(1).forEach(function (r) {
      if (!r) return; var d = toDate(r[cD]), code = norm(r[cB]).toUpperCase(); if (!d || !code) return;
      if (d.getFullYear() !== 2026) return;
      diag.rows++;
      code = OLD_CODE[code] || code;
      var raw = cP >= 0 ? norm(r[cP]) : '', mm = raw.match(/^(BBYD\d+)\s*-\s*(.+)$/);
      if (raw && !(mm && /^BBYD1\d{3}$/.test(mm[1])) && !/^PT\b/i.test(mm ? mm[2] : raw)) { // PT pools are not people
        var nm = mm ? mm[2].trim() : raw, w = who[nm] || (who[nm] = { name: nm, first: ymd(d), last: ymd(d), br: {} });
        if (ymd(d) < w.first) w.first = ymd(d); if (ymd(d) > w.last) w.last = ymd(d);
        var s0 = salesScope(code); if (s0) w.br[s0] = (w.br[s0] || 0) + 1;
      }
      var k = ymd(d) + '|' + code, v = +r[cT] || 0;
      (day[k] = day[k] || {})[v] = 1; // same shop total typed by every SC -> count each distinct value once
      (allVals[k] = allVals[k] || []).push(v); if (cS >= 0 && /conflict/i.test(norm(r[cS]))) conflict[k] = 1;
      var ymk = ymd(d).slice(0, 7); if (!lastDate[ymk] || ymd(d) > lastDate[ymk]) lastDate[ymk] = ymd(d);
    });
    var months = {};
    Object.keys(day).forEach(function (k) {
      var p = k.split('|'), d = p[0], code = p[1], ymk = d.slice(0, 7);
      var amt = Object.keys(day[k]).reduce(function (a, x) { return a + Number(x); }, 0);
      // the form marks CONFLICT when SCs typed different shop totals for the same day: use the value most of them typed (ties -> the larger), not the sum
      if (conflict[k]) { var cnt = {}; allVals[k].forEach(function (x) { if (x) cnt[x] = (cnt[x] || 0) + 1; }); var best = null; Object.keys(cnt).forEach(function (x) { x = +x; if (best == null || cnt[x] > cnt[best] || (cnt[x] === cnt[best] && x > best)) best = x; }); var fixed = best == null ? 0 : best; if (fixed !== amt) { diag.conflicts = diag.conflicts || []; diag.conflicts.push({ k: k, summed: amt, used: fixed }); } amt = fixed; }
      var M = months[ymk] || (months[ymk] = { lastDate: lastDate[ymk], wholesale: 0, BKK: { sales: 0, branches: {}, events: {} }, UPC: { sales: 0, branches: {}, events: {} } });
      if (code === 'WHOLESALE') { M.wholesale += amt; return; }
      var sc = salesScope(code);
      if (!sc) { diag.unknown[code] = (diag.unknown[code] || 0) + 1; return; }
      var S2 = M[sc]; S2.sales += amt; S2.branches[code] = (S2.branches[code] || 0) + amt;
      if (isEvent(code)) { var e = S2.events[code] || (S2.events[code] = { code: code, days: 0, sales: 0 }); e.days++; e.sales += amt; }
    });
    Object.keys(months).forEach(function (k) {
      var M = months[k], n = 0;
      ['BKK', 'UPC'].forEach(function (sc) {
        var ev = Object.keys(M[sc].events).map(function (c) { return M[sc].events[c]; });
        M[sc].events = ev; M[sc].eventDays = ev.reduce(function (a, e) { return a + e.days; }, 0);
        M[sc].eventsWithSales = ev.filter(function (e) { return e.sales > 0; }).length; n += M[sc].eventsWithSales;
        M[sc].sales = Math.round(M[sc].sales * 100) / 100;
      });
      M.eventsWithSales = n;
    });
    var sc = Object.keys(who).map(function (k) { var w = who[k], b = w.br.BKK || 0, u = w.br.UPC || 0; return { name: w.name, first: w.first, last: w.last, scope: b || u ? (u > b ? 'UPC' : 'BKK') : null }; });
    return { months: months, sc: sc, diag: diag };
  }

  /* ---------- HR staff sheet: only nickname / team / start & end month are kept ---------- */
  function parseStaff(wb) {
    var t = sheetRows(wb, ['ชื่อเล่น', 'สถานะพนักงาน', 'สถานที่ปฏิบัติงาน']);
    if (!t) throw new Error('ไม่พบชีทที่มีหัวคอลัมน์ "ชื่อเล่น", "สถานะพนักงาน", "สถานที่ปฏิบัติงาน"');
    var h = t.header, c = {
      nick: h.indexOf('ชื่อเล่น'), code: h.indexOf('รหัสพนักงาน'), start: h.indexOf('วันเริ่มงาน'), pos: h.indexOf('ตำแหน่งปัจจุบัน'), loc: h.indexOf('สถานที่ปฏิบัติงาน'),
      status: h.indexOf('สถานะพนักงาน'), end: col(h, function (x) { return x.indexOf('สถานะพนักงานสิ้นสุด') === 0; })
    };
    var diag = { total: 0, notSales: [], leftNoDate: [], unknownLoc: {} }, people = [];
    t.rows.forEach(function (r) {
      if (!r) return; var name = norm(r[c.nick]); if (!name) return;
      diag.total++;
      var pos = norm(r[c.pos]);
      if (pos && pos !== 'พนักงานขาย') { diag.notSales.push(name + ' (' + pos + ')'); return; }
      var loc = norm(r[c.loc]), scope = /ภูเก็ต|สมุย|phuket|samui/i.test(loc) ? 'UPC' : /พระนคร|ธน|กรุงเทพ|bangkok|bkk/i.test(loc) ? 'BKK' : null;
      if (!scope) { diag.unknownLoc[loc || '(ว่าง)'] = (diag.unknownLoc[loc || '(ว่าง)'] || 0) + 1; return; }
      var left = /ลาออก|พ้นสภาพ|resign/i.test(norm(r[c.status]));
      var sd = toDate(r[c.start]), ed = c.end >= 0 ? toDate(r[c.end]) : null;
      if (left && !ed) diag.leftNoDate.push(name); // month decided later from the last sales-form entry
      var o = { name: name, scope: scope, start: sd ? ymd(sd) : null };
      if (c.code >= 0 && norm(r[c.code])) o.code = norm(r[c.code]);
      if (left) { o.left = true; if (ed) o.end = ymd(ed); }
      people.push(o);
    });
    diag.people = people.length;
    return { people: people, diag: diag };
  }

  /* ---------- Odoo POS export (Point of Sale > Orders, with Order Lines) ---------- */
  // pieces sold per main branch per focus item · 1 barcode = 1 piece (net by lot, returns cancel out) · skips list price <=1 and free lines
  function parsePOS(wb, focus) {
    var t = null;
    for (var i = 0; i < wb.SheetNames.length && !t; i++) {
      var rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[i]], { header: 1, raw: true, defval: null });
      var h = (rows[0] || []).map(function (x) { return String(x == null ? '' : x).replace(/ /g, ' ').replace(/\s+/g, ' ').trim(); });
      if (h.indexOf('Order Lines/Product/Model') >= 0) t = { name: wb.SheetNames[i], h: h, rows: rows.slice(1) };
    }
    if (!t) throw new Error('ไม่พบคอลัมน์ "Order Lines/Product/Model" (ต้อง export จาก Point of Sale > Orders พร้อม Order Lines)');
    var need = ['Date', 'Company/Warehouse', 'Order Lines/Lot/serial Number', 'Order Lines/Quantity', 'Order Lines/Product/Product Category', 'Order Lines/Product/Model', 'Order Lines/Product/Sales Price', 'Order Lines/Unit Price'];
    var miss = need.filter(function (n) { return t.h.indexOf(n) < 0; });
    if (miss.length) throw new Error('ไฟล์ Odoo ไม่มีคอลัมน์: ' + miss.join(', '));
    var c = {}; t.h.forEach(function (n, k) { if (!(n in c)) c[n] = k; });
    var cD = c['Date'], cW = c['Company/Warehouse'], cL = c['Order Lines/Lot/serial Number'], cQ = c['Order Lines/Quantity'], cC = c['Order Lines/Product/Product Category'],
      cM = c['Order Lines/Product/Model'], cP = c['Order Lines/Product/Sales Price'], cU = c['Order Lines/Unit Price'], cX = c['Order Lines/Discount (%)'],
      cSk = c['Order Lines/Product/Skin'], cAt = c['Order Lines/Product/Attribute Values'];
    var dkey = function (v) { if (typeof v === 'number') return v; var d = v instanceof Date ? v : null; if (!d) { var s = String(v).replace('T', ' '); var m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/); if (m) d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)); else d = toDate(v); }
      return d ? (d - new Date(1899, 11, 30)) / 864e5 : null; };
    var cur = null, lines = [], maxD = null, minD = null, wToCode = {};
    Object.keys(MAIN).forEach(function (k) { wToCode[MAIN[k].w] = k; });
    t.rows.forEach(function (r) {
      if (!r) return;
      if ((r[cM] == null || r[cM] === '') && (r[cP] == null || r[cP] === '')) return; // trailing "Part:" rows
      if (r[cD] != null && r[cD] !== '') { var dk = dkey(r[cD]); cur = { d: dk, w: norm(r[cW]) }; if (dk != null) { if (maxD == null || dk > maxD) maxD = dk; if (minD == null || dk < minD) minD = dk; } }
      if (!cur) return;
      var unit = (+r[cU] || 0) * (1 - (cX != null ? (+r[cX] || 0) : 0) / 100);
      lines.push({ d: cur.d, w: cur.w, lot: norm(r[cL]), q: +r[cQ] || 0, cat: norm(r[cC]), m: norm(r[cM]), list: +r[cP] || 0, unit: unit,
        sk: skinType(cSk != null ? r[cSk] : ''), co: colorOf(cAt != null ? r[cAt] : '') });
    });
    // net by lot: barcode with net qty > 0 = 1 piece, counted at its latest positive line
    var byLot = {}, kept = [];
    lines.forEach(function (l) { if (l.lot) (byLot[l.lot] = byLot[l.lot] || []).push(l); else if (l.q > 0) kept.push(l); });
    Object.keys(byLot).forEach(function (k) { var ls = byLot[k], s = 0, best = null; ls.forEach(function (x) { s += x.q; if (x.q > 0 && (!best || x.d > best.d)) best = x; }); if (s > 0 && best) kept.push(best); });
    var match = makeMatcher(focus), sold = {}, grp = {}, sm = {}, val = {}, tot = {}, skc = {}, diag = { lines: lines.length, pieces: 0, counted: 0, focusPcs: 0, otherWh: {} };
    Object.keys(MAIN).forEach(function (k) { sold[k] = {}; grp[k] = {}; sm[k] = {}; val[k] = {}; tot[k] = 0; skc[k] = {}; });
    kept.forEach(function (l) {
      if (!(l.list > 1 && l.unit > 0)) return;
      diag.pieces++;
      var code = wToCode[l.w]; if (!code) { diag.otherWh[l.w || '(ว่าง)'] = (diag.otherWh[l.w || '(ว่าง)'] || 0) + 1; return; }
      diag.counted++; tot[code] += l.unit;
      var g = groupOf(l.cat); if (g) grp[code][g] = (grp[code][g] || 0) + 1;
      var item = match(l.m, l.cat); if (!item) return;
      diag.focusPcs++; sold[code][item] = (sold[code][item] || 0) + 1; val[code][item] = (val[code][item] || 0) + l.unit;
      sm[code][item] = sm[code][item] || {}; sm[code][item][l.m] = (sm[code][item][l.m] || 0) + 1;
      bump3(skc[code], item, l.sk, l.co, 1);
    });
    var day = function (v) { if (v == null) return null; var d = XLSX.SSF.parse_date_code(v); return d ? d.y + '-' + pad(d.m) + '-' + pad(d.d) : null; };
    var soldArr = {}; Object.keys(sold).forEach(function (k) { soldArr[k] = Object.keys(sold[k]).map(function (i) { return [i, sold[k][i]]; }); });
    diag.otherWh = Object.keys(diag.otherWh).sort(function (a, b) { return diag.otherWh[b] - diag.otherWh[a]; }).map(function (w) { return [w, diag.otherWh[w]]; });
    Object.keys(val).forEach(function (k) { Object.keys(val[k]).forEach(function (i) { val[k][i] = Math.round(val[k][i]); }); tot[k] = Math.round(tot[k]); });
    return { cutDate: day(maxD), fromDate: day(minD), sold: soldArr, grp: nested(grp), sm: nested(sm), val: nested(val), tot: tot, sk: nested(skc), diag: diag };
  }

  return { parseSales: parseSales, parseStaff: parseStaff, salesScope: salesScope, focusFromWorkbook: focusFromWorkbook, MAIN: MAIN, POOL_EXTRA: POOL_EXTRA, parseAudit: parseAudit, parseStoreVisit: parseStoreVisit, splitByMonth: splitByMonth, splitAudit: splitAudit, mergeAudit: mergeAudit, formSup: formSup, parseDemand: parseDemand, parseStock: parseStock, parsePOS: parsePOS, groupOf: groupOf, branchCode: branchCode, scopeOfPerson: scopeOfPerson, scopeOfBranch: scopeOfBranch, focusBase: focusBase };
})();
if (typeof module !== 'undefined') module.exports = GSProc;

