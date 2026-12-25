// อ่านบาร์โค้ดจากรูปและกล้องสด ยกมาจากหน้าทดลองที่ลองบน iPhone/Android แล้ว
var SCAN = (function () {
  var OPT = { formats: ['Code128'], tryHarder: true, maxNumberOfSymbols: 1 };
  var ok = function (t) { return /^[A-Z0-9]{12,19}$/.test(t); };
  var ready = null, stream = null, running = 0;
  function prepare() {
    if (!window.ZXingWASM) return Promise.reject(new Error('โหลดตัวอ่านไม่ได้ เช็กอินเทอร์เน็ต หรือพิมพ์เลขแทน'));
    return ready || (ready = ZXingWASM.prepareZXingModule({ fireImmediately: true }));
  }
  function read(img) { return ZXingWASM.readBarcodes(img, OPT).then(function (r) { return r.map(function (x) { return x.text; }).find(ok) || null; }); }
  function sharpen(d) {
    var w = d.width, h = d.height, s = d.data, o = new ImageData(w, h), t = o.data;
    for (var y = 0; y < h; y++) {
      var g = function (x) { return s[(y * w + Math.min(w - 1, Math.max(0, x))) * 4 + 1]; };
      for (var x = 0; x < w; x++) {
        var c = g(x), blur = (g(x - 3) + 2 * g(x - 2) + 3 * g(x - 1) + 4 * c + 3 * g(x + 1) + 2 * g(x + 2) + g(x + 3)) / 16;
        var i = (y * w + x) * 4; t[i] = t[i + 1] = t[i + 2] = c + 2 * (c - blur); t[i + 3] = 255;
      }
    }
    return o;
  }
  function crop(src, x, y, w, h, scale) {
    var c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    var g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, w, h, 0, 0, c.width, c.height);
    return g.getImageData(0, 0, c.width, c.height);
  }
  async function photo(file) {
    await prepare();
    var bmp = await createImageBitmap(file), W = bmp.width, H = bmp.height, deadline = performance.now() + 15000;
    var v = await read(crop(bmp, 0, 0, W, H, Math.min(1, 3000 / Math.max(W, H))));
    if (v) return v;
    for (var fy of [.5, .34, .22]) for (var fx of [1, .6, .4]) {
      var w = W * fx, h = H * fy;
      for (var y = H - h; y >= -1; y -= h / 3) for (var x = 0; x <= W - w + 1; x += w / 3) {
        for (var sc of [1, 2, 3]) {
          if (w * sc > 2400) continue;
          var d = crop(bmp, x, Math.max(0, y), w, h, sc);
          v = await read(d) || await read(sharpen(d));
          if (v) return v;
        }
      }
      if (performance.now() > deadline) return null;
    }
    return null;
  }
  function stop() {
    running++;
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null;
  }
  // กล้องเปิดค้าง ส่งทุกเลขที่อ่านตรงกันสองครั้งให้ onCode
  async function live(video, onCode, onTools) {
    stop(); var id = running;
    await prepare();
    var s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    if (id !== running) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
    stream = s; video.srcObject = s; await video.play();
    onTools(s.getVideoTracks()[0]);
    var last = '', sent = '';
    while (id === running) {
      var W = video.videoWidth, H = video.videoHeight;
      if (W) {
        var v = await read(crop(video, W * .04, H * .28, W * .92, H * .44, 1));
        if (id === running && v && v === last && v !== sent) { sent = v; if (navigator.vibrate) navigator.vibrate(80); onCode(v); }
        if (v) last = v;
      }
      await new Promise(function (r) { setTimeout(r, 80); });
    }
  }
  return { photo: photo, live: live, stop: stop };
})();
