/* Desktop video look for TF News Studio (runs inside the video editor page, desktop version only).
   - the opening "এই মুহূর্তের প্রধান শিরোনাম" part has no story numbers (numbers start with the detailed news)
   - 9:16 / vertical: the top headline is animated like the text below; the text below sits straight on the page
     (no small box) and always shows whole sentences, so the video is understood even without sound
   - 9:16 / vertical: under the ticker, a rotating follow / like / share / comment button with a tapping hand
   - news-to-news transition sound: a clean, professional swoosh instead of the old "thud" */
(function () {
  if (window.__tfRender) return; window.__tfRender = 1;
  const E = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const BACK = (x) => { x = clamp01(x); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
  const headSc = (sc) => typeof isHeadSc === 'function' && isHeadSc(sc);

  /* ---------- text layout cache (measuring Bangla text every frame is slow) ---------- */
  const LC = new Map();
  function fitLines(s, maxW, size0, minSize, maxH, lhK, weight) {
    const k = s + '|' + maxW + '|' + size0 + '|' + maxH + '|' + weight;
    const hit = LC.get(k); if (hit) return hit;
    let size = size0, lines = wrapLines(s, maxW, size, weight);
    while (size > minSize && lines.length * size * lhK > maxH) { size -= 2; lines = wrapLines(s, maxW, size, weight); }
    const r = { size, lines };
    if (LC.size > 400) LC.delete(LC.keys().next().value);
    LC.set(k, r); return r;
  }
  // one text line with one of three entrances: rise + fade, wipe from the left, slide in from the left
  function animLine(l, x, y, size, col, align, weight, p, v) {
    if (p <= 0) return;
    ctx.save();
    if (v === 1) {
      const w = tw(l, size, weight), lx = align === 'center' ? x - w / 2 : x;
      ctx.beginPath(); ctx.rect(lx - 6, y - size * 1.1, (w + 12) * p, size * 1.5); ctx.clip();
      text(l, x, y, size, col, align, weight);
    } else if (v === 2) { ctx.globalAlpha *= p; text(l, x - (1 - p) * 40, y, size, col, align, weight); }
    else { ctx.globalAlpha *= p; text(l, x, y + (1 - p) * 22, size, col, align, weight); }
    ctx.restore();
  }

  /* ---------- 1) the opening headline card: no number ---------- */
  try {
    const CH = TPL.chapter, orig = CH.draw;
    CH.draw = function (sc, t) {
      if (!headSc(sc)) return orig.apply(this, arguments);
      try { if (window.tfV15 && window.tfV15.chapter16 && window.tfV15.chapter16(sc, t)) return; } catch (e) {}
      rect(0, 0, W, H, settings.style === 'news' ? C.ink : C.blue); noiseOver();
      const lp = eo(prog(t, .05, .9)); ctx.save(); ctx.setLineDash([22, 16]); line(0, 560, W * lp, 560, 'rgba(255,255,255,.75)', 3); ctx.restore();
      const cp = BACK(prog(t, .1, .7)); if (cp > 0) circ(1440, 540, 310 * cp, C.red);
      // a "list of headlines" sign in the red disc: three lines come in one by one
      [[-150, 300], [-150, 240], [-150, 270]].forEach(([dx, w], i) => {
        const p = E(prog(t, .35 + i * .14, .45)); if (p <= 0) return;
        const y = 430 + i * 95;
        ctx.save(); ctx.globalAlpha = p;
        circ(1440 + dx + 14, y + 20, 14, '#fff');
        rr(1440 + dx + 48, y + 4, (w - 40) * p, 32, 16, '#fff');
        ctx.restore();
      });
      const lines = wrapLines(sc.chapterTitle, 1000, 120).slice(0, 3); const y0 = lines.length === 1 ? 600 : lines.length === 2 ? 500 : 420;
      lines.forEach((l, i) => { const p = eo(prog(t, .25 + i * .18, .6)); if (p <= 0) return; const x = 150 - (1 - p) * 220, y = y0 + i * 160; ctx.save(); ctx.globalAlpha = p; if (i % 2 === 1) { const w = tw(l, 120); rect(x - 22, y - 112, w + 44, 150, settings.style === 'news' ? C.red : '#111'); } text(l, x, y, 120, '#fff'); ctx.restore(); });
    };
  } catch (e) { console.error('head card', e); }

  /* ---------- 2) 16:9 top bar: the headline lines show "শিরোনাম" but no number ---------- */
  try {
    chrome16 = function (sc, T, dark) {
      const ink = dark ? 'rgba(236,229,213,.88)' : C.ink, faint = dark ? 'rgba(236,229,213,.35)' : 'rgba(27,27,31,.32)';
      rect(0, 0, W * (total ? T / total : 0), 6, C.red);
      [[44, 44], [W - 44, 44]].concat(settings.ticker ? [] : [[44, H - 44], [W - 44, H - 44]]).forEach((p) => cross(p[0], p[1], faint));
      let x = 78;
      if (settings.logoPos === 'left' && logoImg) { x += logoDraw(78, 48, 72) + 22; }
      if (LIVE) { rr(x, 58, 132, 44, 4, C.red); if (Math.floor(performance.now() / 600) % 2) circ(x + 24, 80, 8, '#fff'); text('LIVE', x + 42, 92, 30, '#fff'); x += 150; }
      const hbk = !!sc.headBlock;
      if ((sc.chapterNo || hbk) && !sc.special && sc.type !== 'chapter') {
        let x2 = x;
        if (sc.chapterNo && !hbk) { rr(x, 62, 58, 36, 3, settings.style === 'news' ? C.red : ink); text(toBn(pad(sc.chapterNo)), x + 29, 89, 24, settings.style === 'news' ? '#fff' : (dark ? C.night : C.paper), 'center'); x2 = x + 72; }
        const hb = hbk && sc.text; const full = hb ? shortText(String(sc.text).replace(/[*#]/g, '').trim(), 52) : shortText(sc.chapterTitle, 44);
        const lt = Math.max(0, T - (sc.start || 0)), chars = [...full], n = Math.min(chars.length, Math.floor(lt * 30)); const shown = chars.slice(0, n).join('');
        if (hb) { const lw = tw('শিরোনাম', 22, 700) + 20; rr(x2, 66, lw, 30, 3, 'rgba(229,57,27,.18)'); text('শিরোনাম', x2 + 10, 88, 22, C.red, 'left', 700); text(shown, x2 + 10 + lw, 90, 26, ink, 'left', 600); if (n < chars.length || Math.floor(lt * 2) % 2 === 0) rect(x2 + 14 + lw + tw(shown, 26, 600), 68, 3, 28, C.red); }
        else { text(shown, x2, 90, 26, ink, 'left', 600); if (n < chars.length) rect(x2 + 4 + tw(shown, 26, 600), 68, 3, 28, C.red); }
      }
      let rx = W - 84;
      if (settings.logoPos === 'right' && logoImg) { rx -= logoDraw(rx, 48, 72, 'right') + 20; }
      if (settings.style === 'news' && sc.type !== 'breaking' && sc.type !== 'intro') { const ds = LIVE ? bnClock() : (settings.date || ''); if (ds) { const w = tw(ds, 24, 600) + 66; rr(rx - w, 58, w, 42, 4, ink); if (Math.floor(T * 1.5) % 2 === 0) circ(rx - w + 24, 79, 7, C.red); text(ds, rx - w + 42, 88, 24, dark ? C.night : C.paper, 'left', 600); } }
      if (!settings.ticker) { [ink, C.blue, C.red, faint].forEach((c, i) => rect(80 + i * 20, H - 52, 14, 14, c)); if (settings.brand) mono(settings.brand.toUpperCase(), W - 80, H - 40, 20, faint, 'right'); }
    };
  } catch (e) { console.error('chrome16', e); }

  /* ---------- 3) whole sentences for the on-screen text ---------- */
  function capList(sc) {
    let own = null; try { own = window.tfBandVideo ? window.tfBandVideo.textFor(sc, 'bot') : null; } catch (e) {}
    const src = String(own != null ? own : (sc.text || ''));
    if (sc._capSrc === src && sc._caps) return sc._caps;
    const MAX = 150, out = [];
    const byWords = (s) => { const ws = s.split(' '), n = Math.ceil(s.length / MAX), per = Math.ceil(ws.length / n); for (let i = 0; i < ws.length; i += per) out.push(ws.slice(i, i + per).join(' ')); };
    sentences(src.replace(/[*#]/g, '').replace(/\s+/g, ' ').trim()).forEach((s) => {
      if (s.length <= MAX) { out.push(s); return; }
      let cur = '';
      s.split(/(?<=[,،;:])\s+/).forEach((p) => { const n = cur ? cur + ' ' + p : p; if (n.length > MAX && cur) { cur.length > MAX ? byWords(cur) : out.push(cur); cur = p; } else cur = n; });
      if (cur) { cur.length > MAX ? byWords(cur) : out.push(cur); }
    });
    for (let i = out.length - 1; i > 0; i--) if (out[i].length < 22) { out[i - 1] += ' ' + out[i]; out.splice(i, 1); }
    sc._caps = out; sc._capSrc = src; return out;
  }
  function capAt(sc, t) {
    const L = capList(sc); if (!L.length) return null;
    const w = L.map((s) => s.length + 8), sum = w.reduce((a, b) => a + b, 0), dur = sc.dur || 1, f = Math.max(0, Math.min(.9999, t / dur));
    let acc = 0;
    for (let i = 0; i < L.length; i++) { const a = acc; acc += w[i] / sum; if (f < acc) return { s: L[i], i, lt: (f - a) * dur }; }
    return { s: L[L.length - 1], i: L.length - 1, lt: 0 };
  }
  window.tfCapAt = capAt;

  /* ---------- 4) follow / like / share / comment call to action with a tapping hand ---------- */
  function icon(k, x, y, s, col, p) {   // p: 0..1 reaction after the tap
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = s * .09; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (k === 'follow') {   // bell, rings after the tap
      ctx.rotate(Math.sin(p * Math.PI * 6) * .35 * (1 - p));
      ctx.beginPath(); ctx.moveTo(-s * .36, s * .22); ctx.quadraticCurveTo(-s * .3, -s * .05, -s * .3, -s * .14); ctx.arc(0, -s * .14, s * .3, Math.PI, 0); ctx.quadraticCurveTo(s * .3, -s * .05, s * .36, s * .22); ctx.closePath(); ctx.fill();
      ctx.fillRect(-s * .42, s * .2, s * .84, s * .08);
      ctx.beginPath(); ctx.arc(0, s * .36, s * .09, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -s * .46, s * .06, 0, Math.PI * 2); ctx.fill();
    } else if (k === 'like') {   // heart, pumps after the tap
      const z = 1 + .3 * Math.sin(p * Math.PI) ; ctx.scale(z, z);
      ctx.beginPath(); ctx.moveTo(0, s * .36); ctx.bezierCurveTo(-s * .62, -s * .04, -s * .3, -s * .52, 0, -s * .18); ctx.bezierCurveTo(s * .3, -s * .52, s * .62, -s * .04, 0, s * .36); ctx.fill();
    } else if (k === 'share') {   // three dots joined, the arrow moves out
      const d = s * .08 * Math.sin(p * Math.PI);
      const pts = [[s * .26 + d, -s * .28 - d], [-s * .26, 0], [s * .26 + d, s * .28 + d]];
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]); ctx.lineTo(pts[2][0], pts[2][1]); ctx.stroke();
      pts.forEach(([a, b]) => { ctx.beginPath(); ctx.arc(a, b, s * .14, 0, Math.PI * 2); ctx.fill(); });
    } else {   // comment bubble with three dots that blink
      ctx.beginPath(); ctx.roundRect(-s * .42, -s * .34, s * .84, s * .58, s * .16); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-s * .2, s * .2); ctx.lineTo(-s * .3, s * .44); ctx.lineTo(0, s * .22); ctx.fill();
      for (let i = 0; i < 3; i++) { const on = p > 0 && Math.floor(p * 9 + i) % 3 === 0; ctx.fillStyle = on ? '#FFD400' : 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc((i - 1) * s * .2, -s * .05, s * .06, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
  }
  function hand(x, y, s, press) {   // pointing hand; (x, y) = finger tip
    ctx.save(); ctx.translate(x, y); ctx.rotate(-.35); ctx.scale(1 - press * .08, 1 - press * .08);
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = s * .12; ctx.shadowOffsetY = s * .05;
    ctx.fillStyle = '#FFE0BD'; ctx.strokeStyle = '#3A2A1E'; ctx.lineWidth = s * .045; ctx.lineJoin = 'round';
    const f = (x0, y0, w, h) => { ctx.beginPath(); ctx.roundRect(x0, y0, w, h, w / 2); ctx.fill(); ctx.stroke(); };
    f(-s * .11, 0, s * .22, s * .62);                       // index finger
    ctx.shadowColor = 'transparent';
    f(s * .09, s * .34, s * .2, s * .38); f(s * .27, s * .4, s * .19, s * .34); f(s * .43, s * .46, s * .17, s * .3);   // folded fingers
    ctx.beginPath(); ctx.roundRect(-s * .16, s * .5, s * .78, s * .5, s * .2); ctx.fill(); ctx.stroke();                  // palm
    ctx.beginPath(); ctx.roundRect(-s * .34, s * .52, s * .26, s * .4, s * .13); ctx.fill(); ctx.stroke();                // thumb
    ctx.restore();
  }
  let ctaReal = null;   // the user's like/follow choice while the old pop-ups are switched off for one frame
  function ctaStrip(MW, y0, h, T) {
    const brand = String(settings.brand || '').trim();
    if ((ctaReal !== null ? ctaReal : settings.cta) === false) { if (brand) text('সাবস্ক্রাইব / ফলো করুন: ' + brand, MW / 2, y0 + h / 2 + 10, 30, C.mid, 'center', 600); return; }
    const items = [
      { k: 'follow', t: brand ? 'সাবস্ক্রাইব / ফলো · ' + brand : 'সাবস্ক্রাইব / ফলো', c: '#E5391B' },
      { k: 'like', t: 'লাইক দিন', c: '#1F6FEB' },
      { k: 'share', t: 'শেয়ার করুন', c: '#0F8A5F' },
      { k: 'comment', t: 'কমেন্টে মত জানান', c: '#7C3AED' }];
    const per = Math.max(3, +settings.ctaEvery || 4), k = Math.floor(T / per) % items.length, lt = T - Math.floor(T / per) * per, it = items[k];
    const inP = BACK(lt / .45), outP = clamp01((per - lt) / .3), a = Math.min(clamp01(lt / .2), outP);
    if (a <= 0) return;
    const cy = y0 + h / 2 - 4, fs = 34, isz = 44, padX = 30;
    let tws = tw(it.t, fs, 800); const maxT = MW - 200; let fsz = fs; while (tws > maxT && fsz > 22) { fsz -= 2; tws = tw(it.t, fsz, 800); }
    const bw = tws + isz + padX * 2 + 16, bh = 80, bx = MW / 2 - bw / 2;
    const tap = per * .42, press = lt > tap && lt < tap + .22 ? Math.sin((lt - tap) / .22 * Math.PI) : 0, after = clamp01((lt - tap) / 1.1);
    const sc = (.75 + .25 * inP) * (1 - press * .07);
    ctx.save(); ctx.globalAlpha = a; ctx.translate(MW / 2, cy); ctx.scale(sc, sc); ctx.translate(-MW / 2, -cy);
    // soft glow + pill
    ctx.shadowColor = it.c; ctx.shadowBlur = 26 + 10 * Math.sin(T * 4); ctx.fillStyle = it.c;
    ctx.beginPath(); ctx.roundRect(bx, cy - bh / 2, bw, bh, bh / 2); ctx.fill(); ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.roundRect(bx + 4, cy - bh / 2 + 4, bw - 8, bh / 2 - 6, (bh - 8) / 2); ctx.fill();
    // shine passing over the button
    const sx = bx - 120 + ((T * 260) % (bw + 400));
    ctx.save(); ctx.beginPath(); ctx.roundRect(bx, cy - bh / 2, bw, bh, bh / 2); ctx.clip();
    const g = ctx.createLinearGradient(sx, 0, sx + 90, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(sx, cy - bh / 2, 90, bh); ctx.restore();
    // icon disc + label
    circ(bx + padX + isz / 2, cy, isz / 2 + 8, '#fff');
    icon(it.k, bx + padX + isz / 2, cy + 2, isz * .95, it.c, after < 1 && lt > tap ? after : 0);
    text(it.t, bx + padX + isz + 16 + 8, cy + fsz * .36, fsz, '#fff', 'left', 800);
    ctx.restore();
    // ripple where the finger taps
    const tx = MW / 2 + bw * .32, tyy = cy + 6;
    if (lt > tap && lt < tap + .7) { const rp = (lt - tap) / .7; ctx.save(); ctx.globalAlpha = (1 - rp) * .8 * a; ctx.strokeStyle = '#fff'; ctx.lineWidth = 6 * (1 - rp) + 1; ctx.beginPath(); ctx.arc(tx, tyy, 14 + rp * 70, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
    // hand: comes in from the lower right, taps, then leaves
    const hin = E((lt - per * .12) / (tap - per * .12)), hout = clamp01((lt - tap - .5) / .6);
    if (lt > per * .12 && hout < 1) {
      const fx = tx + (1 - hin) * 220 + hout * 240, fy = tyy + (1 - hin) * 120 + hout * 140;
      ctx.save(); ctx.globalAlpha = a * (1 - hout); hand(fx, fy, 78, press); ctx.restore();
    }
  }

  /* ---------- 5) vertical / square page ---------- */
  const V15 = () => (window.tfV15 && settings.vPro !== false && !LIVE) ? window.tfV15 : null;
  const ownTop = (sc) => { try { return window.tfBandVideo ? window.tfBandVideo.textFor(sc, 'top') : null; } catch (e) { return null; } };
  const headOf = (sc) => (!LIVE && ownTop(sc) != null) ? ownTop(sc) : V15() ? V15().headText(sc) : LIVE ? sc.text : (sc.special ? (settings.brand || '') : (sc.isChapter ? sc.chapterTitle : (sc.chapterTitle || PL(sc).head || scHead(sc))));
  function headStart(sc, head) {
    if (sc._hh === head && sc._hs != null) return sc._hs;
    const i = scenes.indexOf(sc); let s = sc.start || 0;
    for (let k = i - 1; k >= 0; k--) { const p = scenes[k]; let h2 = ''; try { h2 = headOf(p); } catch (e) {} if (h2 !== head) break; s = p.start || 0; }
    sc._hh = head; sc._hs = s; return s;
  }
  const hash = (s) => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); };
  composeV = function (sc, T, t) {
    const MW = ASPECTS[settings.aspect][0], MH = ASPECTS[settings.aspect][1]; ctx = mctx; mctx.setTransform(Q, 0, 0, Q, 0, 0);
    rect(0, 0, MW, MH, C.paper); noiseOver(MW, MH);
    const sh = Math.round(1080 * MW / 1920); const free = MH - sh; const top = Math.round(free * (MH > 1500 ? .42 : .45));
    rect(0, 0, MW, top, C.ink); noiseOver(MW, top); rect(0, top - 8, MW, 8, C.red);
    const br = top < 300 ? 78 : 120; let x = 44;
    if (logoImg) { x += logoDraw(44, (br - (br - 26)) / 2, br - 26) + 18; }
    if (LIVE) { rr(x, br / 2 - 20, 110, 40, 4, C.red); text('LIVE', x + 60, br / 2 + 12, 26, '#fff', 'center'); x += 126; }
    const bs = top < 300 ? 30 : 38; if (settings.brand) text(settings.brand, x, br / 2 + bs * .36, bs, '#fff');
    const ds = LIVE ? bnClock() : (settings.style === 'news' ? settings.date : ''); if (ds) text(ds, MW - 44, br / 2 + 10, top < 300 ? 22 : 28, 'rgba(255,255,255,.75)', 'right', 600);
    // top headline: comes in line by line each time it changes
    const head = headOf(sc); const avail = top - br - 28;
    if (head && avail > 40 && V15()) { try { V15().head(sc, T, head, 44, br, avail, MW); } catch (e) { console.warn('v15 head', e); } }
    else if (head && avail > 40) {
      const size0 = Math.min(86, Math.max(40, avail / 2.7));
      let { size, lines } = fitLines(head, MW - 88, size0, 34, avail, 1.22, 700);
      const maxL = Math.max(1, Math.floor(avail / (size * 1.22))); if (lines.length > maxL) { lines = lines.slice(0, maxL); lines[maxL - 1] += '…'; }
      const lt = LIVE ? 9 : Math.max(0, T - headStart(sc, head)), v = hash(head) % 3;
      const y0 = br + (avail - lines.length * size * 1.22) / 2 + size * .95;
      const bar = E(lt / .5); if (bar < 1) rect(44, y0 - size * .95 - 14, (MW - 88) * bar, 4, C.red);
      lines.forEach((l, i) => animLine(l, 44, y0 + i * size * 1.22, size, '#fff', 'left', 700, LIVE ? 1 : E((lt - .08 - i * .14) / .42), v));
    }
    let bandOk = false; try { bandOk = !!(window.tfBandVideo && window.tfBandVideo.draw(sc, T, t, top, MW, sh)); } catch (e) { console.warn('band video', e); }
    if (!bandOk) try { bandOk = !!(V15() && V15().band(sc, T, t, top, MW, sh)); } catch (e) { console.warn('v15 band', e); }
    if (!bandOk) ctx.drawImage(sceneCv, 0, top, MW, sh); rect(0, top, MW * (total ? T / total : 0), 7, C.red); line(0, top + sh, MW, top + sh, C.ink, 4);
    const tkH = MH > 1500 ? 78 : 60; const tkY = MH > 1500 ? MH - 250 : MH - tkH;
    if (settings.ticker) drawTicker(0, tkY, MW, tkH, LIVE ? performance.now() / 1000 : T);
    const by0 = top + sh + 20, by1 = (settings.ticker ? tkY : MH) - 20;
    // the news text: whole sentences, straight on the page, centred and evenly spaced
    if (settings.subs && !sc.isChapter && !LIVE) {
      const c = capAt(sc, t);
      if (c && c.s) {
        const big = MH > 1500, ah = by1 - by0 - 40;
        const { size, lines } = fitLines(c.s, MW - (big ? 130 : 110), big ? 60 : 46, big ? 36 : 28, ah, 1.36, 700);
        const lh = size * 1.36, blockH = lines.length * lh, yC = (by0 + by1) / 2, y0 = yC - blockH / 2 + size * .98;
        const v = ((sc.seed || 0) + c.i) % 3, lt = c.lt;
        const ab = E(lt / .45), aw = 90 * ab; if (aw > 1) rect(MW / 2 - aw / 2, y0 - size - 22, aw, 6, C.red);
        lines.forEach((l, i) => animLine(l, MW / 2, y0 + i * lh, size, C.ink, 'center', 700, E((lt - .06 - i * .12) / .38), v));
      }
    }
    else if (sc.isChapter && V15()) { try { V15().fill(sc, T, t, by0, by1, MW); } catch (e) { console.warn('v15 fill', e); } }
    else if (!sc.isChapter && LIVE && by1 - by0 > 80) { mono('সর্বশেষ খবর · ' + bnClock(), MW / 2, (by0 + by1) / 2, 26, C.mid, 'center'); }
    if (MH > 1500 && settings.ticker) ctaStrip(MW, tkY + tkH, MH - tkY - tkH, LIVE ? performance.now() / 1000 : T);
    ctx = sctx;
  };
  // in the tall layout the call to action sits under the ticker, so the old pop-ups over the picture are not drawn there
  try {
    const _ra = renderAt;
    renderAt = function () {
      const tall = settings.aspect && settings.aspect !== '16:9' && ASPECTS[settings.aspect] && ASPECTS[settings.aspect][1] > 1500 && settings.ticker;
      if (!tall) return _ra.apply(this, arguments);
      const c0 = settings.cta; ctaReal = c0; settings.cta = false;
      try { return _ra.apply(this, arguments); } finally { settings.cta = c0; ctaReal = null; }
    };
  } catch (e) { console.error('renderAt', e); }

  /* ---------- 6) professional transition sounds ---------- */
  function proSfx(type, t0) {
    if (type === 'hit') {             // news → news / intro: airy swoosh, soft low body, light shimmer
      noiseHit(t0, .16, .2, .42, 'bandpass', 420, 5200, .7);
      noiseHit(t0 + .04, .1, .07, .3, 'highpass', 3200, 7000, .6);
      tone(110, 58, t0 + .02, .006, .22, .5, 'sine');
      tone(1568, 0, t0 + .05, .004, .035, .7, 'sine'); tone(2350, 0, t0 + .05, .004, .022, .55, 'sine');
    } else if (type === 'whoosh') {   // scene → scene inside a story
      noiseHit(t0, .14, .16, .3, 'bandpass', 380, 3600, .65);
      noiseHit(t0 + .05, .08, .05, .22, 'highpass', 2600, 6200, .6);
    } else if (type === 'soft') noiseHit(t0, .12, .08, .22, 'bandpass', 800, 2400, .8);
    else if (type === 'pop') tone(620, 980, t0, .004, .1, .09, 'sine');
    else if (type === 'ding') { tone(1320, 0, t0, .005, .1, .6); tone(1980, 0, t0, .005, .05, .45); }
    else if (type === 'riser') noiseHit(t0, .7, .18, .2, 'bandpass', 260, 4200, 1.4);
    else return false;
    return true;
  }
  const _ps = playSfx;
  window.tfSfx = function (type, t0) { if ((settings.sfxStyle || 'pro') === 'pro' && proSfx(type, t0)) return true; return false; };
  playSfx = function (type) {
    if (!settings.sfx) return;
    if ((settings.sfxStyle || 'pro') !== 'pro') return _ps.apply(this, arguments);
    ensureGraph(); const t0 = actx.currentTime + .01;
    if (!proSfx(type, t0)) _ps.apply(this, arguments);
  };
  // two small choices in "মিউজিক ও সাউন্ড": the sound style; in "ডিজাইন": how often the follow / like button changes
  function seg(id, vals, cur, on) {
    const d = document.createElement('div'); d.id = id; d.className = 'tfSeg';
    d.innerHTML = vals.map(([v, l]) => '<button type="button" data-v="' + v + '"' + (String(v) === String(cur) ? ' class="on"' : '') + '>' + l + '</button>').join('');
    d.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; d.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); on(b.dataset.v); };
    return d;
  }
  function placeChoices() {
    try {
      const sv = document.getElementById('sfxVol');
      if (sv && !document.getElementById('tfSfxStyle')) {
        const host = sv.closest('label') || sv;
        host.parentNode.insertBefore(seg('tfSfxStyle', [['pro', 'প্রফেশনাল'], ['classic', 'ক্লাসিক']], settings.sfxStyle || 'pro', (v) => { settings.sfxStyle = v; try { save(); } catch (e) {} try { playSfx('hit'); } catch (e) {} }), host);
      }
      const ct = document.getElementById('setCta');
      if (ct && !document.getElementById('tfCtaEvery')) {
        const host = ct.closest('label') || ct;
        host.parentNode.insertBefore(seg('tfCtaEvery', [[3, '৩ সে.'], [4, '৪ সে.'], [6, '৬ সে.'], [8, '৮ সে.']], settings.ctaEvery || 4, (v) => { settings.ctaEvery = +v; try { save(); } catch (e) {} dirty = true; }), host.nextSibling);
      }
    } catch (e) {}
  }
  placeChoices(); setTimeout(placeChoices, 1500); setTimeout(placeChoices, 4000);
  { const st = document.createElement('style');
    st.textContent = '.tfSeg{display:flex;gap:4px;margin:6px 0 8px;flex-wrap:wrap}.tfSeg button{height:28px;padding:0 12px;border-radius:7px;border:1px solid rgba(255,255,255,.14);background:transparent;color:inherit;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;opacity:.8}.tfSeg button.on{background:#E5391B;border-color:#E5391B;color:#fff;opacity:1}';
    document.head.appendChild(st); }

  /* ---------- 7) AI writing: every scene is one complete sentence (the video is read without sound too) ---------- */
  try {
    const _bp = buildScriptPrompt;
    buildScriptPrompt = function () {
      const p = _bp.apply(this, arguments);
      return String(p).replace('RULES:', 'RULES:\n- ON-SCREEN TEXT: every scene line is shown on screen, and many people watch WITHOUT sound. Each scene must be ONE complete, self-contained Bangla sentence that says who / where / what happened (and the result if known) — never a half sentence or a phrase that only makes sense with the next scene. Wrong: "জামালপুরের সরিষাবাড়ীতে দাঁড়িয়ে থাকা যমুনা". Right: "জামালপুরের সরিষাবাড়ীতে দাঁড়িয়ে থাকা যমুনা এক্সপ্রেস ট্রেনে আগুন দেওয়া হয়েছে।" Read in order, the scene lines alone must tell the whole story.');
    };
  } catch (e) {}

  try { dirty = true; } catch (e) {}
})();
