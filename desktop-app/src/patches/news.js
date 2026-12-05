/* Desktop fixes for TF News Studio (this file runs inside the app page, desktop version only). */
(function () {
  if (window.__tfDesk) return; window.__tfDesk = 1;
  const hub = () => { try { window.tfShell && window.tfShell.openHub(); } catch (e) {} };

  // 1) One mother place for collecting news: the "খবর" tab. The app's own newspaper window now opens it.
  try {
    const _g = nwGo;
    nwGo = function (id) { if (id === 'news') { hub(); return; } try { return _g.apply(this, arguments); } catch (e) {} };
  } catch (e) {}

  // 2) Photos that already arrive as data (from the hub) must pass through untouched.
  try {
    const _nb = nwImgBlob;
    nwImgBlob = async function (u) {
      if (/^data:/.test(String(u))) return (await fetch(u)).blob();
      try { const r = await fetch(u); if (r.ok) { const b = await r.blob(); if (/^image\//.test(b.type)) return b; } } catch (e) {}
      return _nb(u);
    };
  } catch (e) {}

  // 3) News numbers: the opening headlines ("এই মুহূর্তের প্রধান শিরোনাম" … "এবার বিস্তারিত") carry NO number;
  //    the numbers 1, 2, 3 … start with the detailed news.
  try {
    const _l = layout;
    layout = function () {
      _l.apply(this, arguments);
      try {
        let inHead = false, hk = 0, news = 0; const hasHead = scenes.some(s => isHeadSc(s));
        scenes.forEach(sc => {
          if (sc.special) return;
          if (sc.isChapter) {
            if (isHeadSc(sc)) { inHead = true; hk = 0; sc.chapterNo = 0; return; }
            inHead = false; news++; sc.chapterNo = news; return;
          }
          if (inHead) { sc.chapterNo = 0; return; }
          sc.chapterNo = Math.max(1, news);
        });
        if (hasHead && typeof G === 'object') G.chapters = Math.max(1, news);
      } catch (e) {}
    };
    if (typeof scenes !== 'undefined' && scenes.length && typeof build === 'function') { try { build(true); } catch (e) {} }
  } catch (e) {}

  // 4) Demo only on request: a small "ডেমো" button above the script box.
  try {
    const ta = document.getElementById('script');
    if (ta && !document.getElementById('tfDemoBtn')) {
      const b = document.createElement('button');
      b.id = 'tfDemoBtn'; b.type = 'button'; b.textContent = 'ডেমো';
      b.style.cssText = 'margin:0 0 8px;padding:5px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.25);background:transparent;color:inherit;font:inherit;font-size:13px;cursor:pointer';
      b.onclick = () => {
        if (ta.value.trim() && !confirm('এখনকার লেখা মুছে ডেমো খবর বসাবেন?')) return;
        ta.value = SAMPLE; ta.dispatchEvent(new Event('input', { bubbles: true }));
        try { save(); } catch (e) {} try { build(true); } catch (e) {}
      };
      ta.parentNode.insertBefore(b, ta);
    }
  } catch (e) {}
  // 5) Fast, professional export: every frame is drawn offline (no waiting for real time), voice + music + sound effects are
  //    mixed offline with ducking, then the bundled FFmpeg makes an MP4 with levelled loudness. Falls back to the old recorder.
  try {
    const R = window.tfShell && window.tfShell.render;
    const X = () => window.TFX;
    const _exp = exportVideo;
    const sfxAt = (type, t0) => {
      if (window.tfSfx && window.tfSfx(type, t0)) return;
      if (type === 'whoosh') noiseHit(t0, .14, .5, .34, 'bandpass', 300, 2600, 1.1);
      else if (type === 'pop') tone(520, 1150, t0, .005, .28, .1);
      else if (type === 'ding') { tone(1320, 0, t0, .005, .18, .7); tone(1980, 0, t0, .005, .08, .5); }
      else if (type === 'hit') { tone(130, 42, t0, .005, .9, .6); noiseHit(t0, .003, .4, .25, 'lowpass', 900, 200); }
      else if (type === 'sting') { [[880, 0], [660, .13], [990, .26]].forEach(([f, d]) => tone(f, 0, t0 + d, .005, .22, .32, 'triangle')); noiseHit(t0, .002, .25, .2, 'highpass', 3000); }
      else if (type === 'chime') { [660, 880, 1320].forEach((f, i) => tone(f, 0, t0 + i * .12, .005, .2, .8)); }
      else if (type === 'soft') noiseHit(t0, .1, .16, .22, 'bandpass', 600, 1900, 1);
      else if (type === 'riser') noiseHit(t0, .6, .35, .15, 'bandpass', 200, 4000, 2);
    };
    const decode = async (oc, url) => { const ab = await (await fetch(url)).arrayBuffer(); return oc.decodeAudioData(ab); };
    async function mixAudio() {
      const { TL, vo, voicePos, vOutT, mSeg } = X();
      const sr = 44100, oc = new OfflineAudioContext(2, Math.max(sr, Math.ceil(total * sr)), sr);
      const bus = oc.createGain(); bus.connect(oc.destination);
      let any = false, voiceBuf = null, vGain = null, CB = null;
      if (hasAudio && audioEl.src) {
        try {
          voiceBuf = await decode(oc, audioEl.src);
          const src = oc.createBufferSource(); src.buffer = voiceBuf; vGain = oc.createGain(); src.connect(vGain); vGain.connect(bus);
          const o = vo(), a = TL.vIn || 0, b = vOutT(), when = Math.max(0, o + a), off = when - o;
          if (b - off > .05) { src.start(when, off, b - off); any = true; }
        } catch (e) { voiceBuf = null; }
      }
      // the video in the middle: its own sound (speaker), and who-is-talking for the ducking below
      try { CB = window.tfBandVideo ? await window.tfBandVideo.audioMix(oc, bus) : null; if (CB) any = true; } catch (e) { console.error('band video sound', e); CB = null; }
      if (CB && vGain) { let last = -1; for (let t = 0; t <= total + .05; t += .05) { const v = CB.speakAt(t) ? CB.duckV : 1; if (v !== last) { vGain.gain.setTargetAtTime(v, t, .06); last = v; } } }
      if (hasMusic && musicEl.src && +settings.musicVol > 0) {
        try {
          const mb = await decode(oc, musicEl.src);
          const src = oc.createBufferSource(); src.buffer = mb;
          const [a, b] = mSeg(), o = TL.mOff || 0, len = b - a;
          const g = oc.createGain(); g.gain.value = 0; src.connect(g); g.connect(bus);
          // voice activity (loudness in 50 ms windows) → music ducks under speech, like the live preview
          const win = .05; let act = [];
          if (voiceBuf) {
            const ch = voiceBuf.getChannelData(0), n = Math.floor(ch.length / (voiceBuf.sampleRate * win));
            const w = Math.floor(voiceBuf.sampleRate * win);
            for (let i = 0; i < n; i++) { let sum = 0; for (let k = 0; k < w; k += 4) { const v = ch[i * w + k]; sum += v * v; } act.push(Math.sqrt(sum / (w / 4))); }
          }
          const speakAt = (p) => { const i = Math.floor(p / win); for (let k = i - 2; k <= i + 1; k++) if (act[k] > .012) return true; return false; };
          const base = +settings.musicVol || 0, clampf = (x) => Math.max(0, Math.min(1, x));
          for (let t = 0; t <= total + .05; t += .033) {
            const sc = scenes[sceneAt(Math.min(t, total - .001))], big = sc && (sc.special || sc.isChapter);
            const vAct = voicePos(t) != null; let tgt, tc = .3;
            if (vAct) { if (settings.duck !== false && speakAt(t - vo()) && !big) { tgt = base * .22; tc = .06; } else tgt = base * (big ? 1 : .7); }
            else tgt = base * (big ? 1.1 : .85);
            if (CB && CB.speakAt(t)) { tgt = Math.min(tgt, base * CB.duckM); tc = .06; }   // the speaker in the video talks: music goes down
            tgt *= clampf((t - o) / .8) * clampf((total - t) / 2.5);
            g.gain.setTargetAtTime(Math.min(1, tgt), t, tc);
          }
          if (TL.mLoop) { src.loop = true; src.loopStart = a; src.loopEnd = b; src.start(Math.max(0, o), a); }
          else src.start(Math.max(0, o), a, len);
          src.stop(total + .1); any = true;
        } catch (e) { console.error('music mix', e); }
      }
      if (settings.sfx) {
        const keep = { actx, sfxGain, noiseBuf };
        try {
          buildEvents(); actx = oc; noiseBuf = null;
          const sg = oc.createGain(); sg.gain.value = +settings.sfxVol; sg.connect(bus); sfxGain = sg;
          EVENTS.forEach(([t, type]) => { sfxAt(type, Math.max(0, t) + .01); any = true; });
        } catch (e) { console.error('sfx mix', e); }
        finally { actx = keep.actx; sfxGain = keep.sfxGain; noiseBuf = keep.noiseBuf; }
      }
      if (!any) return null;
      const out = await oc.startRendering();
      return await toWav(out).arrayBuffer();
    }
    const mmss = (x) => { x = Math.max(0, Math.round(x)); return toBn(Math.floor(x / 60)) + ':' + toBn(String(x % 60).padStart(2, '0')); };
    async function fastExport(opt) {
      const fps = [24, 25, 30, 60].includes(+(opt && opt.fps)) ? +opt.fps : 30, N = Math.max(1, Math.ceil(total * fps));
      try { await document.fonts.ready; } catch (e) {}
      pause();
      const ov = document.getElementById('exOv'), bar = document.getElementById('exBar'), txt = document.getElementById('exTxt');
      let cancelled = false; const cbtn = document.getElementById('exCancel');
      ov.classList.remove('hidden'); bar.style.width = '0%'; txt.textContent = 'শব্দ তৈরি হচ্ছে…';
      cbtn.onclick = () => { cancelled = true; };
      const _T = T; exporting = { finish() {}, fast: true };
      let started = false;
      try {
        await new Promise((r) => setTimeout(r, 30));
        const wav = await mixAudio();
        // SEO-friendly file name ("<Channel> News Update - <title> - <date>") and the same details written inside the MP4
        let vName = (settings.brand || 'TF-News').replace(/[^\wঀ-৿-]+/g, '-') + '-' + settings.aspect.replace(':', 'x') + '-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-'), vMeta = null;
        try {
          if (typeof window.tfVideoMeta === 'function' && typeof window.tfSeoName === 'function') {
            const m = window.tfVideoMeta(); vName = window.tfSeoName(m, 'mp4').replace(/\.mp4$/i, '');
            vMeta = { title: m.full, artist: m.brand, album_artist: m.brand, album: m.label, genre: 'News', date: m.date, comment: m.desc, description: m.desc, synopsis: m.desc, keywords: (m.tags || []).join(', '), copyright: '© ' + m.year + ' ' + m.brand, encoder: 'TF News Studio' };
          }
        } catch (e) { console.warn('video name / metadata', e); }
        const st = await R.start({ w: cv.width, h: cv.height, fps, wav, name: vName, meta: vMeta });
        if (!st || !st.ok) throw Object.assign(new Error((st && st.msg) || 'engine'), { engine: true });
        started = true;
        // the video in the middle: FFmpeg prepares its frames once (cut, cropped, sized), so every frame is just a picture
        const BV = window.tfBandVideo && window.tfBandVideo.on() ? window.tfBandVideo : null;
        if (BV) { txt.textContent = 'মাঝখানের ভিডিও প্রস্তুত হচ্ছে…'; await BV.prep(fps, cv.width); }
        const t0 = performance.now(), pend = []; let chain = Promise.resolve();
        // video clips in the library: every frame shows the exact moment of the clip (seek, then draw again)
        const vids = GALLERY.filter((g) => g.kind === 'video' && g.img).map((g) => g.img), vStart = new Map(); let prevUsed = new Set();
        vids.forEach((v) => { try { v.pause(); } catch (e) {} });
        const seekV = (v, tgt) => new Promise((r) => {
          if (Math.abs((v.currentTime || 0) - tgt) < .012 && v.readyState >= 2) return r();
          let done = false; const end = () => { if (done) return; done = true; v.removeEventListener('seeked', end); r(); };
          v.addEventListener('seeked', end); setTimeout(end, 800); try { v.currentTime = tgt; } catch (e) { end(); }
        });
        for (let f = 0; f < N; f++) {
          if (cancelled) throw Object.assign(new Error('cancel'), { cancelled: true });
          T = Math.min(f / fps, Math.max(0, total - .001)); resetEv(T);
          if (BV) await BV.frame(T, fps);   // the video in the middle: its exact frame
          renderAt(T);
          if (vids.length) {
            const used = vids.filter((v) => v._used === FRAME);
            if (used.length) {
              await Promise.all(used.map((v) => { if (!prevUsed.has(v)) vStart.set(v, T); const d = v.duration || 0; return seekV(v, d > 0 && isFinite(d) ? (T - vStart.get(v)) % d : 0); }));
              renderAt(T);
            }
            prevUsed = new Set(used);
          }
          // the picture is captured right now; encoding and sending run in the background while the next frame is drawn (order is kept)
          const enc = new Promise((r) => cv.toBlob(r, 'image/jpeg', .92)).then((b) => b.arrayBuffer());
          chain = chain.then(() => enc).then((b) => R.frame(b));
          pend.push(chain);
          if (pend.length >= 8) await pend.shift();
          if (f % 6 === 0) {
            const done = f / N, el = (performance.now() - t0) / 1000, rate = f / Math.max(.1, el);
            bar.style.width = (done * 100).toFixed(1) + '%';
            txt.textContent = toBn(Math.round(done * 100)) + '% · ' + mmss(f / fps) + ' / ' + mmss(total) + (f > 30 ? ' · বাকি ' + mmss((N - f) / rate) : '');
            await new Promise((r) => setTimeout(r, 0));
          }
        }
        await Promise.all(pend);
        txt.textContent = 'ফাইল তৈরি শেষ হচ্ছে…'; bar.style.width = '100%';
        const fin = await R.finish(); started = false;
        if (!fin || !fin.ok) throw new Error((fin && fin.msg) || 'finish');
        let thumbPath = null;
        try {   // the thumbnail picture goes into the same folder, next to the video
          if (typeof window.tfThDraw === 'function' && R.thumb && fin.path) {
            const tc = document.createElement('canvas'); tc.width = cv.width; tc.height = cv.height; window.tfThDraw(tc.getContext('2d'), tc.width, tc.height);
            const pb = await new Promise((r) => tc.toBlob(r, 'image/png')); if (pb) thumbPath = await R.thumb(fin.path, await pb.arrayBuffer());
          }
        } catch (e) { console.warn('thumbnail save', e); }
        showDone(fin.path, thumbPath);
        return true;
      } catch (e) {
        if (started) { try { await R.cancel(); } catch (x) {} }
        throw e;
      } finally {
        exporting = null; T = _T; dirty = true; ov.classList.add('hidden');
        try { window.tfBandVideo && window.tfBandVideo.done(); } catch (x) {}
      }
    }
    // Export settings: size, frames per second and folder. Shown every time, filled with the last choice (remembered).
    function askExport() {
      return new Promise(async (res) => {
        const E = window.tfShell && window.tfShell.exp; let cur = { res: settings.res == 720 ? 720 : 1080, fps: 30, shown: '' };
        try { if (E) cur = Object.assign(cur, await E.get()); } catch (e) {}
        const ov = document.createElement('div'); ov.id = 'tfExp';
        const opt = (name, vals, v, lab) => '<div class="g"><b>' + name + '</b><div class="seg">' + vals.map((x) => '<button type="button" data-k="' + lab + '" data-v="' + x[0] + '"' + (String(x[0]) === String(v) ? ' class="on"' : '') + '>' + x[1] + '</button>').join('') + '</div></div>';
        ov.innerHTML = '<div class="bx" role="dialog" aria-label="এক্সপোর্ট সেটিংস"><h3>এক্সপোর্ট সেটিংস</h3>'
          + opt('মাপ (পিক্সেল)', [[720, '৭২০p'], [1080, '১০৮০p (ফুল HD)']], cur.res, 'res')
          + opt('ফ্রেম রেট (FPS)', [[24, '২৪'], [25, '২৫'], [30, '৩০'], [60, '৬০']], cur.fps, 'fps')
          + '<div class="g"><b>ফোল্ডার</b><div class="dir"><span id="tfExpDir"></span><button type="button" data-a="dir">বদলান</button></div></div>'
          + '<p class="n">ভিডিও আর থাম্বনেইলের ছবি দুটোই এই ফোল্ডারে সেভ হবে। পরের বার এই পছন্দই থাকবে।</p>'
          + '<div class="ft"><button type="button" data-a="no">বাতিল</button><button type="button" class="pri" data-a="go">এক্সপোর্ট শুরু করুন</button></div></div>';
        const pick = { res: cur.res, fps: cur.fps, dir: cur.dir || '' };
        const showDir = (d) => { ov.querySelector('#tfExpDir').textContent = d || cur.shown || ''; };
        showDir(cur.dir || cur.shown);
        const done = (v) => { ov.remove(); document.removeEventListener('keydown', k, true); res(v); };
        const k = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); done(null); } };
        document.addEventListener('keydown', k, true);
        ov.addEventListener('click', async (e) => {
          if (e.target === ov) return done(null);
          const sb = e.target.closest('[data-k]'); if (sb) { pick[sb.dataset.k] = +sb.dataset.v; ov.querySelectorAll('[data-k="' + sb.dataset.k + '"]').forEach((b) => b.classList.toggle('on', b === sb)); return; }
          const b = e.target.closest('[data-a]'); if (!b) return;
          if (b.dataset.a === 'dir') { try { const d = E && await E.pickDir(); if (d) { pick.dir = d; showDir(d); } } catch (x) {} return; }
          if (b.dataset.a === 'no') return done(null);
          try { if (E) await E.set(pick); } catch (x) {}
          done(pick);
        });
        document.body.appendChild(ov);
        setTimeout(() => { const g = ov.querySelector('[data-a=go]'); if (g) g.focus(); }, 40);
      });
    }
    function showDone(videoPath, thumbPath) {
      const old = document.getElementById('tfDone'); if (old) old.remove();
      const d = document.createElement('div'); d.id = 'tfDone';
      const nm = String(videoPath || '').split(/[\\/]/).pop();
      d.innerHTML = '<b>✓ এক্সপোর্ট সম্পন্ন</b><div class="f"></div><div class="f2"></div><div class="ft"><button type="button" data-a="cap">ক্যাপশন (ফেসবুক / ইউটিউব)</button><button type="button" data-a="show">ফোল্ডারে দেখুন</button><button type="button" data-a="x">বন্ধ</button></div>';
      d.querySelector('.f').textContent = nm; d.querySelector('.f2').textContent = thumbPath ? 'থাম্বনেইলের ছবিও সেভ হয়েছে' : '';
      d.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'show') { try { window.tfShell.exp.show(videoPath); } catch (x) {} } else if (b.dataset.a === 'cap') { try { window.tfShowPane && window.tfShowPane('thumb'); const c = document.getElementById('tfCap'); const sx = c && c.closest('.sx'); if (sx) sx.classList.remove('closed'); if (c) { c.scrollIntoView({ block: 'center', behavior: 'smooth' }); c.classList.remove('tfPulse'); void c.offsetWidth; c.classList.add('tfPulse'); } } catch (x) {} } else d.remove(); });
      document.body.appendChild(d);
    }
    { const st = document.createElement('style');
      st.textContent = '#tfExp{position:fixed;inset:0;z-index:121;background:rgba(5,6,9,.78);display:flex;align-items:center;justify-content:center}'
        + '#tfExp .bx{width:min(520px,94vw);background:#14161C;border:1px solid #2A2F3A;border-radius:18px;padding:22px;color:#E9ECF2}#tfExp h3{margin:0 0 14px;font-size:20px}'
        + '#tfExp .g{margin-bottom:14px}#tfExp .g b{display:block;font-size:13.5px;color:#9AA3B5;margin-bottom:6px}#tfExp .seg{display:flex;gap:6px}'
        + '#tfExp .seg button,#tfExp .dir button,#tfExp .ft button{height:38px;padding:0 14px;border-radius:10px;border:1px solid #323845;background:#101217;color:#E9ECF2;font:inherit;font-weight:700;cursor:pointer}'
        + '#tfExp .seg button.on{background:#E5391B;border-color:#E5391B;color:#fff}#tfExp .dir{display:flex;gap:8px;align-items:center}#tfExp .dir span{flex:1;font-size:13px;word-break:break-all;color:#C9CED8}'
        + '#tfExp .n{font-size:12.5px;color:#9AA3B5;margin:4px 0 0}#tfExp .ft{display:flex;gap:10px;justify-content:flex-end;margin-top:16px}#tfExp .ft .pri{background:#16A34A;border-color:#16A34A;color:#fff}'
        // export progress: a small card, the rest of the app stays usable (copy captions, look at the thumbnail…)
        + 'html body #exOv.ov{inset:auto 18px 18px auto;width:380px;height:auto;padding:16px 18px;border-radius:16px;background:#14161C!important;border:1px solid #2A2F3A;box-shadow:0 18px 40px rgba(0,0,0,.55);align-items:stretch;gap:8px;-webkit-backdrop-filter:none;backdrop-filter:none}'
        + 'html body #exOv.ov>div:first-child{font-size:16px!important}html body #exOv.ov p{display:none}html body #exOv #exTxt{font-size:14px!important}html body #exOv .bar{margin:4px 0}html body #exOv button{height:34px!important}html body #exOv .bar{width:100%!important;max-width:100%!important}html body #exOv #exLive{width:100%!important;height:auto!important;max-height:190px;object-fit:contain;border-radius:10px;background:#0B0E1A}html body #exOv>div:last-child{justify-content:flex-end!important}'
        + '#tfDone{position:fixed;right:18px;bottom:18px;z-index:60;width:440px;background:#14161C;border:1px solid #16A34A;border-radius:16px;padding:14px 16px;color:#E9ECF2;box-shadow:0 18px 40px rgba(0,0,0,.55)}#tfDone b{color:#4ADE80;font-size:15.5px}#tfDone .f{font-size:13px;margin-top:6px;word-break:break-all}#tfDone .f2{font-size:12.5px;color:#9AA3B5;margin-top:2px}'
        + '#tfDone .ft{display:flex;gap:8px;justify-content:flex-end;margin-top:10px}#tfDone button{height:34px;padding:0 14px;border-radius:9px;border:1px solid #323845;background:#101217;color:#E9ECF2;font:inherit;font-weight:700;cursor:pointer}';
      document.head.appendChild(st); }
    exportVideo = async function () {
      // Review first (headline next to its photo). Nothing is exported unless the user confirms.
      if (scenes.length && !window.__tfRevOK && typeof window.tfReview === 'function') { let go = false; try { go = await window.tfReview(); } catch (e) { go = true; } if (!go) return; }
      let pick = null;
      if (scenes.length && window.tfShell && window.tfShell.exp) { pick = await askExport(); if (!pick) return; }
      if (pick && pick.res && +settings.res !== +pick.res) { try { setRes(pick.res); } catch (e) {} try { save(); } catch (e) {} }
      window.__tfRevOK = true;
      try { return await exportInner(pick); } finally { window.__tfRevOK = false; }
    };
    const exportInner = async function (pick) {
      if (!scenes.length || !R || !X()) return _exp.apply(this, arguments);
      let ok = false; try { ok = await R.available(); } catch (e) {}
      if (!ok) return _exp.apply(this, arguments);
      try { try { await fastExport(pick); } catch (e1) { if (e1 && (e1.cancelled || e1.engine)) throw e1; console.warn('export failed once, trying again with the safe encoder', e1); await fastExport(pick); } }
      catch (e) {
        if (e && e.cancelled) return;
        console.error('fast export', e);
        if (e && e.engine) return _exp.apply(this, arguments);
        alert('ভিডিও বানানো যায়নি: ' + ((e && e.message) || 'অজানা ত্রুটি') + '\nআবার চেষ্টা করুন।');
      }
    };
  } catch (e) { console.error('fast export patch', e); }
  // 6) News sent from the "খবর" tab land in the project. What happens next follows the chosen way of writing:
  //    "জেমিনি অ্যাপে" → the news wait in the box and the three Gemini steps are shown (copy → Gemini → paste back);
  //    "হুবহু" → the video draft is built straight away; "অটো AI" → the app's own AI does it.
  try {
    const _nu = nwUse;
    nwUse = async function (list) {
      const sc = document.getElementById('script'), before = sc ? sc.value : '';
      const r = await _nu.apply(this, arguments);
      try {
        if (r === false) return r;
        const mode = (settings.wr && settings.wr.mode) || 'app';
        const raw = document.getElementById('rawText');
        try { if (typeof window.tfShowPane === 'function') window.tfShowPane('news'); } catch (e) {}
        if (mode === 'raw' && raw && raw.value.trim()) {
          const b = document.getElementById('wrRawW'); if (b) b.click();
        } else if (mode === 'app') {
          // keep the script as it was: the Gemini answer will make it
          if (sc && sc.value !== before) {
            sc.value = before; sc.dispatchEvent(new Event('input', { bubbles: true }));
            if (before.trim()) { try { build(false); } catch (e) {} }
            else { try { pause(); } catch (e) {} scenes = []; total = 0; T = 0; try { renderList(); } catch (e) {} try { layout(); } catch (e) {} try { buildEvents(); } catch (e) {} dirty = true; }
            try { save(); } catch (e) {}
          }
          const c = document.getElementById('wrCopy');
          if (c) { c.scrollIntoView({ block: 'center', behavior: 'smooth' }); c.classList.remove('tfPulse'); void c.offsetWidth; c.classList.add('tfPulse'); }
        }
      } catch (e) { console.error('after news', e); }
      return r;
    };
  } catch (e) {}
  // 7) Desktop project flow. "নতুন প্রজেক্ট" starts a clean project right here (the one that was open is saved to the
  //    home screen first); the save button keeps the project in the home list; an opened project gets its voice back.
  try {
    const newProj = async () => {
      if (window.__tfNewBusy) return; window.__tfNewBusy = 1;
      try { await window.tfShell.newProject(); } catch (e) {} finally { window.__tfNewBusy = 0; }
    };
    freshStart = newProj;
    document.querySelectorAll('.freshStart').forEach((b) => { b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); newProj(); }; });
    const _sp = saveProject;
    saveProject = async function () {
      try { const r = await window.tfShell.saveProject(); if (r) { if (typeof toast === 'function') toast('প্রজেক্ট সেভ হয়েছে', 'ok'); return; } }
      catch (e) {}
      return _sp.apply(this, arguments);
    };
    const top = document.getElementById('projSave'); if (top) top.onclick = () => saveProject();
    document.querySelectorAll('#tfTopBtns .tbtn').forEach((b) => {
      const t = b.textContent.trim();
      if (t === 'নতুন') { b.lastChild.textContent = 'নতুন প্রজেক্ট'; b.onclick = () => newProj(); }
      if (t === 'সেভ') { b.onclick = () => saveProject(); b.title = 'প্রজেক্ট সেভ করুন'; }
      if (t === 'পত্রিকা থেকে খবর') { b.onclick = () => window.tfShell.pickNews(); }
    });
    (async () => {
      const v = await window.tfShell.pendingVoice();
      if (!v || !v.data) return;
      const inp = document.getElementById('audioFile'); if (!inp) return;
      const ext = /mpeg|mp3/.test(v.type) ? 'mp3' : /webm/.test(v.type) ? 'webm' : /ogg/.test(v.type) ? 'ogg' : 'wav';
      const f = new File([v.data], 'voice.' + ext, { type: v.type });
      const dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files;
      if (!scenes.length && document.getElementById('script').value.trim()) { try { build(true); } catch (e) {} }
      inp.dispatchEvent(new Event('change', { bubbles: true }));
    })().catch(() => {});
  } catch (e) { console.error('project flow', e); }

  // 7b) Start screen of a new project: size + "পত্রিকা থেকে খবর" or "নিজের খবর লিখুন". Name-only buttons, no extra text.
  try {
    let want = false; try { want = sessionStorage.getItem('tfms_start') === '1'; sessionStorage.removeItem('tfms_start'); } catch (e) {}
    const st = document.createElement('style');
    st.textContent = '#tfStart{position:fixed;inset:0;z-index:90;background:rgba(5,6,9,.72);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;animation:tfFade .18s ease}'
      + '#tfStart .bx{width:min(620px,92vw);background:#14161C;border:1px solid #2A2F3A;border-radius:20px;padding:28px 28px 24px;box-shadow:0 24px 60px rgba(0,0,0,.6);animation:tfPop .22s cubic-bezier(.2,.9,.3,1.2)}'
      + '#tfStart h3{font-size:21px;font-weight:800;color:#F2F4F8;margin:0 0 18px}'
      + '#tfStart .sz{display:flex;gap:8px;margin-bottom:18px}'
      + '#tfStart .sz button{flex:1;height:46px;border-radius:12px;border:1px solid #323845;background:#101217;color:#C9CED8;font:inherit;font-size:15px;font-weight:700;cursor:pointer;transition:.15s}'
      + '#tfStart .sz button:hover{border-color:#5A6273;color:#fff}#tfStart .sz button.on{background:#E5391B;border-color:#E5391B;color:#fff}'
      + '#tfStart .go{display:grid;grid-template-columns:1fr 1fr;gap:12px}'
      + '#tfStart .go button{height:120px;border-radius:16px;border:1px solid #323845;background:linear-gradient(160deg,#1B1F29,#12141A);color:#F2F4F8;font:inherit;font-size:16.5px;font-weight:800;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;transition:transform .15s,border-color .15s,box-shadow .15s}'
      + '#tfStart .go button:hover{transform:translateY(-2px);border-color:#E5391B;box-shadow:0 12px 28px rgba(0,0,0,.45)}#tfStart .go button:active{transform:scale(.98)}'
      + '#tfStart .go svg{width:34px;height:34px;stroke:#FF6A4A;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}'
      + '#tfStart .x{float:right;border:0;background:transparent;color:#8A92A3;font-size:24px;line-height:1;cursor:pointer;margin:-6px -6px 0 0}#tfStart .x:hover{color:#fff}'
      + '@keyframes tfFade{from{opacity:0}to{opacity:1}}@keyframes tfPop{from{opacity:0;transform:scale(.94) translateY(8px)}to{opacity:1;transform:none}}'
      + '.tfPulse{animation:tfPulse 1.1s ease 3}@keyframes tfPulse{0%,100%{box-shadow:0 0 0 0 rgba(229,57,27,0)}50%{box-shadow:0 0 0 6px rgba(229,57,27,.45)}}';
    document.head.appendChild(st);
    const bn = (x) => String(x).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
    window.tfStartScreen = function () {
      const old = document.getElementById('tfStart'); if (old) old.remove();
      const ov = document.createElement('div'); ov.id = 'tfStart';
      const cur = () => { const a = document.getElementById('aspect'); return (a && a.value) || settings.aspect || '16:9'; };
      ov.innerHTML = '<div class="bx" role="dialog" aria-label="নতুন প্রজেক্ট"><button class="x" data-a="close" aria-label="বন্ধ">×</button><h3>নতুন প্রজেক্ট</h3>'
        + '<div class="sz">' + ['16:9', '9:16', '1:1'].map((r) => '<button data-r="' + r + '">' + bn(r) + '</button>').join('') + '</div>'
        + '<div class="go"><button data-a="paper"><svg viewBox="0 0 24 24"><path d="M4 5h13a3 3 0 0 1 3 3v11H7a3 3 0 0 1-3-3z"/><path d="M8 9h8M8 13h8M8 17h4"/></svg>পত্রিকা থেকে খবর নিন</button>'
        + '<button data-a="write"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>নিজের খবর লিখুন</button></div></div>';
      const paint = () => ov.querySelectorAll('.sz button').forEach((b) => b.classList.toggle('on', b.dataset.r === cur()));
      paint();
      const close = () => { ov.remove(); document.removeEventListener('keydown', esc, true); };
      const esc = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); } };
      document.addEventListener('keydown', esc, true);
      ov.addEventListener('click', (e) => {
        if (e.target === ov) return close();
        const r = e.target.closest('[data-r]'); if (r) { const a = document.getElementById('aspect'); if (a && a.value !== r.dataset.r) { a.value = r.dataset.r; a.dispatchEvent(new Event('change', { bubbles: true })); } paint(); return; }
        const b = e.target.closest('[data-a]'); if (!b) return;
        close();
        if (b.dataset.a === 'paper') window.tfShell.pickNews();
        else if (b.dataset.a === 'write') { try { window.tfShowPane && window.tfShowPane('news'); } catch (x) {} const t = document.getElementById('rawText'); if (t) { t.scrollIntoView({ block: 'center' }); t.focus(); } }
      });
      document.body.appendChild(ov);
      setTimeout(() => { const f = ov.querySelector('[data-a=paper]'); if (f) f.focus(); }, 50);
    };
    if (want) setTimeout(() => window.tfStartScreen(), 150);
  } catch (e) { console.error('start screen', e); }

  // 8) Clean look inside the combined app: the shell already shows the brand, so the editor's own logo/name row is hidden.
  try {
    const st = document.createElement('style');
    st.textContent = '#tfTop .brand{display:none!important}'
      // news are picked on the home screen now: the in-editor "পত্রিকা থেকে খবর আনুন" button is not needed here
      + '#tfPanel button.tfNoPaper{display:none!important}'
      // smaller, simpler buttons in the left panel
      + 'html body.pro #tfWR .wrbtn{min-height:34px!important;height:34px;font-size:13.5px!important;border-radius:8px!important;width:auto!important;padding:0 14px!important}'
      + 'html body.pro #tfPanel button.pri.wide{min-height:36px!important;height:36px!important;font-size:14px!important}'
      + 'html body.pro .pfoot button{min-height:36px!important;height:36px!important;font-size:13.5px!important}';
    const markPaper = () => { document.querySelectorAll('#tfPanel button').forEach((b) => { if (/পত্রিকা থেকে খবর আনুন/.test(b.textContent)) b.classList.add('tfNoPaper'); }); };
    markPaper(); setTimeout(markPaper, 1500);
    document.head.appendChild(st);
  } catch (e) {}
})();
