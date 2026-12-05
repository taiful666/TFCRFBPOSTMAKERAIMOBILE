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
  const timeAt = (T) => { const [a, b] = range(); const len = Math.max(.1, b - a); return a + (((T || 0) % len) + len) % len; };
  // crop frame (fractions of the video): x, y, w — the height follows the band's shape
  function crop() {
    const s = S(), vw = vid.videoWidth || 16, vh = vid.videoHeight || 9;
    const wMax = Math.min(1, (vh * BA) / vw);                    // widest 16:9 frame that fits
    let w = Math.max(.12, Math.min(wMax, s.cw > 0 ? s.cw : wMax));
    const h = (w * vw / BA) / vh;
    let x = s.cx != null ? +s.cx : (1 - w) / 2, y = s.cy != null ? +s.cy : (1 - h) / 2;
    x = Math.max(0, Math.min(1 - w, x)); y = Math.max(0, Math.min(1 - h, y));
    return { x, y, w, h, wMax };
  }
  // own texts: top headline, words on the video, text below (per scene; empty box = automatic)
  const keyOf = (sc) => String(sc.isChapter ? ('#' + (sc.chapterTitle || '')) : (sc.raw || sc.text || '')).slice(0, 300);
  function textFor(sc, k) { const m = S().tx, o = m && sc && m[keyOf(sc)]; return o && o[k] != null && o[k] !== undefined ? o[k] : null; }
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
    try { if (exp && exp.bmp && exportingNow()) ctx.drawImage(exp.bmp, 0, top, MW, sh); else ctx.drawImage(vid, c.x * vw, c.y * vh, c.w * vw, c.h * vh, 0, top, MW, sh); } catch (e) {}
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
  loadMine();
  // a video given on the home screen ("ভিডিও দিয়ে শর্টস"): put it in, then open the editor
  window.tfBandVideoTake = async function () {
    try {
      const r = window.tfShell && window.tfShell.takeBandVideo ? await window.tfShell.takeBandVideo() : null; if (!r || !r.data) return false;
      const f = new File([r.data], r.name || 'clip.mp4', { type: r.type || 'video/mp4', lastModified: Math.round(r.mtime || Date.now()) });
      say('ভিডিও খোলা হচ্ছে…', 'info');
      const ok = await setBlob(f); if (!ok) return false;
      S().on = true; persist();
      // no news yet → after the video is set, the usual choice (write own news / take from the papers)
      const after = () => { try { const noNews = !scenes.length && !String((D.getElementById('script') || {}).value || '').trim(); if (noNews && typeof window.tfStartScreen === 'function') window.tfStartScreen(); } catch (e) {} };
      setTimeout(() => { try { D.getElementById('tfStart') && D.getElementById('tfStart').remove(); editor({ after }); } catch (e) {} }, 300);
      say('✔ ভিডিও মাঝখানে বসানো হয়েছে — সময় আর অংশ ঠিক করে নিন', 'ok');
      return true;
    } catch (e) { console.error('band video take', e); return false; }
  };
  setTimeout(() => { window.tfBandVideoTake(); }, 600);

  /* ---------- the editor ---------- */
  const css = D.createElement('style'); css.textContent = [
    '.tfBV .pv{position:relative;background:#0C0E12;border-radius:10px;overflow:hidden;user-select:none}',
    '.tfBV canvas{display:block;width:100%;cursor:move}',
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
        '<div class="row"><button class="s" data-a="play">▶ চালিয়ে দেখুন</button><button class="s" data-a="mid">মাঝখানে আনুন</button><button class="s" data-a="full">পুরোটা</button>' +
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
      const c0 = crop(); rz.value = Math.round(((c0.w - .12) / Math.max(.001, c0.wMax - .12)) * 100);
      bd.querySelector('[data-k=txt]').checked = s.txt !== false; bd.querySelector('[data-k=on]').checked = s.on !== false;
      const lab = () => { const [a, b] = range(); bd.querySelector('[data-t=s]').textContent = mmss(a); bd.querySelector('[data-t=e]').textContent = mmss(b) + ' (' + mmss(b - a) + ')'; bd.querySelector('[data-t=z]').textContent = bn(Math.round(100 / (crop().w / crop().wMax))) + '%'; };
      const setT = (x) => { if (!vid.seeking) { try { vid.currentTime = x; } catch (e) {} } };
      rs.oninput = () => { s.s = +rs.value; if (+re.value - s.s < .3) { re.value = Math.min(d, s.s + .3); s.e = +re.value; } loopPlay = false; vid.pause(); setT(s.s); lab(); };
      re.oninput = () => { s.e = +re.value; if (s.e - +rs.value < .3) { rs.value = Math.max(0, s.e - .3); s.s = +rs.value; } loopPlay = false; vid.pause(); setT(Math.max(0, s.e - .05)); lab(); };
      rz.oninput = () => { const c = crop(), cx = c.x + c.w / 2, cy = c.y + c.h / 2; s.cw = .12 + (c.wMax - .12) * (+rz.value / 100); const n = crop(); s.cx = cx - n.w / 2; s.cy = cy - n.h / 2; lab(); };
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
      const audAgain = () => { audSoon(); };
      rs.addEventListener('change', audAgain); re.addEventListener('change', audAgain);
      loadAudio().then(() => { if (D.body.contains(spc)) spDraw(); });
      bd.querySelector('[data-k=txt]').onchange = (e) => { s.txt = e.target.checked; };
      bd.querySelector('[data-k=on]').onchange = (e) => { s.on = e.target.checked; };
      bd.querySelector('[data-a=mid]').onclick = () => { const c = crop(); s.cx = (1 - c.w) / 2; s.cy = (1 - c.h) / 2; };
      bd.querySelector('[data-a=full]').onclick = () => { s.cw = 0; s.cx = null; s.cy = null; rz.value = 100; lab(); };
      const pb = bd.querySelector('[data-a=play]');
      pb.onclick = () => { loopPlay = !loopPlay; if (loopPlay) { const [a] = range(); setT(a); previewSound(); vid.play().catch(() => {}); pb.textContent = '⏸ থামান'; } else { vid.pause(); pb.textContent = '▶ চালিয়ে দেখুন'; } };
      bd.querySelector('[data-a=up]').onclick = async () => { const f = await pick(); if (f) { loopPlay = false; if (await setBlob(f)) { say('✔ ভিডিও বদলানো হয়েছে', 'ok'); paint(); } } };
      bd.querySelector('[data-a=del]').onclick = async () => { loopPlay = false; const k0 = s.key; await setBlob(null); if (k0) { try { await IDB.set('tfBV:' + k0, null); } catch (e) {} } s.on = false; s.key = ''; persist(); say('ভিডিও সরানো হয়েছে — আবার ছবি দেখাবে', 'ok'); paint(); };
      bd.querySelector('[data-a=ok]').onclick = () => { persist(); close(); say('✔ মাঝখানের ভিডিও ঠিক করা হয়েছে', 'ok'); };
      // drag the frame to move it; drag its corner to make it bigger / smaller
      let drag = null;
      const pt = (e) => { const r = cv2.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
      cv2.addEventListener('mousedown', (e) => { const p = pt(e), c = crop(); const corner = Math.abs(p.x - (c.x + c.w)) < .04 && Math.abs(p.y - (c.y + c.h)) < .06; drag = { p, c, corner }; e.preventDefault(); });
      const mv = (e) => {
        if (!drag) { const p = pt(e), c = crop(); cv2.style.cursor = Math.abs(p.x - (c.x + c.w)) < .04 && Math.abs(p.y - (c.y + c.h)) < .06 ? 'nwse-resize' : (p.x > c.x && p.x < c.x + c.w && p.y > c.y && p.y < c.y + c.h ? 'move' : 'crosshair'); return; }
        const p = pt(e), dx = p.x - drag.p.x, dy = p.y - drag.p.y;
        if (drag.corner) { s.cw = Math.max(.12, Math.min(drag.c.wMax, drag.c.w + Math.max(dx, dy * (drag.c.w / drag.c.h)))); s.cx = drag.c.x; s.cy = drag.c.y; rz.value = Math.round(((crop().w - .12) / Math.max(.001, drag.c.wMax - .12)) * 100); }
        else { s.cx = drag.c.x + dx; s.cy = drag.c.y + dy; }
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
        g.fillStyle = '#fff'; g.fillRect((c.x + c.w) * W2 - 14, (c.y + c.h) * H2 - 14, 14, 14);
        g.font = '600 15px sans-serif'; g.fillStyle = 'rgba(255,255,255,.9)'; g.fillText('লাল ফ্রেমের ভেতরের অংশ ভিডিওতে দেখাবে · টেনে সরান, কোণা টেনে বড়-ছোট করুন', 12, H2 - 12);
        raf = requestAnimationFrame(tick);
      };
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
