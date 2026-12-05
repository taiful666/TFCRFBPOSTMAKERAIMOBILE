/* Video in the middle (desktop version only, shorts / vertical sizes).
   One video clip can be put in the picture band in the middle, in place of the photos.
   The header (headline), the text below, the breaking-news strip and the buttons stay as they are.
   - "মাঝখানে ভিডিও" button on the preview (and in the picture library) opens the editor
   - time: choose where the clip starts and ends (it loops if the news is longer)
   - picture: move / resize a frame over the video to show only that part (top, bottom, any side)
   - the clip is kept between sessions (same place as the pictures) */
(function () {
  if (window.__tfBandVid) return; window.__tfBandVid = 1;
  const D = document;
  const bn = (x) => String(x).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
  const say = (m, type) => { try { if (typeof toast === 'function') toast(m, type); } catch (e) {} };
  const mmss = (x) => { x = Math.max(0, x || 0); const m = Math.floor(x / 60), s = x - m * 60; return bn(m) + ':' + bn(s.toFixed(1).padStart(4, '0')); };
  const KEY = 'tfBandVideo';
  const isPlaying = () => { try { return !!playing; } catch (e) { return false; } };
  const redraw = () => { try { dirty = true; } catch (e) {} };
  const persist = () => { try { save(); } catch (e) {} };
  const BA = 16 / 9; // shape of the picture band (1920 × 1080 scaled into the page width)

  let vid = null, blob = null;
  const S = () => { if (!settings.bandVid || typeof settings.bandVid !== 'object') settings.bandVid = {}; return settings.bandVid; };
  const dur = () => (vid && isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 0);
  function range() { const s = S(), d = dur(); let a = Math.max(0, Math.min(+s.s || 0, Math.max(0, d - .3))), b = +s.e > 0 ? Math.min(+s.e, d) : d; if (b - a < .3) b = Math.min(d, a + .3); return [a, b]; }
  const vMode = () => S().mode === 'video';
  const tOff = () => { if (!vMode()) return 0; try { const x = scenes.find((y) => !y.special); return x ? x.start : 0; } catch (e) { return 0; } };
  const timeAt = (T) => { const [a, b] = range(); const len = Math.max(.1, b - a); T = (T || 0) - tOff(); return a + (((T || 0) % len) + len) % len; };
  // crop frame (fractions of the video): x, y, w — the height follows the band's shape
  // any part, any shape (free crop: cx, cy, cw, ch); the older 16:9-only crop still reads the same
  const cl = (x, a, b) => Math.max(a, Math.min(b, x));
  function crop() {
    const s = S(), vw = vid.videoWidth || 16, vh = vid.videoHeight || 9;
    if (s.ch > 0 && s.cw > 0) {
      const w = cl(+s.cw, .04, 1), h = cl(+s.ch, .04, 1), x = cl(+s.cx || 0, 0, 1 - w), y = cl(+s.cy || 0, 0, 1 - h);
      const f = Math.min(1 / w, 1 / h); return { x, y, w, h, wMax: w * f, free: true };
    }
    const wMax = Math.min(1, (vh * BA) / vw);                    // widest 16:9 frame that fits
    let w = Math.max(.12, Math.min(wMax, s.cw > 0 ? s.cw : wMax));
    const h = (w * vw / BA) / vh;
    let x = s.cx != null ? +s.cx : (1 - w) / 2, y = s.cy != null ? +s.cy : (1 - h) / 2;
    x = Math.max(0, Math.min(1 - w, x)); y = Math.max(0, Math.min(1 - h, y));
    return { x, y, w, h, wMax };
  }
  // own texts: top headline, words on the video, text below (per scene; empty box = automatic)
  const keyOf = (sc) => String(sc.isChapter ? ('#' + (sc.chapterTitle || '')) : (sc.raw || sc.text || '')).slice(0, 300);
  function textFor(sc, k) {
    if (vMode() && sc && !sc.special) {
      if (k === 'top') { const v = String(S().vTop || '').trim(); return v || null; }
      if (k === 'mid') return String(S().vMid || '').trim();
      if (k === 'bot') return String(S().vBot || '').trim() ? null : '';
    } const m = S().tx, o = m && sc && m[keyOf(sc)]; return o && o[k] != null && o[k] !== undefined ? o[k] : null; }
  function setText(sc, k, v) { const s = S(); if (!s.tx || typeof s.tx !== 'object') s.tx = {}; const key = keyOf(sc); const o = s.tx[key] || (s.tx[key] = {}); if (v == null) delete o[k]; else o[k] = v; if (!Object.keys(o).length) delete s.tx[key]; sc._caps = null; sc._capSrc = null; redraw(); }
  // the video belongs to its own project: it shows only when this project chose it (same clip key)
  const on = () => !!(vid && S().on === true && S().key && S().key === bKey() && dur() > 0 && typeof LIVE !== 'undefined' && !LIVE);

  // keep the clip in step with the preview
  let lastSeek = 0;
  function sync(T) {
    const tgt = timeAt(T), now = performance.now();
    if (isPlaying()) {
      // the clip plays by itself; it is only pulled back in step when it is clearly off (never every frame, so it never stutters)
      if (vid.playbackRate !== 1) vid.playbackRate = 1;
      if (vid.paused) { if (Math.abs(vid.currentTime - tgt) > .2) { try { vid.currentTime = tgt; } catch (e) {} lastSeek = now; } vid.play().catch(() => {}); return; }
      if (!vid.seeking && vid.readyState >= 3 && now - lastSeek > 1500 && Math.abs(vid.currentTime - tgt) > .6) { try { vid.currentTime = tgt; } catch (e) {} lastSeek = now; }
    } else {
      if (!vid.paused) vid.pause();
      if (Math.abs(vid.currentTime - tgt) > .04 && !vid.seeking) { try { vid.currentTime = tgt; } catch (e) {} }
    }
  }
  // exact frame for the file export (called before each frame is drawn)
  // For the file: the clip moves forward frame by frame by playing (fast: no re-decoding from the last key frame);
  // only a jump (start of the loop) uses a real seek.
  function seek(T, fps) {
    if (!on()) return Promise.resolve();
    const tgt = timeAt(T), ct = vid.currentTime || 0, half = .5 / (fps || 30);
    if (ct >= tgt - half && ct <= tgt + half * 2.2 && vid.readyState >= 2) { if (!vid.paused) vid.pause(); return Promise.resolve(); }
    if (tgt > ct && tgt - ct < .6 && typeof vid.requestVideoFrameCallback === 'function' && vid.readyState >= 2) {
      return new Promise((r) => {
        let done = false; const fin = () => { if (done) return; done = true; try { vid.pause(); } catch (e) {} r(); };
        // wait for the frame: the frame callback when the window shows it, a light time check otherwise (works minimised too)
        const cb = (now, md) => { if (done) return; if ((md && md.mediaTime || vid.currentTime) >= tgt - half) fin(); else vid.requestVideoFrameCallback(cb); };
        const poll = () => { if (done) return; if (vid.currentTime >= tgt - half) fin(); else setTimeout(poll, 4); };
        vid.requestVideoFrameCallback(cb); vid.playbackRate = 1; vid.play().then(poll, fin); setTimeout(fin, 1200);
      });
    }
    try { vid.pause(); } catch (e) {}
    return new Promise((r) => {
      if (Math.abs((vid.currentTime || 0) - tgt) < .012 && vid.readyState >= 2) return r();
      let done = false; const end = () => { if (done) return; done = true; vid.removeEventListener('seeked', end); r(); };
      vid.addEventListener('seeked', end); setTimeout(end, 900); try { vid.currentTime = tgt; } catch (e) { end(); }
    });
  }
  function draw(sc, T, t, top, MW, sh) {
    if (!on()) return false;
    if (!sc || sc.special) { if (!vid.paused && !exportingNow()) vid.pause(); return false; }
    if (!exportingNow()) { sync(T); previewSound(); }
    const c = crop(), vw = vid.videoWidth, vh = vid.videoHeight;
    ctx.save(); ctx.beginPath(); ctx.rect(0, top, MW, sh); ctx.clip();
    ctx.fillStyle = '#0B0E18'; ctx.fillRect(0, top, MW, sh);
    try { if (exp && exp.bmp && exportingNow()) drawPart(ctx, exp.bmp, 0, 0, exp.bmp.width, exp.bmp.height, 0, top, MW, sh); else drawPart(ctx, vid, c.x * vw, c.y * vh, c.w * vw, c.h * vh, 0, top, MW, sh); } catch (e) {}
    // the key words of this news on the clip (can be switched off)
    if ((S().txt !== false || textFor(sc, 'mid')) && (!sc.isChapter || textFor(sc, 'mid')) && window.tfV15) {
      try {
        const V = window.tfV15, head = V.headText(sc), own = textFor(sc, 'mid'), ph = own != null ? String(own).trim() : V.keyPhrase(sc, [head, String(sc.chapterTitle || ''), 'এই মুহূর্তের প্রধান শিরোনাম']);
        if (ph) {
          const g = ctx.createLinearGradient(0, top + sh * .55, 0, top + sh); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); ctx.fillStyle = g; ctx.fillRect(0, top + sh * .55, MW, sh * .45);
          const p = eo(prog(t, .4, .5)); if (p > 0) {
            let fs = 58, L = wrapLines(ph, MW - 140, fs, 700); while (L.length > 2 && fs > 34) { fs -= 4; L = wrapLines(ph, MW - 140, fs, 700); } L = L.slice(0, 2);
            const w = Math.max(...L.map((l) => tw(l, fs, 700))), lh = fs * 1.22, bh = L.length * lh + 34, by = top + sh - 40 - bh, bw = w + 64;
            ctx.save(); ctx.beginPath(); ctx.rect(36, by - 10, (bw + 20) * p, bh + 20); ctx.clip();
            ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 26; rr(36, by, bw, bh, 10, 'rgba(255,255,255,.97)'); ctx.shadowBlur = 0;
            rect(36, by, 12, bh, C.red); L.forEach((l, i) => text(l, 36 + 36, by + 17 + i * lh + fs * .95, fs, '#111318', 'left', 700)); ctx.restore();
          }
        }
      } catch (e) {}
    }
    ctx.restore();
    return true;
  }
  /* ---------- the clip's own sound: volume, and music / voice go down while the speaker talks ---------- */
  const vol = () => { const v = S().vol; return v == null ? 1 : Math.max(0, Math.min(2, +v)); };
  const duckM = () => { const v = S().dm; return v == null ? .15 : Math.max(0, Math.min(1, +v)); };
  const duckV = () => { const v = S().dv; return v == null ? .35 : Math.max(0, Math.min(1, +v)); };
  const bKey = () => blob ? [blob.name || 'clip', blob.size, blob.lastModified || 0].join('|') : '';
  async function callR(fn, o) {
    const R = window.tfShell && window.tfShell.render; if (!R || !R[fn] || !blob) return null;
    o = Object.assign({ key: bKey() }, o); let r = await R[fn](o);
    if (r && r.need) r = await R[fn](Object.assign({ buf: await blob.arrayBuffer() }, o));
    return r;
  }
  let aud = null, audBusy = null, audTimer = 0;
  async function loadAudio() {
    if (!vid || !blob) { aud = null; return null; }
    const [a, b] = range(), k = bKey() + '|' + a.toFixed(2) + '|' + b.toFixed(2);
    if (aud && aud.k === k) return aud; if (audBusy && audBusy.k === k) return audBusy.p;
    const p = (async () => {
      try {
        const r = await callR('bvAudio', { a, len: b - a });
        if (!r || !r.ok) { aud = { k, a, len: b - a, none: !!(r && r.none) }; return aud; }
        const ab = r.wav.buffer.slice(r.wav.byteOffset, r.wav.byteOffset + r.wav.byteLength);
        const buf = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(ab);
        // loudness every 50 ms → where the speaker talks
        const ch = buf.getChannelData(0), w = Math.floor(buf.sampleRate * .05), n = Math.floor(ch.length / w), act = new Float32Array(n);
        let peak = 0; for (let i = 0; i < n; i++) { let sum = 0; for (let j = 0; j < w; j += 4) { const x = ch[i * w + j]; sum += x * x; } act[i] = Math.sqrt(sum / (w / 4)); if (act[i] > peak) peak = act[i]; }
        aud = { k, a, len: b - a, buf, act, thr: Math.max(.012, peak * .14) }; return aud;
      } catch (e) { console.warn('band video sound', e); aud = { k, a, len: b - a, none: true }; return aud; }
      finally { audBusy = null; }
    })();
    audBusy = { k, p }; return p;
  }
  const audSoon = () => { clearTimeout(audTimer); audTimer = setTimeout(() => { loadAudio().then(redraw); }, 500); };
  function speakAt(T) {
    if (!on() || !aud || !aud.act || vol() <= 0) return false;
    try { const sc = scenes[sceneAt(Math.min(T, total - .001))]; if (!sc || sc.special) return false; } catch (e) {}
    const i = Math.floor((timeAt(T) - aud.a) / .05); for (let k = i - 2; k <= i + 2; k++) { const x = aud.act[((k % aud.act.length) + aud.act.length) % aud.act.length]; if (x > aud.thr) return true; }
    return false;
  }
  // preview: the clip's sound through the app's sound graph (so it can go above 100 %)
  function previewSound() {
    const v = vol();
    if (v <= 0) { vid.muted = true; return; }
    try {
      if (!vid._g && typeof ensureGraph === 'function') { ensureGraph(); if (actx && master) { const src = actx.createMediaElementSource(vid), g = actx.createGain(); src.connect(g); g.connect(master); vid._g = g; } }
      if (vid._g) { vid._g.gain.value = v; vid.volume = 1; } else vid.volume = Math.min(1, v);
    } catch (e) { vid.volume = Math.min(1, v); }
    vid.muted = false;
  }
  try {
    const _df = duckFrame;
    duckFrame = function () {
      _df.apply(this, arguments);
      try {
        const sp = isPlaying() && !exportingNow() && speakAt(T);
        if (sp && musicGain && actx && hasMusic) musicGain.gain.setTargetAtTime(Math.min(1, (+settings.musicVol || 0) * duckM()), actx.currentTime, .06);
        if (hasAudio && audioEl) { const tv = sp ? duckV() : 1; if (Math.abs(audioEl.volume - tv) > .01) audioEl.volume = tv; }
      } catch (e) {}
    };
  } catch (e) {}
  // file: the clip's sound is placed under every part where the video shows; returns who-is-talking for the mix
  async function audioMix(oc, bus) {
    if (!on() || vol() <= 0) return null;
    const A = await loadAudio(); if (!A || !A.buf) return null;
    const segs = []; scenes.forEach((x) => { if (x.special) return; const t0 = x.start, t1 = x.start + x.dur; const L = segs[segs.length - 1]; if (L && Math.abs(L[1] - t0) < .02) L[1] = t1; else segs.push([t0, t1]); });
    const len = A.buf.duration;
    segs.forEach(([t0, t1]) => {
      if (t1 - t0 < .05) return;
      const src = oc.createBufferSource(); src.buffer = A.buf; src.loop = true; src.loopStart = 0; src.loopEnd = len;
      const g = oc.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol(), t0 + .04); g.gain.setValueAtTime(vol(), Math.max(t0 + .04, t1 - .05)); g.gain.linearRampToValueAtTime(0, t1);
      src.connect(g); g.connect(bus);
      const off = Math.max(0, Math.min(len - .001, timeAt(t0) - A.a)); src.start(t0, off); src.stop(t1 + .01);
    });
    return { speakAt, duckM: duckM(), duckV: duckV() };
  }

  /* ---------- file export: ready-made frames from FFmpeg (fast, steady); seeking is only the fallback ---------- */
  let exp = null;
  async function prep(fps, canvasW) {
    exp = null;
    const R = window.tfShell && window.tfShell.render; if (!on() || !R || !R.bvPrep || !blob) return false;
    try {
      const [a, b] = range(), c = crop(), MW = ASPECTS[settings.aspect][0], sh = Math.round(1080 * MW / 1920), k = (canvasW || MW) / MW;
      const r = await callR('bvPrep', { a, len: b - a, fps, w: Math.round(MW * k), h: Math.round(sh * k), crop: { x: c.x, y: c.y, w: c.w, h: c.h } });
      if (r && r.ok && r.n) { exp = { a, fps, n: r.n, idx: -1, bmp: null, next: null }; return true; }
      console.warn('band video prep', r && r.msg);
    } catch (e) { console.warn('band video prep', e); }
    return false;
  }
  const getBmp = async (i) => { const R = window.tfShell.render; const buf = await R.bvFrame(i); return buf ? await createImageBitmap(new Blob([buf], { type: 'image/jpeg' })) : null; };
  async function frame(T, fps) {
    if (!exp) return seek(T, fps);
    const i = Math.max(0, Math.round((timeAt(T) - exp.a) * exp.fps)) % exp.n;
    if (i === exp.idx && exp.bmp) return;
    let bmp = null;
    if (exp.next && exp.next.i === i) bmp = await exp.next.p; else bmp = await getBmp(i);
    if (exp.bmp && exp.bmp !== bmp) { try { exp.bmp.close(); } catch (e) {} }
    exp.bmp = bmp; exp.idx = i;
    const j = (i + 1) % exp.n; exp.next = { i: j, p: getBmp(j).catch(() => null) };   // the next picture is read while this frame is drawn
  }
  function done() {
    if (exp) { try { exp.bmp && exp.bmp.close(); } catch (e) {} if (exp.next) exp.next.p.then((b) => { try { b && b.close(); } catch (e) {} }); }
    exp = null; try { const R = window.tfShell && window.tfShell.render; R && R.bvDone && R.bvDone(); } catch (e) {}
  }
  const soft = D.createElement('canvas'); soft.width = 64; soft.height = 36;
  function drawPart(g, src, sx, sy, sw, sh, x, y, W, H) {
    if (!sw || !sh) return;
    const ra = sw / sh, rb = W / H;
    if (Math.abs(ra - rb) / rb < .025) { g.drawImage(src, sx, sy, sw, sh, x, y, W, H); return; }
    // background: the middle of the part, filling the band, very soft (drawn tiny, then scaled up) and darker
    let bx = sx, by = sy, bw = sw, bh = sh; if (ra > rb) { bw = sh * rb; bx = sx + (sw - bw) / 2; } else { bh = sw / rb; by = sy + (sh - bh) / 2; }
    const q = soft.getContext('2d'); q.imageSmoothingEnabled = true; q.drawImage(src, bx, by, bw, bh, 0, 0, soft.width, soft.height);
    g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(soft, x - W * .03, y - H * .03, W * 1.06, H * 1.06); g.fillStyle = 'rgba(0,0,0,.38)'; g.fillRect(x, y, W, H);
    const k = Math.min(W / sw, H / sh), dw = sw * k, dh = sh * k, dx = x + (W - dw) / 2, dy = y + (H - dh) / 2;
    g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 24; g.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh); g.restore();
  }
  const exportingNow = () => { try { return !!exporting; } catch (e) { return false; } };
  window.tfBandVideo = { on, draw, seek, prep, frame, done, timeAt, textFor, setText, audioMix, speakAt, loadAudio, get video() { return vid; } };

  async function setBlob(b, keepSettings) {
    if (vid) { try { vid.pause(); URL.revokeObjectURL(vid.src); } catch (e) {} }
    vid = null; blob = null;
    aud = null;
    if (!b) { redraw(); return false; }
    const v = await blobVid(b); if (!v) { say('ভিডিওটি খোলা যায়নি', 'bad'); return false; }
    v.loop = false; v.muted = true; v.addEventListener('seeked', redraw);
    vid = v; blob = b;
    if (!keepSettings) { const s = S(); s.on = true; s.s = 0; s.e = 0; s.cx = null; s.cy = null; s.cw = 0; if (s.txt == null) s.txt = true; if (s.vol == null) s.vol = 1; }
    aud = null; S().key = bKey(); if (!keepSettings) S().on = true;
    try { await IDB.set('tfBV:' + S().key, b); let L = []; try { L = JSON.parse(localStorage.getItem('tfBVKeys') || '[]'); } catch (e) {} L = [S().key, ...L.filter((x) => x !== S().key)];
      for (const old of L.slice(6)) { try { await IDB.set('tfBV:' + old, null); } catch (e) {} } localStorage.setItem('tfBVKeys', JSON.stringify(L.slice(0, 6))); } catch (e) {}
    persist(); redraw(); audSoon(); return true;
  }
  window.tfBandVideo.set = setBlob;
  // on start: this project's clip (by its key); the one clip of the first version (no key yet) is taken over once
  async function loadMine() {
    try {
      const s = settings.bandVid;
      if (s && s.key) { if (s.key === bKey() && vid) return; const b = await IDB.get('tfBV:' + s.key); if (b) await setBlob(b, true); return; }
      const legacy = await IDB.get(KEY);
      if (legacy && s && s.on !== false && (s.s != null || s.cw != null)) { s.on = true; await setBlob(legacy, true); }
      if (legacy) await IDB.set(KEY, null);
    } catch (e) { console.warn('band video load', e); }
  }
  loadMine().then(() => { if (vMode() && vid) { vRebuild(true); vCard(); } });

  /* ---------- video project ("ভিডিও দিয়ে শর্টস"): no news steps; the video and your own texts are the whole short ---------- */
  function vScript() {
    const lines = String(S().vBot || '').split(/\n+/).map((x) => x.replace(/[#*@]/g, '').trim()).filter(Boolean);
    if (!lines.length) lines.push(String(S().vTop || '').replace(/[#*@]/g, '').trim() || 'ভিডিও');
    return lines.join('\n\n');
  }
  let rbT = 0;
  function vRebuild(now) {
    clearTimeout(rbT);
    const go = () => {
      if (!vMode() || !vid) return;
      try {
        const el = D.getElementById('script'), sc = vScript();
        if (el && (el.value !== sc || !scenes.length)) { el.value = sc; try { localStorage.setItem('tfx_script', sc); } catch (e) {} build(true); }
        else relayout();
      } catch (e) { console.warn('video project', e); }
      redraw();
    };
    if (now) go(); else rbT = setTimeout(go, 600);
  }
  // the short lasts exactly as long as the chosen part of the clip (a voice, if given, decides instead)
  function vFit() {
    if (!vMode() || !vid || !scenes.length) return;
    try { if (synced()) return; } catch (e) {}
    const [a, b] = range(), L = Math.max(.5, b - a), cs = scenes.filter((x) => !x.special); if (!cs.length) return;
    const w = cs.map((x) => Math.max(8, String(x.text || '').length)), sum = w.reduce((p, q) => p + q, 0);
    let st = cs[0].start; cs.forEach((x, i) => { x.start = st; x.dur = L * w[i] / sum; x.manual = true; st += x.dur; });
    scenes.filter((x) => x.special && x.start >= cs[0].start && !cs.includes(x)).forEach((x) => { x.start = st; st += x.dur; });
    let tail = 0; try { tail = thE(); } catch (e) {}
    total = st + tail;
  }
  try { const _L = layout; layout = function () { _L.apply(this, arguments); try { vFit(); } catch (e) {} }; } catch (e) {}
  // the picture for the thumbnail: a frame from the middle of the chosen part, cropped like the video (no logo from the edges)
  async function vStill() {
    if (!vid || !blob) return;
    try {
      const [a, b] = range(), c = crop(), v2 = D.createElement('video'); v2.muted = true; v2.preload = 'auto'; v2.src = URL.createObjectURL(blob);
      await new Promise((r) => { v2.onloadeddata = r; v2.onerror = r; setTimeout(r, 8000); });
      await new Promise((r) => { v2.onseeked = r; setTimeout(r, 4000); try { v2.currentTime = (a + b) / 2; } catch (e) { r(); } });
      const vw = v2.videoWidth, vh = v2.videoHeight; if (!vw) { URL.revokeObjectURL(v2.src); return; }
      const cv3 = D.createElement('canvas'); cv3.width = 1280; cv3.height = 720; drawPart(cv3.getContext('2d'), v2, c.x * vw, c.y * vh, c.w * vw, c.h * vh, 0, 0, 1280, 720);
      URL.revokeObjectURL(v2.src);
      const jb = await new Promise((r) => cv3.toBlob(r, 'image/jpeg', .9)); if (!jb) return;
      // the same video file in the library (uncropped, with its logo) and an old still go away
      for (let i = GALLERY.length - 1; i >= 0; i--) { const g = GALLERY[i]; if (g.name === 'ভিডিওর ছবি' || (g.kind === 'video' && g.blob && g.blob.size === blob.size)) GALLERY.splice(i, 1); }
      await addGalleryFiles([new File([jb], 'ভিডিওর ছবি.jpg', { type: 'image/jpeg' })]);
      try { saveGallery(); } catch (e) {} try { renderGallery(); } catch (e) {} try { if (typeof thDraw === 'function') thDraw(); } catch (e) {}
    } catch (e) { console.warn('video still', e); }
  }
  // the card in the left panel (in place of the news / Gemini steps)
  const vcss = D.createElement('style'); vcss.textContent = [
    'body.tfVidMode #tfPanel .tfPane[data-p=news]>:not(#tfVidCard){display:none!important}',
    '#tfVidCard{display:flex;flex-direction:column;gap:10px;padding:14px;border:1px solid rgba(127,127,127,.25);border-radius:14px;margin:4px 0 10px}',
    '#tfVidCard .hd{display:flex;align-items:center;gap:8px}#tfVidCard .hd b{font-size:15px;flex:1}#tfVidCard .hd span{font-size:12px;opacity:.7}',
    '#tfVidCard label{display:flex;flex-direction:column;gap:4px;font-size:12.5px;font-weight:700}',
    '#tfVidCard input,#tfVidCard textarea{font:inherit;font-size:14px;font-weight:600;padding:8px 10px;border-radius:9px;border:1px solid rgba(127,127,127,.35);background:transparent;color:inherit;outline:none}#tfVidCard textarea{resize:vertical;min-height:84px}',
    '#tfVidCard input:focus,#tfVidCard textarea:focus{border-color:#E5391B}',
    '#tfVidCard .r{display:flex;gap:8px;flex-wrap:wrap}#tfVidCard button{height:34px;padding:0 14px;border-radius:9px;border:1px solid rgba(127,127,127,.35);background:transparent;color:inherit;font:inherit;font-size:13px;font-weight:700;cursor:pointer}',
    '#tfVidCard button:hover{border-color:#E5391B}#tfVidCard button.p{background:#16A36A;border-color:#16A36A;color:#fff}#tfVidCard button.e{background:#E5391B;border-color:#E5391B;color:#fff}',
    '#tfVidCard .n{font-size:12px;opacity:.7;margin:0;line-height:1.5}',
    '#tfVidCard details.vo{border:1px dashed rgba(127,127,127,.4);border-radius:11px;padding:8px 10px}#tfVidCard details.vo[open]{display:flex;flex-direction:column;gap:9px}#tfVidCard summary{cursor:pointer;font-size:13px;font-weight:800}'
  ].join(''); D.head.appendChild(vcss);
  function vCard() {
    const want = vMode() && !!vid;
    D.body.classList.toggle('tfVidMode', want);
    let c = D.getElementById('tfVidCard');
    if (!want) { if (c) c.remove(); return; }
    const pane = D.querySelector('#tfPanel .tfPane[data-p=news]'); if (!pane) return;
    if (!c) {
      c = D.createElement('div'); c.id = 'tfVidCard';
      c.innerHTML = '<div class="hd"><b>🎬 ভিডিও শর্টস</b><span data-t="len"></span></div>' +
        '<button class="e" data-a="edit" type="button">✂ ভিডিওর সময় · অংশ · শব্দ</button>' +
        '<label>উপরের শিরোনাম<input data-v="vTop" type="text" placeholder="যেমন: বান্দরবানে বিজিবির গাড়িতে হামলা"></label>' +
        '<label>ভিডিওর উপর লেখা (ইচ্ছা হলে)<input data-v="vMid" type="text" placeholder="ফাঁকা রাখলে কিছু দেখাবে না"></label>' +
        '<label>নিচের লেখা — প্রতি লাইন আলাদা করে আসবে<textarea data-v="vBot" placeholder="এক লাইনে এক কথা লিখুন"></textarea></label>' +
        '<details class="vo"><summary>🎙 ভয়েস ওভার (ইচ্ছা হলে) — খবর থেকে, ভিডিওর মাপে</summary>' +
          '<label>খবর পেস্ট করুন<textarea data-v="vNews" placeholder="যে খবর নিয়ে ভয়েস হবে, পুরোটা এখানে দিন"></textarea></label>' +
          '<div class="r"><button data-a="gem" type="button">১. কপি করে জেমিনি খুলুন</button></div>' +
          '<label>২. জেমিনির উত্তর পেস্ট করুন<textarea data-a2="ans" placeholder="জেমিনির পুরো উত্তর এখানে — শিরোনাম আর লাইনগুলো নিজে বসে যাবে"></textarea></label>' +
          '<p class="n" data-t="fit"></p>' +
          '<div class="r"><button class="e" data-a="tts" type="button">৩. কার্টেসিয়া দিয়ে ভয়েস বানান</button><button data-a="voice" type="button">ভয়েসের সেটিংস / নিজে রেকর্ড</button></div>' +
        '</details>' +
        '<div class="r"><button data-a="thumb" type="button">🖼 থাম্বনেইল</button></div>' +
        '<button class="p" data-a="exp" type="button">⬇ ভিডিও ডাউনলোড</button>' +
        '<p class="n">ভিডিও যত সেকেন্ড, শর্টসও তত সেকেন্ড। মিউজিক নিজে থেকেই মিলে যাবে। ভয়েস দিলে "নিচের লেখা"-টাই পড়া হবে, আর ভিডিও ভয়েসের সমান লম্বা হবে।</p>';
      pane.insertBefore(c, pane.firstChild);
      const ans = c.querySelector('[data-a2=ans]');
      ans.addEventListener('keydown', (e) => e.stopPropagation());
      ans.addEventListener('input', () => { if (vApplyAnswer(ans.value)) { c.querySelectorAll('[data-v]').forEach((el) => { if (el.dataset.v !== 'vNews') el.value = S()[el.dataset.v] || ''; }); persist(); } vFitNote(); });
      c.querySelectorAll('[data-v]').forEach((el) => {
        el.addEventListener('input', () => { S()[el.dataset.v] = el.value; if (el.dataset.v === 'vNews') return; try { sceneCache(); } catch (e) {} vRebuild(); redraw(); vFitNote(); });
        el.addEventListener('change', persist); el.addEventListener('keydown', (e) => e.stopPropagation());
      });
      c.addEventListener('click', (e) => {
        const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
        if (a === 'edit') editor({ after: () => { vRebuild(true); vStill(); vCard(); } });
        else if (a === 'voice') { try { window.tfShowPane('voice'); } catch (x) {} }
        else if (a === 'gem') vGemini();
        else if (a === 'tts') { vRebuild(true); setTimeout(() => { try { window.tfShowPane('voice'); const g = D.getElementById('ttsGo'); if (g && !g.disabled) g.click(); } catch (x) {} }, 150); }
        else if (a === 'thumb') { try { window.tfShowPane('thumb'); } catch (x) {} }
        else if (a === 'exp') { try { vRebuild(true); exportVideo(); } catch (x) {} }
      });
    }
    c.querySelectorAll('[data-v]').forEach((el) => { if (D.activeElement !== el) el.value = S()[el.dataset.v] || ''; });
    const [a, b] = range(); const lt = c.querySelector('[data-t=len]'); if (lt) lt.textContent = mmss(b - a);
    vFitNote();
  }
  // how much text fits the video: a news voice reads about 2.3 Bangla words a second (faster / slower with the Cartesia speed)
  const WPS = () => { let sp = 1; try { sp = +TTS.cSpeed || 1; } catch (e) {} return 2.3 * sp; };
  const vLen = () => { const [a, b] = range(); return Math.max(1, b - a); };
  const words = (t) => String(t || '').replace(/[।,;:!?"“”'‘’()\-–—]/g, ' ').split(/\s+/).filter(Boolean).length;
  function vPrompt() {
    const L = Math.round(vLen()), N = Math.max(4, Math.round(L * WPS())), M = Math.max(1, Math.round(L / 4.5));
    return 'নিচের খবরটা থেকে একটা ছোট ভিডিওর ভয়েস ওভার লিখুন।\n' +
      '- ভিডিওর দৈর্ঘ্য ' + bn(L) + ' সেকেন্ড। পড়তে ঠিক এতক্ষণ লাগবে, তাই মোট প্রায় ' + bn(N) + ' শব্দ লিখুন (' + bn(Math.round(N * .9)) + ' থেকে ' + bn(Math.round(N * 1.05)) + ' শব্দের মধ্যে, এর বেশি কখনোই নয়)।\n' +
      '- লেখাটা ' + bn(M) + 'টা লাইনে ভাগ করুন, প্রতি লাইনে একটা পূর্ণ, ছোট বাক্য। লাইনগুলো পর্দার নিচে দেখাবে আর ভয়েসে পড়া হবে।\n' +
      '- সহজ, শুদ্ধ, টিভি সংবাদের ভাষা। তথ্য খবরের বাইরে যাবে না। সংখ্যা বাংলায়। ইমোজি, হ্যাশট্যাগ, তারকা চিহ্ন, নম্বর দেওয়া তালিকা নয়।\n' +
      '- উত্তর ঠিক এই ছাঁচে দিন, আগে-পরে আর কিছু লিখবেন না:\n' +
      'শিরোনাম: (৬ থেকে ১০ শব্দের আকর্ষণীয় শিরোনাম)\n' +
      'মূল কথা: (২ থেকে ৪ শব্দ, ভিডিওর উপর বড় করে দেখাবে)\n' +
      '(লাইন ১)\n(লাইন ২)\n…\n\n' +
      'খবর:\n' + String(S().vNews || '').trim();
  }
  async function vGemini() {
    if (!String(S().vNews || '').trim()) { say('আগে খবরটা পেস্ট করুন', 'warn'); const t = D.querySelector('#tfVidCard [data-v=vNews]'); if (t) t.focus(); return; }
    const p = vPrompt(); let ok = false;
    try { await navigator.clipboard.writeText(p); ok = true; } catch (e) { try { const t = D.createElement('textarea'); t.value = p; D.body.appendChild(t); t.select(); ok = D.execCommand('copy'); t.remove(); } catch (x) {} }
    say(ok ? '✔ কপি হয়েছে — জেমিনিতে পেস্ট করে পাঠান, উত্তরটা এখানে পেস্ট করুন' : 'কপি করা যায়নি', ok ? 'ok' : 'bad');
    try { if (typeof openGemini === 'function') openGemini(); else window.open('https://gemini.google.com/app', '_blank', 'noopener'); } catch (e) {}
  }
  // Gemini's answer → headline, words on the video, the lines below (and the voice)
  function vApplyAnswer(t) {
    const L = String(t || '').replace(/\r/g, '').split('\n').map((x) => x.replace(/^\s*(?:[-•*]+|[০-৯0-9]+[.)।]|\(লাইন[^)]*\))\s*/, '').replace(/[*#_`]/g, '').trim()).filter(Boolean);
    if (!L.length) return false;
    let top = null, mid = null; const body = [];
    for (const x of L) {
      const m1 = x.match(/^শিরোনাম\s*[:ঃ]\s*(.+)$/), m2 = x.match(/^মূল\s*কথা\s*[:ঃ]\s*(.+)$/);
      if (m1) top = m1[1].trim(); else if (m2) mid = m2[1].trim(); else if (!/^(খবর|উত্তর|ভয়েস ওভার)\s*[:ঃ]?$/.test(x)) body.push(x);
    }
    if (!body.length && top == null) return false;
    if (top != null) S().vTop = top; if (mid != null) S().vMid = mid; if (body.length) S().vBot = body.join('\n');
    sceneCache(); vRebuild(true); try { vCard(); } catch (e) {} return true;
  }
  function vFitNote() {
    const n = D.querySelector('#tfVidCard [data-t=fit]'); if (!n) return;
    const w = words(S().vBot), sec = w / WPS(), L = vLen();
    if (!w) { n.textContent = 'ভিডিও ' + bn(Math.round(L)) + ' সেকেন্ডের — জেমিনিকে প্রায় ' + bn(Math.round(L * WPS())) + ' শব্দ লিখতে বলা হবে।'; n.style.color = ''; return; }
    const off = sec - L;
    n.textContent = 'নিচের লেখা ' + bn(w) + ' শব্দ ≈ ' + bn(Math.round(sec)) + ' সেকেন্ড, ভিডিও ' + bn(Math.round(L)) + ' সেকেন্ড' + (off > L * .12 ? ' — লেখা একটু বেশি, ভয়েস ভিডিওর চেয়ে লম্বা হবে' : off < -L * .2 ? ' — লেখা একটু কম, ভয়েস আগে শেষ হবে' : ' — ঠিক আছে ✔');
    n.style.color = Math.abs(off) > L * .15 ? '#E5391B' : '';
  }
  window.tfVidPrompt = vPrompt; window.tfVidAnswer = vApplyAnswer;
  const sceneCache = () => { (scenes || []).forEach((x) => { x._caps = null; x._capSrc = null; }); };
  window.tfVidCard = vCard;
  // a video given on the home screen ("ভিডিও দিয়ে শর্টস"): put it in, then open the editor
  window.tfBandVideoTake = async function () {
    try {
      const r = window.tfShell && window.tfShell.takeBandVideo ? await window.tfShell.takeBandVideo() : null; if (!r || !r.data) return false;
      const f = new File([r.data], r.name || 'clip.mp4', { type: r.type || 'video/mp4', lastModified: Math.round(r.mtime || Date.now()) });
      say('ভিডিও খোলা হচ্ছে…', 'info');
      const ok = await setBlob(f); if (!ok) return false;
      S().on = true;
      // a video project: no news steps, no intro / ending card (the short is as long as the video)
      const noNews = !scenes.length && !String((D.getElementById('script') || {}).value || '').trim();
      if (noNews) { S().mode = 'video'; settings.intro = false; settings.outro = false; if (S().vTop == null) S().vTop = ''; }
      persist();
      const after = () => { try { if (vMode()) { vRebuild(true); vStill(); vCard(); try { window.tfShowPane('news'); } catch (e) {} } } catch (e) {} };
      setTimeout(() => { try { D.getElementById('tfStart') && D.getElementById('tfStart').remove(); editor({ after }); } catch (e) {} }, 300);
      say('✔ ভিডিও মাঝখানে বসানো হয়েছে — সময় আর অংশ ঠিক করে নিন', 'ok');
      return true;
    } catch (e) { console.error('band video take', e); return false; }
  };
  setTimeout(() => { window.tfBandVideoTake(); }, 600);

  /* ---------- the editor ---------- */
  const css = D.createElement('style'); css.textContent = [
    '.tfBV .pv{position:relative;background:#0C0E12;border-radius:10px;overflow:hidden;user-select:none}',
    '.tfBV .pv canvas{display:block;max-width:100%;max-height:46vh;width:auto;height:auto;margin:0 auto;cursor:move}',
    '.tfBV .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px}',
    '.tfBV .row label{display:flex;gap:6px;align-items:center;font-size:13px}',
    '.tfBV input[type=range]{flex:1;min-width:160px;accent-color:#E5391B}',
    '.tfBV .t{font-variant-numeric:tabular-nums;min-width:64px;text-align:right;color:#C9CED8;font-size:12.5px}',
    '.tfBV .k{color:#8A92A3;font-size:12px;width:62px}.tfBV .snd .k{width:150px}',
    '.tfBV .tx input[type=text],.tfBV .tx textarea{flex:1;min-width:0;border-radius:8px;border:1px solid #323845;background:#0C0E12;color:#E9ECF2;font:inherit;font-size:13.5px;padding:7px 10px;outline:none}.tfBV .tx textarea{resize:vertical}.tfBV .tx input:focus,.tfBV .tx textarea:focus{border-color:#E5391B}.tfBV select{height:32px;border-radius:8px;border:1px solid #323845;background:#0C0E12;color:#E9ECF2;font:inherit;font-size:12.5px;max-width:60%}.tfBV .tx .k{width:78px}',
    '.tfBV .empty{padding:40px 10px;text-align:center;color:#8A92A3;border:1px dashed #323845;border-radius:12px}'
  ].join(''); D.head.appendChild(css);

  function editor(opts) {
    const old = D.getElementById('tfBVDlg'); if (old) old.remove();
    const ov = D.createElement('div'); ov.id = 'tfBVDlg'; ov.className = 'tfDlg tfBV';
    ov.innerHTML = '<div class="bx" role="dialog" aria-label="মাঝখানে ভিডিও"><div class="hd"><b>মাঝখানে ভিডিও (ছবির বদলে)</b><button class="x" data-a="close" aria-label="বন্ধ">×</button></div><div class="bd"></div></div>';
    D.body.appendChild(ov);
    const bd = ov.querySelector('.bd');
    let raf = 0, loopPlay = false;
    const close = () => { cancelAnimationFrame(raf); loopPlay = false; if (vid) { try { vid.pause(); } catch (e) {} } audSoon(); ov.remove(); D.removeEventListener('keydown', k, true); redraw(); if (opts && typeof opts.after === 'function') { try { opts.after(); } catch (e) {} } };
    const k = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); } };
    D.addEventListener('keydown', k, true);
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
    ov.querySelector('[data-a=close]').onclick = close;
    const pick = () => new Promise((res) => { const i = D.createElement('input'); i.type = 'file'; i.accept = 'video/*,.mp4,.mov,.webm,.m4v'; i.style.display = 'none'; i.onchange = () => { res(i.files[0] || null); i.remove(); }; D.body.appendChild(i); i.click(); });

    function paint() {
      cancelAnimationFrame(raf);
      if (!vid) {
        bd.innerHTML = '<div class="empty">এখনো কোনো ভিডিও নেই।<br>ভিডিও দিলে শর্টস ভিডিওর মাঝখানের ছবির জায়গায় এটা চলবে, বাকি সব আগের মতো থাকবে।<div class="row" style="justify-content:center"><button class="s p" data-a="up">🎬 ভিডিও দিন</button></div></div>';
        bd.querySelector('[data-a=up]').onclick = async () => { const f = await pick(); if (f) { say('ভিডিও খোলা হচ্ছে…', 'info'); if (await setBlob(f)) { say('✔ ভিডিও যোগ হয়েছে', 'ok'); paint(); } } };
        return;
      }
      const s = S(), d = dur();
      bd.innerHTML =
        '<div class="pv"><canvas width="960" height="540"></canvas></div>' +
        '<div class="row"><span class="k">শুরু</span><input type="range" data-k="s" min="0" step="0.1"><span class="t" data-t="s"></span></div>' +
        '<div class="row"><span class="k">শেষ</span><input type="range" data-k="e" min="0" step="0.1"><span class="t" data-t="e"></span></div>' +
        '<div class="row"><span class="k"></span><canvas class="sp" width="900" height="34" style="flex:1;min-width:160px;height:34px;border-radius:6px;background:#0C0E12;cursor:default"></canvas><span class="t" data-t="sp">বক্তার কথা</span></div>' +
        '<div class="row"><span class="k">বড়-ছোট</span><input type="range" data-k="z" min="0" max="100" step="1"><span class="t" data-t="z"></span></div>' +
        '<div class="snd"><div class="row" style="margin-top:14px"><b style="font-size:14px">শব্দ</b></div>' +
        '<div class="row"><span class="k">ভিডিওর শব্দ</span><input type="range" data-k="vol" min="0" max="200" step="5"><span class="t" data-t="vol"></span></div>' +
        '<div class="row"><span class="k">বক্তা বললে মিউজিক</span><input type="range" data-k="dm" min="0" max="100" step="5"><span class="t" data-t="dm"></span></div>' +
        '<div class="row"><span class="k">বক্তা বললে আমার ভয়েস</span><input type="range" data-k="dv" min="0" max="100" step="5"><span class="t" data-t="dv"></span></div></div>' +
        '<div class="row"><button class="s" data-a="play">▶ চালিয়ে দেখুন</button><button class="s" data-a="mid">মাঝখানে আনুন</button><button class="s" data-a="full">পুরোটা</button><button class="s" data-a="fill" title="মাঝখানের পুরো জায়গা ভরে যাবে">১৬:৯ (জায়গা ভরাট)</button>' +
        '<label><input type="checkbox" data-k="txt"> ভিডিওর উপর মূল কথা</label><label><input type="checkbox" data-k="on"> চালু</label></div>' +
        '<div class="tx"><div class="row" style="margin-top:16px"><b style="font-size:14px;flex:1">লেখা — নিজের মতো বসান</b><select data-k="sc"></select></div>' +
        '<div class="row"><span class="k">উপরে</span><input type="text" data-x="top" placeholder=""></div>' +
        '<div class="row"><span class="k">ভিডিওর উপর</span><input type="text" data-x="mid" placeholder=""></div>' +
        '<div class="row"><span class="k">নিচে</span><textarea data-x="bot" rows="2"></textarea></div>' +
        '<div class="row"><button class="s" data-a="auto">এই দৃশ্যের লেখা আগের মতো (অটো)</button><span style="color:#8A92A3;font-size:12px">ফাঁকা রাখলে অটো লেখা আসে · ভিডিওর উপর কিছু না চাইলে "-" লিখুন</span></div></div>' +
        '<div class="row" style="justify-content:space-between;margin-top:14px"><div style="display:flex;gap:8px"><button class="s" data-a="up">ভিডিও বদলান</button><button class="s" data-a="del">ভিডিও সরান</button></div><button class="s p" data-a="ok">ঠিক আছে</button></div>';
      const cv2 = bd.querySelector('canvas'), g = cv2.getContext('2d');
      const vw = vid.videoWidth || 16, vh = vid.videoHeight || 9;
      cv2.height = Math.round(cv2.width * vh / vw);
      const rs = bd.querySelector('[data-k=s]'), re = bd.querySelector('[data-k=e]'), rz = bd.querySelector('[data-k=z]');
      rs.max = re.max = d.toFixed(1);
      const [a0, b0] = range(); rs.value = a0; re.value = b0;
      if (!(s.ch > 0)) { const c1 = crop(); s.cx = c1.x; s.cy = c1.y; s.cw = c1.w; s.ch = c1.h; }   // from now on: free shape
      const c0 = crop(); rz.value = Math.round(((c0.w - .12) / Math.max(.001, c0.wMax - .12)) * 100);
      bd.querySelector('[data-k=txt]').checked = s.txt !== false; bd.querySelector('[data-k=on]').checked = s.on !== false;
      const lab = () => { const [a, b] = range(); bd.querySelector('[data-t=s]').textContent = mmss(a); bd.querySelector('[data-t=e]').textContent = mmss(b) + ' (' + mmss(b - a) + ')'; bd.querySelector('[data-t=z]').textContent = bn(Math.round(100 / (crop().w / crop().wMax))) + '%'; };
      const setT = (x) => { if (!vid.seeking) { try { vid.currentTime = x; } catch (e) {} } };
      rs.oninput = () => { s.s = +rs.value; if (+re.value - s.s < .3) { re.value = Math.min(d, s.s + .3); s.e = +re.value; } loopPlay = false; vid.pause(); setT(s.s); lab(); };
      re.oninput = () => { s.e = +re.value; if (s.e - +rs.value < .3) { rs.value = Math.max(0, s.e - .3); s.s = +rs.value; } loopPlay = false; vid.pause(); setT(Math.max(0, s.e - .05)); lab(); };
      rz.oninput = () => { const c = crop(), cx = c.x + c.w / 2, cy = c.y + c.h / 2, k = c.h / c.w; const w = .12 + (c.wMax - .12) * (+rz.value / 100); s.cw = w; s.ch = w * k; s.cx = cx - w / 2; s.cy = cy - w * k / 2; const n = crop(); s.cx = n.x; s.cy = n.y; lab(); };
      // sound
      const rv = bd.querySelector('[data-k=vol]'), rm = bd.querySelector('[data-k=dm]'), rvv = bd.querySelector('[data-k=dv]');
      const slab = () => { bd.querySelector('[data-t=vol]').textContent = vol() <= 0 ? 'বন্ধ' : bn(Math.round(vol() * 100)) + '%'; bd.querySelector('[data-t=dm]').textContent = bn(Math.round(duckM() * 100)) + '%'; bd.querySelector('[data-t=dv]').textContent = bn(Math.round(duckV() * 100)) + '%'; };
      rv.value = Math.round(vol() * 100); rm.value = Math.round(duckM() * 100); rvv.value = Math.round(duckV() * 100);
      rv.oninput = () => { s.vol = +rv.value / 100; slab(); if (vid._g) vid._g.gain.value = s.vol; vid.muted = s.vol <= 0; };
      rm.oninput = () => { s.dm = +rm.value / 100; slab(); };
      rvv.oninput = () => { s.dv = +rvv.value / 100; slab(); };
      [rv, rm, rvv].forEach((x) => x.addEventListener('change', persist));
      slab();
      // where the speaker talks in the chosen part (green), loaded in the background
      const spc = bd.querySelector('canvas.sp'), spg = spc.getContext('2d');
      const spDraw = () => {
        const W3 = spc.width, H3 = spc.height; spg.clearRect(0, 0, W3, H3);
        const A = aud, lbl = bd.querySelector('[data-t=sp]');
        if (!A || !A.act) { spg.fillStyle = '#5A6273'; spg.font = '600 15px sans-serif'; spg.fillText(A && A.none ? 'এই ভিডিওতে কোনো শব্দ নেই' : 'শব্দ দেখা হচ্ছে…', 10, 22); if (lbl) lbl.textContent = ''; return; }
        const n = A.act.length; let max = 0; for (const x of A.act) if (x > max) max = x;
        for (let i = 0; i < n; i++) { const x = i / n * W3, w = Math.max(1, W3 / n), h = Math.max(2, (A.act[i] / (max || 1)) * (H3 - 6)); spg.fillStyle = A.act[i] > A.thr ? '#2FBF71' : '#3A4150'; spg.fillRect(x, (H3 - h) / 2, w, h); }
        if (vid && !vid.paused) { const p = (vid.currentTime - A.a) / Math.max(.1, A.len); spg.fillStyle = '#E5391B'; spg.fillRect(p * W3 - 1, 0, 2, H3); }
        if (lbl) lbl.textContent = 'বক্তার কথা';
      };
      const audAgain = () => { audSoon(); if (vMode()) vRebuild(); };
      rs.addEventListener('change', audAgain); re.addEventListener('change', audAgain);
      loadAudio().then(() => { if (D.body.contains(spc)) spDraw(); });
      bd.querySelector('[data-k=txt]').onchange = (e) => { s.txt = e.target.checked; };
      bd.querySelector('[data-k=on]').onchange = (e) => { s.on = e.target.checked; };
      bd.querySelector('[data-a=mid]').onclick = () => { const c = crop(); s.cx = (1 - c.w) / 2; s.cy = (1 - c.h) / 2; };
      bd.querySelector('[data-a=full]').onclick = () => { s.cx = 0; s.cy = 0; s.cw = 1; s.ch = 1; rz.value = 100; lab(); persist(); redraw(); };
      bd.querySelector('[data-a=fill]').onclick = () => { const c = crop(), cx = c.x + c.w / 2, cy = c.y + c.h / 2; const w = Math.min(1, (vh * BA) / vw), h = (w * vw / BA) / vh; s.cw = w * Math.min(1, c.w / w || 1); s.ch = s.cw * (h / w); s.cx = cx - s.cw / 2; s.cy = cy - s.ch / 2; const n = crop(); s.cx = n.x; s.cy = n.y; lab(); persist(); redraw(); };
      const pb = bd.querySelector('[data-a=play]');
      pb.onclick = () => { loopPlay = !loopPlay; if (loopPlay) { const [a] = range(); setT(a); previewSound(); vid.play().catch(() => {}); pb.textContent = '⏸ থামান'; } else { vid.pause(); pb.textContent = '▶ চালিয়ে দেখুন'; } };
      bd.querySelector('[data-a=up]').onclick = async () => { const f = await pick(); if (f) { loopPlay = false; if (await setBlob(f)) { say('✔ ভিডিও বদলানো হয়েছে', 'ok'); paint(); } } };
      bd.querySelector('[data-a=del]').onclick = async () => { loopPlay = false; const k0 = s.key; await setBlob(null); if (k0) { try { await IDB.set('tfBV:' + k0, null); } catch (e) {} } s.on = false; s.key = ''; if (s.mode === 'video') { s.mode = ''; vCard(); } persist(); say('ভিডিও সরানো হয়েছে — আবার ছবি দেখাবে', 'ok'); paint(); };
      bd.querySelector('[data-a=ok]').onclick = () => { persist(); close(); say('✔ মাঝখানের ভিডিও ঠিক করা হয়েছে', 'ok'); };
      // free crop with the mouse: move it, pull any corner or side (any shape), or draw a new frame outside it
      let drag = null;
      const pt = (e) => { const r = cv2.getBoundingClientRect(); return { x: cl((e.clientX - r.left) / r.width, 0, 1), y: cl((e.clientY - r.top) / r.height, 0, 1), rw: r.width, rh: r.height }; };
      const hit = (p, c) => {
        const tx = 12 / p.rw, ty = 12 / p.rh, L = Math.abs(p.x - c.x) < tx, R = Math.abs(p.x - (c.x + c.w)) < tx, T0 = Math.abs(p.y - c.y) < ty, B = Math.abs(p.y - (c.y + c.h)) < ty;
        const inX = p.x > c.x - tx && p.x < c.x + c.w + tx, inY = p.y > c.y - ty && p.y < c.y + c.h + ty;
        if (T0 && L) return 'nw'; if (T0 && R) return 'ne'; if (B && L) return 'sw'; if (B && R) return 'se';
        if (T0 && inX) return 'n'; if (B && inX) return 's'; if (L && inY) return 'w'; if (R && inY) return 'e';
        if (p.x > c.x && p.x < c.x + c.w && p.y > c.y && p.y < c.y + c.h) return 'move'; return 'new';
      };
      const CUR = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', move: 'move', new: 'crosshair' };
      cv2.addEventListener('mousedown', (e) => { const p = pt(e), c = crop(); drag = { p, c, m: hit(p, c) }; e.preventDefault(); });
      const MIN = .04;
      const mv = (e) => {
        if (!drag) { cv2.style.cursor = CUR[hit(pt(e), crop())]; return; }
        const p = pt(e), c = drag.c, m = drag.m, dx = p.x - drag.p.x, dy = p.y - drag.p.y;
        let x0 = c.x, y0 = c.y, x1 = c.x + c.w, y1 = c.y + c.h;
        if (m === 'move') { const nx = cl(c.x + dx, 0, 1 - c.w), ny = cl(c.y + dy, 0, 1 - c.h); x0 = nx; y0 = ny; x1 = nx + c.w; y1 = ny + c.h; }
        else if (m === 'new') { x0 = Math.min(drag.p.x, p.x); x1 = Math.max(drag.p.x, p.x); y0 = Math.min(drag.p.y, p.y); y1 = Math.max(drag.p.y, p.y); if (x1 - x0 < MIN || y1 - y0 < MIN) return; }
        else {
          if (m.includes('w')) x0 = cl(c.x + dx, 0, x1 - MIN); if (m.includes('e')) x1 = cl(c.x + c.w + dx, x0 + MIN, 1);
          if (m.includes('n')) y0 = cl(c.y + dy, 0, y1 - MIN); if (m.includes('s')) y1 = cl(c.y + c.h + dy, y0 + MIN, 1);
        }
        s.cx = x0; s.cy = y0; s.cw = x1 - x0; s.ch = y1 - y0;
        const n = crop(); rz.value = Math.round(((n.w - .12) / Math.max(.001, n.wMax - .12)) * 100);
        lab();
      };
      const up = () => { if (drag) { drag = null; persist(); redraw(); } };
      cv2.addEventListener('mousemove', mv); window.addEventListener('mouseup', up, { once: false });
      const tick = () => {
        if (!D.body.contains(cv2)) { window.removeEventListener('mouseup', up); return; }
        spDraw();
        if (loopPlay) { const [a, b] = range(); if (vid.currentTime >= b - .03 || vid.currentTime < a - .2) { try { vid.currentTime = a; } catch (e) {} } if (vid.paused) vid.play().catch(() => {}); }
        const W2 = cv2.width, H2 = cv2.height, c = crop();
        g.drawImage(vid, 0, 0, W2, H2);
        g.fillStyle = 'rgba(0,0,0,.62)';
        g.fillRect(0, 0, W2, c.y * H2); g.fillRect(0, (c.y + c.h) * H2, W2, H2 - (c.y + c.h) * H2);
        g.fillRect(0, c.y * H2, c.x * W2, c.h * H2); g.fillRect((c.x + c.w) * W2, c.y * H2, W2 - (c.x + c.w) * W2, c.h * H2);
        g.strokeStyle = '#E5391B'; g.lineWidth = 3; g.strokeRect(c.x * W2, c.y * H2, c.w * W2, c.h * H2);
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1;
        for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo((c.x + c.w * i / 3) * W2, c.y * H2); g.lineTo((c.x + c.w * i / 3) * W2, (c.y + c.h) * H2); g.stroke(); g.beginPath(); g.moveTo(c.x * W2, (c.y + c.h * i / 3) * H2); g.lineTo((c.x + c.w) * W2, (c.y + c.h * i / 3) * H2); g.stroke(); }
        const hs = Math.max(10, Math.round(W2 / 70)); g.fillStyle = '#fff';
        [[c.x, c.y], [c.x + c.w, c.y], [c.x, c.y + c.h], [c.x + c.w, c.y + c.h], [c.x + c.w / 2, c.y], [c.x + c.w / 2, c.y + c.h], [c.x, c.y + c.h / 2], [c.x + c.w, c.y + c.h / 2]].forEach(([hx, hy]) => g.fillRect(hx * W2 - hs / 2, hy * H2 - hs / 2, hs, hs));
        g.font = '600 ' + Math.max(13, Math.round(W2 / 64)) + 'px sans-serif'; g.fillStyle = 'rgba(255,255,255,.9)'; g.fillText('লাল ফ্রেমের ভেতরের অংশ দেখাবে · ভেতরে টেনে সরান · কোণা/পাশ টেনে যেকোনো মাপ · বাইরে টেনে নতুন ফ্রেম', 12, H2 - 12);
        raf = requestAnimationFrame(tick);
      };
      if (vMode()) {
        bd.querySelector('.tx').innerHTML = '<div class="row" style="margin-top:16px"><b style="font-size:14px;flex:1">লেখা — পুরো ভিডিওর জন্য</b></div>' +
          '<div class="row"><span class="k">উপরে</span><input type="text" data-x="top" placeholder="উপরের শিরোনাম"></div>' +
          '<div class="row"><span class="k">ভিডিওর উপর</span><input type="text" data-x="mid" placeholder="ইচ্ছা হলে — ফাঁকা রাখলে কিছু দেখাবে না"></div>' +
          '<div class="row"><span class="k">নিচে</span><textarea data-x="bot" rows="3" placeholder="প্রতি লাইন আলাদা করে আসবে"></textarea></div>';
        const map = { top: 'vTop', mid: 'vMid', bot: 'vBot' };
        bd.querySelectorAll('.tx [data-x]').forEach((el) => { el.value = S()[map[el.dataset.x]] || ''; el.addEventListener('input', () => { S()[map[el.dataset.x]] = el.value; sceneCache(); vRebuild(); redraw(); }); el.addEventListener('change', persist); el.addEventListener('keydown', (e) => e.stopPropagation()); });
        lab(); setT(range()[0]); tick(); return;
      }
      // texts of one scene at a time; choosing a scene also shows it on the preview
      const list = (typeof scenes !== 'undefined' ? scenes : []).filter((x) => !x.special);
      const sel = bd.querySelector('[data-k=sc]');
      const short = (x, n) => { x = String(x || '').replace(/[*#]/g, '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n - 1) + '…' : x; };
      sel.innerHTML = list.length ? list.map((x, i) => '<option value="' + i + '">' + bn(i + 1) + '. ' + (x.isChapter ? '▣ ' : '') + short(x.isChapter ? x.chapterTitle : x.text, 46).replace(/</g, '&lt;') + '</option>').join('') : '<option>আগে দৃশ্য বানান</option>';
      let cur = 0; try { const i = list.findIndex((x) => T >= x.start && T < x.start + x.dur); if (i >= 0) cur = i; } catch (e) {} sel.value = cur;
      const fTop = bd.querySelector('[data-x=top]'), fMid = bd.querySelector('[data-x=mid]'), fBot = bd.querySelector('[data-x=bot]');
      const auto = (x, k) => { try { const V = window.tfV15; if (k === 'top') return V ? V.headText(x) : (x.chapterTitle || ''); if (k === 'mid') return V && !x.isChapter ? V.keyPhrase(x, [V.headText(x), String(x.chapterTitle || ''), 'এই মুহূর্তের প্রধান শিরোনাম']) : ''; return x.isChapter ? '' : String(x.text || '').replace(/[*#]/g, ''); } catch (e) { return ''; } };
      const fill = () => { const x = list[cur]; if (!x) return; [['top', fTop], ['mid', fMid], ['bot', fBot]].forEach(([k, el]) => { const v = textFor(x, k); el.value = v == null ? '' : (v === '' ? '-' : v); el.placeholder = 'অটো: ' + short(auto(x, k), 70); }); fBot.disabled = !!x.isChapter; try { pause(); T = x.start + Math.min(x.dur * .6, 2.2); redraw(); } catch (e) {} };
      sel.onchange = () => { cur = +sel.value || 0; fill(); };
      [['top', fTop], ['mid', fMid], ['bot', fBot]].forEach(([k, el]) => { el.addEventListener('input', () => { const x = list[cur]; if (!x) return; const v = el.value.trim(); setText(x, k, v === '' ? null : (v === '-' ? '' : el.value)); }); el.addEventListener('change', persist); el.addEventListener('keydown', (e) => e.stopPropagation()); });
      bd.querySelector('[data-a=auto]').onclick = () => { const x = list[cur]; if (!x) return; ['top', 'mid', 'bot'].forEach((k) => setText(x, k, null)); persist(); fill(); };
      fill();
      lab(); setT(range()[0]); tick();
    }
    paint();
    return { ov, close };
  }
  window.tfBandVideoEditor = editor;

  // the button: on the preview, next to "থাম্বনেইল" and "ছবি / ভিডিও", and under the picture library
  function place() {
    const box = D.getElementById('tfPvBtns');
    if (box && !box.querySelector('[data-a=bv]')) {
      const b = D.createElement('button'); b.type = 'button'; b.dataset.a = 'bv'; b.textContent = '🎬 মাঝখানে ভিডিও';
      b.addEventListener('click', (e) => { e.stopPropagation(); editor(); }); box.appendChild(b);
    }
    const gal = D.getElementById('gallery');
    if (gal && !D.getElementById('tfBVBtn')) {
      const b = D.createElement('button'); b.type = 'button'; b.id = 'tfBVBtn'; b.className = 'ghost small'; b.textContent = '🎬 মাঝখানে ভিডিও দিন (ছবির বদলে)';
      b.style.marginTop = '8px'; b.onclick = () => editor(); gal.parentNode.insertBefore(b, gal.nextSibling);
    }
  }
  place(); setTimeout(place, 1500); setTimeout(place, 4000);
})();
